package lib.editors.gbase.ui.keyboard

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.graphics.Rect
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputConnection
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.edit
import androidx.core.view.children
import androidx.core.view.isVisible
import lib.editors.gbase.ui.views.DocumentView
import lib.editors.gbase.ui.voice.VoiceInput

/**
 * The keyboard of an editor: the built-in Kannada one, or the phone's if the user prefers it.
 * The Kannada keyboard types through the input connection of the focused view, like any other,
 * so the document, cells, shapes, form fields and the search all take it.
 */
class SoftKeyboard(private val activity: AppCompatActivity, root: ViewGroup) : KannadaKeyboard.Listener {

    private val preferences = activity.getSharedPreferences("nudi_keyboard", Context.MODE_PRIVATE)
    private val inputMethods = activity.getSystemService(InputMethodManager::class.java)
    private val content = root

    // The document doesn't tell the text before its cursor: what was typed since the last touch elsewhere
    private val typed = StringBuilder()

    // After what it asks for while it labels its keys
    private val keys = KannadaKeyboard(activity, this)

    /** Whether typing uses the Kannada keyboard. */
    var isKannada = preferences.getBoolean(KEY_KANNADA, true)
        private set

    /** Told when [isKannada] changes. */
    var onChanged: () -> Unit = {}

    val isShown get() = keys.isVisible

    /** Turns voice typing on and off; touching it doesn't move the cursor. */
    var voiceButton: View? = null

    // Where text goes. Updates of the editor may take the focus from the document (slides do after
    // each edit), also to a view that takes no text, while its cursor stays: typing goes on there,
    // like with a hardware keyboard
    private var lastTarget: View? = null
    private val target: View?
        get() = activity.currentFocus?.takeIf { it.onCheckIsTextEditor() } ?: lastTarget?.takeIf { it.isShown }

    /** The view that takes text before any was tapped: a document starts with a cursor. */
    var defaultPlace: () -> View? = { null }

    /** Where spoken words go; null if there is no cursor in a text. */
    val voicePlace: View?
        get() = (target ?: defaultPlace()?.takeIf { it.isShown && it.onCheckIsTextEditor() })?.takeIf {
            (it !is EditText || takesText(it)) && (it !is DocumentView || it.hasTextPlace)
        }

    /** Voice typing, which types along with the keys. */
    var voice: VoiceInput? = null

    // The last character typed at the cursor, if known
    val lastTyped get() = typed.lastOrNull()

    private var phoneShown = false

    // Outside the keyboard
    private var touching = false

    private val back = object : OnBackPressedCallback(false) {
        override fun handleOnBackPressed() = hideKeys()
    }

    // The field gets other text (the next cell's): the vowel keys follow
    private val fieldChanges = object : TextWatcher {
        override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
        override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
        override fun afterTextChanged(s: Editable?) {
            // After the cursor has moved too
            if (isShown) keys.post { keys.refresh() }
        }
    }

    init {
        keys.isVisible = false
        root.addView(keys, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        activity.onBackPressedDispatcher.addCallback(activity, back)
        root.viewTreeObserver.addOnGlobalFocusChangeListener(ViewTreeObserver.OnGlobalFocusChangeListener { previous, focused ->
            if (focused?.onCheckIsTextEditor() == true) lastTarget = focused
            (previous as? EditText)?.removeTextChangedListener(fieldChanges)
            (focused as? EditText)?.addTextChangedListener(fieldChanges)
            if (focused is EditText) {
                prepare(focused)
                if (isKannada && takesText(focused)) showKeys() else if (isShown) hideKeys()
            }
        })
        prepareFields(root)
    }

    /** Shows the keyboard for [view], which has the focus. */
    fun show(view: View) {
        lastTarget = view
        // Speaking and the phone's keyboard would both compose text at the cursor
        if (!isKannada && voice?.isListening == true) return
        if (isKannada && (view !is EditText || takesText(view))) showKeys()
        else {
            hideKeys()
            inputMethods.showSoftInput(view, 0)
        }
    }

    fun hide(view: View) {
        hideKeys()
        inputMethods.hideSoftInputFromWindow(view.windowToken, 0)
    }

    /** The phone's keyboard may come up by itself (some do on a key): there is one keyboard at a time. */
    fun onPhoneKeyboard(shown: Boolean) {
        if (shown && isShown) hidePhoneKeyboard() else if (shown && !phoneShown) voice?.cancel()
        phoneShown = shown
    }

    fun hidePhoneKeyboard() {
        inputMethods.hideSoftInputFromWindow(content.windowToken, 0)
        // It forgets the word it was composing
        target?.let(inputMethods::restartInput)
    }

    /** Spoken words were written at the cursor. */
    fun onSpoken(text: String) = remember(text)

    private fun remember(text: String) {
        typed.append(text)
        if (typed.length > 4 * CONTEXT) typed.delete(0, typed.length - CONTEXT)
        if (isShown) keys.post { keys.refresh() }
    }

    /** Changes between the Kannada and the phone's keyboard and shows it where the cursor is. */
    fun setKannada(kannada: Boolean) {
        isKannada = kannada
        preferences.edit { putBoolean(KEY_KANNADA, kannada) }
        prepareFields(content)
        val focused = target
        if (focused != null && focused.onCheckIsTextEditor()) show(focused) else if (!kannada) hideKeys()
        onChanged()
    }

    /** A touch or key outside the keyboard may move the cursor: what was typed is no longer before it. */
    fun onTouch(event: MotionEvent) {
        if (event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_CANCEL) {
            if (touching) voice?.onTouch(false)
            touching = false
        }
        if (event.actionMasked != MotionEvent.ACTION_DOWN) return
        val bounds = Rect()
        val own = listOfNotNull(keys, voice?.bar, voiceButton)
        if (own.any { it.isShown && it.getGlobalVisibleRect(bounds) && bounds.contains(event.x.toInt(), event.y.toInt()) }) return
        touching = true
        voice?.onTouch(true)
        forget()
    }

    fun forget() {
        voice?.keepShown()
        if (typed.isEmpty()) return
        typed.clear()
        if (isShown) keys.post { keys.refresh() }
    }

    private fun showKeys() {
        inputMethods.hideSoftInputFromWindow(content.windowToken, 0)
        keys.isVisible = true
        back.isEnabled = true
        keys.refresh()
    }

    private fun hideKeys() {
        keys.isVisible = false
        back.isEnabled = false
    }

    // Text fields ask for the phone's keyboard themselves when tapped, unless told not to
    private fun prepareFields(group: ViewGroup) {
        group.children.forEach {
            if (it is EditText) prepare(it) else if (it is ViewGroup) prepareFields(it)
        }
    }

    private fun prepare(field: EditText) {
        val kannada = isKannada && takesText(field)
        field.showSoftInputOnFocus = !kannada
        // Tapped again, after the keyboard was hidden
        if (kannada) field.setOnClickListener { showKeys() } else field.setOnClickListener(null)
    }

    // Sizes and other numbers are typed with the phone's keyboard
    private fun takesText(field: EditText): Boolean {
        val variation = field.inputType and InputType.TYPE_MASK_VARIATION
        return field.inputType and InputType.TYPE_MASK_CLASS == InputType.TYPE_CLASS_TEXT &&
            variation != InputType.TYPE_TEXT_VARIATION_PASSWORD && variation != InputType.TYPE_TEXT_VARIATION_URI
    }

    // ---------------------------------------------------------------------------------
    // Typing

    private inline fun withInput(action: (InputConnection, View, EditorInfo) -> Unit) {
        voice?.keepShown()
        val view = target ?: return
        val info = EditorInfo()
        val input = view.onCreateInputConnection(info) ?: return
        action(input, view, info)
    }

    override fun textBefore(): String {
        val field = target as? EditText ?: return typed.toString() + voice?.composing.orEmpty()
        // A selection is replaced: what is before it counts
        val cursor = minOf(field.selectionStart, field.selectionEnd).coerceAtLeast(0)
        return field.text.substring(maxOf(0, cursor - CONTEXT), cursor)
    }

    override fun onType(edit: NudiLayout.Edit) = withInput { input, _, _ ->
        if (edit.delete > 0) {
            input.deleteSurroundingText(edit.delete, 0)
            typed.setLength(maxOf(0, typed.length - edit.delete))
        }
        if (edit.insert.isEmpty()) return@withInput
        input.commitText(edit.insert, 1)
        remember(edit.insert)
    }

    override fun onBackspace() = withInput { input, view, _ ->
        if (view is EditText) {
            if (view.selectionStart != view.selectionEnd) input.commitText("", 1) else input.deleteSurroundingTextInCodePoints(1, 0)
            return@withInput
        }
        input.sendKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DEL))
        input.sendKeyEvent(KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_DEL))
        if (typed.isNotEmpty()) typed.setLength(typed.length - 1)
    }

    override fun onEnter() = withInput { input, view, info ->
        val action = info.imeOptions and EditorInfo.IME_MASK_ACTION
        val hasAction = info.imeOptions and EditorInfo.IME_FLAG_NO_ENTER_ACTION == 0 &&
            action != EditorInfo.IME_ACTION_NONE && action != EditorInfo.IME_ACTION_UNSPECIFIED
        if (view is EditText && hasAction) input.performEditorAction(action)
        else {
            input.sendKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ENTER))
            input.sendKeyEvent(KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_ENTER))
        }
        typed.clear()
    }

    override fun onPhoneKeyboard() = setKannada(false)

    override fun onHide() = hideKeys()

    /** The activity whose text is typed with a [SoftKeyboard]. */
    interface Host {
        val softKeyboard: SoftKeyboard?
    }

    companion object {
        private const val KEY_KANNADA = "kannada"
        private const val CONTEXT = 8

        private fun of(view: View): SoftKeyboard? {
            var context: Context? = view.context
            while (context is ContextWrapper) {
                if (context is Host) return context.softKeyboard
                if (context is Activity) return null
                context = context.baseContext
            }
            return null
        }

        /** Shows the editor's keyboard for [view], or the phone's where there is no editor. */
        fun show(view: View) {
            of(view)?.show(view) ?: view.context.getSystemService(InputMethodManager::class.java)?.showSoftInput(view, 0)
        }

        fun hide(view: View) {
            of(view)?.hide(view)
                ?: view.context.getSystemService(InputMethodManager::class.java)?.hideSoftInputFromWindow(view.windowToken, 0)
        }
    }
}

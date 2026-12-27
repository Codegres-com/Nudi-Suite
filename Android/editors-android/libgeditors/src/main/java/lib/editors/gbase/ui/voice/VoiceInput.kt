package lib.editors.gbase.ui.voice

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.edit
import androidx.core.view.isVisible
import androidx.lifecycle.lifecycleScope
import lib.editors.gbase.R
import lib.editors.gbase.ui.activities.Accessibility
import lib.editors.gbase.ui.keyboard.SoftKeyboard
import lib.editors.gbase.ui.views.DocumentView
import lib.editors.gbase.ui.views.SheetView
import lib.editors.resources.R as Resources

/**
 * Voice typing in an editor, in Kannada or English: spoken words appear at the cursor of the document,
 * cell, shape, form field or search, wherever the [keyboard] types. While the microphone is on, a bar
 * above the keyboard says so, changes the language and turns it off.
 */
class VoiceInput(
    private val activity: AppCompatActivity,
    root: ViewGroup,
    private val keyboard: SoftKeyboard,
    /** The characters around the cursor of the document; null if the editor can't tell. */
    private val textAround: suspend () -> Pair<Char?, Char?>?
) {
    private val preferences = activity.getSharedPreferences("nudi_voice", Context.MODE_PRIVATE)
    private var language = preferences.getString(KEY_LANGUAGE, null) ?: VoiceTyping.KANNADA

    /** Told when [isListening] changes. */
    var onChanged: () -> Unit = {}

    val isListening get() = voice.isListening

    private val writer = VoiceWriter(activity.lifecycleScope, ::place, ::around, keyboard::onSpoken)

    private val voice = VoiceTyping(activity, object : VoiceTyping.Listener {
        override fun onPhrase(text: String) = writer.show(text)
        override fun onPhraseEnd(text: String) = writer.finish(text)
        override fun onStopped(problem: VoiceTyping.Problem?) {
            update()
            // Now and then the system refuses although the permission is there: don't ask for it again
            val refused = problem == VoiceTyping.Problem.PERMISSION &&
                activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
            (if (refused) VoiceTyping.Problem.UNAVAILABLE else problem)?.let(::explain)
        }
    })

    private val languages = mapOf(VoiceTyping.KANNADA to "ಕನ್ನಡ", VoiceTyping.ENGLISH to "English").map { (code, name) ->
        code to button(name) { speak(code) }.also(Accessibility::toggle)
    }

    /** Shown while the microphone is on. */
    val bar = LinearLayout(activity).apply {
        gravity = Gravity.CENTER_VERTICAL
        setBackgroundColor(context.getColor(Resources.color.editors_bar))
        setPaddingRelative(dp(16), 0, dp(8), 0)
        // Speaking doesn't keep the screen on by itself
        keepScreenOn = true
        isClickable = true
        isVisible = false
        addView(
            TextView(context).apply {
                setText(Resources.string.editors_voice_listening)
                textSize = 14f
                setSingleLine()
                setTextColor(context.getColor(Resources.color.editors_icon))
                setCompoundDrawablesRelativeWithIntrinsicBounds(Resources.drawable.ic_editor_mic, 0, 0, 0)
                compoundDrawablePadding = dp(8)
                Accessibility.live(this)
            },
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )
        languages.forEach { (_, view) -> addView(view) }
        addView(button(context.getString(Resources.string.editors_voice_stop)) { stop() })
    }

    init {
        // Between the toolbar and the keyboard
        root.addView(bar, root.childCount - 1, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        keyboard.voice = this
    }

    /** Turns the microphone on, once the app may use it. */
    fun start() {
        if (keyboard.voicePlace == null) {
            toast(Resources.string.editors_voice_place)
            return
        }
        keyboard.hidePhoneKeyboard()
        speak(language)
    }

    /** Turns the microphone off; the last words may still follow. */
    fun stop() = voice.stop()

    /** Turns the microphone off at once: the user turned to something else. */
    fun cancel() {
        writer.keepShown()
        voice.cancel()
        update()
    }

    fun destroy() = voice.destroy()

    /** The spoken words before the cursor that may still change. */
    val composing get() = writer.shown

    /** Before the user types or moves the cursor. */
    fun keepShown() = writer.keepShown()

    /** A touch that may move the cursor began or ended. */
    fun onTouch(touching: Boolean) = writer.hold(touching)

    fun explain(problem: VoiceTyping.Problem) = toast(
        when (problem) {
            VoiceTyping.Problem.PERMISSION -> Resources.string.editors_voice_problem_permission
            VoiceTyping.Problem.MICROPHONE -> Resources.string.editors_voice_problem_microphone
            VoiceTyping.Problem.NETWORK -> Resources.string.editors_voice_problem_network
            VoiceTyping.Problem.LANGUAGE -> Resources.string.editors_voice_problem_language
            VoiceTyping.Problem.NO_SERVICE -> Resources.string.editors_voice_problem_no_service
            VoiceTyping.Problem.UNAVAILABLE -> Resources.string.editors_voice_problem_unavailable
        }
    )

    private fun speak(language: String) {
        this.language = language
        preferences.edit { putString(KEY_LANGUAGE, language) }
        voice.start(language)
        update()
    }

    private fun update() {
        bar.isVisible = voice.isListening
        languages.forEach { (code, view) -> view.isSelected = code == language }
        onChanged()
    }

    private fun place(): View? {
        val view = keyboard.voicePlace
        if (view !is SheetView) return view
        // Speaking on a selected cell replaces its content, like typing does
        view.startTyping()
        return keyboard.voicePlace
    }

    private suspend fun around(view: View): Pair<Char?, Char?> {
        if (view is EditText) {
            val start = minOf(view.selectionStart, view.selectionEnd).coerceAtLeast(0)
            val end = maxOf(view.selectionStart, view.selectionEnd).coerceAtLeast(0)
            return view.text.getOrNull(start - 1) to view.text.getOrNull(end)
        }
        return (if (view is DocumentView) textAround() else null) ?: (keyboard.lastTyped to null)
    }

    private fun button(text: String, onClick: () -> Unit) = TextView(activity).apply {
        this.text = text
        gravity = Gravity.CENTER
        minWidth = dp(48)
        minHeight = dp(48)
        textSize = 14f
        setPaddingRelative(dp(12), 0, dp(12), 0)
        setTextColor(context.getColor(Resources.color.editors_selection_handle))
        setBackgroundResource(R.drawable.editor_tool_background)
        setOnClickListener { onClick() }
    }

    private fun toast(text: Int) = Toast.makeText(activity, text, Toast.LENGTH_LONG).show()

    private fun dp(value: Int) = (value * activity.resources.displayMetrics.density).toInt()

    private companion object {
        const val KEY_LANGUAGE = "language"
    }
}

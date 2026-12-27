package lib.editors.gbase.ui.keyboard

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.ViewConfiguration
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import lib.editors.resources.R as Resources

/** The keys of the on-screen Kannada (Nudi) keyboard; [Listener] gets what is typed. */
@SuppressLint("ViewConstructor")
class KannadaKeyboard(context: Context, private val listener: Listener) : LinearLayout(context) {

    interface Listener {
        /** The text before the cursor, as far as it's known. */
        fun textBefore(): String
        fun onType(edit: NudiLayout.Edit)
        fun onBackspace()
        fun onEnter()
        /** The phone's own keyboard instead (other languages, numbers of forms, voice). */
        fun onPhoneKeyboard()
        fun onHide()
    }

    private var symbols = false
    // For one letter
    private var shifted = false
    private val density = resources.displayMetrics.density
    // The letter keys shown (without Shift), to label them again after typing (vowels turn into signs)
    private val letterKeys = mutableMapOf<TextView, Char>()
    private var shiftKey: TextView? = null

    init {
        orientation = VERTICAL
        setBackgroundColor(color(Resources.color.editors_sheet_header))
        val padding = (3 * density).toInt()
        setPadding(padding, padding, padding, padding)
        // Touches between the keys don't reach the document
        isClickable = true
        isFocusable = false
        build()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        build()
    }

    /** Labels the keys for Shift and the text now before the cursor. */
    fun refresh() {
        if (letterKeys.isEmpty()) return
        val before = listener.textBefore()
        letterKeys.forEach { (view, key) ->
            val label = NudiLayout.label(before, shift(key))
            // Setting a text lays the keys out again: only the ones that change
            if (view.text.toString() != label) view.text = label
        }
        shiftKey?.setTextColor(color(if (shifted) Resources.color.editors_accent else Resources.color.editors_icon))
        shiftKey?.isSelected = shifted
    }

    private fun shift(key: Char) = if (shifted) key.uppercaseChar() else key

    private fun color(id: Int) = ContextCompat.getColor(context, id)

    private fun build() {
        removeAllViews()
        letterKeys.clear()
        shiftKey = null
        if (symbols) symbolRows() else letterRows("qwertyuiop", "asdfghjkl", "zxcvbnm")
        val bottom = row()
        bottom.key(if (symbols) "ಕಖಗ" else "೧೨3", 1.5f, special = true) {
            symbols = !symbols
            shifted = false
            build()
        }
        bottom.key("ABC", 1.3f, special = true, description = Resources.string.editors_keyboard_phone) { listener.onPhoneKeyboard() }
        bottom.textKey(",")
        bottom.key("ನುಡಿ", 3.6f, description = Resources.string.editors_keyboard_space) { type(" ") }
        bottom.textKey(".")
        bottom.key("⌄", 1f, special = true, description = Resources.string.editors_keyboard_hide) { listener.onHide() }
        bottom.key("↵", 1.4f, special = true, description = Resources.string.editors_keyboard_enter) { listener.onEnter() }
        refresh()
    }

    private fun letterRows(vararg rows: String) {
        rows.forEachIndexed { index, keys ->
            val row = row()
            if (index == rows.lastIndex) {
                shiftKey = row.key("⇧", 1.4f, special = true, description = Resources.string.editors_keyboard_shift) {
                    shifted = !shifted
                    refresh()
                }
            }
            keys.forEach { key ->
                // What the touch typed, for holding the key
                var typed: Char? = null
                val view = row.key("", 1f, onHold = {
                    // The sign instead of the letter
                    typed?.let(NudiLayout::sign)?.let { sign ->
                        if (!listener.textBefore().endsWith(sign)) listener.onType(NudiLayout.Edit(1, sign))
                        refresh()
                    }
                    false
                }) {
                    typed = shift(key)
                    NudiLayout.type(listener.textBefore(), shift(key))?.let(listener::onType)
                    shifted = false
                    refresh()
                }
                letterKeys[view] = key
            }
            if (index == rows.lastIndex) row.backspace()
        }
    }

    private fun symbolRows() {
        // Digits calculate in spreadsheets; Kannada digits are text
        row().apply { "1234567890".forEach { textKey(it.toString()) } }
        row().apply { "೧೨೩೪೫೬೭೮೯೦".forEach { textKey(it.toString()) } }
        row().apply { "@#₹%&-+()/=".forEach { textKey(it.toString()) } }
        row().apply {
            "*\"':;!?_।॥".forEach { textKey(it.toString()) }
            backspace()
        }
    }

    private fun type(text: String) {
        listener.onType(NudiLayout.Edit(0, text))
        refresh()
    }

    private fun row() = LinearLayout(context).also {
        it.orientation = HORIZONTAL
        it.isBaselineAligned = false
        addView(it, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
    }

    private fun LinearLayout.textKey(text: String) = key(text, 1f) { type(text) }

    /**
     * A key types when it's touched, not when it's released, so that fast typing with two thumbs
     * loses nothing. [onHold] runs while it's held, again and again as long as it returns true.
     */
    @SuppressLint("ClickableViewAccessibility")
    private fun LinearLayout.key(
        label: String, weight: Float, special: Boolean = false, description: Int = 0,
        onHold: (() -> Boolean)? = null, onPress: () -> Unit
    ): TextView {
        val landscape = resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
        val view = TextView(context).apply {
            text = label
            gravity = Gravity.CENTER
            maxLines = 1
            includeFontPadding = false
            setTextSize(TypedValue.COMPLEX_UNIT_DIP, if (special && label.length > 1) 15f else 21f)
            setTextColor(color(Resources.color.editors_icon))
            val shape = GradientDrawable().apply {
                cornerRadius = 6 * density
                setColor(color(if (special) Resources.color.editors_sheet_header_line else Resources.color.editors_bar))
            }
            background = RippleDrawable(ColorStateList.valueOf(color(Resources.color.editors_tool_selected)), shape, null)
            // The document or the cell keeps the focus
            isFocusable = false
            if (description != 0) contentDescription = context.getString(description)
            // Screen readers click
            setOnClickListener { onPress() }
        }
        val hold = object : Runnable {
            override fun run() {
                if (view.isAttachedToWindow && onHold?.invoke() == true) view.postDelayed(this, REPEAT_MS)
            }
        }
        view.setOnTouchListener { _, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    view.isPressed = true
                    view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                    onPress()
                    if (onHold != null) view.postDelayed(hold, ViewConfiguration.getLongPressTimeout().toLong())
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    view.isPressed = false
                    view.removeCallbacks(hold)
                }
            }
            true
        }
        val margin = (2 * density).toInt()
        val height = ((if (landscape) 36 else 46) * density).toInt()
        addView(view, LayoutParams(0, height, weight).apply { setMargins(margin, margin, margin, margin) })
        return view
    }

    /** Deletes again and again while it's held. */
    private fun LinearLayout.backspace() {
        fun delete() {
            listener.onBackspace()
            refresh()
        }
        key("⌫", 1.4f, special = true, description = Resources.string.editors_keyboard_backspace, onHold = {
            delete()
            true
        }) { delete() }
    }

    private companion object {
        const val REPEAT_MS = 60L
    }
}

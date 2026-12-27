package lib.editors.gbase.ui.voice

import android.text.Editable
import android.view.View
import android.view.ViewConfiguration
import android.view.inputmethod.BaseInputConnection
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputConnection
import android.widget.EditText
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/**
 * Writes spoken words where the cursor is, as composing text (like a keyboard's suggestions) until the
 * phrase is complete. Use on the main thread only.
 */
internal class VoiceWriter(
    private val scope: CoroutineScope,
    /** The view that takes the next phrase, ready for typing; null if there is none. */
    private val place: () -> View?,
    /** The characters before and after the cursor of the view, as far as they are known. */
    private val around: suspend (View) -> Pair<Char?, Char?>,
    /** Told what was written once it no longer changes. */
    private val onWritten: (String) -> Unit
) {
    private class Heard(val text: String, val complete: Boolean)

    // In order: asking for the text around the cursor takes a moment
    private val heard = Channel<Heard>(Channel.UNLIMITED)
    private val phrase = LivePhrase()

    // Where the phrase is being composed
    private var field: View? = null

    /** The words that may still change. */
    var shown = ""
        private set
    private var before: Char? = null
    private var after: Char? = null

    // While a touch may be moving the cursor
    private val held = MutableStateFlow(false)
    private var release: Job? = null

    init {
        scope.launch { for (part in heard) write(part) }
    }

    fun show(text: String) {
        heard.trySend(Heard(text, complete = false))
    }

    fun finish(text: String) {
        heard.trySend(Heard(text, complete = true))
    }

    /** Before anything else types or the cursor moves: the words shown stay, only later ones follow. */
    fun keepShown() {
        val view = field ?: return
        field = null
        phrase.keepShown()
        input(view)?.finishComposingText()
        onWritten(shown)
        shown = ""
    }

    /**
     * A touch began ([touching]) or ended: it may move the cursor, which documents do only once it can't
     * become a double tap. Words heard until then wait, or they would still appear at the old place.
     */
    fun hold(touching: Boolean) {
        release?.cancel()
        if (touching) {
            keepShown()
            held.value = true
        } else {
            release = scope.launch {
                delay(ViewConfiguration.getDoubleTapTimeout() + SETTLE_MS)
                held.value = false
            }
        }
    }

    private suspend fun write(part: Heard) {
        // The field got another text meanwhile (the next cell's)
        (field as? EditText)?.let { if (!isComposing(it.text)) keepShown() }

        val words = phrase.hear(part.text)
        while (words.isNotEmpty() && field == null) {
            held.first { !it }
            val view = place() ?: break
            val (previous, next) = around(view)
            if (held.value) continue // touched meanwhile
            before = previous
            after = next
            field = view
        }
        field?.let { view ->
            val written = LivePhrase.spaced(words, before, after, part.complete)
            if (part.complete) {
                field = null
                shown = ""
                input(view)?.commitText(written, 1)
                onWritten(written)
            } else if (written != shown) {
                shown = written
                input(view)?.setComposingText(written, 1)
            }
        }
        if (part.complete) phrase.clear()
    }

    private fun input(view: View): InputConnection? = view.onCreateInputConnection(EditorInfo())

    private fun isComposing(text: Editable) = BaseInputConnection.getComposingSpanStart(text) >= 0

    private companion object {
        const val SETTLE_MS = 100L
    }
}

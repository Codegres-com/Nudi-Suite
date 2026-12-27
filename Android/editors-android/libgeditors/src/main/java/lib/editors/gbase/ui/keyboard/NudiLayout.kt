package lib.editors.gbase.ui.keyboard

/**
 * The KGP (Nudi, K. P. Rao) Kannada layout: which text a key gives after the text before the cursor.
 * A vowel key gives the vowel sign after a consonant and the letter elsewhere; "f" is the virama,
 * which joins consonants (k f x: ಕ್ಷ); "X" changes the letter before it (nukta and old letters).
 *
 * The rules follow the published "kn-kgp" input method of jquery.ime (Aravinda VK, MIT licence).
 */
object NudiLayout {

    /** What a key does: removes [delete] characters before the cursor, then types [insert]. */
    data class Edit(val delete: Int, val insert: String)

    const val VIRAMA = '\u0CCD'
    private const val NUKTA = '\u0CBC'
    private const val ZWNJ = '\u200C'
    private const val ZWJ = '\u200D'

    private val letters = mapOf(
        'k' to "ಕ", 'K' to "ಖ", 'g' to "ಗ", 'G' to "ಘ", 'Z' to "ಙ",
        'c' to "ಚ", 'C' to "ಛ", 'j' to "ಜ", 'J' to "ಝ", 'z' to "ಞ",
        'q' to "ಟ", 'Q' to "ಠ", 'w' to "ಡ", 'W' to "ಢ", 'N' to "ಣ",
        't' to "ತ", 'T' to "ಥ", 'd' to "ದ", 'D' to "ಧ", 'n' to "ನ",
        'p' to "ಪ", 'P' to "ಫ", 'b' to "ಬ", 'B' to "ಭ", 'm' to "ಮ",
        'y' to "ಯ", 'r' to "ರ", 'l' to "ಲ", 'v' to "ವ", 'S' to "ಶ",
        'x' to "ಷ", 's' to "ಸ", 'h' to "ಹ", 'L' to "ಳ",
        'a' to "ಅ", 'M' to "ಂ", 'H' to "ಃ"
    )

    // Key to the vowel's letter and its sign
    private val vowels = mapOf(
        'A' to ("ಆ" to "ಾ"), 'i' to ("ಇ" to "ಿ"), 'I' to ("ಈ" to "ೀ"), 'u' to ("ಉ" to "ು"),
        'U' to ("ಊ" to "ೂ"), 'R' to ("ಋ" to "ೃ"), 'e' to ("ಎ" to "ೆ"), 'E' to ("ಏ" to "ೇ"),
        'Y' to ("ಐ" to "ೈ"), 'o' to ("ಒ" to "ೊ"), 'O' to ("ಓ" to "ೋ"), 'V' to ("ಔ" to "ೌ")
    )

    // What "X" makes of the letter before it; the nukta is added to the letter, not replacing it
    private val changed = mapOf('ರ' to 'ಱ', 'ಳ' to 'ೞ', 'ಸ' to 'ಽ', 'ಋ' to 'ೠ', 'ೃ' to 'ೄ')
    private const val WITH_NUKTA = "ಖಜಫ"

    private fun isConsonant(char: Char) = char in 'ಕ'..'ಹ' || char == 'ೞ'

    /** Whether the text ends in a consonant (with its nukta), which takes a vowel sign or a virama. */
    private fun endsInConsonant(text: String): Boolean {
        val end = if (text.endsWith(NUKTA)) text.length - 2 else text.length - 1
        return end >= 0 && isConsonant(text[end])
    }

    /** What [key] does after the text [before] the cursor; null if the layout doesn't have the key. */
    fun type(before: String, key: Char): Edit? {
        letters[key]?.let { return Edit(0, it) }
        vowels[key]?.let { (letter, sign) -> return Edit(0, if (endsInConsonant(before)) sign else letter) }
        return when (key) {
            'f' -> when {
                endsInConsonant(before) -> Edit(0, VIRAMA.toString())
                // A second time: the virama stays visible, the next consonant doesn't join
                before.endsWith(VIRAMA) && endsInConsonant(before.dropLast(1)) -> Edit(0, ZWNJ.toString())
                else -> Edit(0, "")
            }
            // ರ keeps its full shape before the next consonant, instead of the arkavattu
            'F' -> Edit(0, if (before.endsWith('ರ')) "$ZWJ$VIRAMA" else "")
            'X' -> {
                val last = before.lastOrNull()
                when {
                    last == null -> Edit(0, "")
                    last in WITH_NUKTA -> Edit(0, NUKTA.toString())
                    last in changed -> Edit(1, changed.getValue(last).toString())
                    else -> Edit(0, "")
                }
            }
            else -> null
        }
    }

    /** What the key shows: the sign instead of the letter where it would type the sign. */
    fun label(before: String, key: Char): String = when (key) {
        'f' -> "◌$VIRAMA"
        'F' -> "ರ$ZWJ$VIRAMA"
        'X' -> "◌$NUKTA"
        'M', 'H' -> "◌${letters.getValue(key)}"
        in vowels -> type(before, key)!!.insert.let { if (endsInConsonant(before)) "◌$it" else it }
        else -> letters[key] ?: key.toString()
    }

    /** The vowel's sign whatever is before the cursor (a long press), or null for other keys. */
    fun sign(key: Char): String? = vowels[key]?.second
}

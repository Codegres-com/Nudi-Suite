package lib.editors.gbase.ui.activities

import lib.toolkit.base.managers.utils.EditorDictionaries
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.Locale

class LanguageChooserTest {
    @Test
    fun kannadaCanBeChosenWithoutADictionary() {
        // LCID 0x044B, what Office writes for kn-IN
        assertEquals(0x044B, LanguageChooser.WITHOUT_DICTIONARY["kn_IN"])
        assertEquals("Kannada (India)", EditorDictionaries.languageName("kn_IN", Locale.ENGLISH))
    }
}

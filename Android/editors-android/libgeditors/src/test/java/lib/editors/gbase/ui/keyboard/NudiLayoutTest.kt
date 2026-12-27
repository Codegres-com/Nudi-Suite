package lib.editors.gbase.ui.keyboard

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NudiLayoutTest {

    private fun type(keys: String): String = keys.fold("") { text, key ->
        if (key == ' ') return@fold "$text "
        val edit = NudiLayout.type(text, key)!!
        text.dropLast(edit.delete) + edit.insert
    }

    @Test
    fun words() {
        assertEquals("ಕನ್ನಡ", type("knfnw"))
        assertEquals("ಕ್ಷೇತ್ರ", type("kfxEtfr"))
        assertEquals("ನುಡಿ ಕಚೇರಿ", type("nuwi kcEri"))
        assertEquals("ಕರ್ನಾಟಕ", type("krfnAqk"))
        assertEquals("ಜ್ಞಾನ", type("jfzAn"))
        assertEquals("ಅಂಕಿ ಇದು", type("aMki idu"))
    }

    @Test
    fun vowelsAreSignsOnlyAfterConsonants() {
        assertEquals("ಇ", type("i"))
        assertEquals("ಕಿ", type("ki"))
        assertEquals("ಕಿಇ", type("kii"))
        assertEquals("ಕ್ಇ", type("kfi"))
    }

    @Test
    fun nuktaAndOldLetters() {
        assertEquals("ಜ\u0CBC", type("jX"))
        assertEquals("ಫ\u0CBCಿ", type("PXi"))
        assertEquals("ಱ", type("rX"))
        assertEquals("ೞಿ", type("LXi"))
        assertEquals("ಕೄ", type("kRX"))
        assertEquals("", type("X"))
    }

    @Test
    fun visibleViramaAndFullRa() {
        assertEquals("ಕ್\u200Cಷ", type("kffx"))
        assertEquals("ಕ್\u200C", type("kfff"))
        assertEquals("ರ\u200D್ಯ", type("rFy"))
        assertEquals("", type("f"))
    }

    @Test
    fun everyLetterKeyTypes() {
        for (key in ('a'..'z') + ('A'..'Z')) NudiLayout.type("", key) ?: error("No key $key")
        assertNull(NudiLayout.type("", '1'))
    }

    @Test
    fun labels() {
        assertEquals("ಇ", NudiLayout.label("", 'i'))
        assertEquals("◌ಿ", NudiLayout.label("ಕ", 'i'))
        assertEquals("ಕ", NudiLayout.label("ಕ", 'k'))
        assertEquals("ಿ", NudiLayout.sign('i'))
    }
}

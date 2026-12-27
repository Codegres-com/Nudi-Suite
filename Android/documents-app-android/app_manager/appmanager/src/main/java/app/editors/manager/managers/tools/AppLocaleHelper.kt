package app.editors.manager.managers.tools

import android.app.LocaleManager
import android.content.Context
import android.content.res.Configuration
import android.content.res.Resources
import android.os.Build
import android.os.LocaleList
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.content.edit
import androidx.core.os.LocaleListCompat
import app.editors.manager.R
import java.util.Locale
import javax.inject.Inject
import javax.inject.Singleton

/**
 * The app's own language: Kannada until the user chooses another. Android keeps it from version 13
 * on; before, it's kept here and applied to the app's contexts (see [localize]).
 */
@Singleton
class AppLocaleHelper @Inject constructor(val context: Context, val preferenceTool: PreferenceTool) {

    // Null before Android 13
    private val localeManager: LocaleManager? by lazy {
        if (hasLocaleManager) context.getSystemService(LocaleManager::class.java) else null
    }

    val locales: List<Locale> by lazy {
        context.resources.getStringArray(R.array.app_locales).map { stringLocale ->
            with(stringLocale.split("_")) {
                if (size > 1) {
                    Locale(this[0], this[1])
                } else {
                    Locale(this[0])
                }
            }
        }
    }

    val appLocale: Locale?
        get() = if (hasLocaleManager) localeManager?.applicationLocales?.get(0) else storedLocale(context)

    val systemLocale: Locale?
        get() = if (hasLocaleManager) localeManager?.systemLocales?.get(0) else Resources.getSystem().configuration.locales.get(0)

    val currentLocale: Locale
        get() = appLocale ?: systemLocale ?: Locale.getDefault()

    fun changeLocale(locale: Locale?, skip: Boolean) {
        if (hasLocaleManager) {
            localeManager?.applicationLocales = locale?.let { LocaleList(locale) } ?: LocaleList.getEmptyLocaleList()
        } else {
            preferences(context).edit { putString(KEY_LOCALE, locale?.toLanguageTag().orEmpty()) }
            Locale.setDefault(currentLocale)
            applyStored()
        }
        setPrefs(skip)
    }

    /** Kannada when the app starts for the first time, whatever the phone's language is. */
    fun applyDefault() {
        val preferences = preferences(context)
        if (!preferences.getBoolean(KEY_DEFAULT_APPLIED, false)) {
            // A language chosen in Android's settings stays
            if (!hasLocaleManager || appLocale == null) changeLocale(DEFAULT_LOCALE, true)
            preferences.edit { putBoolean(KEY_DEFAULT_APPLIED, true) }
        } else if (!hasLocaleManager) {
            applyStored()
        }
    }

    // For the activities
    private fun applyStored() {
        AppCompatDelegate.setApplicationLocales(
            storedLocale(context)?.let { LocaleListCompat.create(it) } ?: LocaleListCompat.getEmptyLocaleList()
        )
    }

    fun setPrefs(skip: Boolean) {
        preferenceTool.systemLocale = systemLocale?.language
        preferenceTool.skipLocaleConfirmation = skip
    }

    fun checkAppLocale(withPrefs: Boolean = false): Boolean {
        return locales.any { locale -> locale.language == systemLocale?.language }
                && appLocale != null
                && appLocale?.language != systemLocale?.language
                && if (withPrefs) systemLocale?.language != preferenceTool.systemLocale
                && !preferenceTool.skipLocaleConfirmation else true
    }

    companion object {
        val DEFAULT_LOCALE = Locale("kn")

        private const val KEY_LOCALE = "locale"
        private const val KEY_DEFAULT_APPLIED = "default_applied"

        private val hasLocaleManager = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU

        private fun preferences(context: Context) = context.getSharedPreferences("app_language", Context.MODE_PRIVATE)

        // Before Android 13: Kannada unless chosen; null for the phone's language
        private fun storedLocale(context: Context): Locale? =
            when (val tag = preferences(context).getString(KEY_LOCALE, null)) {
                null -> DEFAULT_LOCALE
                "" -> null
                else -> Locale.forLanguageTag(tag)
            }

        /** The application's context in the app's language, which Android itself does from version 13 on. */
        fun localize(base: Context): Context {
            if (hasLocaleManager) return base
            val locale = storedLocale(base) ?: return base
            Locale.setDefault(locale)
            return base.createConfigurationContext(Configuration(base.resources.configuration).apply { setLocale(locale) })
        }
    }

}
# Nudi Kacheri for Android

Edits documents, spreadsheets, presentations, PDFs and PDF forms in Kannada on Android.

It is based on [Euro-Office's Android editors](https://github.com/Euro-Office/AndroidEditors), a
fork of ONLYOFFICE like Nudi Kacheri Suite itself, so it uses the same document engine (`core` and
`sdkjs`) as the desktop suite. The components are git submodules at the commits Euro-Office pins;
see [README.md](README.md) and [AGENTS.md](AGENTS.md) for the architecture.

## What was changed for Kannada

| Change | Where |
|---|---|
| Kannada texts of the editors and the file manager | `editors-android/libresources`, `documents-app-android/app_manager/appmanager`, `documents-app-android/toolkit/libtoolkit`: `res/values-kn/` |
| On-screen Kannada (Nudi) keyboard | `editors-android/libgeditors`: `ui/keyboard/` |
| Voice typing in Kannada and English | `editors-android/libgeditors`: `ui/voice/`; `VoiceTyping.kt` and `LivePhrase.kt` are from KannadaNudiAndroid |
| Typed letters no longer lost when working offline (also in English) | `editors-engine/src/engine.js`, `pdf.js`: `markOfflineLocks`, `answerLocks` |
| No red "locked" frame around the text being edited offline | `editors-engine/src/engine.js`: `isOthersLock` |
| Slide placeholders in the app's language | `editors-engine/src/engine.js`: `translatePlaceholders`; `EditorTranslations.kt` |
| Rows in a new Kannada spreadsheet high enough for conjuncts | `empty-kn.xlsx` |
| New files are in the list at once; a form doesn't open a picker by itself | `DocsBasePresenter.kt`, `DocsOnDevicePresenter.kt`; `FormsUi.kt` |
| Kannada as the language on the first start | `AppLocaleHelper.kt`, `App.kt` in `appmanager` |
| Kannada in the app's language setting | `locales_config.xml`, `app_locales` in `appmanager` |
| Lohit Kannada font in the app, as in the desktop suite | `editors-android/libeditors/build.gradle.kts` |
| Blank Kannada document, spreadsheet and presentation for "create new" | `appmanager/src/main/assets/templates/empty-kn.*`, `FileUtils.getTemplates` |
| Kannada as text and document language (no spell checking) | `LanguageChooser.kt`, `BaseEditorActivity.kt` in `editors-android/libgeditors` |
| App name "Nudi Kacheri" / "ನುಡಿ ಕಚೇರಿ", application ID `org.kagapa.nudikacheri` | `appmanager/build.gradle.kts`, `shortcut.xml`, `auth_strings.xml`, `translatable.xml` |
| Nudi logo as app icon, on the start screen and in "About" | `ic_launcher_*` in `appmanager`, `image_nudi_logo` in `libtoolkit` |
| Cloud screen, "Upload" and the first-start pages about them hidden | `bottom_navigation.xml` (`menu_item_cloud`), `MainActivity.kt`, `ExplorerContextViewModel.kt`, `OnBoardingActivity.kt` |
| Building without Docker | `build/scripts/prepare-local.mjs` |

The app starts in Kannada whatever the phone's language is. Another language can be chosen in the
app's settings, on every Android version.

## Typing Kannada

The editors have their own on-screen Kannada keyboard with the KGP (Nudi) layout, so no keyboard has
to be installed. It opens where the cursor is in documents, cells, slides, PDF text boxes and form fields.

- Vowel keys give the vowel sign after a consonant and the letter elsewhere. Hold one to get the sign
  in any case, for example after moving the cursor behind an existing consonant.
- `◌್` (the `f` key) joins consonants: ಕ, ◌್, ಷ gives ಕ್ಷ. Twice keeps the virama visible.
- `ABC` changes to the phone's keyboard, and the `ಕ` button in the toolbar changes back. The choice is
  remembered.

Dialogs (comments, file names, links) and number fields use the phone's keyboard, as does everything
outside the editors.

Euro-Office's translations come from Weblate and its files say not to edit them by hand. The Kannada
ones do not exist there, so they are maintained here.

## Voice typing

The microphone in the editors' toolbar turns voice typing on and off. The words appear at the cursor
while they are spoken; a bar above the keyboard shows that the microphone is on and changes between
ಕನ್ನಡ and English. The Kannada keys can be used at the same time. The microphone is turned off by
opening a menu, a dialog, the phone's keyboard or another app.

The phone's speech recogniser does the listening, on most phones the Google app's. It may send the
recording to its maker's servers and may need an internet connection. The app itself keeps no recording.

## Not in Kannada

- Texts of hosted-cloud features (DocSpace rooms, portals), which the app hides, and SmartArt layout
  names. They appear in English.
- Spell checking: there is no Kannada dictionary in `dictionaries`.

## Building without Docker

Needs JDK 17, Node.js 20+, git, and an Android SDK with platform 36, CMake 3.22.1 and
NDK 30.0.16248370.

1. `git submodule update --init`, then the same in `editors-engine` (for Hunspell)
2. `node build/scripts/prepare-local.mjs`: downloads Euro-Office's prebuilt engine libraries
   (checked by SHA-256) and builds `sdkjs`
3. In `documents-app-android/app_manager`, set `sdk.dir` in `local.properties`, then run
   `gradlew -PwithNativeCore=true :appmanager:assembleDebug` (without the property the app is built
   without the engine and cannot open documents)

With 8 GB of memory, add
`--no-parallel -Dorg.gradle.workers.max=2 "-Dorg.gradle.jvmargs=-Xmx2200m -XX:MaxMetaspaceSize=768m -Dfile.encoding=UTF-8" -Pkotlin.compiler.execution.strategy=in-process`.

## Licence

AGPL-3.0, like the desktop suite. Icons and pictures have their own licences, see each submodule's
`REUSE.toml`. The Nudi logo is from https://kacheri.nudiweb.com/nudi_logo.png; its licence is not recorded
in `REUSE.toml` yet. Anyone who gets the app must be able to get its complete source, including these changes.

## Which APK to install

`nudi-kacheri-*-arm64-v8a-debug.apk` for phones, `x86_64` for emulators. The engine exists only for
these two 64-bit ABIs: the `armeabi-v7a` and `x86` APKs that Gradle also makes contain no editors, so
do not distribute them (nor the universal one, which 32-bit phones would accept).

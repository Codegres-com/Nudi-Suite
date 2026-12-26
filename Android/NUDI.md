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
| Kannada in the app's language setting | `locales_config.xml`, `app_locales` in `appmanager` |
| Lohit Kannada font in the app, as in the desktop suite | `editors-android/libeditors/build.gradle.kts` |
| Blank Kannada document, spreadsheet and presentation for "create new" | `appmanager/src/main/assets/templates/empty-kn.*`, `FileUtils.getTemplates` |
| Kannada as text and document language (no spell checking) | `LanguageChooser.kt`, `BaseEditorActivity.kt` in `editors-android/libgeditors` |
| App name "Nudi Kacheri" / "ನುಡಿ ಕಚೇರಿ", application ID `org.kagapa.nudikacheri` | `appmanager/build.gradle.kts`, `shortcut.xml`, `auth_strings.xml`, `translatable.xml` |
| Building without Docker | `build/scripts/prepare-local.mjs` |

The app follows the device's language. To use it in Kannada on a device set to another language,
choose Kannada in the app's language setting (Android 13 and later).

Typing uses the device's keyboard, e.g. Gboard's Kannada layouts. This app has no keyboard of its own.

Euro-Office's translations come from Weblate and its files say not to edit them by hand. The Kannada
ones do not exist there, so they are maintained here.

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
   `gradlew -PwithNativeCore=true :appmanager:assembleDebug`

With 8 GB of memory, add
`--no-parallel -Dorg.gradle.workers.max=2 "-Dorg.gradle.jvmargs=-Xmx2200m -XX:MaxMetaspaceSize=768m -Dfile.encoding=UTF-8" -Pkotlin.compiler.execution.strategy=in-process`.

## Licence

AGPL-3.0, like the desktop suite. Icons and pictures have their own licences, see each submodule's
`REUSE.toml`. Anyone who gets the app must be able to get its complete source, including these changes.

## Which APK to install

`nudi-kacheri-*-arm64-v8a-debug.apk` for phones, `x86_64` for emulators. The engine exists only for
these two 64-bit ABIs: the `armeabi-v7a` and `x86` APKs that Gradle also makes contain no editors, so
do not distribute them (nor the universal one, which 32-bit phones would accept).

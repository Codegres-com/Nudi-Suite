# Third-party code

Everything in `Web/` is under the GNU AGPL v3 (`LICENSE.txt`).

- `src/engine/` and `public/blank/` come from
  [baotlake/office-website](https://github.com/baotlake/office-website) (AGPL-3.0), downloaded
  26 December 2026. Changed here: `versions.ts` and `plugins.ts` are rewritten (one local build, no
  plugins), `server.ts` never loads remote images and names new documents in Kannada,
  `x2t.ts` restarts a crashed worker, and `x2t.worker.ts` uses `/x2t/`. `font-sprites.ts` is new.
  `public/blank/docx-v1.bin` is made by `scripts/blank-word.mjs`, and `scripts/blank-slides.mjs` changed the
  language, fonts and texts of `pptx-v1.bin`. The document lock reply in `server.ts` also covers sheets, slides and PDFs.
- `public/x2t/` is CryptPad's [onlyoffice-x2t-wasm](https://github.com/cryptpad/onlyoffice-x2t-wasm)
  v9.3.2+4 (AGPL-3.0), unmodified; `x2t.wasm` is stored gzipped as `x2t.wasm.bin`.
- `public/editor/` (generated) is built from this repository's `sdkjs`, `web-apps` and `core-fonts`.
  Each font keeps its own licence, see `../core-fonts`.
- `public/Lohit-Kannada.ttf` is from `../core-fonts/lohit-kannada`.
- `fonts/` is copied from KannadaNudiEditor (`KannadaNudiWeb/wwwroot/fonts`). Noto Sans Kannada is under
  the SIL Open Font License. **The licences of the others are not confirmed:** the `Nudi 01 e`, `01 k`,
  `02 e`, `05 e` and `10 e` files carry copyright notices of the Government of Karnataka and Kannada
  Ganaka Parishat, and SmartNudi1 and Nudi Parijatha carry no licence text. Check them before publishing.
- The Nudi key tables in `src/typing/engine.ts` follow KannadaNudiEditor's `KannadaKeyboardEngine.cs`.
- `public/nudi_logo.png` is from https://nudiweb.com/nudi_logo.png. It replaces the ONLYOFFICE logo, whose use the
  licence does not grant. In return the licence (`public/LICENSE.txt`, additional terms 1 to 3) requires a visible
  notice of the origin, the modification and the licence: keep `public/about.html` and the links to it.

/**
 * Gives public/blank/pptx-v1.bin, the presentation "New presentation" starts from, a Kannada (India)
 * language and English texts and layout names. It came from the project in NOTICE.md in Chinese.
 * Running it again changes nothing.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openConverter, unzip, web, zip } from "./x2t.mjs";

/** Longer texts first: some hold others. */
const TEXTS = Object.entries({
  "单击此处编辑母版标题样式": "Click to edit the title",
  "单击以编辑母版副标题样式": "Click to edit the subtitle",
  "编辑母版文本样式": "Click to edit the text",
  "第二级": "Second level", "第三级": "Third level", "第四级": "Fourth level", "第五级": "Fifth level",
  "灯片编号占位符": "Slide Number", "竖排文字占位符": "Vertical Text", "日期占位符": "Date", "页脚占位符": "Footer",
  "文本占位符": "Text", "内容占位符": "Content", "图片占位符": "Picture", "标题占位符": "Title",
  "竖排标题与文本": "Vertical Title and Text", "标题和竖排文字": "Title and Vertical Text",
  "标题幻灯片": "Title Slide", "标题和内容": "Title and Content", "内容与标题": "Content with Caption",
  "图片与标题": "Picture with Caption", "两栏内容": "Two Content", "节标题": "Section Header", "仅标题": "Title Only",
  "竖排标题": "Vertical Title", "副标题": "Subtitle", "标题": "Title", "比较": "Comparison", "空白": "Blank",
  "等线 Light": "Calibri", "等线": "Calibri", "主题\u200b\u200b": "Theme", "宽屏": "Widescreen", "zh-CN": "kn-IN",
}).sort(([a], [b]) => b.length - a.length);

const path = join(web, "public/blank/pptx-v1.bin");
const before = readFileSync(path);
const converter = await openConverter();
try {
  const files = unzip(converter.convert("old.bin", before, "old.pptx"));
  let changed = false;
  for (const [name, data] of Object.entries(files)) {
    if (!name.endsWith(".xml")) continue;
    const old = data.toString("utf8");
    const text = TEXTS.reduce((all, [from, to]) => all.replaceAll(from, to), old);
    // A theme names fonts for each script: those stay
    const left = text.replace(/<a:font script="[^>]*>/g, "").match(/[\u4e00-\u9fff]+/g);
    if (left) throw new Error(`${name} still has ${left.join(", ")}`);
    if (text !== old) [files[name], changed] = [text, true];
  }
  if (changed) writeFileSync(path, converter.convert("new.pptx", zip(files), "new.bin"));
  console.log(changed ? `pptx-v1.bin: ${before.length} -> ${readFileSync(path).length} bytes` : "pptx-v1.bin: nothing to change");
} finally {
  converter.close();
}
process.exit(0);

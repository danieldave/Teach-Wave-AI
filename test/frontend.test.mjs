// Frontend modules that don't need a DOM: rendering, exports, audits, zip.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { toBlocks, blocksToHtml, blocksToText, blocksToDocx, setPath, auditExam, esc } from "../assets/js/render.js";
import { buildDocx } from "../assets/js/docx.js";
import { zip, crc32 } from "../assets/js/zip.js";

const sample = (t) => JSON.parse(fs.readFileSync(new URL(`../assets/samples/${t}.json`, import.meta.url)));
const TOOLS = ["lesson_note", "scheme", "exam", "differentiate", "parent"];

test("AI text is HTML-escaped (no XSS through model output)", () => {
  const doc = sample("lesson_note");
  doc.title = '<img src=x onerror="alert(1)">';
  doc.objectives = ["<script>alert(2)</script>"];
  const html = blocksToHtml(toBlocks("lesson_note", doc, {}));
  assert.doesNotMatch(html, /<img|<script/);
  assert.match(html, /&lt;img/);
});

test("every tool renders to HTML, text and docx blocks", () => {
  for (const t of TOOLS) {
    const b = toBlocks(t, sample(t), { footer: "AI-assisted draft" });
    assert.ok(blocksToHtml(b).length > 200, t);
    assert.match(blocksToText(b), /AI-assisted draft/, t);
    assert.ok(blocksToDocx(b).length > 3, t);
  }
});

test("lesson note labels follow the chosen format", () => {
  const d = sample("lesson_note");
  assert.match(blocksToText(toBlocks("lesson_note", d, { format: "nigerian" })), /SET INDUCTION/);
  assert.match(blocksToText(toBlocks("lesson_note", d, { format: "british" })), /PLENARY/);
  assert.match(blocksToText(toBlocks("lesson_note", d, { format: "us" })), /EXIT TICKET/);
});

test("exam version filter and answer key", () => {
  const d = sample("exam");
  const all = toBlocks("exam", d, {}).filter((b) => b.t === "q").length;
  const sup = toBlocks("exam", d, { version: "support" }).filter((b) => b.t === "q");
  assert.ok(sup.length < all && sup.every((q) => q.level === "support"));
  assert.equal(toBlocks("exam", d, {}).some((b) => b.cls === "key-h"), false);
  assert.match(blocksToText(toBlocks("exam", d, { key: true })), /answer key/i);
});

test("WhatsApp text uses bold markers", () => {
  assert.match(blocksToText(toBlocks("lesson_note", sample("lesson_note"), {}), { wa: true }), /\*BEHAVIOURAL OBJECTIVES\*/);
});

test("setPath edits nested paths and keeps numbers numeric", () => {
  const d = sample("exam");
  setPath(d, "objectives.1.options.C", "filtrate!");
  setPath(d, "header.total_marks", "20");
  assert.equal(d.objectives[1].options.C, "filtrate!");
  assert.equal(d.header.total_marks, 20);
});

test("auditExam catches marking schemes that don't add up", () => {
  const d = sample("exam");
  assert.deepEqual(auditExam(d), []);
  d.theory[0].marking_scheme[0].marks = 5;
  d.header.total_marks = 99;
  const issues = auditExam(d);
  assert.equal(issues.length, 2);
  assert.match(issues[0].claim, /add up to 7/);
});

test("crc32 matches the reference value", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("zip output has local headers and an end-of-central-directory record", () => {
  const z = zip([{ name: "a.txt", data: "hello" }, { name: "ü/b.txt", data: "wörld" }]);
  const dv = new DataView(z.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50);
  assert.equal(dv.getUint32(z.length - 22, true), 0x06054b50);
  assert.equal(dv.getUint16(z.length - 22 + 10, true), 2);
});

test("docx contains document.xml with escaped text", async () => {
  const blob = buildDocx([{ t: "title", text: "A & B <C>" }, { t: "table", rows: [["x", "y"], ["1", "2"]] }], "t");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const s = new TextDecoder().decode(bytes);
  assert.match(s, /word\/document\.xml/);
  assert.match(s, /A &amp; B &lt;C&gt;/);
  fs.writeFileSync("/tmp/tw-test.docx", bytes);
});

test("esc handles null and quotes", () => {
  assert.equal(esc(null), "");
  assert.equal(esc(`"'`), "&quot;&#39;");
});

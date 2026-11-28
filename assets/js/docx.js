// Minimal .docx builder from a simple block list. Self-hosted, ~3 KB, no CDN.
// blocks: { t:"title"|"h1"|"h2"|"p"|"li"|"oli"|"meta"|"table"|"pagebreak"|"foot", text?, rows?, bold? }
import { zip } from "./zip.js";

const x = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

function run(text, { bold = false, size, color, italic = false } = {}) {
  const lines = String(text ?? "").split("\n");
  const rpr = `<w:rPr>${bold ? "<w:b/>" : ""}${italic ? "<w:i/>" : ""}${color ? `<w:color w:val="${color}"/>` : ""}${size ? `<w:sz w:val="${size}"/>` : ""}</w:rPr>`;
  return lines.map((l, i) => `<w:r>${rpr}${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${x(l)}</w:t></w:r>`).join("");
}
const para = (inner, { style, indent, spacingAfter, keepNext } = {}) =>
  `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${keepNext ? "<w:keepNext/>" : ""}${spacingAfter != null ? `<w:spacing w:after="${spacingAfter}"/>` : ""}${indent ? `<w:ind w:left="${indent}" w:hanging="280"/>` : ""}</w:pPr>${inner}</w:p>`;

function table(rows, header = true) {
  const cols = Math.max(...rows.map((r) => r.length));
  const w = Math.floor(9000 / cols);
  const border = '<w:top w:val="single" w:sz="4" w:color="BFC3CC"/><w:left w:val="single" w:sz="4" w:color="BFC3CC"/><w:bottom w:val="single" w:sz="4" w:color="BFC3CC"/><w:right w:val="single" w:sz="4" w:color="BFC3CC"/><w:insideH w:val="single" w:sz="4" w:color="BFC3CC"/><w:insideV w:val="single" w:sz="4" w:color="BFC3CC"/>';
  const body = rows.map((r, ri) =>
    `<w:tr>${Array.from({ length: cols }, (_, ci) => {
      const head = header && ri === 0;
      return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF0FA"/>' : ""}</w:tcPr>${para(run(r[ci] ?? "", { bold: head }), { spacingAfter: 60 })}</w:tc>`;
    }).join("")}</w:tr>`).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${Array.from({ length: cols }, () => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${body}</w:tbl>${para("", { spacingAfter: 120 })}`;
}

function blockXml(b) {
  switch (b.t) {
    case "title": return para(run(b.text), { style: "Title" });
    case "h1": return para(run(b.text), { style: "Heading1", keepNext: true });
    case "h2": return para(run(b.text), { style: "Heading2", keepNext: true });
    case "meta": return para(run(b.label + ": ", { bold: true }) + run(b.text), { spacingAfter: 40 });
    case "li": return para(run("•\t" + b.text), { indent: 560, spacingAfter: 60 });
    case "oli": return para(run(b.n + ".\t" + b.text), { indent: 560, spacingAfter: 60 });
    case "table": return table(b.rows, b.header !== false);
    case "pagebreak": return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    case "foot": return para(run(b.text, { italic: true, color: "6A6F7B", size: 18 }));
    default: return para(run(b.text, { bold: b.bold }));
  }
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="22"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="200"/></w:pPr><w:rPr><w:b/><w:color w:val="1F2A7A"/><w:sz w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="1F2A7A"/><w:sz w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style>
</w:styles>`;

export function buildDocx(blocks, title = "TeachWave document") {
  const body = blocks.map(blockXml).join("");
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const files = [
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
    { name: "docProps/core.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(title)}</dc:title><dc:creator>TeachWave AI</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>` },
    { name: "word/_rels/document.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: "word/styles.xml", data: STYLES },
    { name: "word/document.xml", data: doc },
  ];
  return new Blob([zip(files)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}

export { blockXml as _blockXml };

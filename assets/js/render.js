// Documents → blocks → (editable HTML | .docx | plain text | WhatsApp text).
// One block list per document keeps print, Word, copy and share identical.
// All model text is escaped: AI output is treated as untrusted.

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const LABELS = {
  nigerian: { objectives: "Behavioural objectives", objIntro: "By the end of the lesson, students should be able to:", materials: "Instructional materials", refs: "Reference materials", prev: "Previous knowledge", induction: "Set induction", presentation: "Presentation", teacher: "Teacher's activity", student: "Students' activity", content: "Lesson content (board summary)", evaluation: "Evaluation", summary: "Summary / Conclusion", assignment: "Assignment" },
  british: { objectives: "Learning objectives", objIntro: "By the end of the lesson, pupils will be able to:", materials: "Resources", refs: "References", prev: "Prior learning", induction: "Starter", presentation: "Main activities", teacher: "Teacher", student: "Pupils", content: "Key content", evaluation: "Assessment for learning", summary: "Plenary", assignment: "Homework" },
  us: { objectives: "Objectives", objIntro: "Students will be able to:", materials: "Materials", refs: "References", prev: "Prior knowledge", induction: "Hook / Do now", presentation: "Instruction (I do, we do, you do)", teacher: "Teacher", student: "Students", content: "Key content", evaluation: "Check for understanding", summary: "Closure / Exit ticket", assignment: "Homework" },
  ib: { objectives: "Learning goals", objIntro: "Learners will be able to:", materials: "Resources", refs: "References", prev: "Prior knowledge", induction: "Provocation", presentation: "Inquiry sequence", teacher: "Teacher", student: "Learners", content: "Key understandings", evaluation: "Formative assessment", summary: "Reflection", assignment: "Extension / home learning" },
};

const list = (arr, base) => (arr || []).map((text, i) => ({ text, path: `${base}.${i}` }));

export function toBlocks(tool, doc, ctx = {}) {
  const B = [];
  if (ctx.school) B.push({ t: "school", text: ctx.school });
  B.push({ t: "title", text: doc.title, path: "title" });

  if (tool === "lesson_note") {
    const L = LABELS[ctx.format] || LABELS.nigerian;
    const h = doc.header || {};
    B.push({ t: "kv", items: [
      ["Week", "week"], ["Date", "date"], ["Class", "class_level"], ["Subject", "subject"], ["Topic", "topic"], ["Sub-topic", "sub_topic"],
      ["Duration", "duration"], ["Age of learners", "age_range"], ["Period", "period"], ["Term", "term"],
    ].map(([label, k]) => ({ label, text: h[k] || "", path: `header.${k}` })) });
    B.push({ t: "h", text: L.objectives }, { t: "p", text: L.objIntro, muted: true }, { t: "ol", items: list(doc.objectives, "objectives") });
    B.push({ t: "h", text: L.materials }, { t: "ul", items: list(doc.instructional_materials, "instructional_materials") });
    if ((doc.reference_materials || []).length) B.push({ t: "h", text: L.refs }, { t: "ul", items: list(doc.reference_materials, "reference_materials") });
    B.push({ t: "h", text: L.prev }, { t: "p", text: doc.previous_knowledge, path: "previous_knowledge" });
    B.push({ t: "h", text: L.induction }, { t: "p", text: doc.set_induction, path: "set_induction" });
    B.push({ t: "h", text: L.presentation }, { t: "steps", labels: [L.teacher, L.student], rows: (doc.presentation || []).map((s, i) => ({
      title: { text: s.title, path: `presentation.${i}.title` },
      teacher: { text: s.teacher_activity, path: `presentation.${i}.teacher_activity` },
      student: { text: s.student_activity, path: `presentation.${i}.student_activity` },
      key: { text: s.key_point, path: `presentation.${i}.key_point` },
    })) });
    B.push({ t: "h", text: L.content }, { t: "board", text: doc.lesson_content, path: "lesson_content" });
    B.push({ t: "h", text: L.evaluation }, { t: "ol", items: list(doc.evaluation, "evaluation") });
    B.push({ t: "h", text: L.summary }, { t: "p", text: doc.summary, path: "summary" });
    B.push({ t: "h", text: L.assignment }, { t: "ol", items: list(doc.assignment, "assignment") });
    if (doc.differentiation) {
      B.push({ t: "h", text: "Differentiation" }, { t: "pair", items: [
        { label: "Support", text: doc.differentiation.support, path: "differentiation.support" },
        { label: "Stretch", text: doc.differentiation.stretch, path: "differentiation.stretch" },
      ] });
    }
  }

  if (tool === "scheme") {
    const h = doc.header || {};
    B.push({ t: "kv", items: [["Subject", "subject"], ["Class", "class_level"], ["Term", "term"], ["Curriculum", "curriculum"]].map(([label, k]) => ({ label, text: h[k] || "", path: `header.${k}` })) });
    B.push({ t: "weeks", rows: (doc.weeks || []).map((w, i) => ({
      week: w.week,
      topic: { text: w.topic, path: `weeks.${i}.topic` },
      subs: list(w.sub_topics, `weeks.${i}.sub_topics`),
      objectives: list(w.objectives, `weeks.${i}.objectives`),
      activities: { text: w.activities, path: `weeks.${i}.activities` },
      resources: list(w.resources, `weeks.${i}.resources`),
      assessment: { text: w.assessment, path: `weeks.${i}.assessment` },
      index: i,
    })) });
    if (doc.notes) B.push({ t: "h", text: "Notes" }, { t: "p", text: doc.notes, path: "notes" });
  }

  if (tool === "exam") {
    const h = doc.header || {};
    const v = ctx.version || "all";
    const keep = (q) => v === "all" || q.level === v;
    const objs = (doc.objectives || []).map((q, i) => ({ q, i })).filter(({ q }) => keep(q));
    const th = (doc.theory || []).map((q, i) => ({ q, i })).filter(({ q }) => keep(q));
    B.push({ t: "kv", items: [["Subject", "subject"], ["Class", "class_level"], ["Style", "exam_style"], ["Duration", "duration"], ["Name", "student_name"], ["Total marks", "total_marks"]].map(([label, k]) => ({ label, text: k === "student_name" ? "" : String(h[k] ?? ""), path: k === "student_name" ? null : `header.${k}` })) });
    if (v !== "all") B.push({ t: "note", text: `Version: ${v} level questions only (${objs.length + th.length} questions).` });
    B.push({ t: "h", text: "Instructions" }, { t: "ul", items: list(doc.instructions, "instructions") });
    if (objs.length) {
      B.push({ t: "h", text: "Section A: Objectives" });
      objs.forEach(({ q, i }, k) => B.push({ t: "q", n: k + 1, level: q.level, text: q.question, path: `objectives.${i}.question`, options: ["A", "B", "C", "D"].map((L) => ({ L, text: q.options[L], path: `objectives.${i}.options.${L}` })) }));
    }
    if (th.length) {
      B.push({ t: "h", text: "Section B: Theory" });
      th.forEach(({ q, i }, k) => B.push({ t: "q", n: k + 1, level: q.level, text: q.question, path: `theory.${i}.question`, marks: q.marks }));
    }
    if (ctx.key) {
      B.push({ t: "pagebreak" }, { t: "h", text: "Answer key and marking scheme", cls: "key-h" });
      if (objs.length) B.push({ t: "table", head: ["No.", "Answer", "Explanation"], rows: objs.map(({ q, i }, k) => [{ text: String(k + 1) }, { text: q.answer }, { text: q.explanation, path: `objectives.${i}.explanation` }]) });
      th.forEach(({ q, i }, k) => {
        B.push({ t: "h3", text: `Theory ${k + 1} (${q.marks} marks)` });
        B.push({ t: "table", head: ["Marking point", "Marks"], rows: (q.marking_scheme || []).map((m, j) => [{ text: m.point, path: `theory.${i}.marking_scheme.${j}.point` }, { text: String(m.marks) }]) });
      });
    }
  }

  if (tool === "differentiate") {
    B.push({ t: "kv", items: [{ label: "Reading level", text: doc.reading_level, path: "reading_level" }] });
    B.push({ t: "h", text: "Adapted text" }, { t: "reading", text: doc.adapted_text, path: "adapted_text" });
    B.push({ t: "h", text: "Key vocabulary" }, { t: "table", head: ["Word", "Meaning"], rows: (doc.key_vocabulary || []).map((v, i) => [{ text: v.word, path: `key_vocabulary.${i}.word` }, { text: v.meaning, path: `key_vocabulary.${i}.meaning` }]) });
    B.push({ t: "h", text: "Comprehension questions" }, { t: "ol", items: list(doc.comprehension_questions, "comprehension_questions") });
    B.push({ t: "h", text: "Special educational needs support" }, { t: "p", text: doc.sen_support_note, path: "sen_support_note" });
    B.push({ t: "h", text: "Dyslexia-friendly printing" }, { t: "ul", items: list(doc.dyslexia_tips, "dyslexia_tips") });
  }

  if (tool === "parent") {
    B.push({ t: "kv", items: [{ label: "Language", text: doc.language, path: "language" }] });
    B.push({ t: "h", text: "What your child is learning" }, { t: "p", text: doc.plain_explanation, path: "plain_explanation" });
    B.push({ t: "h", text: "How you can help" }, { t: "ul", items: list(doc.how_to_help, "how_to_help") });
    B.push({ t: "h", text: "Questions to ask your child" }, { t: "ul", items: list(doc.questions_to_ask, "questions_to_ask") });
    B.push({ t: "h", text: "WhatsApp message" }, { t: "wa", text: doc.whatsapp_message, path: "whatsapp_message" });
    B.push({ t: "note", text: "English check for the teacher: ", tail: doc.english_gloss, path: "english_gloss", noExportWa: true });
  }

  if (ctx.footer) B.push({ t: "foot", text: ctx.footer });
  return B;
}

// ---------- HTML ----------
const ed = (text, path, tag = "span", cls = "") =>
  path ? `<${tag} class="ed ${cls}" data-path="${esc(path)}" contenteditable="plaintext-only" spellcheck="true">${esc(text)}</${tag}>` : `<${tag} class="${cls}">${esc(text)}</${tag}>`;

export function blocksToHtml(blocks, tool) {
  return blocks.map((b) => {
    switch (b.t) {
      case "school": return `<p class="d-school">${esc(b.text)}</p>`;
      case "title": return ed(b.text, b.path, "h2", "d-title");
      case "kv": return `<dl class="d-kv">${b.items.map((it) => `<div><dt>${esc(it.label)}</dt><dd>${ed(it.text, it.path)}</dd></div>`).join("")}</dl>`;
      case "h": return `<h3 class="d-h ${b.cls || ""}">${esc(b.text)}</h3>`;
      case "h3": return `<h4 class="d-h4">${esc(b.text)}</h4>`;
      case "p": return b.path ? ed(b.text, b.path, "p", b.muted ? "d-muted" : "") : `<p class="${b.muted ? "d-muted" : ""}">${esc(b.text)}</p>`;
      case "board": return ed(b.text, b.path, "div", "d-board");
      case "reading": return ed(b.text, b.path, "div", "d-reading");
      case "ol": case "ul": return `<${b.t} class="d-list">${b.items.map((i) => ed(i.text, i.path, "li")).join("")}</${b.t}>`;
      case "pair": return `<div class="d-pair">${b.items.map((i) => `<div><b>${esc(i.label)}</b>${ed(i.text, i.path, "p")}</div>`).join("")}</div>`;
      case "steps": return `<div class="d-steps"><div class="d-steps-head" aria-hidden="true"><span>Step</span><span>${esc(b.labels[0])}</span><span>${esc(b.labels[1])}</span></div>${b.rows.map((r, i) => `<div class="d-step"><div class="d-step-t"><span class="d-step-n">${i + 1}</span>${ed(r.title.text, r.title.path, "b")}</div><div class="d-step-c"><small>${esc(b.labels[0])}</small>${ed(r.teacher.text, r.teacher.path, "p")}</div><div class="d-step-c"><small>${esc(b.labels[1])}</small>${ed(r.student.text, r.student.path, "p")}</div><div class="d-step-k"><span>Key point</span>${ed(r.key.text, r.key.path)}</div></div>`).join("")}</div>`;
      case "weeks": return `<div class="d-weeks">${b.rows.map((r) => `<div class="d-week"><div class="d-week-n">Week<b>${esc(r.week)}</b></div><div class="d-week-body">${ed(r.topic.text, r.topic.path, "h4", "d-week-t")}<div class="d-week-subs">${r.subs.map((s) => ed(s.text, s.path, "span", "tag")).join("")}</div><dl class="d-week-dl"><div><dt>Objectives</dt><dd><ul>${r.objectives.map((o) => ed(o.text, o.path, "li")).join("")}</ul></dd></div><div><dt>Activities</dt><dd>${ed(r.activities.text, r.activities.path)}</dd></div><div><dt>Resources</dt><dd>${r.resources.map((o) => ed(o.text, o.path, "span", "res")).join(", ")}</dd></div><div><dt>Assessment</dt><dd>${ed(r.assessment.text, r.assessment.path)}</dd></div></dl><button class="btn btn-soft btn-sm no-print" type="button" data-action="week-to-note" data-week="${r.index}">Write this week's lesson note</button></div></div>`).join("")}</div>`;
      case "q": return `<div class="d-q"><div class="d-q-top"><span class="d-q-n">${b.n}.</span>${ed(b.text, b.path, "p", "d-q-text")}${b.marks != null ? `<span class="d-marks">[${esc(b.marks)} marks]</span>` : ""}<span class="lvl lvl-${esc(b.level)} no-print">${esc(b.level)}</span></div>${b.options ? `<ol class="d-opts" type="A">${b.options.map((o) => `<li><span class="d-opt-l">${o.L}.</span>${ed(o.text, o.path)}</li>`).join("")}</ol>` : `<div class="d-lines" aria-hidden="true"></div>`}</div>`;
      case "table": return `<div class="d-table-wrap"><table class="d-table"><thead><tr>${b.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${ed(c.text, c.path)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
      case "note": return `<p class="d-note">${esc(b.text)}${b.tail != null ? ed(b.tail, b.path) : ""}</p>`;
      case "wa": return `<div class="d-wa">${ed(b.text, b.path, "p")}<button class="btn btn-wa btn-sm no-print" type="button" data-action="wa-parent">Send on WhatsApp</button></div>`;
      case "pagebreak": return `<hr class="d-break">`;
      case "foot": return `<p class="d-foot">${esc(b.text)}</p>`;
      default: return "";
    }
  }).join("");
}

// ---------- Word ----------
export function blocksToDocx(blocks) {
  const out = [];
  for (const b of blocks) {
    switch (b.t) {
      case "school": out.push({ t: "p", text: b.text.toUpperCase(), bold: true }); break;
      case "title": out.push({ t: "title", text: b.text }); break;
      case "kv": {
        const rows = [];
        for (let i = 0; i < b.items.length; i += 2) {
          const a = b.items[i], c = b.items[i + 1];
          rows.push([a.label, a.text || " ", c ? c.label : "", c ? c.text || " " : ""]);
        }
        out.push({ t: "table", rows, header: false });
        break;
      }
      case "h": out.push({ t: "h1", text: b.text }); break;
      case "h3": out.push({ t: "h2", text: b.text }); break;
      case "p": case "board": case "reading": out.push({ t: "p", text: b.text }); break;
      case "ol": b.items.forEach((it, i) => out.push({ t: "oli", n: i + 1, text: it.text })); break;
      case "ul": b.items.forEach((it) => out.push({ t: "li", text: it.text })); break;
      case "pair": b.items.forEach((it) => out.push({ t: "meta", label: it.label, text: it.text })); break;
      case "steps": out.push({ t: "table", rows: [["Step", ...b.labels], ...b.rows.map((r, i) => [`${i + 1}. ${r.title.text}`, r.teacher.text, `${r.student.text}\nKey point: ${r.key.text}`])] }); break;
      case "weeks": out.push({ t: "table", rows: [["Week", "Topic and sub-topics", "Objectives", "Activities and resources", "Assessment"], ...b.rows.map((r) => [String(r.week), `${r.topic.text}\n${r.subs.map((s) => "• " + s.text).join("\n")}`, r.objectives.map((o) => "• " + o.text).join("\n"), `${r.activities.text}\nResources: ${r.resources.map((x) => x.text).join(", ")}`, r.assessment.text])] }); break;
      case "q":
        out.push({ t: "p", text: `${b.n}. ${b.text}${b.marks != null ? `  [${b.marks} marks]` : ""}` });
        if (b.options) out.push({ t: "p", text: b.options.map((o) => `${o.L}. ${o.text}`).join("     ") });
        else out.push({ t: "p", text: "\n\n\n" });
        break;
      case "table": out.push({ t: "table", rows: [b.head, ...b.rows.map((r) => r.map((c) => c.text))] }); break;
      case "note": out.push({ t: "p", text: b.text + (b.tail || "") }); break;
      case "wa": out.push({ t: "p", text: b.text }); break;
      case "pagebreak": out.push({ t: "pagebreak" }); break;
      case "foot": out.push({ t: "foot", text: b.text }); break;
    }
  }
  return out;
}

// ---------- Text (copy, read aloud) and WhatsApp ----------
export function blocksToText(blocks, { wa = false } = {}) {
  const bold = (s) => (wa ? `*${s}*` : s);
  const lines = [];
  for (const b of blocks) {
    switch (b.t) {
      case "school": lines.push(b.text.toUpperCase()); break;
      case "title": lines.push(bold(b.text), ""); break;
      case "kv": lines.push(b.items.filter((i) => i.text).map((i) => `${i.label}: ${i.text}`).join(wa ? "\n" : " | "), ""); break;
      case "h": lines.push("", bold(b.text.toUpperCase())); break;
      case "h3": lines.push("", bold(b.text)); break;
      case "p": case "board": case "reading": lines.push(b.text); break;
      case "ol": b.items.forEach((it, i) => lines.push(`${i + 1}. ${it.text}`)); break;
      case "ul": b.items.forEach((it) => lines.push(`• ${it.text}`)); break;
      case "pair": b.items.forEach((it) => lines.push(`${bold(it.label)}: ${it.text}`)); break;
      case "steps": b.rows.forEach((r, i) => lines.push(`${bold(`Step ${i + 1}: ${r.title.text}`)}`, `${b.labels[0]}: ${r.teacher.text}`, `${b.labels[1]}: ${r.student.text}`, `Key point: ${r.key.text}`, "")); break;
      case "weeks": b.rows.forEach((r) => lines.push(`${bold(`Week ${r.week}: ${r.topic.text}`)}`, r.subs.map((s) => s.text).join(", "), `Assessment: ${r.assessment.text}`, "")); break;
      case "q": lines.push(`${b.n}. ${b.text}${b.marks != null ? ` [${b.marks} marks]` : ""}`); if (b.options) lines.push(b.options.map((o) => `   ${o.L}. ${o.text}`).join("\n")); break;
      case "table": lines.push(b.head.join(" | ")); b.rows.forEach((r) => lines.push(r.map((c) => c.text).join(" | "))); break;
      case "note": if (!(wa && b.noExportWa)) lines.push(b.text + (b.tail || "")); break;
      case "wa": lines.push(b.text); break;
      case "pagebreak": lines.push("", "----------", ""); break;
      case "foot": lines.push("", wa ? `_${b.text}_` : b.text); break;
    }
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ---------- editing helpers ----------
export function setPath(obj, path, value) {
  const keys = path.split(".");
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    if (o[k] == null) o[k] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    o = o[k];
  }
  const last = keys[keys.length - 1];
  o[last] = typeof o[last] === "number" ? Number(value) || 0 : value;
}

export const TYPE_LABEL = { lesson_note: "Lesson note", scheme: "Scheme of work", exam: "Exam", differentiate: "Differentiated text", parent: "Parent note" };

/** Arithmetic checks the AI can't be trusted with: marking points must add up. */
export function auditExam(doc) {
  const issues = [];
  (doc.theory || []).forEach((q, i) => {
    const sum = (q.marking_scheme || []).reduce((n, m) => n + (Number(m.marks) || 0), 0);
    if (sum !== Number(q.marks)) issues.push({ claim: `Theory ${i + 1}: marking points add up to ${sum}, but the question is worth ${q.marks}`, reason: "Adjust the marks before printing. (Checked automatically by TeachWave.)" });
  });
  const total = (doc.objectives || []).length + (doc.theory || []).reduce((n, q) => n + (Number(q.marks) || 0), 0);
  if (doc.header && Number(doc.header.total_marks) !== total) issues.push({ claim: `Total marks shows ${doc.header.total_marks}, but the questions add up to ${total}`, reason: "If students answer only some theory questions, state that in the instructions. (Checked automatically by TeachWave.)" });
  return issues;
}


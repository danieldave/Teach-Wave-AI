// TeachWave AI — app shell: routing, forms, document workspace, library, tutor, settings.
import { icon, hydrateIcons } from "./icons.js";
import { generate, tutor, usage, findPersonalData, ApiError } from "./api.js";
import * as store from "./store.js";
import { toBlocks, blocksToHtml, blocksToDocx, blocksToText, setPath, esc, TYPE_LABEL, auditExam } from "./render.js";
import { buildDocx } from "./docx.js";
import { startCBT } from "./cbt.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ---------------- constants ----------------
const CLASSES = ["Nursery 1", "Nursery 2", "Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6", "JSS 1", "JSS 2", "JSS 3", "SSS 1", "SSS 2", "SSS 3"];
const SUBJECTS = ["English Studies", "Mathematics", "Intermediate Science", "Basic Science", "Digital Technologies", "Nigerian History", "Social and Citizenship Studies", "Business Studies", "Cultural and Creative Arts", "Physical and Health Education", "Christian Religious Studies", "Islamic Studies", "Yoruba", "Hausa", "Igbo", "French", "Biology", "Chemistry", "Physics", "Further Mathematics", "Agriculture", "Economics", "Literature in English", "Citizenship and Heritage Studies", "Geography", "Government", "Food and Nutrition", "Solar PV Installation and Maintenance", "Fashion Design and Garment Making"];
const TERMS = ["First term", "Second term", "Third term"];

const TOOLS = {
  lesson_note: { label: "Lesson note", icon: "note", sub: "Nigerian format by default, with British, US and IB options.", cta: "Generate lesson note", fields: [
    { name: "subject", label: "Subject", type: "text", list: "subjects", required: true, max: 80, placeholder: "e.g. Intermediate Science" },
    { name: "class_level", label: "Class", type: "select", options: CLASSES, required: true, value: "JSS 1", half: true },
    { name: "term", label: "Term", type: "select", options: TERMS, half: true },
    { name: "topic", label: "Topic", type: "text", required: true, max: 160, placeholder: "e.g. Separation of mixtures" },
    { name: "sub_topic", label: "Sub-topic", type: "text", max: 160, optional: true, placeholder: "e.g. Sieving and filtration" },
    { name: "week", label: "Week", type: "number", min: 1, max: 14, optional: true, half: true },
    { name: "duration", label: "Duration", type: "select", options: ["35 minutes", "40 minutes", "45 minutes", "60 minutes", "80 minutes (double)"], value: "40 minutes", half: true },
    { name: "format", label: "Format", type: "seg", options: [["nigerian", "Nigerian"], ["british", "British"], ["us", "US"], ["ib", "IB"]], value: "nigerian" },
    { name: "teacher_notes", label: "Notes for the AI", type: "textarea", max: 1500, optional: true, placeholder: "Class size, materials you have, what they found hard last week…" },
  ] },
  scheme: { label: "Scheme of work", icon: "calendar", sub: "A full term, week by week. Turn any week into a lesson note.", cta: "Generate scheme", fields: [
    { name: "subject", label: "Subject", type: "text", list: "subjects", required: true, max: 80, placeholder: "e.g. Mathematics" },
    { name: "class_level", label: "Class", type: "select", options: CLASSES, required: true, value: "JSS 1", half: true },
    { name: "term", label: "Term", type: "select", options: TERMS, half: true },
    { name: "weeks", label: "Number of weeks", type: "number", min: 6, max: 14, value: 12 },
    { name: "topics_hint", label: "Topics you must cover", type: "textarea", max: 1500, optional: true, placeholder: "Paste your school's topic list, or leave empty to follow the national curriculum." },
  ] },
  exam: { label: "Exams and CBT practice", icon: "exam", sub: "WAEC, NECO and BECE-style objectives and theory, with a marking scheme.", cta: "Generate exam", fields: [
    { name: "subject", label: "Subject", type: "text", list: "subjects", required: true, max: 80, placeholder: "e.g. Biology" },
    { name: "class_level", label: "Class", type: "select", options: CLASSES, required: true, value: "JSS 3", half: true },
    { name: "exam_style", label: "Style", type: "select", options: ["Class test", "BECE", "WAEC (WASSCE)", "NECO (SSCE)", "Common Entrance"], half: true },
    { name: "topics", label: "Topics covered", type: "textarea", required: true, max: 600, rows: 3, placeholder: "e.g. Separation of mixtures; states of matter" },
    { name: "objectives", label: "Objective questions", type: "number", min: 0, max: 40, value: 20, half: true },
    { name: "theory", label: "Theory questions", type: "number", min: 0, max: 8, value: 4, half: true },
    { name: "duration", label: "Duration", type: "text", max: 40, value: "1 hour 30 minutes" },
  ] },
  differentiate: { label: "Differentiate", icon: "layers", sub: "Rewrite material for a reading level, with special-needs and dyslexia support.", cta: "Adapt material", fields: [
    { name: "source_text", label: "Material to adapt", type: "textarea", required: true, max: 6000, rows: 8, placeholder: "Paste a passage, note or worksheet." },
    { name: "target", label: "Reading level", type: "select", options: ["Lower primary (P1-P3)", "Upper primary (P4-P6)", "Junior secondary (JSS)", "Senior secondary (SSS)", "Beginner English learner"], value: "Upper primary (P4-P6)" },
    { name: "purpose", label: "Purpose", type: "text", max: 200, optional: true, placeholder: "e.g. Reading group for learners who struggle" },
    { name: "include_sen", label: "Add a special-needs support note", type: "toggle", value: true },
  ] },
  parent: { label: "Parents", icon: "home", sub: "Explain homework to parents in their language, ready for WhatsApp.", cta: "Explain for parents", fields: [
    { name: "homework", label: "Homework or topic", type: "textarea", required: true, max: 3000, rows: 5, placeholder: "Paste the homework or describe what the class is learning." },
    { name: "class_level", label: "Class", type: "select", options: CLASSES, value: "JSS 1", half: true },
    { name: "language", label: "Language", type: "select", options: ["Plain English", "Yoruba", "Hausa", "Igbo", "Nigerian Pidgin", "French"], half: true },
  ] },
  tutor: { label: "Student tutor", icon: "chat", sub: "A Socratic tutor. It guides with hints and won't give final answers." },
  library: { label: "Library", icon: "library", sub: "Saved on this device, works offline." },
};
const NAV = ["lesson_note", "scheme", "exam", "differentiate", "parent", "tutor", "library"];
const TAB = ["lesson_note", "scheme", "exam", "library"];
const LOADING = { lesson_note: ["Reading the brief…", "Writing behavioural objectives…", "Planning the presentation steps…", "Adding evaluation and assignment…", "Checking facts to flag…"], scheme: ["Sequencing the term…", "Writing weekly objectives…", "Adding activities and assessment…"], exam: ["Writing objective questions…", "Balancing support, core and stretch…", "Building the marking scheme…"], differentiate: ["Simplifying sentences…", "Picking key vocabulary…", "Writing support notes…"], parent: ["Finding everyday words…", "Writing the WhatsApp message…"] };

// ---------------- settings ----------------
const DEFAULTS = { theme: "system", size: "m", dyslexia: false, motion: false, lowData: false, footer: true, school: "", teacher: "", sync: false };
let settings = { ...DEFAULTS, ...safeJson(localStorage.getItem("tw.settings")) };
function safeJson(s) { try { return JSON.parse(s || "{}") || {}; } catch { return {}; } }
function saveSettings() { localStorage.setItem("tw.settings", JSON.stringify(settings)); applySettings(); }
function applySettings() {
  const d = document.documentElement;
  d.dataset.theme = settings.theme;
  d.dataset.size = settings.size;
  d.classList.toggle("dys", !!settings.dyslexia);
  d.classList.toggle("rm", !!settings.motion);
}

// ---------------- state ----------------
const state = { view: "landing", tool: "lesson_note", rec: null, version: "all", showKey: false, ctrl: null, speaking: false };
const drafts = safeJson(localStorage.getItem("tw.drafts"));

// ---------------- helpers ----------------
function toast(msg, kind = "") {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast show " + kind;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.className = "toast"), 3200);
}
const slug = (s) => String(s || "teachwave").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "teachwave";
const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function coverClass(s) { let h = 0; for (const c of String(s || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return "cv-" + (h % 6); }

// ---------------- routing ----------------
function parseHash() {
  const h = location.hash || "";
  if (!h.startsWith("#/") || h === "#/") return { view: "landing" };
  const [path, q] = h.slice(2).split("?");
  const params = new URLSearchParams(q || "");
  const [a, b] = path.split("/");
  if (a === "doc" && b) return { view: "app", tool: "doc", id: b };
  if (TOOLS[a]) return { view: "app", tool: a, sample: params.get("sample") === "1" };
  return { view: "app", tool: "lesson_note" };
}

async function route() {
  const r = parseHash();
  const isApp = r.view === "app";
  document.documentElement.classList.toggle("route-app", isApp);
  $("#landing").hidden = isApp;
  $("#app").hidden = !isApp;
  $(".skip").setAttribute("href", isApp ? "#main" : "#main-landing");
  if (!isApp) {
    document.title = "TeachWave AI · Lesson notes, schemes and exams for African classrooms";
    state.view = "landing";
    return;
  }
  const prevView = state.view;
  state.view = "app";
  if (r.tool === "doc") {
    const rec = await store.get(r.id);
    if (!rec) { toast("That document isn't in this device's library."); location.hash = "#/library"; return; }
    showTool(rec.type, { keepDoc: true });
    openRecord(rec);
  } else {
    showTool(r.tool);
    if (r.sample) loadSample();
  }
  if (prevView === "app") $("#viewTitle").focus({ preventScroll: true });
  else window.scrollTo(0, 0);
}

function showTool(tool, { keepDoc = false } = {}) {
  const changed = state.tool !== tool;
  state.tool = tool;
  const T = TOOLS[tool];
  $("#viewTitle").textContent = T.label;
  $("#viewSub").textContent = T.sub;
  document.title = `${T.label} · TeachWave AI`;
  $$("[data-nav]").forEach((b) => {
    const on = b.dataset.nav === tool || (b.dataset.nav === "more" && !TAB.includes(tool));
    b.classList.toggle("on", on);
    if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  $("#toolView").hidden = !T.fields;
  $("#tutorView").hidden = tool !== "tutor";
  $("#libraryView").hidden = tool !== "library";
  if (T.fields) {
    if (changed || !$("#formFields").children.length) buildForm(tool);
    if (!keepDoc && (changed || !state.rec || state.rec.type !== tool)) clearCanvas();
  }
  if (tool === "library") renderLibrary();
  if (tool === "tutor") renderChat();
}

// ---------------- nav ----------------
function buildNav() {
  $("#sideNav").innerHTML = NAV.map((t, i) => `${i === 6 ? '<div class="side-sep" role="separator"></div>' : ""}<a class="side-item" data-nav="${t}" href="#/${t}">${icon(TOOLS[t].icon)}<span>${t === "exam" ? "Exams" : TOOLS[t].label}</span></a>`).join("");
  $("#tabbar").innerHTML = TAB.map((t) => `<a class="tab" data-nav="${t}" href="#/${t}">${icon(TOOLS[t].icon)}<span>${{ lesson_note: "Lesson", scheme: "Scheme", exam: "Exams", library: "Library" }[t]}</span></a>`).join("") + `<button class="tab" data-nav="more" data-action="more" aria-haspopup="dialog">${icon("more")}<span>More</span></button>`;
  $("#moreGrid").innerHTML = ["differentiate", "parent", "tutor"].map((t) => `<a class="more-item" href="#/${t}" data-close-more>${icon(TOOLS[t].icon)}<b>${TOOLS[t].label}</b><span>${TOOLS[t].sub}</span></a>`).join("") + `<button class="more-item" type="button" data-action="settings" data-close-more>${icon("sliders")}<b>Settings</b><span>Theme, text size, low-data mode, sync</span></button>`;
}

// ---------------- forms ----------------
function fieldHtml(f, v) {
  const id = "f_" + f.name;
  const req = f.required ? ' aria-required="true" required' : "";
  const opt = f.optional ? '<span class="opt">Optional</span>' : "";
  const counter = f.type === "textarea" && f.max ? `<span class="count" id="${id}_c" aria-hidden="true">0 / ${f.max}</span>` : "";
  const lab = `<label class="lbl" for="${id}">${esc(f.label)}${f.required ? '<span class="req" aria-hidden="true">*</span>' : ""}${opt}</label>`;
  const err = `<p class="err" id="${id}_e" hidden></p>`;
  let ctl = "";
  if (f.type === "select") ctl = `<select class="input" id="${id}" name="${f.name}"${req}>${f.options.map((o) => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  else if (f.type === "textarea") ctl = `<textarea class="input" id="${id}" name="${f.name}" rows="${f.rows || 3}" maxlength="${f.max}" placeholder="${esc(f.placeholder || "")}" aria-describedby="${id}_e ${id}_c"${req}>${esc(v ?? "")}</textarea>`;
  else if (f.type === "number") ctl = `<input class="input" id="${id}" name="${f.name}" type="number" inputmode="numeric" min="${f.min}" max="${f.max}" value="${esc(v ?? "")}" aria-describedby="${id}_e"${req}>`;
  else if (f.type === "seg") return `<fieldset class="fld seg-fld"><legend class="lbl">${esc(f.label)}</legend><div class="seg">${f.options.map(([val, l]) => `<label><input type="radio" name="${f.name}" value="${val}"${val === v ? " checked" : ""}><span>${esc(l)}</span></label>`).join("")}</div></fieldset>`;
  else if (f.type === "toggle") return `<div class="fld"><label class="switch"><input type="checkbox" id="${id}" name="${f.name}"${v ? " checked" : ""}><span>${esc(f.label)}</span></label></div>`;
  else ctl = `<input class="input" id="${id}" name="${f.name}" type="text" maxlength="${f.max}" value="${esc(v ?? "")}" placeholder="${esc(f.placeholder || "")}" ${f.list ? `list="dl_${f.list}" autocomplete="off"` : ""} aria-describedby="${id}_e"${req}>`;
  return `<div class="fld${f.half ? " half" : ""}">${lab}<div class="ctl">${ctl}${counter}</div>${err}</div>`;
}

function buildForm(tool) {
  const T = TOOLS[tool];
  const d = drafts[tool] || {};
  $("#formFields").innerHTML = `<div class="form-grid">${T.fields.map((f) => fieldHtml(f, d[f.name] ?? f.value ?? (f.type === "select" ? f.options[0] : ""))).join("")}</div><datalist id="dl_subjects">${SUBJECTS.map((s) => `<option value="${esc(s)}">`).join("")}</datalist>`;
  T.fields.forEach((f) => { if (f.type === "text" && d[f.name] != null) $("#f_" + f.name).value = d[f.name]; });
  $("#genBtn .btn-lbl").textContent = T.cta;
  $("#formErr").hidden = true;
  $$("textarea", $("#formFields")).forEach(updateCount);
}
function updateCount(t) {
  const c = $("#" + t.id + "_c");
  if (!c) return;
  c.textContent = `${t.value.length} / ${t.maxLength}`;
  c.classList.toggle("near", t.value.length > t.maxLength * 0.9);
}

function readForm(tool) {
  const out = {};
  for (const f of TOOLS[tool].fields) {
    if (f.type === "seg") out[f.name] = ($(`input[name="${f.name}"]:checked`) || {}).value || f.value;
    else if (f.type === "toggle") out[f.name] = $("#f_" + f.name).checked;
    else if (f.type === "number") out[f.name] = $("#f_" + f.name).value === "" ? "" : Number($("#f_" + f.name).value);
    else out[f.name] = $("#f_" + f.name).value.trim();
  }
  return out;
}

function validateField(f, v) {
  if (f.type === "seg" || f.type === "toggle") return "";
  if (f.required && (v === "" || v == null)) return `Enter the ${f.label.toLowerCase()}.`;
  if (f.type === "number" && v !== "" && (Number.isNaN(v) || v < f.min || v > f.max)) return `Use a number from ${f.min} to ${f.max}.`;
  if (f.max && typeof v === "string" && v.length > f.max) return `Keep this under ${f.max} characters.`;
  if (f.required && typeof v === "string" && f.type !== "select" && v.length < 2) return `Add a little more detail.`;
  return "";
}
function showFieldError(f, msg) {
  const el = $("#f_" + f.name);
  const e = $("#f_" + f.name + "_e");
  if (!el || !e) return;
  e.textContent = msg;
  e.hidden = !msg;
  if (msg) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
}
function validateForm(tool, input) {
  const errors = [];
  for (const f of TOOLS[tool].fields) {
    const m = validateField(f, input[f.name]);
    showFieldError(f, m);
    if (m) errors.push(f);
  }
  if (tool === "exam" && !errors.length && Number(input.objectives || 0) + Number(input.theory || 0) === 0) {
    const f = TOOLS.exam.fields.find((x) => x.name === "objectives");
    showFieldError(f, "Ask for at least one question.");
    errors.push(f);
  }
  return errors;
}
function formError(msg, actionHtml = "") {
  const b = $("#formErr");
  b.innerHTML = `${icon("alert")}<span>${esc(msg)}</span>${actionHtml}`;
  b.hidden = !msg;
}

// ---------------- generate ----------------
async function onGenerate(e, { force = false } = {}) {
  e && e.preventDefault();
  const tool = state.tool;
  const input = readForm(tool);
  drafts[tool] = input;
  localStorage.setItem("tw.drafts", JSON.stringify(drafts));
  formError("");
  const errs = validateForm(tool, input);
  if (errs.length) {
    formError(errs.length === 1 ? "Please fix the highlighted field." : `Please fix the ${errs.length} highlighted fields.`);
    $("#f_" + errs[0].name).focus();
    return;
  }
  const pii = !force && findPersonalData(Object.values(input).filter((v) => typeof v === "string").join(" "));
  if (pii) {
    formError(`This looks like it contains ${pii}. Remove learners' personal details before sending.`, `<button type="button" class="link" data-action="force-gen">Send anyway</button>`);
    return;
  }
  if (!navigator.onLine) { showError(new ApiError("You're offline. Your library, editing, printing and CBT practice still work. Connect to generate.", "offline", 0)); return; }
  if (tool === "lesson_note" && settings.lowData) input.compact = true;

  state.ctrl && state.ctrl.abort();
  const ctrl = (state.ctrl = new AbortController());
  setBusy(true);
  try {
    const res = await generate(tool, input, ctrl.signal);
    if (ctrl.signal.aborted) return;
    const rec = newRecord(tool, res.doc, input);
    await persist(rec);
    openRecord(rec);
    toast("Draft ready and saved to your library. Review it before you use it.", "ok");
    $("#doc").focus({ preventScroll: false });
  } catch (err) {
    if (err.name === "AbortError") return;
    showError(err);
  } finally {
    if (state.ctrl === ctrl) { setBusy(false); state.ctrl = null; }
  }
}

function setBusy(on) {
  const btn = $("#genBtn");
  btn.disabled = on;
  btn.setAttribute("aria-busy", String(on));
  btn.classList.toggle("busy", on);
  $("#emptyState").hidden = true;
  $("#loading").hidden = !on;
  if (on) {
    $("#doc").hidden = true;
    $("#docToolbar").hidden = true;
    $("#checks").hidden = true;
    $("#canvas").querySelector(".err-state")?.remove();
    const msgs = LOADING[state.tool] || ["Drafting…"];
    let i = 0;
    $("#loadingMsg").textContent = msgs[0];
    clearInterval(setBusy._t);
    setBusy._t = setInterval(() => { i = (i + 1) % msgs.length; $("#loadingMsg").textContent = msgs[i]; }, 2400);
    if (matchMedia("(max-width: 899px)").matches) $("#canvas").scrollIntoView({ block: "start", behavior: settings.motion ? "auto" : "smooth" });
  } else clearInterval(setBusy._t);
}

function showError(err) {
  $("#loading").hidden = true;
  $("#emptyState").hidden = true;
  $("#canvas").querySelector(".err-state")?.remove();
  const offline = err.code === "offline";
  const limited = err.status === 429;
  const box = document.createElement("div");
  box.className = "err-state";
  box.setAttribute("role", "alert");
  box.innerHTML = `<div class="empty-art ${offline ? "" : "bad"}">${icon(offline ? "wifioff" : limited ? "gauge" : "alert")}</div><h2>${offline ? "You're offline" : limited ? "Limit reached" : "That didn't work"}</h2><p>${esc(err.message || "Something went wrong.")}</p><div class="row">${limited ? "" : `<button class="btn btn-primary" type="button" data-action="retry">Try again</button>`}<button class="btn btn-ghost" type="button" data-action="sample">Open a sample instead</button></div>`;
  $(".doc-wrap").appendChild(box);
  if (state.rec && state.rec.type === state.tool) {
    // keep the previous document visible underneath
    box.classList.add("err-inline");
    $("#doc").hidden = false;
    $("#docToolbar").hidden = false;
  }
  renderMeter();
}

function clearCanvas() {
  state.rec = null;
  state.version = "all";
  state.showKey = false;
  stopSpeaking();
  $("#doc").hidden = true;
  $("#doc").innerHTML = "";
  $("#docToolbar").hidden = true;
  $("#checks").hidden = true;
  $("#loading").hidden = true;
  $("#canvas").querySelector(".err-state")?.remove();
  $("#emptyState").hidden = false;
  $("#emptyState .empty-art").innerHTML = icon(TOOLS[state.tool].icon);
}

// ---------------- records ----------------
function newRecord(type, doc, input, extra = {}) {
  const now = Date.now();
  if (type === "exam") doc.check_this = [...(doc.check_this || []), ...auditExam(doc)];
  if (doc.header && type === "lesson_note" && doc.header.date == null) doc.header.date = "";
  return {
    id: store.newId(), type, doc, input,
    format: input.format || "nigerian",
    title: doc.title, subject: (doc.header && doc.header.subject) || input.subject || "", klass: (doc.header && doc.header.class_level) || input.class_level || input.target || "",
    tags: [], checked: [], reviewed: false, createdAt: now, updatedAt: now, ...extra,
  };
}
async function persist(rec) {
  rec.updatedAt = Date.now();
  rec.title = rec.doc.title || rec.title;
  delete rec.unsaved;
  await store.put(structuredClone(rec));
}
const saveSoon = (() => {
  let t;
  return () => {
    if (!state.rec || state.rec.unsaved) return;
    setSaveStatus("Saving…");
    clearTimeout(t);
    t = setTimeout(async () => { await persist(state.rec); setSaveStatus("Saved"); }, 700);
  };
})();
function setSaveStatus(s) { const el = $("#saveStatus"); if (el) el.textContent = s; }

async function loadSample() {
  const tool = state.tool;
  if (!TOOLS[tool].fields) return;
  try {
    const r = await fetch(`assets/samples/${tool}.json`);
    if (!r.ok) throw new Error();
    const doc = await r.json();
    const rec = newRecord(tool, doc, { format: "nigerian" }, { unsaved: true, sample: true });
    openRecord(rec);
  } catch {
    showError(new ApiError("The sample couldn't load. Check your connection and try again.", "sample", 0));
  }
}

function footerText(rec) {
  if (!settings.footer) return "";
  return rec.reviewed ? `AI-assisted draft, reviewed by ${settings.teacher || "the teacher"} on ${new Date(rec.reviewedAt || Date.now()).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Prepared with TeachWave AI.` : "AI-assisted draft. Not yet reviewed by a teacher. Prepared with TeachWave AI.";
}
function blocksFor(rec) {
  return toBlocks(rec.type, rec.doc, { format: rec.format, school: settings.school, version: state.version, key: state.showKey, footer: footerText(rec) });
}

function openRecord(rec) {
  state.rec = rec;
  stopSpeaking();
  $("#loading").hidden = true;
  $("#emptyState").hidden = true;
  $("#canvas").querySelector(".err-state")?.remove();
  renderToolbar();
  renderDoc();
  renderChecks();
  if (matchMedia("(max-width: 899px)").matches) $("#canvas").scrollIntoView({ block: "start", behavior: settings.motion ? "auto" : "smooth" });
}

function renderDoc() {
  const rec = state.rec;
  const doc = $("#doc");
  doc.hidden = false;
  doc.className = `doc doc-${rec.type}`;
  doc.setAttribute("tabindex", "-1");
  doc.setAttribute("aria-label", `${TYPE_LABEL[rec.type]}: ${rec.doc.title}. Editable.`);
  const n = rec.type === "exam" ? (rec.doc.objectives || []).length : 0;
  const cta = n ? `<div class="cbt-cta no-print"><span><b>Practise as CBT.</b> Run the ${n} objective questions as a timed, offline test on this device.</span><button class="btn btn-primary btn-sm" type="button" data-action="cbt">${icon("play")}Start CBT practice</button></div>` : "";
  doc.innerHTML = cta + blocksToHtml(blocksFor(rec), rec.type) + reviewBar(rec);
}

function reviewBar(rec) {
  return `<div class="review no-print">
    <label class="check"><input type="checkbox" id="reviewed" ${rec.reviewed ? "checked" : ""}><span><b>I've reviewed and edited this document</b><small>Updates the footer so colleagues know a teacher checked it.</small></span></label>
    <label class="field tags-field"><span>${icon("tag")} Tags</span><input class="input input-sm" id="tags" value="${esc((rec.tags || []).join(", "))}" placeholder="e.g. week 4, practical" maxlength="200"></label>
  </div>`;
}

function renderToolbar() {
  const rec = state.rec;
  const isExam = rec.type === "exam";
  const canSpeak = "speechSynthesis" in window;
  const canShare = !!navigator.share;
  $("#docToolbar").hidden = false;
  $("#docToolbar").innerHTML = `
    <div class="tb-left">
      ${rec.unsaved ? `<span class="chip chip-warn">${rec.sample ? "Sample" : "Not saved"}</span><button class="btn btn-soft btn-sm" data-action="save">${icon("save")}Save</button>` : `<span class="chip chip-ok" aria-live="polite">${icon("check")}<span id="saveStatus">Saved</span></span><span class="chip ${rec.reviewed ? "chip-ok" : "chip-muted"}">${rec.reviewed ? "Reviewed" : "Draft"}</span>`}
      ${isExam ? `<label class="sr-only" for="version">Version</label><select id="version" class="input input-sm"><option value="all">All levels</option><option value="support">Support</option><option value="core">Core</option><option value="stretch">Stretch</option></select>
      <button class="btn btn-ghost btn-sm" data-action="key" aria-pressed="${state.showKey}">${icon("key")}Answer key</button>` : ""}
    </div>
    <div class="tb-right" role="toolbar" aria-label="Export and share">
      <button class="icon-btn" data-action="print" title="Print or save as PDF" aria-label="Print or save as PDF">${icon("printer")}</button>
      <button class="icon-btn" data-action="docx" title="Download Word (.docx)" aria-label="Download Word document">${icon("word")}</button>
      <button class="icon-btn" data-action="copy" title="Copy as text" aria-label="Copy as text">${icon("copy")}</button>
      <button class="icon-btn" data-action="wa" title="Share on WhatsApp" aria-label="Share on WhatsApp">${icon("whatsapp")}</button>
      ${canShare ? `<button class="icon-btn" data-action="share" title="Share" aria-label="Share">${icon("share")}</button>` : ""}
      ${canSpeak ? `<button class="icon-btn" data-action="speak" title="Read aloud" aria-label="Read aloud" aria-pressed="${state.speaking}">${icon(state.speaking ? "stop" : "speaker")}</button>` : ""}
    </div>`;
  const v = $("#version");
  if (v) v.value = state.version;
}

function renderChecks() {
  const rec = state.rec;
  const items = rec.doc.check_this || [];
  const box = $("#checks");
  if (!items.length) { box.hidden = true; box.innerHTML = ""; return; }
  const done = rec.checked || [];
  const left = items.length - done.length;
  box.hidden = false;
  box.innerHTML = `<details ${left ? "open" : ""}><summary>${icon("eye")}<b>Check this</b><span class="chip ${left ? "chip-warn" : "chip-ok"}">${left ? `${left} to verify` : "All verified"}</span></summary>
    <p class="fine">The AI flagged these for you to verify against your textbook or scheme.</p>
    <ul>${items.map((c, i) => `<li><label class="check"><input type="checkbox" data-check="${i}" ${done.includes(i) ? "checked" : ""}><span><b>${esc(c.claim)}</b><small>${esc(c.reason)}</small></span></label></li>`).join("")}</ul></details>`;
}

// ---------------- exports ----------------
function exportReminder() { if (!state.rec.reviewed) toast("Tip: tick \"I've reviewed\" so the footer shows a teacher checked it."); }
async function doExport(kind) {
  const rec = state.rec;
  if (!rec) return;
  const blocks = blocksFor(rec);
  if (kind === "print") { exportReminder(); window.print(); return; }
  if (kind === "docx") {
    exportReminder();
    download(buildDocx(blocksToDocx(blocks), rec.doc.title), slug(rec.doc.title) + ".docx");
    toast("Word document downloaded.", "ok");
    return;
  }
  const text = blocksToText(blocks, { wa: kind === "wa" });
  if (kind === "copy") {
    try { await navigator.clipboard.writeText(text); toast("Copied as text.", "ok"); }
    catch { toast("Copy isn't allowed here. Select the text and copy it manually.", "bad"); }
    return;
  }
  if (kind === "wa") {
    const max = 3500;
    const msg = text.length > max ? text.slice(0, max) + "\n…\n(Full document: download the Word file.)" : text;
    window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank", "noopener");
    return;
  }
  if (kind === "share") { try { await navigator.share({ title: rec.doc.title, text }); } catch {} }
}

function speak() {
  if (!("speechSynthesis" in window)) return;
  if (state.speaking) { stopSpeaking(); return; }
  const text = blocksToText(blocksFor(state.rec));
  const chunks = text.split(/\n+/).filter(Boolean);
  const voices = speechSynthesis.getVoices();
  const voice = voices.find((v) => /en[-_]NG/i.test(v.lang)) || voices.find((v) => /en[-_]GB/i.test(v.lang)) || null;
  speechSynthesis.cancel();
  chunks.forEach((c, i) => {
    const u = new SpeechSynthesisUtterance(c);
    if (voice) u.voice = voice;
    u.rate = 0.95;
    if (i === chunks.length - 1) u.onend = () => stopSpeaking();
    speechSynthesis.speak(u);
  });
  state.speaking = true;
  renderToolbar();
  toast("Reading aloud. Press the stop button to end.");
}
function stopSpeaking() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (state.speaking) { state.speaking = false; if (state.rec) renderToolbar(); }
}

// ---------------- library ----------------
let libFilter = "all";
async function renderLibrary() {
  const q = ($("#libSearch").value || "").toLowerCase().trim();
  const types = [["all", "All"], ["lesson_note", "Lesson notes"], ["scheme", "Schemes"], ["exam", "Exams"], ["differentiate", "Differentiated"], ["parent", "Parent notes"]];
  $("#libFilters").innerHTML = types.map(([k, l]) => `<button type="button" class="fchip ${libFilter === k ? "on" : ""}" data-filter="${k}" aria-pressed="${libFilter === k}">${l}</button>`).join("");
  let list = [];
  try { list = await store.all(); } catch { list = []; }
  const total = list.length;
  list = list.filter((r) => (libFilter === "all" || r.type === libFilter) && (!q || [r.title, r.subject, r.klass, ...(r.tags || [])].join(" ").toLowerCase().includes(q)));
  $("#libEmpty").hidden = total > 0;
  $("#libGrid").hidden = total === 0;
  if (total && !list.length) { $("#libGrid").innerHTML = `<p class="lib-none" role="status">No documents match “${esc(q || TYPE_LABEL[libFilter])}”. <button class="link" type="button" data-action="lib-clear">Clear search</button></p>`; return; }
  $("#libGrid").innerHTML = list.map((r) => `
    <article class="lib-card">
      <a class="lib-open" href="#/doc/${esc(r.id)}" aria-label="Open ${esc(r.title)}">
        <div class="lib-cover ${coverClass(r.subject)}" aria-hidden="true">${icon(TOOLS[r.type] ? TOOLS[r.type].icon : "note")}<span>${esc((r.subject || "?").slice(0, 1))}</span></div>
        <div class="lib-body"><p class="lib-type">${esc(TYPE_LABEL[r.type] || r.type)}${r.reviewed ? ` · <span class="ok-t">Reviewed</span>` : ""}</p><h3>${esc(r.title)}</h3><p class="lib-meta">${esc([r.klass, r.subject].filter(Boolean).join(" · "))}</p><p class="lib-date">${new Date(r.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
        ${(r.tags || []).length ? `<div class="lib-tags">${r.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>` : ""}</div>
      </a>
      <div class="lib-act"><button class="icon-btn" data-action="dup" data-id="${esc(r.id)}" aria-label="Duplicate ${esc(r.title)}">${icon("copy")}</button><button class="icon-btn danger" data-action="del" data-id="${esc(r.id)}" aria-label="Delete ${esc(r.title)}">${icon("trash")}</button></div>
    </article>`).join("");
}

// ---------------- tutor ----------------
let chat = safeJson(sessionStorage.getItem("tw.chat")).messages || [];
const saveChat = () => sessionStorage.setItem("tw.chat", JSON.stringify({ messages: chat.slice(-30) }));
function renderChat() {
  const box = $("#chat");
  if (!chat.length) {
    box.innerHTML = `<div class="chat-empty"><div class="empty-art">${icon("chat")}</div><h2>What are you working on?</h2><p>Tell the tutor the question you're stuck on. It will help you think it through one step at a time.</p><div class="chips">${["Help me understand fractions", "How do I start a composition about my school?", "Why does chaff blow away when we winnow rice?"].map((s) => `<button type="button" class="fchip" data-suggest="${esc(s)}">${esc(s)}</button>`).join("")}</div></div>`;
    return;
  }
  box.innerHTML = chat.map((m, i) => `<div class="msg ${m.role}${m.error ? " msg-err" : ""}"><span class="sr-only">${m.role === "user" ? "You said" : "Tutor said"}:</span><div class="bubble">${esc(m.content) || '<span class="typing" aria-label="Tutor is typing"><i></i><i></i><i></i></span>'}</div>${m.error ? `<button class="link" type="button" data-action="tutor-retry" data-i="${i}">Try again</button>` : ""}</div>`).join("");
  box.scrollTop = box.scrollHeight;
}
async function sendTutor(text) {
  text = (text || "").trim();
  if (!text) { $("#composerInput").focus(); return; }
  const pii = findPersonalData(text);
  if (pii) { toast(`Please don't share ${pii} with the tutor.`, "bad"); return; }
  if (!navigator.onLine) { toast("You're offline. The tutor needs a connection.", "bad"); return; }
  chat = chat.filter((m) => !m.error);
  chat.push({ role: "user", content: text.slice(0, 1500) });
  const reply = { role: "assistant", content: "" };
  chat.push(reply);
  renderChat();
  $("#composerInput").value = "";
  autoGrow($("#composerInput"));
  // keep the request under the server's size cap
  let history = chat.slice(0, -1).filter((m) => !m.error).map(({ role, content }) => ({ role, content }));
  while (JSON.stringify(history).length > 9000 && history.length > 1) history = history.slice(1);
  try {
    await tutor({ subject: $("#tutorSubject").value.trim(), class_level: $("#tutorClass").value.trim(), messages: history }, (t) => {
      reply.content = t;
      const last = $("#chat .msg:last-child .bubble");
      if (last) last.textContent = t;
      $("#chat").scrollTop = $("#chat").scrollHeight;
    });
  } catch (err) {
    reply.content = err.message || "The tutor couldn't answer just now.";
    reply.error = true;
  }
  saveChat();
  renderChat();
  renderMeter();
}
function autoGrow(t) { t.style.height = "auto"; t.style.height = Math.min(160, t.scrollHeight) + "px"; }

// ---------------- meter / online ----------------
function renderMeter() {
  $("#meterLeft").textContent = usage.remaining == null ? "–" : `${usage.remaining} left`;
  $("#meterData").textContent = `${Math.max(0, Math.round(usage.bytes / 1024))} KB`;
}
function renderOnline() { $("#offlineChip").hidden = navigator.onLine; }

// ---------------- settings dialog ----------------
function openSettings() {
  const dlg = $("#settings");
  $$('input[name="theme"]', dlg).forEach((r) => (r.checked = r.value === settings.theme));
  $$('input[name="size"]', dlg).forEach((r) => (r.checked = r.value === settings.size));
  $("#setDyslexia").checked = settings.dyslexia;
  $("#setMotion").checked = settings.motion;
  $("#setLowData").checked = settings.lowData;
  $("#setFooter").checked = settings.footer;
  $("#setSchool").value = settings.school;
  $("#setTeacher").value = settings.teacher;
  $("#syncBtn").disabled = settings.lowData;
  dlg.showModal();
}
function bindSettings() {
  const dlg = $("#settings");
  dlg.addEventListener("change", (e) => {
    const t = e.target;
    if (t.name === "theme") settings.theme = t.value;
    if (t.name === "size") settings.size = t.value;
    if (t.id === "setDyslexia") settings.dyslexia = t.checked;
    if (t.id === "setMotion") settings.motion = t.checked;
    if (t.id === "setLowData") { settings.lowData = t.checked; $("#syncBtn").disabled = t.checked; }
    if (t.id === "setFooter") settings.footer = t.checked;
    saveSettings();
    if (state.rec) renderDoc();
  });
  dlg.addEventListener("input", (e) => {
    if (e.target.id === "setSchool") settings.school = e.target.value.slice(0, 80);
    if (e.target.id === "setTeacher") settings.teacher = e.target.value.slice(0, 60);
    saveSettings();
  });
  dlg.addEventListener("close", () => { if (state.rec) renderDoc(); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
}

async function syncSignIn() {
  const st = $("#syncStatus");
  if (!navigator.onLine) { st.textContent = "You're offline. Connect to turn on sync."; return; }
  st.textContent = "Connecting…";
  try {
    const sync = await import("./sync.js");
    const user = await sync.signIn();
    settings.sync = true; saveSettings();
    st.textContent = `Signed in as ${user.email || "your Google account"}. Syncing…`;
    $("#syncNow").hidden = false;
    await runSync();
  } catch (e) {
    st.textContent = "Sync isn't available right now. Your library is still safe on this device.";
  }
}
async function runSync() {
  const st = $("#syncStatus");
  try {
    const sync = await import("./sync.js");
    const r = await sync.syncAll(await store.all(), (rec) => store.put(rec));
    st.textContent = `Synced. ${r.pushed} sent, ${r.pulled} received.`;
    if (state.tool === "library") renderLibrary();
  } catch { st.textContent = "Sync failed. We'll keep everything on this device; try again later."; }
}

// ---------------- events ----------------
function bind() {
  $("#toolForm").addEventListener("submit", onGenerate);
  $("#toolForm").addEventListener("input", (e) => {
    const t = e.target;
    if (t.tagName === "TEXTAREA") updateCount(t);
    const f = (TOOLS[state.tool].fields || []).find((x) => "f_" + x.name === t.id);
    if (f && t.getAttribute("aria-invalid")) showFieldError(f, validateField(f, f.type === "number" ? (t.value === "" ? "" : Number(t.value)) : t.value.trim()));
  });
  $("#toolForm").addEventListener("focusout", (e) => {
    const t = e.target;
    const f = (TOOLS[state.tool].fields || []).find((x) => "f_" + x.name === t.id);
    if (f && t.value !== "") showFieldError(f, validateField(f, f.type === "number" ? Number(t.value) : t.value.trim()));
  });

  // inline editing
  $("#doc").addEventListener("input", (e) => {
    const el = e.target.closest("[data-path]");
    if (!el || !state.rec) return;
    setPath(state.rec.doc, el.dataset.path, el.innerText.replace(/\n$/, ""));
    saveSoon();
  });
  $("#doc").addEventListener("keydown", (e) => {
    const el = e.target.closest("[data-path]");
    if (el && e.key === "Enter" && !["P", "DIV"].includes(el.tagName)) { e.preventDefault(); el.blur(); }
  });
  $("#doc").addEventListener("paste", (e) => {
    const el = e.target.closest("[data-path]");
    if (!el) return;
    e.preventDefault();
    document.execCommand("insertText", false, (e.clipboardData || window.clipboardData).getData("text/plain"));
  });
  $("#doc").addEventListener("change", (e) => {
    if (!state.rec) return;
    if (e.target.id === "reviewed") {
      state.rec.reviewed = e.target.checked;
      state.rec.reviewedAt = Date.now();
      if (state.rec.unsaved) renderDoc(); else { persist(state.rec); renderDoc(); }
      renderToolbar();
      $("#reviewed").focus();
      toast(state.rec.reviewed ? "Marked as reviewed. The footer now says a teacher checked it." : "Marked as draft.");
    }
    if (e.target.id === "tags") {
      state.rec.tags = e.target.value.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 12).map((s) => s.slice(0, 30));
      saveSoon();
    }
  });
  $("#checks").addEventListener("change", (e) => {
    const i = Number(e.target.dataset.check);
    if (Number.isNaN(i) || !state.rec) return;
    const set = new Set(state.rec.checked || []);
    e.target.checked ? set.add(i) : set.delete(i);
    state.rec.checked = [...set];
    saveSoon();
    const sum = $("#checks summary .chip");
    const left = (state.rec.doc.check_this || []).length - set.size;
    sum.textContent = left ? `${left} to verify` : "All verified";
    sum.className = `chip ${left ? "chip-warn" : "chip-ok"}`;
  });
  $("#docToolbar").addEventListener("change", (e) => { if (e.target.id === "version") { state.version = e.target.value; renderDoc(); } });

  $("#libSearch").addEventListener("input", () => renderLibrary());
  $("#composer").addEventListener("submit", (e) => { e.preventDefault(); sendTutor($("#composerInput").value); });
  $("#composerInput").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendTutor(e.target.value); } });
  $("#composerInput").addEventListener("input", (e) => autoGrow(e.target));

  document.addEventListener("click", async (e) => {
    const sug = e.target.closest("[data-suggest]");
    if (sug) { sendTutor(sug.dataset.suggest); return; }
    const flt = e.target.closest("[data-filter]");
    if (flt) { libFilter = flt.dataset.filter; renderLibrary(); return; }
    if (e.target.closest("[data-close-more]")) $("#more").close();
    const a = e.target.closest("[data-action]");
    if (!a) return;
    const act = a.dataset.action;
    if (act === "theme") {
      const dark = settings.theme === "dark" || (settings.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
      settings.theme = dark ? "light" : "dark"; saveSettings();
    }
    if (act === "settings") { e.preventDefault(); openSettings(); }
    if (act === "more") $("#more").showModal();
    if (act === "sample") loadSample();
    if (act === "retry") onGenerate();
    if (act === "force-gen") onGenerate(null, { force: true });
    if (act === "save" && state.rec) { await persist(state.rec); renderToolbar(); toast("Saved to your library.", "ok"); }
    if (["print", "docx", "copy", "wa", "share"].includes(act)) doExport(act);
    if (act === "speak") speak();
    if (act === "key") { state.showKey = !state.showKey; renderToolbar(); renderDoc(); }
    if (act === "cbt" && state.rec) startCBT($("#cbt"), state.rec.doc, { minutes: Math.max(2, Math.ceil((state.rec.doc.objectives || []).length * 1.2)) });
    if (act === "wa-parent" && state.rec) window.open("https://wa.me/?text=" + encodeURIComponent(state.rec.doc.whatsapp_message || ""), "_blank", "noopener");
    if (act === "week-to-note" && state.rec) {
      const w = state.rec.doc.weeks[Number(a.dataset.week)];
      const h = state.rec.doc.header || {};
      drafts.lesson_note = { ...(drafts.lesson_note || {}), subject: h.subject, class_level: CLASSES.includes(h.class_level) ? h.class_level : (drafts.lesson_note || {}).class_level, term: TERMS.includes(h.term) ? h.term : "First term", week: w.week, topic: w.topic, sub_topic: (w.sub_topics || []).join(", ").slice(0, 160) };
      localStorage.setItem("tw.drafts", JSON.stringify(drafts));
      location.hash = "#/lesson_note";
      setTimeout(() => { $("#f_topic") && $("#f_topic").focus(); toast(`Brief filled from week ${w.week}. Press Generate when ready.`); }, 50);
    }
    if (act === "del") {
      const id = a.dataset.id;
      const rec = await store.get(id);
      if (rec && confirm(`Delete “${rec.title}”? This can't be undone.`)) {
        await store.remove(id);
        if (settings.sync) import("./sync.js").then((s) => s.removeRemote(id)).catch(() => {});
        toast("Deleted.");
        renderLibrary();
      }
    }
    if (act === "dup") {
      const rec = await store.get(a.dataset.id);
      if (rec) { const copy = { ...structuredClone(rec), id: store.newId(), title: rec.title + " (copy)", createdAt: Date.now() }; copy.doc.title = copy.title; await persist(copy); toast("Duplicated."); renderLibrary(); }
    }
    if (act === "lib-clear") { $("#libSearch").value = ""; libFilter = "all"; renderLibrary(); }
    if (act === "tutor-reset") { chat = []; saveChat(); renderChat(); $("#composerInput").focus(); }
    if (act === "tutor-retry") { const last = [...chat].reverse().find((m) => m.role === "user"); chat = chat.filter((m) => !m.error); if (last) { chat.splice(chat.lastIndexOf(last), 1); sendTutor(last.content); } }
    if (act === "sync-signin") syncSignIn();
    if (act === "sync-now") runSync();
  });

  window.addEventListener("hashchange", route);
  window.addEventListener("online", renderOnline);
  window.addEventListener("offline", renderOnline);
  window.addEventListener("beforeprint", () => { if (state.speaking) stopSpeaking(); });
  usage.listeners.add(renderMeter);
}

// ---------------- boot ----------------
function boot() {
  applySettings();
  buildNav();
  hydrateIcons();
  bindSettings();
  bind();
  renderOnline();
  renderMeter();
  route();
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
  }
}
boot();

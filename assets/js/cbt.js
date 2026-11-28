// Offline CBT practice: timed, on-screen objective test with review. No network use.
import { esc } from "./render.js";
import { icon } from "./icons.js";

export function startCBT(root, exam, { minutes, onClose } = {}) {
  const qs = (exam.objectives || []).filter((q) => q && q.options);
  if (!qs.length) return false;
  const answers = new Array(qs.length).fill(null);
  let i = 0;
  let left = Math.max(1, minutes || Math.ceil(qs.length * 1.2)) * 60;
  let timer = null;
  let finished = false;
  const prevFocus = document.activeElement;

  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  function close() {
    clearInterval(timer);
    document.removeEventListener("keydown", onKey);
    root.hidden = true;
    root.innerHTML = "";
    document.body.classList.remove("no-scroll");
    if (prevFocus && prevFocus.focus) prevFocus.focus();
    onClose && onClose();
  }

  function question() {
    const q = qs[i];
    root.innerHTML = `
      <div class="cbt-in">
        <header class="cbt-head">
          <div><p class="eyebrow">CBT practice · offline</p><h2 id="cbtTitle">${esc(exam.title)}</h2></div>
          <div class="cbt-timer ${left < 60 ? "warn" : ""}" role="timer" aria-label="Time left">${icon("clock")}<span id="cbtTime">${fmt(left)}</span></div>
          <button class="icon-btn" data-c="exit" aria-label="Exit practice">${icon("x")}</button>
        </header>
        <div class="cbt-body">
          <p class="cbt-count">Question ${i + 1} of ${qs.length}</p>
          <p class="cbt-q" id="cbtQ">${esc(q.question)}</p>
          <div class="cbt-opts" role="radiogroup" aria-labelledby="cbtQ">
            ${["A", "B", "C", "D"].map((L) => `<button type="button" role="radio" aria-checked="${answers[i] === L}" class="cbt-opt ${answers[i] === L ? "on" : ""}" data-opt="${L}"><span class="cbt-l">${L}</span><span>${esc(q.options[L])}</span></button>`).join("")}
          </div>
        </div>
        <nav class="cbt-grid" aria-label="Jump to question">${qs.map((_, k) => `<button type="button" class="${k === i ? "cur" : ""} ${answers[k] ? "done" : ""}" data-go="${k}" aria-label="Question ${k + 1}${answers[k] ? ", answered" : ""}" ${k === i ? 'aria-current="true"' : ""}>${k + 1}</button>`).join("")}</nav>
        <footer class="cbt-foot">
          <button class="btn btn-ghost" data-c="prev" ${i === 0 ? "disabled" : ""}>Previous</button>
          <span class="cbt-hint">Keys: A–D to answer, ← → to move</span>
          ${i < qs.length - 1 ? `<button class="btn btn-primary" data-c="next">Next</button>` : `<button class="btn btn-primary" data-c="submit">Submit</button>`}
        </footer>
      </div>`;
    const sel = root.querySelector(".cbt-opt.on") || root.querySelector(".cbt-opt");
    sel && sel.focus();
  }

  function result() {
    finished = true;
    clearInterval(timer);
    const score = qs.reduce((n, q, k) => n + (answers[k] === q.answer ? 1 : 0), 0);
    const pct = Math.round((score / qs.length) * 100);
    root.innerHTML = `
      <div class="cbt-in">
        <header class="cbt-head"><div><p class="eyebrow">Result</p><h2 id="cbtTitle">${esc(exam.title)}</h2></div><button class="icon-btn" data-c="exit" aria-label="Close">${icon("x")}</button></header>
        <div class="cbt-body">
          <div class="cbt-score" role="status"><b>${score}/${qs.length}</b><span>${pct}%</span></div>
          <ol class="cbt-review">${qs.map((q, k) => {
            const ok = answers[k] === q.answer;
            return `<li class="${ok ? "ok" : "bad"}"><p>${esc(q.question)}</p><p class="cbt-r">${ok ? "Correct" : `Your answer: ${answers[k] ? esc(answers[k] + ". " + q.options[answers[k]]) : "none"}`} · Correct: ${esc(q.answer + ". " + q.options[q.answer])}</p><p class="cbt-x">${esc(q.explanation)}</p></li>`;
          }).join("")}</ol>
        </div>
        <footer class="cbt-foot"><button class="btn btn-ghost" data-c="retry">Try again</button><button class="btn btn-primary" data-c="exit">Done</button></footer>
      </div>`;
    root.querySelector(".cbt-score").setAttribute("tabindex", "-1");
    root.querySelector(".cbt-score").focus();
  }

  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); return finished || confirm("Leave this practice test? Your answers will be lost.") ? close() : null; }
    if (finished) return;
    if (e.target.matches("textarea,input")) return;
    const k = e.key.toUpperCase();
    if (["A", "B", "C", "D"].includes(k)) { answers[i] = k; question(); }
    else if (e.key === "ArrowRight" && i < qs.length - 1) { i++; question(); }
    else if (e.key === "ArrowLeft" && i > 0) { i--; question(); }
    else if (e.key === "Tab") {
      const f = [...root.querySelectorAll("button:not([disabled])")];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  }

  root.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.opt) { answers[i] = b.dataset.opt; question(); return; }
    if (b.dataset.go) { i = Number(b.dataset.go); question(); return; }
    const c = b.dataset.c;
    if (c === "next") { i++; question(); }
    if (c === "prev") { i--; question(); }
    if (c === "submit") {
      const blank = answers.filter((a) => !a).length;
      if (!blank || confirm(`${blank} question(s) unanswered. Submit anyway?`)) result();
    }
    if (c === "retry") { answers.fill(null); i = 0; left = Math.max(1, minutes || Math.ceil(qs.length * 1.2)) * 60; finished = false; start(); }
    if (c === "exit") { if (finished || confirm("Leave this practice test? Your answers will be lost.")) close(); }
  };

  function start() {
    question();
    clearInterval(timer);
    timer = setInterval(() => {
      left--;
      const t = root.querySelector("#cbtTime");
      if (t) t.textContent = fmt(Math.max(0, left));
      if (left <= 0) result();
    }, 1000);
  }

  document.body.classList.add("no-scroll");
  root.hidden = false;
  document.addEventListener("keydown", onKey);
  start();
  return true;
}

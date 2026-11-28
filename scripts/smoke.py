#!/usr/bin/env python3
"""TeachWave headless smoke + UX QA suite.

Starts the dev server in mock mode (real guard, fake OpenAI), then checks in Chrome:
  * every view at 320/375/768/1366 px, light and dark: no horizontal overflow,
    no console errors, layout shift (CLS) below 0.02, labelled controls
  * generate -> edit -> save -> export (docx, copy, print) flow
  * scheme week -> lesson note handoff, CBT practice by keyboard, tutor streaming
  * error states: API failure, malformed AI JSON, quota hit (429), offline,
    inline validation, personal-data warning, very long input
Usage: python3 scripts/smoke.py [--shots]   (--shots also writes docs/shots/*.webp)
"""
import os, subprocess, sys, time, json, zipfile, io, urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get("SMOKE_PORT", "8799"))
BASE = f"http://localhost:{PORT}/"
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
SHOTS = "--shots" in sys.argv
WIDTHS = [320, 375, 768, 1366]
VIEWS = ["", "#/lesson_note", "#/lesson_note?sample=1", "#/scheme?sample=1", "#/exam?sample=1", "#/differentiate?sample=1", "#/parent?sample=1", "#/tutor", "#/library"]
# External hosts are blocked in the sandbox; these messages are expected and not app errors.
IGNORE = ("net::ERR_", "Failed to load resource", "gstatic.com")

failures, passes = [], []
def check(name, ok, detail=""):
    (passes if ok else failures).append(name + (f" — {detail}" if detail and not ok else ""))
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail and not ok else ""))

def server():
    env = dict(os.environ, PORT=str(PORT), MOCK_DELAY="250")
    p = subprocess.Popen(["node", "scripts/dev-server.js", "--mock"], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(50):
        try:
            urllib.request.urlopen(BASE, timeout=1); return p
        except Exception: time.sleep(0.1)
    raise SystemExit("dev server did not start")

CLS_JS = """window.__cls=0;new PerformanceObserver(l=>{for(const e of l.getEntries()){if(!e.hadRecentInput)window.__cls+=e.value}}).observe({type:'layout-shift',buffered:true});"""
A11Y_JS = """() => {
  const bad=[];
  document.querySelectorAll('input,select,textarea').forEach(el=>{
    if(el.type==='hidden'||el.closest('[hidden]')||el.offsetParent===null&&el.type!=='radio'&&el.type!=='checkbox')return;
    const id=el.id; const lab=(id&&document.querySelector('label[for="'+id+'"]'))||el.closest('label')||el.getAttribute('aria-label');
    if(!lab)bad.push('unlabelled '+el.tagName+'#'+id+'[name='+el.name+']');});
  document.querySelectorAll('button,a[href]').forEach(el=>{
    if(el.offsetParent===null)return;
    const name=(el.getAttribute('aria-label')||el.textContent||el.title||'').trim();
    if(!name)bad.push('nameless '+el.tagName+'.'+el.className);});
  const ids={};document.querySelectorAll('[id]').forEach(e=>{ids[e.id]=(ids[e.id]||0)+1});
  Object.entries(ids).forEach(([k,v])=>{if(v>1)bad.push('duplicate id '+k)});
  return bad;}"""

def new_page(b, w, scheme="light", offline=False):
    ctx = b.new_context(viewport={"width": w, "height": 860}, color_scheme=scheme, accept_downloads=True, permissions=["clipboard-read", "clipboard-write"], service_workers="block")
    ctx.add_init_script(CLS_JS)
    pg = ctx.new_page()
    pg.errors = []
    pg.on("console", lambda m: pg.errors.append(m.text) if m.type == "error" and not any(s in m.text for s in IGNORE) else None)
    pg.on("pageerror", lambda e: pg.errors.append("pageerror: " + str(e)))
    return ctx, pg

def main():
    srv = server()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
            matrix(b)
            flow(b)
            states(b)
            keyboard(b)
            if SHOTS: shots(b)
            b.close()
    finally:
        srv.terminate()
    print(f"\n{len(passes)} passed, {len(failures)} failed")
    for f in failures: print("  FAIL", f)
    sys.exit(1 if failures else 0)

def matrix(b):
    for scheme in ("light", "dark"):
        for w in WIDTHS:
            ctx, pg = new_page(b, w, scheme)
            for v in VIEWS:
                pg.goto(BASE + v); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(450)
                tag = f"[{scheme} {w}px {v or 'landing'}]"
                sw = pg.evaluate("document.documentElement.scrollWidth"); cw = pg.evaluate("document.documentElement.clientWidth")
                check(f"no horizontal overflow {tag}", sw <= cw, f"{sw}>{cw}")
                cls = pg.evaluate("window.__cls")
                check(f"layout shift < 0.02 {tag}", cls < 0.02, f"CLS={cls:.3f}")
                if scheme == "light" and w in (375, 1366):
                    bad = pg.evaluate(A11Y_JS)
                    check(f"labelled controls, unique ids {tag}", not bad, "; ".join(bad[:4]))
                pg.goto("about:blank")
            check(f"no console errors [{scheme} {w}px]", not pg.errors, "; ".join(pg.errors[:3]))
            ctx.close()

def flow(b):
    ctx, pg = new_page(b, 1366)
    pg.goto(BASE + "#/lesson_note"); pg.wait_for_timeout(300)
    pg.fill("#f_subject", "Intermediate Science"); pg.select_option("#f_class_level", "JSS 1")
    pg.fill("#f_topic", "Separation of mixtures")
    pg.click("#genBtn")
    pg.wait_for_selector("#doc:not([hidden]) .d-title", timeout=8000)
    check("generate renders a structured lesson note", pg.locator(".d-step").count() >= 3)
    check("generated note auto-saved", "Saved" in pg.inner_text("#docToolbar"))
    # edit inline
    t = pg.locator('[data-path="summary"]'); t.click(); pg.keyboard.press("End"); pg.keyboard.type(" EDITED-BY-TEACHER")
    pg.wait_for_timeout(1200)
    recs = pg.evaluate("""() => new Promise(r=>{const q=indexedDB.open('teachwave');q.onsuccess=()=>{const t=q.result.transaction('docs').objectStore('docs').getAll();t.onsuccess=()=>r(t.result)}})""")
    check("inline edit persisted to IndexedDB", any("EDITED-BY-TEACHER" in (x["doc"]["summary"]) for x in recs))
    pg.check("#reviewed"); pg.wait_for_timeout(300)
    check("review footer updates", "reviewed by" in pg.inner_text(".d-foot"))
    # check-this
    if pg.locator("#checks input").count():
        pg.locator("#checks input").first.check(); check("check-this item can be ticked", True)
    # export docx
    with pg.expect_download() as dl:
        pg.click('[data-action="docx"]')
    data = open(dl.value.path(), "rb").read()
    z = zipfile.ZipFile(io.BytesIO(data)); names = z.namelist()
    check("docx export is a valid package", "word/document.xml" in names and z.testzip() is None)
    check("docx contains the edit", "EDITED-BY-TEACHER" in z.read("word/document.xml").decode())
    try:
        import docx as pydocx
        d = pydocx.Document(io.BytesIO(data)); check("docx opens in python-docx", len(d.paragraphs) > 10)
    except ImportError: pass
    pg.click('[data-action="copy"]'); pg.wait_for_timeout(200)
    clip = pg.evaluate("navigator.clipboard.readText()")
    check("copy produces plain text with headings", "BEHAVIOURAL OBJECTIVES" in clip)
    pg.emulate_media(media="print")
    check("print view hides app chrome", not pg.locator(".side").is_visible() and pg.locator("#doc").is_visible())
    pg.emulate_media(media="screen")
    # library
    pg.goto(BASE + "#/library"); pg.wait_for_timeout(400)
    check("library lists the saved note", pg.locator(".lib-card").count() >= 1)
    pg.fill("#libSearch", "zzzz-no-match"); pg.wait_for_timeout(200)
    check("library no-results state", pg.locator(".lib-none").is_visible())
    pg.click('[data-action="lib-clear"]'); pg.locator(".lib-open").first.click(); pg.wait_for_timeout(400)
    check("opening from library restores the edit", "EDITED-BY-TEACHER" in pg.inner_text("#doc"))
    # scheme -> note
    pg.goto(BASE + "#/scheme?sample=1"); pg.wait_for_selector(".d-week")
    pg.locator('[data-action="week-to-note"]').nth(3).click(); pg.wait_for_timeout(400)
    check("scheme week fills the lesson brief", pg.input_value("#f_topic") == "Separation of mixtures" and pg.input_value("#f_week") == "4")
    # exam key + version
    pg.goto(BASE + "#/exam?sample=1"); pg.wait_for_selector(".d-q")
    pg.click('[data-action="key"]'); check("answer key toggles on", pg.locator(".key-h").count() == 1)
    pg.select_option("#version", "support"); pg.wait_for_timeout(100)
    check("support version filters questions", pg.locator(".lvl-stretch").count() == 0 and pg.locator(".lvl-support").count() >= 1)
    # tutor streaming
    pg.goto(BASE + "#/tutor"); pg.fill("#composerInput", "How do I solve 2x = 6?"); pg.keyboard.press("Enter")
    pg.wait_for_selector('.msg.assistant .bubble:has-text("first step")', timeout=6000)
    check("tutor streams a Socratic reply", True)
    check("no console errors in main flow", not pg.errors, "; ".join(pg.errors[:3]))
    ctx.close()

def states(b):
    def gen(pg):
        pg.goto(BASE + "#/lesson_note"); pg.wait_for_timeout(200)
        pg.fill("#f_subject", "Maths"); pg.fill("#f_topic", "Fractions"); pg.click("#genBtn")

    for status, body, expect, name in [
        (502, {"error": "The AI service is unavailable right now. Please try again shortly.", "code": "upstream"}, "unavailable", "API failure shows error state with retry"),
        (429, {"error": "TeachWave has reached its free daily limit. It resets at midnight (UTC).", "code": "daily_cap"}, "daily limit", "quota hit shows limit state"),
        (200, None, "incomplete", "malformed JSON from API is handled"),
    ]:
        ctx, pg = new_page(b, 375)
        def handler(route, request=None, status=status, body=body):
            if body is None: route.fulfill(status=200, content_type="application/json", body="{oops")
            else: route.fulfill(status=status, content_type="application/json", body=json.dumps(body), headers={"X-TeachWave-Remaining-Today": "0"} if status == 429 else {})
        pg.route("**/api/generate", handler)
        gen(pg); pg.wait_for_selector(".err-state", timeout=5000)
        txt = pg.inner_text(".err-state").lower()
        check(name, expect in txt, txt[:120])
        if status == 429: check("quota hides retry button", pg.locator('.err-state [data-action="retry"]').count() == 0)
        if status == 502: check("retry button present", pg.locator('.err-state [data-action="retry"]').count() == 1)
        ctx.close()

    # server-side malformed model JSON via mock env is covered by node tests; here: offline
    ctx, pg = new_page(b, 375); pg.goto(BASE + "#/lesson_note"); pg.wait_for_timeout(200)
    ctx.set_offline(True); pg.evaluate("window.dispatchEvent(new Event('offline'))")
    pg.fill("#f_subject", "Maths"); pg.fill("#f_topic", "Fractions"); pg.click("#genBtn"); pg.wait_for_timeout(300)
    check("offline: generate shows offline state", "offline" in pg.inner_text(".err-state").lower())
    check("offline chip visible", pg.locator("#offlineChip").is_visible())
    ctx.set_offline(False); ctx.close()

    ctx, pg = new_page(b, 1366); pg.goto(BASE + "#/lesson_note"); pg.wait_for_timeout(200)
    pg.click("#genBtn"); pg.wait_for_timeout(150)
    check("inline validation marks required fields", pg.get_attribute("#f_subject", "aria-invalid") == "true" and pg.locator("#f_subject_e").is_visible())
    check("focus moves to first invalid field", pg.evaluate("document.activeElement.id") == "f_subject")
    pg.fill("#f_subject", "Maths"); pg.wait_for_timeout(50)
    check("error clears while typing", pg.locator("#f_subject_e").is_hidden())
    pg.fill("#f_topic", "Fractions"); pg.fill("#f_teacher_notes", "Call Amaka's mum on 08031234567")
    pg.click("#genBtn"); pg.wait_for_timeout(150)
    check("personal-data warning blocks send", "phone number" in pg.inner_text("#formErr"))
    long = "x" * 5000
    pg.fill("#f_teacher_notes", long); pg.wait_for_timeout(50)
    check("very long input is capped by maxlength", len(pg.input_value("#f_teacher_notes")) == 1500)
    check("character counter warns near limit", "near" in (pg.get_attribute("#f_teacher_notes_c", "class") or ""))
    # direct API: oversize body is refused by the server guard
    r = pg.evaluate("""async()=>{const r=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tool:'differentiate',input:{source_text:'y'.repeat(20000)}})});return [r.status,(await r.json()).code]}""")
    check("server refuses oversize request (413)", r == [413, "too_large"], str(r))
    r = pg.evaluate("""async()=>{const r=await fetch('/api/generate',{method:'GET'});return r.status}""")
    check("server refuses GET (403 no-origin / 405)", r in (403, 405), str(r))
    ctx.close()

def keyboard(b):
    ctx, pg = new_page(b, 1366); pg.goto(BASE); pg.wait_for_timeout(300)
    pg.keyboard.press("Tab")
    check("skip link is first focusable", pg.evaluate("document.activeElement.className") == "skip")
    pg.goto(BASE + "#/lesson_note"); pg.wait_for_timeout(300)
    pg.focus("#f_subject"); pg.keyboard.type("Intermediate Science")
    for _ in range(2): pg.keyboard.press("Tab")
    pg.keyboard.press("Tab"); pg.keyboard.type("Mixtures")
    pg.focus("#genBtn"); pg.keyboard.press("Enter")
    pg.wait_for_selector("#doc:not([hidden]) .d-title", timeout=8000)
    check("generate works by keyboard", True)
    check("focus moves to the document after generating", pg.evaluate("document.activeElement.id") == "doc")
    pg.goto(BASE + "#/exam?sample=1"); pg.wait_for_selector(".d-q")
    pg.focus('[data-action="cbt"]'); pg.keyboard.press("Enter"); pg.wait_for_selector(".cbt-opt")
    check("CBT opens as modal dialog", pg.get_attribute("#cbt", "aria-modal") == "true")
    for k in ["b", "ArrowRight", "c", "ArrowRight", "b", "ArrowRight", "c", "ArrowRight", "a"]: pg.keyboard.press(k)
    pg.once("dialog", lambda d: d.accept())
    pg.click('[data-c="submit"]'); pg.wait_for_selector(".cbt-score")
    check("CBT keyboard answers score 5/5", "5/5" in pg.inner_text(".cbt-score"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
    check("Escape closes CBT and returns focus", pg.locator("#cbt").is_hidden() and pg.evaluate("document.activeElement.dataset.action") == "cbt")
    pg.click('[data-action="settings"] >> nth=0'); pg.wait_for_timeout(100)
    check("settings opens as modal dialog", pg.evaluate("document.querySelector('#settings').open"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
    check("Escape closes settings", not pg.evaluate("document.querySelector('#settings').open"))
    check("no console errors in keyboard pass", not pg.errors, "; ".join(pg.errors[:3]))
    ctx.close()

def shots(b):
    from PIL import Image
    out = os.path.join(ROOT, "docs", "shots"); os.makedirs(out, exist_ok=True)
    plan = [("landing", "", 1366, "light", 860), ("lesson-note", "#/lesson_note?sample=1", 1366, "light", 860),
            ("exam-dark", "#/exam?sample=1", 1366, "dark", 860), ("mobile-note", "#/lesson_note?sample=1", 390, "light", 844),
            ("mobile-cbt", "#/exam?sample=1", 390, "dark", 844), ("scheme", "#/scheme?sample=1", 1366, "light", 860)]
    for name, route, w, scheme, h in plan:
        ctx, pg = new_page(b, w, scheme); pg.set_viewport_size({"width": w, "height": h})
        pg.goto(BASE + route); pg.wait_for_timeout(900)
        if name == "mobile-cbt":
            pg.click('[data-action="cbt"]'); pg.wait_for_timeout(200); pg.keyboard.press("b")
        png = os.path.join("/tmp", name + ".png"); pg.screenshot(path=png)
        Image.open(png).save(os.path.join(out, name + ".webp"), "WEBP", quality=78, method=6)
        ctx.close()
    print("screenshots written to docs/shots/")

if __name__ == "__main__":
    main()

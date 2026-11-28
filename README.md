# TeachWave AI

**Lesson notes your school will sign. Drafted in minutes, on a few kilobytes of data.**

TeachWave is an open-source teaching co-pilot for Nigerian and other African
classrooms. It drafts the documents schools actually ask for:

- lesson notes in the Nigerian format
- schemes of work
- WAEC, NECO and BECE-style exams with marking schemes

The teacher reviews, edits and signs off every draft. TeachWave works offline,
prints cleanly and shares to WhatsApp.

[Live app](https://teach-wave-ai.vercel.app) · [GitHub Pages mirror](https://danieldave.github.io/Teach-Wave-AI/) · [Security](SECURITY.md) · [Deploy](DEPLOY.md) · [QA checklist](docs/QA-CHECKLIST.md) · [Changelog](CHANGELOG.md)

<p align="center">
  <img src="docs/shots/landing.webp" alt="TeachWave landing page" width="49%">
  <img src="docs/shots/lesson-note.webp" alt="Lesson note workspace with an editable Nigerian-format note" width="49%">
</p>
<p align="center">
  <img src="docs/shots/exam-dark.webp" alt="Exam builder in dark mode with levels and answer key" width="49%">
  <img src="docs/shots/scheme.webp" alt="Scheme of work, week by week, with a button to write each week's note" width="49%">
</p>
<p align="center">
  <img src="docs/shots/mobile-note.webp" alt="Lesson note on a phone" width="24%">
  <img src="docs/shots/mobile-cbt.webp" alt="Offline CBT practice on a phone" width="24%">
</p>

## What it does

| Tool | What you get |
|---|---|
| **Lesson note** | Nigerian format by default: week, date, class, subject, topic, sub-topic, duration, age; behavioural objectives; instructional materials; previous knowledge; set induction; presentation steps with teacher and student activities; board summary; evaluation; summary; assignment; and differentiation. You can switch to British, US or IB headings. |
| **Scheme of work** | A full term, week by week. **One tap turns any week into a lesson-note brief.** |
| **Exams and CBT practice** | WAEC, NECO, BECE, Common Entrance or class-test style. Objectives (A–D) and theory questions, each tagged *support*, *core* or *stretch*, so you can print three versions. There's a separate answer key and marking scheme, and TeachWave **checks that the marking points add up**. Any objective paper becomes a **timed, offline CBT practice** on a phone. |
| **Differentiate** | Rewrites any passage for a reading level, with key vocabulary, comprehension questions, a special-needs support note and dyslexia-friendly print tips. |
| **Parents** | Explains the homework in plain English, Yorùbá, Hausa, Igbo, Nigerian Pidgin or French. It includes a ready-to-send WhatsApp message and an English gloss so the teacher can check it. |
| **Student tutor** | A Socratic tutor that streams its replies and guides with hints. It is instructed never to give final answers, and it's labelled that way. |
| **Library** | Offline-first in IndexedDB, with search, type filters, tags and duplicating. Firestore cloud sync with Google sign-in is optional. |

Every document is **editable inline**. Edits save automatically, and the same
content goes to print/PDF, Word (.docx), copy, WhatsApp, the share sheet and
read-aloud.

## Why it's different

This was researched in November 2026 (sources below).

1. **Curriculum-true for Nigeria.** Global suites (MagicSchool, Brisk, Gemini in
   Classroom, Khanmigo) are excellent but US-first, and several free offers are
   US-only. The 2025 national curriculum revision added subjects such as Digital
   Technologies, Nigerian History and trade subjects, and it is being phased in
   class by class through 2026. TeachWave's subject list and prompts follow it, and
   its documents use the headings Nigerian schools and inspectors expect.
2. **Built for the CBT shift.** WAEC and NECO moved their papers to
   computer-based testing in 2026. TeachWave turns any objective paper into
   on-device CBT practice that runs offline.
3. **Low-data by design.** Mobile data took a large share of household income in
   2026, so every byte counts:
   - A lesson note is about 6 KB of JSON on the wire.
   - The whole app shell is about 46 KB gzipped and is cached by the service worker.
   - There are no images, web fonts, CDNs or trackers.
   - A live counter shows the data used this session.
4. **The teacher stays in charge.** Following UNESCO's human-centred AI
   competency framework for teachers:
   - Everything is editable before export.
   - A **"Check this"** panel lists facts to verify, plus automatic arithmetic checks.
   - The **"AI-assisted, reviewed by teacher"** footer updates when the teacher ticks
     *reviewed*.
5. **Safe by default.**
   - Learners' personal data is blocked before sending.
   - Content rules are age-appropriate.
   - The API has an origin allow-list, per-IP and global daily limits, and a kill
     switch. See [SECURITY.md](SECURITY.md).

### How it compares (honestly)

| | TeachWave | Global AI suites (MagicSchool, Brisk, Gemini in Classroom) | General chatbots |
|---|---|---|---|
| Nigerian lesson-note format by default | Yes | With prompting | With prompting |
| Scheme to lesson note in one tap | Yes | Partly | No |
| WAEC, NECO and BECE style with checked marking scheme | Yes | General quizzes | Unchecked |
| Offline CBT practice | Yes | No | No |
| Parent notes in Yorùbá, Hausa, Igbo, Pidgin | Yes | Varies | Varies |
| Works offline and on low data | Yes | Needs connection | Needs connection |
| Breadth of tools and LMS integrations | Small, focused | **Very broad** | Broad |
| Rubric grading and student analytics | Not yet | **Yes** | No |

Local tools such as EduPlanNG and the TRCN and GMind platform also produce
NERDC-aligned notes. TeachWave's angle is low data, offline use, transparent
teacher review and open source. TeachWave is a young project: there are no user
numbers or awards to claim, and the drafts still need a teacher's eye.

## Design decisions

- **No cover-image generation.** v1 had an `/api/cover` endpoint, and image models
  cost money and data. Library cards now get a designed CSS cover, coloured by
  subject with a pattern and the subject initial. It costs nothing, weighs zero
  bytes on the network and is accessible. The endpoint has been removed.
- **One API endpoint, no free-form prompts.** `POST /api/generate {tool, input}`.
  The server validates typed fields and builds the prompt, and the response uses
  **OpenAI Structured Outputs** (strict JSON schema). That's why documents render
  reliably as sections. The tutor **streams** plain text, with a JSON fallback.
- **Zero runtime dependencies.** The Word export is a 3 KB self-hosted `.docx`
  writer, and the zip writer is ~100 lines. Firebase loads lazily, only when a
  teacher turns on sync.
- **Design system.** Tokens follow the Olusoji Design System naming (`--bg`,
  `--surface`, `--text`, `--accent`, radii, easing). TeachWave's own identity is
  Adire indigo with marigold, a paper canvas and serif document titles.

## Accessibility

- WCAG AA colour contrast in light and dark.
- A skip link, landmarks and a focus-visible style everywhere.
- Focus moves to the view title on navigation and to the document after
  generating.
- Forms:
  - every control is labelled
  - inline validation with `aria-invalid` and messages tied to each field
  - focus moves to the first error
  - live character counters
- The CBT is fully keyboard-driven: A–D answers, arrow keys move, Esc exits, focus
  is trapped and returned.
- Settings for text size (3 steps), dyslexia-friendly text, reduced motion
  (follows the OS by default) and low-data mode.
- **Read aloud** uses the device's speech engine and prefers an en-NG voice.

## Run it

```bash
npm run dev:mock     # http://localhost:8787 with a fake AI (no key needed)
npm test             # 52 unit/API tests (node:test)
python3 scripts/smoke.py   # 212 headless-Chrome checks (needs `pip install playwright`)
```

Deployment, environment variables and Firebase steps are in [DEPLOY.md](DEPLOY.md).

## Project layout

```
index.html              landing + app shell (strict CSP)
assets/css/app.css      design system and all styles (incl. print)
assets/js/              ES modules: main, api, render, docx, zip, cbt, store, sync, icons
assets/samples/         schema-valid sample documents (demo, mock API, tests)
api/generate.js         the one serverless function
api/_lib/               guard (origin, limits, cap, kill switch), OpenAI client, tool schemas and prompts
firestore.rules         owner-only data rules
scripts/                dev server (with mock AI) and Playwright smoke suite
test/                   node:test suites
```

## Sources behind the product decisions

- MagicSchool product updates, 2026: https://help.magicschool.ai/en/articles/12386023-what-s-new-tools-features
- Google Gemini and Classroom for education, ISTE 2026: https://blog.google/products-and-platforms/products/education/iste-2026-educator-updates/
- ChatGPT for Teachers (free for verified US K-12 until June 2027): https://openai.com/blog/chatgpt-for-teachers
- Khanmigo for Teachers, free via Microsoft: https://blog.khanacademy.org/?p=16370
- FG curriculum overhaul, Sept 2025 (subjects, trade subjects): https://education.gov.ng/wp-content/uploads/2025/09/FG-OVERHAULS-CURRICULUM-1.pdf
- WAEC and NECO move to CBT, 2026: https://allafrica.com/stories/202509040040.html
- TRCN standardised and AI-generated lesson plans: https://von.gov.ng/nigeria-moves-to-standardise-lesson-plans-for-teachers/
- EduPlanNG (local NERDC tool): https://www.producthunt.com/p/eduplanng
- Nigerian data spending, Q1 2026: https://businessday.ng/technology/article/nigerians-spent-nearly-one-fifth-of-poverty-income-on-data-in-q1/
- UNESCO AI competency framework for teachers: https://www.cedefop.europa.eu/en/node/157947
- Nigerian lesson-note format reference: https://monoed-astro-blog.pages.dev/blog/how-to-write-lesson-note-for-secondary-school-in-nigeria
- OpenAI GPT-6 Luna model page: https://developers.openai.com/api/docs/models/gpt-6-luna

## License

MIT. Built in Nigeria by [@danieldave](https://github.com/danieldave).

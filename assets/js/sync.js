// Optional cloud backup via Firebase (Google sign-in + Firestore users/{uid}/docs).
// Loaded lazily only when the teacher turns sync on, so nothing extra downloads otherwise.
import { FIREBASE, FIREBASE_SDK } from "./config.js";

let fb = null;
async function load() {
  if (fb) return fb;
  const [app, auth, fs] = await Promise.all([
    import(`${FIREBASE_SDK}/firebase-app.js`),
    import(`${FIREBASE_SDK}/firebase-auth.js`),
    import(`${FIREBASE_SDK}/firebase-firestore.js`),
  ]);
  const a = app.initializeApp(FIREBASE);
  fb = { auth, fs, A: auth.getAuth(a), D: fs.getFirestore(a) };
  return fb;
}

export async function signIn() {
  const { auth, A } = await load();
  const res = await auth.signInWithPopup(A, new auth.GoogleAuthProvider());
  return res.user;
}
export async function signOut() {
  if (!fb) return;
  await fb.auth.signOut(fb.A);
}
export async function currentUser() {
  const { auth, A } = await load();
  return new Promise((r) => { const u = auth.onAuthStateChanged(A, (x) => { u(); r(x); }); });
}

const toRemote = (rec) => ({
  type: String(rec.type).slice(0, 24),
  title: String(rec.title || "Untitled").slice(0, 200),
  subject: String(rec.subject || "").slice(0, 80),
  klass: String(rec.klass || "").slice(0, 40),
  tags: (rec.tags || []).slice(0, 12).map((t) => String(t).slice(0, 30)),
  json: JSON.stringify(rec),
  v: 1,
  reviewed: !!rec.reviewed,
  updatedAt: new Date(rec.updatedAt || Date.now()),
});

/** Two-way merge by updatedAt. Returns { pushed, pulled }. */
export async function syncAll(local, save) {
  const { fs, A, D } = await load();
  const u = A.currentUser;
  if (!u) throw new Error("Not signed in");
  const col = fs.collection(D, "users", u.uid, "docs");
  const snap = await fs.getDocs(col);
  const remote = new Map();
  snap.forEach((d) => { try { remote.set(d.id, JSON.parse(d.data().json)); } catch {} });
  let pushed = 0, pulled = 0;
  for (const rec of local) {
    const r = remote.get(rec.id);
    if (!r || (rec.updatedAt || 0) > (r.updatedAt || 0)) {
      const data = toRemote(rec);
      if (data.json.length > 200000) continue;
      await fs.setDoc(fs.doc(D, "users", u.uid, "docs", rec.id), data);
      pushed++;
    }
    remote.delete(rec.id);
  }
  for (const r of remote.values()) { await save(r); pulled++; }
  return { pushed, pulled };
}

export async function removeRemote(id) {
  if (!fb || !fb.A.currentUser) return;
  try { await fb.fs.deleteDoc(fb.fs.doc(fb.D, "users", fb.A.currentUser.uid, "docs", id)); } catch {}
}

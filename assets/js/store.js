// Offline-first library in IndexedDB (falls back to localStorage).
const DB = "teachwave";
const STORE = "docs";
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    if (!("indexedDB" in self)) return resolve(null);
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const s = req.result.createObjectStore(STORE, { keyPath: "id" });
      s.createIndex("updatedAt", "updatedAt");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
  return dbp;
}

const LS = "tw.docs";
const lsAll = () => { try { return JSON.parse(localStorage.getItem(LS) || "[]"); } catch { return []; } };
const lsSave = (list) => localStorage.setItem(LS, JSON.stringify(list));

function tx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const s = t.objectStore(STORE);
    const out = fn(s);
    t.oncomplete = () => resolve(out && "result" in out ? out.result : out);
    t.onerror = () => reject(t.error);
  });
}

export async function all() {
  const db = await open();
  const list = db ? await tx(db, "readonly", (s) => s.getAll()) : lsAll();
  return (list || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}
export async function get(id) {
  const db = await open();
  return db ? tx(db, "readonly", (s) => s.get(id)) : lsAll().find((d) => d.id === id);
}
export async function put(rec) {
  rec.updatedAt = rec.updatedAt || Date.now();
  const db = await open();
  if (db) return tx(db, "readwrite", (s) => s.put(rec));
  const list = lsAll().filter((d) => d.id !== rec.id);
  list.push(rec);
  lsSave(list);
}
export async function remove(id) {
  const db = await open();
  if (db) return tx(db, "readwrite", (s) => s.delete(id));
  lsSave(lsAll().filter((d) => d.id !== id));
}
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

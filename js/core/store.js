// Persistence: async key-value store by kind. IndexedDB -> localStorage -> memory (automatic fallback).
// Works in the browser and under Node (memory backend). No dependencies.

export const KINDS = ['item', 'log', 'day', 'game', 'fav', 'meta']
export const DEFAULT_SETTINGS = {
  band: 1400, speed: 'all', minutes: 30, goalItems: 20, repertoire: { w: [], b: [] }, profile: 'club', sound: false
}
const LS_PREFIX = 'naqla.a.'
const clone = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)))

// ---- backends: { name, get, put, del, entries(kind)->[[id,value]], clear(kind) } (all async)
export function memoryBackend() {
  const m = Object.fromEntries(KINDS.map(k => [k, new Map()]))
  return {
    name: 'memory',
    async get(k, id) { return clone(m[k].get(String(id))) },
    async put(k, id, v) { m[k].set(String(id), clone(v)) },
    async del(k, id) { m[k].delete(String(id)) },
    async entries(k) { return [...m[k]].map(([id, v]) => [id, clone(v)]) },
    async clear(k) { m[k].clear() }
  }
}

export function localStorageBackend(ls) {
  const pre = k => `${LS_PREFIX}${k}.`
  const keysOf = k => { const out = []; for (let i = 0; i < ls.length; i++) { const key = ls.key(i); if (key && key.startsWith(pre(k))) out.push(key) } return out }
  return {
    name: 'localStorage',
    async get(k, id) { const r = ls.getItem(pre(k) + id); return r == null ? undefined : JSON.parse(r) },
    async put(k, id, v) { ls.setItem(pre(k) + id, JSON.stringify(v)) },
    async del(k, id) { ls.removeItem(pre(k) + id) },
    async entries(k) { return keysOf(k).map(key => [key.slice(pre(k).length), JSON.parse(ls.getItem(key))]) },
    async clear(k) { keysOf(k).forEach(key => ls.removeItem(key)) }
  }
}

const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })

export async function idbBackend(idb, dbName = 'naqla-academy') {
  const db = await new Promise((res, rej) => {
    const o = idb.open(dbName, 1)
    o.onupgradeneeded = () => { for (const k of KINDS) if (!o.result.objectStoreNames.contains(k)) o.result.createObjectStore(k) }
    o.onsuccess = () => res(o.result)
    o.onerror = () => rej(o.error)
    o.onblocked = () => rej(new Error('idb blocked'))
  })
  const os = (k, mode) => db.transaction(k, mode).objectStore(k)
  return {
    name: 'indexedDB',
    get: async (k, id) => req(os(k, 'readonly').get(String(id))),
    put: async (k, id, v) => { await req(os(k, 'readwrite').put(clone(v), String(id))) },
    del: async (k, id) => { await req(os(k, 'readwrite').delete(String(id))) },
    async entries(k) {
      const s = os(k, 'readonly')
      const [keys, vals] = await Promise.all([req(s.getAllKeys()), req(s.getAll())])
      return keys.map((key, i) => [key, vals[i]])
    },
    clear: async k => { await req(os(k, 'readwrite').clear()) }
  }
}

async function autoBackend() {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB) {
      const b = await idbBackend(indexedDB)
      await b.put('meta', '__probe', 1); await b.del('meta', '__probe')
      return b
    }
  } catch { /* fall through */ }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const ls = window.localStorage
      ls.setItem('naqla.a.__probe', '1'); ls.removeItem('naqla.a.__probe')
      return localStorageBackend(ls)
    }
  } catch { /* fall through */ }
  return memoryBackend()
}

// backend: a backend object, a Promise of one, or undefined (auto-detect)
export function createStore(backend) {
  let be = null
  let settings = clone(DEFAULT_SETTINGS)
  const mergeSettings = (base, patch) => {
    const out = { ...base, ...patch }
    if (patch && patch.repertoire) out.repertoire = { ...base.repertoire, ...patch.repertoire }
    return out
  }
  const checkKind = k => { if (!KINDS.includes(k)) throw new Error('unknown store kind: ' + k) }
  const st = {
    get backend() { return be ? be.name : null },
    get settings() { return settings },
    async get(k, id) { await st.ready; checkKind(k); return be.get(k, id) },
    async put(k, id, v) { await st.ready; checkKind(k); await be.put(k, id, v); return v },
    async del(k, id) { await st.ready; checkKind(k); await be.del(k, id) },
    async all(k) { await st.ready; checkKind(k); return (await be.entries(k)).map(e => e[1]) },
    async keys(k) { await st.ready; checkKind(k); return (await be.entries(k)).map(e => e[0]) },
    async entries(k) { await st.ready; checkKind(k); return be.entries(k) },
    async clear(k) { await st.ready; checkKind(k); await be.clear(k) },
    async saveSettings(patch) {
      await st.ready
      settings = mergeSettings(settings, patch || {})
      await be.put('meta', 'settings', settings)
      return settings
    },
    async exportAll() {
      await st.ready
      const data = {}
      for (const k of KINDS) data[k] = Object.fromEntries(await be.entries(k))
      return { app: 'naqla', format: 1, at: new Date().toISOString(), data }
    },
    // Replaces everything with the backup. Accepts an object or a JSON string. Returns counts per kind.
    async importAll(json) {
      await st.ready
      const obj = typeof json === 'string' ? JSON.parse(json) : json
      if (!obj || obj.app !== 'naqla' || !obj.data) throw new Error('not a naqla backup')
      const counts = {}
      for (const k of KINDS) {
        await be.clear(k)
        const rows = Object.entries(obj.data[k] || {})
        for (const [id, v] of rows) await be.put(k, id, v)
        counts[k] = rows.length
      }
      const s = await be.get('meta', 'settings')
      settings = mergeSettings(clone(DEFAULT_SETTINGS), s || {})
      return counts
    }
  }
  st.ready = Promise.resolve(backend || autoBackend()).then(async b => {
    be = b
    const s = await be.get('meta', 'settings')
    settings = mergeSettings(clone(DEFAULT_SETTINGS), s || {})
    return true
  })
  return st
}

// Lazy default singleton so importing the module never touches storage by itself.
let _default = null
export const store = new Proxy({}, {
  get(_, prop) { _default ||= createStore(); const v = _default[prop]; return typeof v === 'function' ? v.bind(_default) : v }
})
export default store

// Legacy migration (DATA_SCHEMA §5). opts: { localStorage, courseLoader(slug)->course, manifest?, store?, now? }
// manifest is needed to map the legacy course index to a slug; falls back to courseLoader.manifest.
const STAGE_DAYS = [1, 3, 7, 14, 30]
export async function migrateLegacy({ localStorage: ls, courseLoader, manifest, store: st = store, now = new Date() } = {}) {
  await st.ready
  const prev = await st.get('meta', 'migration')
  if (prev) return { lines: prev.lines, items: prev.items, days: prev.days, skipped: prev.skipped, already: true }
  const raw1 = ls?.getItem('naqla.v1') ?? null
  const rawF = ls?.getItem('fried46-v1') ?? null
  if (raw1 == null && rawF == null) return { lines: 0, items: 0, days: 0, skipped: 0 }
  const parse = r => { try { return r == null ? null : JSON.parse(r) } catch { return null } }
  const v1 = parse(raw1), f46 = parse(rawF)
  const nowMs = +new Date(now), nowIso = new Date(nowMs).toISOString()
  if (ls.getItem('naqla.legacy-backup') == null) {
    ls.setItem('naqla.legacy-backup', JSON.stringify({ at: nowIso, 'naqla.v1': raw1, 'fried46-v1': rawF }))
  }
  manifest ||= courseLoader?.manifest
  const results = { ...(v1?.results || {}) }
  if (f46 && typeof f46 === 'object') {
    for (const [i, v] of Object.entries(f46)) { const key = '0-' + i; if (!(key in results)) results[key] = { clean: v?.clean || 0, wrong: v?.wrong || 0 } }
  }
  const courses = new Map()
  const loadCourse = async ci => {
    if (courses.has(ci)) return courses.get(ci)
    const mc = manifest?.courses?.find(c => c.legacy === ci)
    let c = null
    if (mc) { try { c = await courseLoader(mc.slug) } catch { c = null } }
    courses.set(ci, c); return c
  }
  const parseDate = v => { if (v == null || v === '') return null; const t = +new Date(v); return Number.isFinite(t) ? t : null }
  const evid = new Map()   // posId -> best evidence
  let lines = 0, skipped = 0
  for (const [key, r] of Object.entries(results)) {
    const [ci, li] = key.split('-').map(Number)
    const course = await loadCourse(ci)
    const line = course?.lines?.find(l => l.legacy === key)
    if (!line || !r) { skipped++; continue }
    lines++
    const clean = r.clean || 0, wrong = r.wrong || 0
    let level = 0
    if (clean > 0) level = 3; else if (r.finished) level = 1
    const stage = clamp(Math.round(r.stage || 1), 1, 5)
    const s = level === 3 ? STAGE_DAYS[stage - 1] : null
    const dueMs = level === 3 ? (parseDate(r.due) ?? nowMs + s * 86400000) : null
    const lastMs = parseDate(r.last)
    const studentPly = ply => (course.color === 'w') === (ply % 2 === 0)
    const miss = Number.isInteger(r.miss) ? r.miss : null
    for (let ply = 0; ply < line.moves.length; ply++) {
      if (!studentPly(ply)) continue
      const id = 'pos:' + line.keys[ply]
      const e = evid.get(id) || { level: 0, dueMs: null, lastMs: null, s: null, attempts: 0, correct: 0, wrong: 0, miss: false }
      if (level > e.level) e.level = level
      if (dueMs != null && (e.dueMs == null || dueMs > e.dueMs)) { e.dueMs = dueMs; e.s = s }
      if (lastMs != null && (e.lastMs == null || lastMs > e.lastMs)) e.lastMs = lastMs
      e.attempts = Math.max(e.attempts, clean + wrong); e.correct = Math.max(e.correct, clean); e.wrong = Math.max(e.wrong, wrong)
      if (miss === ply) e.miss = true
      evid.set(id, e)
    }
  }
  let items = 0
  for (const [id, e] of evid) {
    if (e.level === 0 && !e.miss) continue
    const old = await st.get('item', id)
    const level = Math.max(e.level, old?.level || 0)
    const real = old && old.reps > 0 && !old.legacy
    const item = {
      id, skill: old?.skill || 'recall', level,
      attempts: Math.max(e.attempts, old?.attempts || 0), correct: Math.max(e.correct, old?.correct || 0), wrong: Math.max(e.wrong, old?.wrong || 0),
      hints: old?.hints || [0, 0, 0, 0], ms: old?.ms || [],
      s: real ? old.s : (e.s ?? old?.s ?? null), d: real ? old.d : (e.s != null ? 5 : (old?.d ?? null)),
      reps: Math.max(old?.reps || 0, e.level >= 3 ? 1 : 0), lapses: Math.max(old?.lapses || 0, e.miss ? 1 : 0),
      last: old?.last || (e.lastMs != null ? new Date(e.lastMs).toISOString() : null),
      due: null, confused: old?.confused || {}, ver: old?.ver || 'legacy', state: e.level >= 3 ? 2 : 0
    }
    let dueMs = e.dueMs
    if (old?.due && (dueMs == null || +new Date(old.due) > dueMs)) dueMs = +new Date(old.due)
    if (e.miss) { dueMs = nowMs; item.state = 3 }
    item.due = dueMs != null ? new Date(dueMs).toISOString() : null
    // FSRS needs a `last` to treat the seeded stability as a real card: back-date it from the due date.
    if (!item.last && item.due && item.s > 0 && !e.miss) item.last = new Date(+new Date(item.due) - item.s * 86400000).toISOString()
    if (e.lastMs != null && old?.lastOk == null) item.lastOk = new Date(e.lastMs).toISOString()
    else if (old?.lastOk) item.lastOk = old.lastOk
    await st.put('item', id, item)
    items++
  }
  let days = 0
  const rawDays = v1?.days
  if (rawDays && typeof rawDays === 'object') {
    for (const [k, v] of Object.entries(rawDays)) {
      const t = +new Date(k)
      if (!Number.isFinite(t)) continue
      const id = /^\d{4}-\d{2}-\d{2}$/.test(k) ? k : new Date(t).toISOString().slice(0, 10)
      if (await st.get('day', id)) continue
      const n = typeof v === 'number' ? v : (v?.lines ?? v?.n ?? null)
      await st.put('day', id, { id, minutes: null, right: v?.right ?? 0, wrong: v?.wrong ?? 0, items: [], bySkill: {}, legacyLines: n, legacy: true })
      days++
    }
  }
  const rec = { at: nowIso, lines, items, days, skipped, v: 1 }
  await st.put('meta', 'migration', rec)
  return { lines, items, days, skipped }
}

function clamp(x, a, b) { return Math.min(b, Math.max(a, x)) }

// Completed lines from the old site (DATA_SCHEMA §5, "Completed lines"): a legacy result with clean > 0 on a line that still exists
// and is verified becomes a done line. Runs once (meta/doneBackfill), reads naqla.v1 / fried46-v1 or, if they are gone,
// the copy in naqla.legacy-backup. Loads a course file only when that course has such a result. Never throws.
export async function backfillDoneLines({ localStorage: ls, courseLoader, manifest, store: st = store, now = new Date() } = {}) {
  try {
    await st.ready
    if (await st.get('meta', 'doneBackfill')) return { marked: 0, already: true }
    const parse = r => { try { return r == null ? null : JSON.parse(r) } catch { return null } }
    let bk = null
    try { bk = parse(ls?.getItem('naqla.legacy-backup')) } catch { bk = null }
    const live = k => { try { return ls?.getItem(k) ?? null } catch { return null } }
    const v1 = parse(live('naqla.v1') ?? bk?.['naqla.v1'])
    const f46 = parse(live('fried46-v1') ?? bk?.['fried46-v1'])
    const nowIso = new Date(now).toISOString()
    const results = { ...(v1?.results || {}) }
    if (f46 && typeof f46 === 'object') {
      for (const [i, v] of Object.entries(f46)) { const key = '0-' + i; if (!(key in results)) results[key] = { clean: v?.clean || 0, wrong: v?.wrong || 0 } }
    }
    manifest ||= courseLoader?.manifest
    const byCourse = new Map()
    for (const [key, r] of Object.entries(results)) {
      if (!r || !(r.clean > 0)) continue
      const ci = Number(key.split('-')[0])
      if (!byCourse.has(ci)) byCourse.set(ci, [])
      byCourse.get(ci).push([key, r])
    }
    let marked = 0, failed = false
    if (byCourse.size) {
      const rec = (await st.get('meta', 'doneLines')) || { id: 'doneLines', lines: {} }
      rec.id = 'doneLines'; rec.lines ||= {}
      for (const [ci, rows] of byCourse) {
        const mc = manifest?.courses?.find(c => c.legacy === ci)
        if (!mc) continue
        let course = null
        try { course = await courseLoader(mc.slug) } catch { course = null }
        if (!course?.lines) { failed = true; continue }
        for (const [key, r] of rows) {
          const line = course.lines.find(l => l.legacy === key)
          if (!line || line.status !== 'verified' || rec.lines[line.id]) continue
          const t = r.last == null || r.last === '' ? NaN : +new Date(r.last)
          const iso = Number.isFinite(t) ? new Date(t).toISOString() : nowIso
          rec.lines[line.id] = { slug: course.slug || mc.slug, at: iso, last: iso, clean: Math.max(1, Math.round(r.clean)) }
          marked++
        }
      }
      if (marked) await st.put('meta', 'doneLines', rec)
    }
    if (!failed) await st.put('meta', 'doneBackfill', { at: nowIso, marked, v: 1 })
    return { marked }
  } catch { return { marked: 0, error: true } }
}

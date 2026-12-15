// Data loaders (lazy, cached in memory, 404-tolerant) + graph helpers. See DATA_SCHEMA.md.
const cache = new Map()
const base = new URL('../../data/', import.meta.url)

function getJSON (path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(new URL(path, base))
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null))
  }
  return cache.get(path)
}

/** data/manifest.json (null if missing). Courses are sorted by `order`. */
export async function manifest () {
  const m = await getJSON('manifest.json')
  if (m && !m._sorted) {
    m.courses = (m.courses || []).slice().sort((a, b) => a.order - b.order)
    Object.defineProperty(m, '_sorted', { value: true })
  }
  return m
}

export async function courseMeta (slug) {
  const m = await manifest()
  return m?.courses.find(c => c.slug === slug) || null
}

/** data/course/<slug>.json with graph helpers attached (non-enumerable): c.line(id), c.linesThrough(posId),
 *  c.studentMoves(posId), c.byLegacy('0-17'). Resolves null when the file does not exist. */
export async function course (slug) {
  if (!/^[a-z0-9-]+$/.test(slug || '')) return null
  const c = await getJSON('course/' + slug + '.json')
  if (c && !c._indexed) attach(c)
  return c
}

/** data/stats/<slug>.json or null. Shape: { posId: { band: [games, [[san, n, w, d, b], …]] } } */
export async function stats (slug) {
  if (!/^[a-z0-9-]+$/.test(slug || '')) return null
  return getJSON('stats/' + slug + '.json')
}

const NO_TRAPS = Object.freeze({ version: null, mechanisms: {}, traps: [] })
/** data/traps.json; resolves to an empty set while the file does not exist. */
export async function traps () {
  const t = await getJSON('traps.json')
  return t && Array.isArray(t.traps) ? t : NO_TRAPS
}

// ---- graph helpers ------------------------------------------------------------------------------------
function attach (c) {
  const byId = new Map(); const byLegacy = new Map(); const through = new Map()
  for (const l of c.lines) {
    byId.set(l.id, l)
    if (l.legacy) byLegacy.set(l.legacy, l)
    l.keys.forEach((k, i) => {
      if (!through.has(k)) through.set(k, [])
      const arr = through.get(k)
      if (arr[arr.length - 1]?.line !== l) arr.push({ line: l, ply: i })
    })
  }
  const def = (k, v) => Object.defineProperty(c, k, { value: v, enumerable: false })
  def('_indexed', true)
  def('line', id => byId.get(id) || null)
  def('byLegacy', key => byLegacy.get(key) || null)
  // [{line, ply}] — ply = index in line.keys where the position occurs (first occurrence).
  def('linesThrough', pid => through.get(pid) || [])
  def('studentMoves', pid => studentMoves(c, pid))
}

export const line = (c, id) => c.line(id)
export const linesThrough = (c, pid) => c.linesThrough(pid)
export const byLegacy = (c, key) => c.byLegacy(key)

/** In-repertoire student moves of a position: [{san, ...m}] (m[san].r==='s' && !x). */
export function studentMoves (c, pid) {
  const p = c.pos[pid]
  if (!p?.m) return []
  return Object.entries(p.m).filter(([, m]) => m.r === 's' && !m.x).map(([san, m]) => ({ san, ...m }))
}

/** Index of student plies in a line (positions where the student has to decide). */
export function studentPlies (l, color) {
  const out = []
  for (let i = 0; i < l.moves.length; i++) if ((i % 2 === 0) === (color === 'w')) out.push(i)
  return out
}

/** Classify a move from a position for the student (DATA_SCHEMA §2 rules). */
export function classify (pos, san) {
  const m = pos?.m?.[san]
  if (!m) return { kind: 'unknown', m: null }
  if (m.r === 's' && !m.x) return { kind: 'repertoire', m }
  if (m.g === 'best' || m.g === 'ok') return { kind: 'sound', m }
  if (m.g === 'inacc' || m.g === 'mistake' || m.g === 'blunder') return { kind: 'error', m }
  return { kind: 'unknown', m }
}

/** Trap ids attached to any position of the line ({tr:[…], tb:[…]}). */
export function lineTraps (c, l) {
  const tr = new Set(); const tb = new Set()
  for (const k of l.keys) {
    const p = c.pos[k]
    p?.tr?.forEach(t => tr.add(t))
    p?.tb?.forEach(t => tb.add(t))
  }
  return { tr: [...tr], tb: [...tb], any: tr.size + tb.size > 0 }
}

/** true when every opponent move of the line is analysed as best/ok; null when some are not analysed. */
export function solidLine (c, l) {
  if (l.opp?.length) return false
  let unknown = false
  for (let i = 0; i < l.moves.length; i++) {
    if ((i % 2 === 0) === (c.color === 'w')) continue
    const g = c.pos[l.keys[i]]?.m?.[l.moves[i]]?.g
    if (g == null) unknown = true
    else if (g !== 'best' && g !== 'ok') return false
  }
  return unknown ? null : true
}

/** Stats of one position for a band: {games, moves:[{san,n,w,d,b,share}], small, band} | null */
export function statsFor (st, pid, band = 1400) {
  const row = st?.[pid]?.[String(band)]
  if (!row) return null
  const [games, mv] = row
  return {
    band, games, small: games < 100,
    moves: mv.map(([san, n, w, d, b]) => ({ san, n, w, d, b, share: games ? n / games : 0 }))
  }
}

// ---- evaluation ---------------------------------------------------------------------------------------
/** e = [cpW, mateW, depth] | {c, q} | {cpW, mateW} (White-relative). Returns the student's point of view:
 *  {cp, mate, depth, text, good, who} — mate has priority; nulls → text «غير معروف», good null. */
export function evalFor (color, e) {
  let cpW = null; let mateW = null; let depth = null
  if (Array.isArray(e)) [cpW, mateW, depth] = [e[0] ?? null, e[1] ?? null, e[2] ?? null]
  else if (e && typeof e === 'object') {
    cpW = e.cpW ?? e.c ?? null; mateW = e.mateW ?? e.q ?? null; depth = e.depth ?? e.d ?? null
  }
  const s = color === 'b' ? -1 : 1
  const mate = mateW == null ? null : mateW * s
  const cp = mate != null ? null : (cpW == null ? null : cpW * s)
  if (mate == null && cp == null) return { cp: null, mate: null, depth, text: 'غير معروف', good: null, who: 'غير معروف' }
  let text, good, who
  if (mate != null) {
    good = mate > 0
    text = (good ? '+' : '−') + 'M' + Math.abs(mate)
    who = good ? 'مات لصالحك' : 'مات لصالح الخصم'
  } else {
    good = cp > 30 ? true : cp < -30 ? false : null
    text = (cp > 0 ? '+' : cp < 0 ? '−' : '') + (Math.abs(cp) / 100).toFixed(1)
    who = Math.abs(cp) <= 30 ? 'متعادل تقريباً' : cp > 0 ? (cp >= 150 ? 'أفضلية واضحة لك' : 'أفضلية بسيطة لك') : (cp <= -150 ? 'أفضلية واضحة للخصم' : 'أفضلية بسيطة للخصم')
  }
  return { cp, mate, depth, text, good, who }
}

export const LOSS_AR = { best: 'أفضل نقلة', ok: 'نقلة جيدة', inacc: 'عدم دقة', mistake: 'غلطة', blunder: 'غلطة كبيرة' }
export const CLS_AR = {
  theory: 'نظرية', 'theory+continuation': 'نظرية + متابعة', 'real-game': 'من مباراة حقيقية',
  'mistake-example': 'مثال على غلطة', legacy: 'من المنهج القديم'
}
export const STATUS_AR = { verified: 'موثّق بالمحرك', review: 'قيد المراجعة', unverified: 'غير موثّق بعد' }

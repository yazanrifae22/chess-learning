// Mastery model: ladder levels, skills, due queue, daily plan. Pure logic over store.js + srs.js. No Elo estimate anywhere.
import { store as defaultStore } from './store.js'
import { review, gradeFrom, DAY } from './srs.js'

export const LEVELS = ['unseen', 'viewed', 'practiced', 'recalled', 'recognized', 'executed', 'retained', 'mastered']
export const LEVELS_AR = ['جديد', 'شفته', 'تدرّبت عليه', 'استرجعته من الذاكرة', 'ميّزته بموقف عشوائي', 'نفّذته صح', 'ثابت بعد مراجعة متباعدة', 'متقَن']
export const SKILLS = ['recall', 'recognition', 'execution', 'defense', 'strategy', 'conversion']
export const SKILLS_AR = ['الاسترجاع', 'التمييز', 'التنفيذ', 'الدفاع', 'الخطة', 'التحويل']
export const RANDOM_MODES = ['hunter', 'radar', 'punish', 'escape', 'mixed', 'random', 'tactic']
const LOG_MAX = 5000

let S = defaultStore
// Tests / alternative stores: mastery operates on whatever store is bound here.
export function useStore(s) { S = s || defaultStore; return S }

// serialise read-modify-write cycles
let chain = Promise.resolve()
const locked = fn => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p }

const pad = n => String(n).padStart(2, '0')
export const dateKey = d => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const freshItem = (id, skill) => ({ id, skill: skill || 'recall', level: 0, attempts: 0, correct: 0, wrong: 0, hints: [0, 0, 0, 0],
  ms: [], s: null, d: null, reps: 0, lapses: 0, last: null, due: null, state: 0, confused: {}, ver: null, lastOk: null, rec: [] })

/* LADDER RULES (level indexes into LEVELS)
 *  1. view(): watching only ever grants `viewed` (1); it never schedules and never lowers a level.
 *  2. Correct with hint >= 2                                   -> at most practiced (2).
 *  3. Correct with hint 1 (any mode) or guided mode with hint<=1 and hint>0 -> practiced (2).
 *  4. Correct with NO hint, mode guided / exam / review / other from-memory modes -> recalled (3).
 *  5. Correct with NO hint in a random-position mode (RANDOM_MODES) -> recognized (4);
 *     for `trap:` items, a full correct punishment (ev.full !== false) in such a mode -> executed (5).
 *  6. retained (6): successful (grade >= 2) no-hint review >= 7 days after the previous successful one, level already >= recalled.
 *  7. mastered (7): retained AND FSRS stability >= 30 d AND last 3 reviews all successful with hint < 2.
 *  8. A wrong answer never raises the level. A lapse (wrong, or move revealed = hint 3) on a retained/mastered item drops it to recalled (3).
 *  9. Otherwise a level never decreases (max(current, earned)). */
function earnedLevel(item, ev) {
  const hints = ev.hints || 0
  if (hints >= 2) return 2
  if (hints === 1) return 2
  const random = RANDOM_MODES.includes(ev.mode)
  if (random) return item.id.startsWith('trap:') && ev.full !== false ? 5 : 4
  return 3
}

export async function view(item) {
  const id = typeof item === 'string' ? item : item.id
  return locked(async () => {
    const it = (await S.get('item', id)) || freshItem(id, item?.skill)
    if (it.level < 1) { it.level = 1; await S.put('item', id, it) }
    return it
  })
}

const logKeys = new WeakMap()
async function appendLog(entry) {
  let keys = logKeys.get(S)
  if (!keys) { keys = (await S.keys('log')).sort(); logKeys.set(S, keys) }
  await S.put('log', entry.id, entry)
  keys.push(entry.id)
  while (keys.length > LOG_MAX) await S.del('log', keys.shift())
}
let seq = 0

export function record(ev) {
  return locked(async () => {
    const id = typeof ev.item === 'string' ? ev.item : ev.item.id
    const at = ev.at ? new Date(ev.at) : new Date()
    const atMs = +at, atIso = at.toISOString()
    const ok = !!ev.ok, hints = Math.min(3, Math.max(0, ev.hints || 0)), ms = Math.max(0, ev.ms || 0)
    const skill = SKILLS.includes(ev.skill) ? ev.skill : 'recall'
    const it = (await S.get('item', id)) || freshItem(id, skill)
    it.rec ||= []
    const prevLevel = it.level
    const firstExposure = !(it.s > 0 && it.last)
    const grade = gradeFrom({ ok, hints, ms, attempts: ev.attempts || 0, first: firstExposure })
    const card = review({ s: it.s || 0, d: it.d || 0, reps: it.reps, lapses: it.lapses, last: it.last, due: it.due, state: it.state }, grade, at)
    Object.assign(it, card)
    if (id.startsWith('tac:')) it.due = null   // one-move tactics (mode «ضربة بنقلة») are not in the spaced-review queue (review.js has no exercise for them)
    it.attempts++; ok ? it.correct++ : it.wrong++
    it.hints[hints] = (it.hints[hints] || 0) + 1
    it.ms = [...it.ms, ms].slice(-10)
    if (!ok && ev.played) it.confused[ev.played] = (it.confused[ev.played] || 0) + 1
    it.rec = [...it.rec, { ok, h: hints, g: grade }].slice(-3)

    let level = prevLevel
    if (ok) {
      level = Math.max(level, earnedLevel(it, { ...ev, hints }))
      if (hints === 0 && grade >= 2 && level >= 3 && it.lastOk && atMs - +new Date(it.lastOk) >= 7 * DAY) level = Math.max(level, 6)
      if (level >= 6 && card.s >= 30 && it.rec.length >= 3 && it.rec.every(r => r.ok && r.h < 2 && r.g > 1)) level = 7
    }
    if (grade === 1 && prevLevel >= 6) level = 3     // lapse on retained/mastered -> recalled
    it.level = level
    if (ok && grade >= 2) it.lastOk = atIso

    await S.put('item', id, it)

    // day record
    const dk = dateKey(at)
    const day = (await S.get('day', dk)) || { id: dk, minutes: 0, right: 0, wrong: 0, items: [], bySkill: {} }
    day.activeMs = (day.activeMs || 0) + Math.min(ms, 60000)
    day.minutes = Math.round(day.activeMs / 600) / 100
    ok ? day.right++ : day.wrong++
    if (!day.items.includes(id)) day.items.push(id)
    const bs = day.bySkill[skill] ||= { right: 0, wrong: 0 }
    ok ? bs.right++ : bs.wrong++
    await S.put('day', dk, day)

    // skills + tags aggregates
    const sk = (await S.get('meta', 'skills')) || {}
    const e = sk[skill] ||= { attempts: 0, correct: 0, ms: 0, items: {} }
    e.attempts++; if (ok) e.correct++; e.ms += ms; e.items[id] = 1
    await S.put('meta', 'skills', sk)
    if (Array.isArray(ev.tags) && ev.tags.length) {
      const tg = (await S.get('meta', 'tags')) || {}
      for (const t of ev.tags) { const x = tg[t] ||= { attempts: 0, correct: 0 }; x.attempts++; if (ok) x.correct++ }
      await S.put('meta', 'tags', tg)
    }

    await appendLog({ id: `${atIso}-${String(++seq).padStart(6, '0')}`, at: atIso, item: id, skill, ok, hints, ms, mode: ev.mode || null, grade, level })
    return it
  })
}

export async function levelOf(item) {
  const id = typeof item === 'string' ? item : item.id
  return (await S.get('item', id))?.level || 0
}

// student positions of a line: plies where `color` moves; ids are line.keys[ply]
export async function lineMastery(line, color, now = new Date()) {
  const plies = []
  for (let p = 0; p < line.moves.length; p++) if ((color === 'w') === (p % 2 === 0)) plies.push(p)
  const levels = [], ids = []
  let due = 0
  for (const p of plies) {
    const id = 'pos:' + line.keys[p]
    const it = await S.get('item', id)
    levels.push(it?.level || 0)
    if (it?.due && +new Date(it.due) <= +new Date(now)) due++
    ids.push(id)
  }
  return { level: levels.length ? Math.min(...levels) : 0, levels, ids, due, total: levels.length }
}

export async function dueItems(now = new Date()) {
  const t = +new Date(now)
  return (await S.all('item')).filter(i => i.due && +new Date(i.due) <= t).sort((a, b) => +new Date(a.due) - +new Date(b.due))
}

export async function skillSummary() {
  const sk = (await S.get('meta', 'skills')) || {}
  const out = {}
  for (const k of SKILLS) {
    const e = sk[k]
    out[k] = e && e.attempts ? { attempts: e.attempts, correct: e.correct, accuracy: e.correct / e.attempts, avgMs: Math.round(e.ms / e.attempts), items: Object.keys(e.items).length }
      : { attempts: 0, correct: 0, accuracy: null, avgMs: null, items: 0 }
  }
  return out
}

export async function weakPatterns() {
  const tg = (await S.get('meta', 'tags')) || {}
  return Object.entries(tg).map(([tag, x]) => ({ tag, attempts: x.attempts, accuracy: x.correct / x.attempts }))
    .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts)
}

export async function dayLog(date = new Date()) {
  const k = typeof date === 'string' ? date : dateKey(date)
  return (await S.get('day', k)) || { id: k, minutes: 0, right: 0, wrong: 0, items: [], bySkill: {} }
}
// last 7 days, oldest first, ending today (or `end`)
export async function week(end = new Date()) {
  const out = []
  for (let i = 6; i >= 0; i--) { const d = new Date(end); d.setDate(d.getDate() - i); out.push(await dayLog(d)) }
  return out
}

/* planSession: blocks ~ due 17% / new traps 25% / recognition 25% / defence 17% / continuation 17%.
 * Adaptive: due block = clamp(needed minutes, 5..50%) and 0 when nothing is due; weakest skill (>=5 attempts, accuracy < 85%) gets +10% of the session.
 * Minutes are multiples of 5 (min 5 per block), the remainder of a non-multiple of 5 goes to the biggest block; the total always equals `minutes`.
 * With < 5 blocks' worth of time (10-20 min) only the highest-priority blocks are kept. */
export const BLOCKS = [
  { block: 'due', label: 'مراجعة المستحق', w: 17, perMin: 3 },
  { block: 'new', label: 'فخاخ افتتاحية جديدة', w: 25, perMin: 1 },
  { block: 'recognition', label: 'تمييز تكتيكي عشوائي', w: 25, perMin: 3 },
  { block: 'defense', label: 'الدفاع ضد الفخاخ', w: 17, perMin: 2 },
  { block: 'continue', label: 'إكمال الخطة', w: 17, perMin: 1 }
]
const SKILL_BLOCK = { recall: 'new', recognition: 'recognition', execution: 'new', defense: 'defense', strategy: 'continue', conversion: 'continue' }

export async function planSession(minutes, ctx = {}) {
  const total = Math.round(Math.min(180, Math.max(10, minutes || 30)))
  const due = await dueItems(ctx.now || new Date())
  const base = total * 0.17
  const needed = Math.ceil(due.length / 3)
  const dueMin = due.length === 0 ? 0 : needed <= base ? Math.max(5, needed) : Math.min(needed, total * 0.5)
  const raw = { due: dueMin }
  const rest = total - dueMin, ws = BLOCKS.slice(1)
  const wsum = ws.reduce((a, b) => a + b.w, 0)
  for (const b of ws) raw[b.block] = rest * b.w / wsum
  const sum = await skillSummary()
  const cand = SKILLS.filter(k => sum[k].attempts >= 5 && sum[k].accuracy < 0.85).sort((a, b) => sum[a].accuracy - sum[b].accuracy)[0]
  if (cand) {
    const tb = SKILL_BLOCK[cand]
    const others = Object.keys(raw).filter(k => k !== tb && k !== 'due')
    const osum = others.reduce((a, k) => a + raw[k], 0)
    const shift = Math.min(total * 0.1, osum * 0.5)
    raw[tb] += shift
    for (const k of others) raw[k] *= (osum - shift) / osum
  }
  const U = Math.floor(total / 5), rem = total - U * 5
  const active = Object.keys(raw).filter(k => raw[k] > 0).sort((a, b) => raw[b] - raw[a])
  const units = Object.fromEntries(BLOCKS.map(b => [b.block, 0]))
  if (U <= active.length) active.slice(0, U).forEach(k => { units[k] = 1 })
  else {
    for (const k of active) units[k] = Math.max(1, Math.floor(raw[k] / 5))
    let cur = active.reduce((a, k) => a + units[k], 0)
    const gap = k => raw[k] / 5 - units[k]
    while (cur < U) { const k = active.reduce((a, b) => gap(b) > gap(a) ? b : a); units[k]++; cur++ }
    while (cur > U) { const k = active.filter(x => units[x] > 1).reduce((a, b) => gap(b) < gap(a) ? b : a); units[k]--; cur-- }
  }
  const mins = Object.fromEntries(Object.entries(units).map(([k, u]) => [k, u * 5]))
  const big = Object.keys(mins).reduce((a, b) => mins[b] > mins[a] ? b : a)
  mins[big] += rem
  const pool = { due: due.map(i => i.id), new: ctx.newTrapIds || [], recognition: ctx.trapIds || [], defense: ctx.trapIds || [], continue: ctx.endIds || [] }
  const out = []
  for (const b of BLOCKS) {
    if (!mins[b.block]) continue
    let ids = pool[b.block]
    if (b.block === 'defense' && pool.defense.length) {   // different slice than the recognition block
      const half = Math.floor(ids.length / 2); ids = ids.slice(half).concat(ids.slice(0, half))
    }
    out.push({ block: b.block, label: b.label, minutes: mins[b.block], items: ids.slice(0, mins[b.block] * b.perMin) })
  }
  return out
}

/* courseProgress(slug): share (0-1) of the course's student decision positions on VERIFIED lines (unique `pos:` items)
 * whose level is >= recalled (3). `courseObj` is optional (tests / callers that already loaded the course); otherwise the course
 * is loaded lazily from data.js. Returns 0 for an unknown course or one without verified lines. */
export async function courseProgress(slug, courseObj) {
  const c = courseObj || await (await import('./data.js')).course(slug)
  if (!c || !Array.isArray(c.lines)) return 0
  const ids = new Set()
  for (const l of c.lines) {
    if (l.status !== 'verified') continue
    for (let p = 0; p < l.moves.length; p++) if ((c.color === 'w') === (p % 2 === 0)) ids.add('pos:' + l.keys[p])
  }
  if (!ids.size) return 0
  const items = new Map((await S.all('item')).map(i => [i.id, i]))
  let n = 0
  for (const id of ids) if ((items.get(id)?.level || 0) >= 3) n++
  const v = n / ids.size
  // remember the value so that screens listing many courses never have to load every course file
  try { const m = (await S.get('meta', 'cprog')) || {}; if (m[slug] !== v) { m[slug] = v; await S.put('meta', 'cprog', m) } } catch {}
  return v
}

/** Last computed courseProgress per slug ({} when no course was opened yet). Cheap: no course data is loaded. */
export async function courseProgressCached() { try { return (await S.get('meta', 'cprog')) || {} } catch { return {} } }

/* COMPLETED LINES (meta/doneLines) — { id:'doneLines', lines:{ [lineId]: { slug, at, last, clean } } }.
 * A line is done once it was played in the memory exam with every move right first time; it stays done forever.
 * Kept in `meta` on purpose: never an `item`, so it can not show up in due counts, the review queue, skills or course progress. */
export function markLineDone(lineId, slug, now = new Date()) {
  return locked(async () => {
    const iso = new Date(now).toISOString()
    const rec = (await S.get('meta', 'doneLines')) || { id: 'doneLines', lines: {} }
    rec.id = 'doneLines'; rec.lines ||= {}
    const e = rec.lines[lineId]
    const first = !e
    if (first) rec.lines[lineId] = { slug, at: iso, last: iso, clean: 1 }
    else { e.last = iso; e.clean = (e.clean || 0) + 1; if (slug) e.slug = slug }
    await S.put('meta', 'doneLines', rec)
    return { first, clean: rec.lines[lineId].clean }
  })
}

export async function doneLines() {
  try { return (await S.get('meta', 'doneLines'))?.lines || {} } catch { return {} }
}

export async function doneCount(slug) {
  return Object.values(await doneLines()).filter(e => e && e.slug === slug).length
}

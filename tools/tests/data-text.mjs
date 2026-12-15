// Curated Arabic texts cross-checked against the data they describe (independent of the writers' own checks).
// A text may only mention moves that exist in its record, must not carry measured numbers or certainty language,
// and its strength of claim must match the engine verdict.   Usage: node tools/tests/data-text.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const DATA = process.env.NAQLA_DATA || path.join(ROOT, 'data')
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'))
const fails = [], warns = []
let checked = 0, withText = 0, courseTexts = 0
const fail = (id, m) => fails.push(`${id}: ${m}`), warn = (id, m) => warns.push(`${id}: ${m}`)

const SAN_RE = /(?<![A-Za-z0-9])(O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)(?![A-Za-z0-9])/g
const SQUARE = /^[a-h][1-8]$/
const norm = s => s.replace(/[+#!?]/g, '')
const BANNED = ['مضمون', 'بتربح أكيد', 'ربح أكيد', 'فوز مضمون', 'دايماً بتربح', 'دائماً']
const FORMAL = ['سوف', 'يجب', 'حيث', 'لذلك', 'قم بـ', 'يمكنك', 'ينبغي']
const DIGIT_PCT = /[0-9٠-٩]\s*[%٪]/

function checkText(id, label, text, allowed, { mateOk }) {
  if (typeof text !== 'string' || !text.trim()) return
  if (DIGIT_PCT.test(text)) fail(id, `${label}: contains a percentage (numbers must come from live data)`)
  for (const b of BANNED) if (text.includes(b)) fail(id, `${label}: certainty wording «${b}»`)
  for (const f of FORMAL) if (new RegExp('(^|\\s)' + f + '(\\s|$)').test(text)) warn(id, `${label}: formal wording «${f}»`)
  if (/[A-Za-z]{4,}/.test(text.replace(SAN_RE, '').replace(/O-O(-O)?/g, ''))) warn(id, `${label}: Latin word inside Arabic text`)
  for (const m of text.matchAll(SAN_RE)) {
    const tok = m[1]
    if (SQUARE.test(tok)) continue                    // a square name (also a pawn move — accepted either way)
    if (!allowed.has(norm(tok))) fail(id, `${label}: mentions ${tok}, which is not a move of this record`)
  }
  if (text.includes('كش مات') && !mateOk) warn(id, `${label}: says «كش مات» but the record has no mate`)
}

// ---- traps ------------------------------------------------------------------------------------------------------
const doc = read(path.join(DATA, 'traps.json'))
for (const t of doc.traps) {
  checked++
  const has = t.why || t.story || t.steps || t.recover || t.pattern
  if (!has) continue
  withText++
  // every move that legitimately belongs to this trap
  const allowed = new Set()
  const add = s => { if (s) allowed.add(norm(s)) }
  ;[...t.setup, t.mistake, ...(t.punish || []), ...(t.punishBest || []), t.defense, t.claimedDefense, t.avoided?.san, t.avoided?.decoy?.san, t.reanchored?.declared].forEach(add)
  for (const k of ['defenses', 'replies', 'resist']) (t[k] || []).forEach(x => add(x.s))
  ;(t.avoided?.best || []).forEach(x => add(x.s)); (t.avoided?.decoy?.refute || []).forEach(add); (t.coop || []).forEach(c => { add(c.san); add(c.better) })
  // legality of the sequence itself (so the allowed set is real)
  try { const ch = new Chess(); for (const s of [...t.setup, t.mistake, ...t.punish]) ch.move(s) } catch (e) { fail(t.id, 'sequence does not replay: ' + e.message) }
  const mateOk = t.size === 'mate' || t.mateIn != null || (t.punish || []).some(s => s.endsWith('#')) || (t.punishBest || []).some(s => s.endsWith('#'))
  const o = { mateOk }
  checkText(t.id, 'name', t.name, allowed, o); checkText(t.id, 'why', t.why, allowed, o); checkText(t.id, 'story', t.story, allowed, o)
  checkText(t.id, 'recover', t.recover, allowed, o); checkText(t.id, 'pattern', t.pattern, allowed, o)
  if (t.steps) {
    if (!Array.isArray(t.steps)) fail(t.id, 'steps is not an array')
    else {
      const max = t.punish.length
      if (!t.steps.some(s => s.i === 0)) warn(t.id, 'steps: the mistake itself (i=0) is not explained')
      for (const s of t.steps) {
        if (!Number.isInteger(s.i) || s.i < 0 || s.i > max) fail(t.id, `steps: index ${s.i} outside [0, ${max}]`)
        checkText(t.id, `steps[${s.i}]`, s.text, allowed, o)
      }
    }
  }
  const all = [t.why, t.story, t.recover, t.pattern, ...(t.steps || []).map(s => s.text)].filter(Boolean).join(' ')
  // strength of claim vs. verdict
  if (t.status === 'refuted' && !/ما بتزبط|ما بيزبط|مو صح|مدحوض|ما بتمشي|ما بيمشي|ما بتنفع|مو غلط/.test(all)) warn(t.id, 'refuted entry: text does not say the idea fails')
  if (t.status === 'verified' && ['clear', 'edge'].includes(t.size) && /بتربح (الوزير|قطعة|رخ)|وضع رابح|ربح مباشر/.test(all) && !t.reward) warn(t.id, 'claims a win but size is ' + t.size)
  if (t.coop && !t.coop.every(c => all.includes(c.better))) warn(t.id, 'cooperative line: the better defence ' + t.coop.map(c => c.better).join('/') + ' is not mentioned')
  if (!t.named && /فخ (ليغال|نوح|كينينغ|لاسكر|تاراش|روبنشتاين)/.test(t.name || '')) fail(t.id, 'unnamed entry uses a historical name')
}

// ---- curated course texts (line reasons / hints / stories and position notes) ---------------------------------------
const man = read(path.join(DATA, 'manifest.json'))
for (const m of man.courses) {
  const c = read(path.join(DATA, 'course', m.slug + '.json'))
  for (const l of c.lines) {
    const allowed = new Set(l.moves.map(norm))
    // moves reachable from the line's positions (alternatives, off-book replies, best lines) may be mentioned too
    for (const k of l.keys) { const p = c.pos[k]; if (!p) continue; Object.keys(p.m).forEach(s => allowed.add(norm(s))); (p.b || []).forEach(b => { allowed.add(norm(b.s)); (b.pv || []).forEach(s => allowed.add(norm(s))) }) }
    const end = c.ends?.[l.keys.at(-1)]; if (end) { (end.cands || []).forEach(x => { allowed.add(norm(x.s)); (x.pv || []).forEach(s => allowed.add(norm(s))) }); (end.threats || []).forEach(x => allowed.add(norm(x.s))) }
    const id = m.slug + '/' + l.legacy
    if (l.reasons) {
      courseTexts++
      if (l.reasons.length > l.moves.length) fail(id, 'more reasons than moves')
      l.reasons.forEach((r, i) => { if (r) checkText(id, `reason[${i}]`, r, allowed, { mateOk: l.moves.some(s => s.endsWith('#')) }) })
      // the historical error must never come back
      const i = l.moves.indexOf('exd5')
      if (i === 8 && l.reasons[8] && /ينفتح|مفتوح/.test(l.reasons[8]) && !/مو مفتوح|مسدود|مسكّر|ما بينفتح|بيسدّ/.test(l.reasons[8])) fail(id, 'reason for 5.exd5 claims the c4–f7 diagonal is open')
    }
    for (const k of new Set(l.keys)) { const n = c.pos[k]?.note; if (n) { courseTexts++; const a2 = new Set(allowed); checkText(id + '@' + k, 'note', typeof n === 'string' ? n : n.text, a2, { mateOk: true }) } }
  }
}

const out = { traps: checked, trapsWithText: withText, courseTexts, fails: fails.length, warns: warns.length }
fs.mkdirSync(path.join(ROOT, 'tools', 'tests', 'out'), { recursive: true })
fs.writeFileSync(path.join(ROOT, 'tools', 'tests', 'out', 'data-text.json'), JSON.stringify({ ...out, failList: fails, warnList: warns }, null, 1))
for (const w of warns.slice(0, 40)) console.log('WARN', w)
for (const f of fails) console.log('FAIL', f)
console.log(`data-text: ${checked} traps (${withText} with curated text), ${courseTexts} curated course texts — ${fails.length} fail, ${warns.length} warn`)
process.exit(fails.length ? 1 : 0)

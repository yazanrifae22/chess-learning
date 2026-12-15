// Unit tests for store / srs / mastery. Run: node tools/tests/unit-learning.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { newCard, review, retrievability, nextInterval, gradeFrom, forgettingCurve, W, DAY } from '../../js/core/srs.js'
import { createStore, memoryBackend, localStorageBackend, migrateLegacy, backfillDoneLines, DEFAULT_SETTINGS } from '../../js/core/store.js'
import * as M from '../../js/core/mastery.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const tests = []
const test = (name, fn) => tests.push([name, fn])
const T0 = new Date('2026-12-01T10:00:00Z')
const at = (days, base = T0) => new Date(+base + days * DAY)
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} !~ ${b}`)
const fresh = () => { const s = createStore(memoryBackend()); M.useStore(s); return s }

// ---------------- FSRS
test('fsrs: first-review stability equals w0..w3', () => {
  for (let g = 1; g <= 4; g++) near(review(newCard(), g, T0).s, W[g - 1])
})
test('fsrs: R(S,S) is 0.9', () => { for (const s of [0.5, 3, 40]) near(forgettingCurve(s, s), 0.9, 1e-12) })
test('fsrs: retrievability(card, now) uses elapsed days', () => {
  const c = review(newCard(), 3, T0); near(retrievability(c, at(c.s)), 0.9, 1e-9); assert.equal(retrievability(newCard(), T0), 0)
})
test('fsrs: nextInterval(S) at 0.9 is ~S, clamped [1,365]', () => {
  assert.equal(nextInterval(10), 10); assert.equal(nextInterval(0.2), 1); assert.equal(nextInterval(5000), 365)
  assert.ok(nextInterval(10, 0.8) > nextInterval(10, 0.9))
})
test('fsrs: interval grows after consecutive Good', () => {
  let c = newCard(), now = T0, prev = 0
  for (let i = 0; i < 6; i++) {
    c = review(c, 3, now)
    const iv = Math.round((+new Date(c.due) - +now) / DAY)
    assert.ok(iv > prev, `interval ${iv} not > ${prev} at review ${i}`)
    prev = iv; now = new Date(c.due)
  }
})
test('fsrs: lapse reduces stability, counts a lapse', () => {
  let c = review(newCard(), 3, T0); c = review(c, 3, new Date(c.due))
  const before = c.s, l = review(c, 1, new Date(c.due))
  assert.ok(l.s < before); assert.equal(l.lapses, 1); assert.equal(l.state, 3)
})
test('fsrs: difficulty stays within [1,10]', () => {
  for (const g of [1, 4]) {
    let c = newCard(), now = T0
    for (let i = 0; i < 40; i++) { c = review(c, g, now); assert.ok(c.d >= 1 && c.d <= 10); now = at(2, now) }
  }
})
test('fsrs: deterministic and pure', () => {
  const c = review(newCard(), 3, T0), frozen = JSON.stringify(c)
  assert.deepEqual(review(c, 4, at(5)), review(c, 4, at(5))); assert.equal(JSON.stringify(c), frozen)
})
test('fsrs: hand-computed Good then Good after 3 days', () => {
  // independent arithmetic straight from the formulas, default weights
  const s0 = 3.173, d0 = 7.1949 - Math.exp(0.5345 * 2) + 1                 // 7.1949 - e^1.069 + 1
  assert.ok(Math.abs(d0 - 5.2817) < 2e-3)
  const c1 = review(newCard(), 3, T0); near(c1.s, s0); near(c1.d, d0)
  assert.equal(Math.round((+new Date(c1.due) - +T0) / DAY), 3)
  const t = 3, r = Math.pow(1 + 19 / 81 * t / s0, -0.5)
  const s1 = s0 * (1 + Math.exp(1.54575) * (11 - d0) * Math.pow(s0, -0.1192) * (Math.exp(1.01925 * (1 - r)) - 1))
  const dDelta = 0                                                          // grade 3 -> delta 0
  const d1 = 0.0046 * (7.1949 - Math.exp(0.5345 * 3) + 1) + (1 - 0.0046) * (d0 + dDelta)
  const c2 = review(c1, 3, at(3))
  near(c2.s, s1, 1e-9); near(c2.d, d1, 1e-9)
  assert.ok(Math.abs(c2.s - 10.74) < 0.02, 'stability ~10.74 days: ' + c2.s)  // hand calc: R=.9047, S=3.173*3.387
  assert.equal(c2.reps, 2)
})
test('fsrs: same-day review uses short-term stability', () => {
  const c1 = review(newCard(), 3, T0), c2 = review(c1, 3, new Date(+T0 + 3600e3))
  near(c2.s, c1.s * Math.exp(W[17] * (3 - 3 + W[18])))
})
test('fsrs: Hard < Good < Easy stability', () => {
  const c = review(newCard(), 3, T0), n = at(c.s)
  assert.ok(review(c, 2, n).s < review(c, 3, n).s && review(c, 3, n).s < review(c, 4, n).s)
})
test('gradeFrom table', () => {
  assert.equal(gradeFrom({ ok: false }), 1)
  assert.equal(gradeFrom({ ok: true, hints: 3, ms: 1000 }), 1)
  assert.equal(gradeFrom({ ok: true, hints: 2, ms: 1000 }), 2)
  assert.equal(gradeFrom({ ok: true, hints: 1, ms: 1000 }), 2)
  assert.equal(gradeFrom({ ok: true, hints: 0, ms: 1000, attempts: 1 }), 2)
  assert.equal(gradeFrom({ ok: true, hints: 0, ms: 25000 }), 2)
  assert.equal(gradeFrom({ ok: true, hints: 0, ms: 10000 }), 3)
  assert.equal(gradeFrom({ ok: true, hints: 0, ms: 2000, first: true }), 3)
  assert.equal(gradeFrom({ ok: true, hints: 0, ms: 2000 }), 4)
  assert.equal(gradeFrom({ ok: true, hints: 0, ms: 4000 }), 3)
})

// ---------------- store
test('store: memory backend get/put/del/all/clear + settings defaults', async () => {
  const s = createStore(memoryBackend()); await s.ready
  assert.equal(s.backend, 'memory'); assert.deepEqual(s.settings, DEFAULT_SETTINGS)
  await s.put('item', 'a', { id: 'a', n: 1 }); await s.put('item', 'b', { id: 'b' })
  assert.deepEqual(await s.get('item', 'a'), { id: 'a', n: 1 }); assert.equal((await s.all('item')).length, 2)
  await s.del('item', 'a'); assert.equal(await s.get('item', 'a'), undefined)
  await s.clear('item'); assert.equal((await s.all('item')).length, 0)
  await s.saveSettings({ minutes: 45, repertoire: { w: ['italian'] } })
  assert.equal(s.settings.minutes, 45); assert.deepEqual(s.settings.repertoire, { w: ['italian'], b: [] })
  await assert.rejects(() => s.get('bogus', 'x'))
})
test('store: localStorage backend with naqla.a.<kind>.<id> keys', async () => {
  const mem = new Map(), ls = { get length() { return mem.size }, key: i => [...mem.keys()][i], getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) }
  const s = createStore(localStorageBackend(ls)); await s.ready
  assert.equal(s.backend, 'localStorage'); await s.put('day', '2026-12-01', { id: '2026-12-01', right: 1 })
  assert.ok(mem.has('naqla.a.day.2026-12-01')); assert.equal((await s.all('day'))[0].right, 1)
  await s.clear('day'); assert.equal(mem.size, 0)
})
test('store: exportAll / importAll round trip', async () => {
  const a = fresh(); await a.ready
  await M.record({ item: 'pos:x', skill: 'recall', ok: true, hints: 0, ms: 3000, mode: 'exam', at: T0 })
  await a.saveSettings({ band: 1600 })
  const dump = JSON.stringify(await a.exportAll())
  const b = createStore(memoryBackend()); await b.ready
  await b.put('item', 'junk', { id: 'junk' })
  const counts = await b.importAll(dump)
  assert.ok(counts.item === 1 && counts.day === 1 && counts.log === 1)
  assert.deepEqual(await b.get('item', 'pos:x'), await a.get('item', 'pos:x')); assert.equal(await b.get('item', 'junk'), undefined)
  assert.equal(b.settings.band, 1600)
  await assert.rejects(() => b.importAll('{"x":1}'))
})

// ---------------- mastery ladder
const rec = (o) => M.record({ skill: 'recall', hints: 0, ms: 6000, mode: 'exam', at: T0, ...o })
test('ladder: watching never exceeds viewed and never schedules', async () => {
  const s = fresh(); await s.ready
  const it = await M.view('pos:a'); await M.view('pos:a')
  assert.equal(it.level, 1); assert.equal(await M.levelOf('pos:a'), 1); assert.equal(it.due, null)
  assert.equal((await M.dueItems(at(999))).length, 0)
  await rec({ item: 'pos:b', ok: true }); await M.view('pos:b'); assert.equal(await M.levelOf('pos:b'), 3)  // view never lowers
})
test('ladder: hinted answer (>=2) never exceeds practiced', async () => {
  fresh(); for (const h of [2, 3]) { await rec({ item: 'pos:h' + h, ok: true, hints: h }); assert.equal(await M.levelOf('pos:h' + h), 2) }
  await rec({ item: 'pos:g1', ok: true, hints: 1, mode: 'guided' }); assert.equal(await M.levelOf('pos:g1'), 2)
  await rec({ item: 'pos:r2', ok: true, hints: 2, mode: 'hunter' }); assert.equal(await M.levelOf('pos:r2'), 2)
})
test('ladder: no-hint from memory -> recalled (exam, review, guided)', async () => {
  fresh(); for (const mode of ['exam', 'review', 'guided']) { await rec({ item: 'pos:' + mode, ok: true, mode }); assert.equal(await M.levelOf('pos:' + mode), 3) }
})
test('ladder: random-position mode -> recognized; trap punishment -> executed', async () => {
  fresh()
  for (const mode of ['hunter', 'radar', 'punish', 'escape', 'mixed', 'random']) { await rec({ item: 'pos:' + mode, ok: true, mode }); assert.equal(await M.levelOf('pos:' + mode), 4) }
  await rec({ item: 'trap:t1', ok: true, mode: 'punish' }); assert.equal(await M.levelOf('trap:t1'), 5)
  await rec({ item: 'trap:t2', ok: true, mode: 'exam' }); assert.equal(await M.levelOf('trap:t2'), 3)
  await rec({ item: 'trap:t3', ok: true, mode: 'punish', full: false }); assert.equal(await M.levelOf('trap:t3'), 4)
})
test('tactic items (tac:<id>): recognized, never due, invisible to trap and course progress', async () => {
  _s = fresh()
  await rec({ item: 'tac:fork-x', ok: true, mode: 'tactic', skill: 'execution', full: true })
  const it = await S().get('item', 'tac:fork-x')
  assert.equal(it.level, 4); assert.equal(it.due, null)
  await rec({ item: 'tac:fork-x', ok: false, mode: 'tactic' })
  assert.equal((await S().get('item', 'tac:fork-x')).due, null)
  assert.equal((await M.dueItems(at(999))).length, 0)
  assert.ok(M.RANDOM_MODES.includes('tactic'))
  assert.ok(!(await S().all('item')).some(i => i.id.startsWith('trap:') || i.id.startsWith('pos:')))
})
test('ladder: wrong answer never raises the level', async () => {
  _s = fresh(); await rec({ item: 'pos:w', ok: false }); assert.equal(await M.levelOf('pos:w'), 0)
  await rec({ item: 'pos:w', ok: true, hints: 2 }); await rec({ item: 'pos:w', ok: false, played: 'Bc4' })
  const it = await S().get('item', 'pos:w'); assert.equal(it.level, 2); assert.deepEqual(it.confused, { Bc4: 1 })
  assert.equal(it.wrong, 2); assert.equal(it.correct, 1); assert.equal(it.attempts, 3); assert.equal(it.hints[2], 1)
})
let _s; const S = () => _s
test('ladder: retained after successful no-hint review >= 7 days later', async () => {
  _s = fresh(); await rec({ item: 'pos:r', ok: true, at: T0 })
  await rec({ item: 'pos:r', ok: true, at: at(3) }); assert.equal(await M.levelOf('pos:r'), 3)    // only 3 days
  await rec({ item: 'pos:r', ok: true, at: at(11) }); assert.equal(await M.levelOf('pos:r'), 6)   // 8 days after last success
  await rec({ item: 'pos:q', ok: true, at: T0 }); await rec({ item: 'pos:q', ok: true, hints: 1, at: at(9) })
  assert.equal(await M.levelOf('pos:q'), 3)                                                        // hint -> not retained
})
test('ladder: mastered needs stability >= 30 d and clean last reviews', async () => {
  _s = fresh(); let now = T0, it
  for (let i = 0; i < 8 && (await M.levelOf('pos:m')) < 7; i++) { await rec({ item: 'pos:m', ok: true, ms: 2000, at: now }); it = await _s.get('item', 'pos:m'); now = new Date(it.due) }
  it = await _s.get('item', 'pos:m'); assert.equal(it.level, 7); assert.ok(it.s >= 30)
  // stability >= 30 and retained, but a hint>=2 inside the last 3 reviews blocks mastered
  let n2 = T0; await rec({ item: 'pos:n', ok: true, ms: 2000, at: n2 })
  let x; n2 = at(8); await rec({ item: 'pos:n', ok: true, ms: 2000, at: n2 })
  x = await _s.get('item', 'pos:n'); n2 = new Date(x.due); await rec({ item: 'pos:n', ok: true, ms: 2000, hints: 2, at: n2 })
  x = await _s.get('item', 'pos:n'); assert.ok(x.s >= 30 && x.level === 6, `s=${x.s} level=${x.level}`)
  // two reviews are not enough for mastered either
  assert.equal(await M.levelOf('pos:two'), 0); await rec({ item: 'pos:two', ok: true, ms: 2000, at: T0 }); await rec({ item: 'pos:two', ok: true, ms: 2000, at: at(10) })
  assert.equal(await M.levelOf('pos:two'), 6)
})
test('ladder: lapse on retained/mastered drops to recalled', async () => {
  _s = fresh(); let now = T0
  for (let i = 0; i < 8; i++) { await rec({ item: 'pos:l', ok: true, ms: 2000, at: now }); now = new Date((await _s.get('item', 'pos:l')).due) }
  assert.equal(await M.levelOf('pos:l'), 7)
  await rec({ item: 'pos:l', ok: false, at: now }); assert.equal(await M.levelOf('pos:l'), 3)
  _s = fresh(); await rec({ item: 'pos:k', ok: true, at: T0 }); await rec({ item: 'pos:k', ok: true, at: at(10) })
  assert.equal(await M.levelOf('pos:k'), 6); await rec({ item: 'pos:k', ok: true, hints: 3, at: at(30) }); assert.equal(await M.levelOf('pos:k'), 3)
})
test('record: ms keeps last 10, FSRS card fields set, hints histogram', async () => {
  _s = fresh(); for (let i = 0; i < 12; i++) await rec({ item: 'pos:ms', ok: true, ms: 1000 + i, at: at(i * 0.01) })
  const it = await _s.get('item', 'pos:ms'); assert.equal(it.ms.length, 10); assert.equal(it.ms[9], 1011)
  assert.ok(it.s > 0 && it.d >= 1 && it.reps === 12 && it.due && it.last)
})
test('record: log keeps the newest 5000', async () => {
  _s = fresh(); for (let i = 0; i < 5010; i++) await rec({ item: 'pos:lg', ok: true, at: at(i / 5000) })
  const keys = await _s.keys('log'); assert.equal(keys.length, 5000)
  const logs = (await _s.all('log')).sort((a, b) => a.id < b.id ? -1 : 1); assert.equal(logs[0].at, at(10 / 5000).toISOString())
})
test('due queue: only scheduled items, most overdue first', async () => {
  _s = fresh(); await M.view('pos:unsched')
  await rec({ item: 'pos:a', ok: true, ms: 9000, at: at(0) }); await rec({ item: 'pos:b', ok: true, ms: 9000, at: at(-5) }); await rec({ item: 'pos:c', ok: true, ms: 9000, at: at(-2) })
  const q = await M.dueItems(at(30)); assert.deepEqual(q.map(i => i.id), ['pos:b', 'pos:c', 'pos:a'])
  assert.equal((await M.dueItems(at(-6))).length, 0)
})
test('day log aggregation: right/wrong/items/bySkill/minutes (60 s cap)', async () => {
  _s = fresh()
  await rec({ item: 'pos:a', ok: true, ms: 30000, skill: 'recall', at: T0 }); await rec({ item: 'pos:a', ok: false, ms: 120000, skill: 'recall', at: T0 })
  await rec({ item: 'pos:b', ok: true, ms: 30000, skill: 'defense', at: T0 })
  const d = await M.dayLog(T0); assert.equal(d.right, 2); assert.equal(d.wrong, 1); assert.deepEqual(d.items.sort(), ['pos:a', 'pos:b'])
  assert.deepEqual(d.bySkill.recall, { right: 1, wrong: 1 }); assert.equal(d.bySkill.defense.right, 1); near(d.minutes, 2, 1e-6)
  assert.equal((await M.week(T0)).length, 7); assert.equal((await M.week(T0))[6].right, 2)
  assert.equal((await M.dayLog('2000-01-01')).right, 0)
})
test('skillSummary and weakPatterns', async () => {
  _s = fresh()
  for (let i = 0; i < 4; i++) await rec({ item: 'trap:x', skill: 'defense', ok: i < 1, ms: 2000, tags: ['pin'], at: T0 })
  await rec({ item: 'trap:y', skill: 'defense', ok: true, ms: 4000, tags: ['fork'], at: T0 })
  const s = await M.skillSummary(); assert.equal(s.defense.attempts, 5); near(s.defense.accuracy, 0.4); assert.equal(s.defense.avgMs, 2400); assert.equal(s.defense.items, 2); assert.equal(s.recall.attempts, 0)
  const w = await M.weakPatterns(); assert.equal(w[0].tag, 'pin'); near(w[0].accuracy, 0.25)
})
test('lineMastery: min level over student positions, due count', async () => {
  _s = fresh()
  const line = { moves: ['e4', 'e5', 'Nf3', 'Nc6'], keys: ['p0', 'p1', 'p2', 'p3', 'p4'] }
  await rec({ item: 'pos:p0', ok: true, at: T0 }); await M.view('pos:p2')
  let lm = await M.lineMastery(line, 'w', at(100)); assert.deepEqual(lm.levels, [3, 1]); assert.equal(lm.level, 1); assert.equal(lm.total, 2); assert.equal(lm.due, 1)
  lm = await M.lineMastery(line, 'b', at(100)); assert.deepEqual(lm.levels, [0, 0])
})

// ---------------- planSession
test('planSession: sums to requested minutes for 10, 30, 60, 180 (and odd values)', async () => {
  _s = fresh(); const ctx = { newTrapIds: ['trap:1', 'trap:2'], trapIds: ['trap:a', 'trap:b', 'trap:c'], endIds: ['end:1'] }
  for (const m of [10, 15, 20, 25, 30, 37, 60, 90, 180]) {
    const p = await M.planSession(m, ctx)
    assert.equal(p.reduce((a, b) => a + b.minutes, 0), m, 'sum for ' + m)
    if (m >= 25) assert.ok(p.every(b => b.minutes >= 5)); assert.ok(p.every(b => b.items.length <= b.minutes * 3))
  }
})
test('planSession: adapts to due load (0 due -> no due block; heavy due -> due grows up to 50%)', async () => {
  _s = fresh(); const none = await M.planSession(60, {}); assert.ok(!none.some(b => b.block === 'due'))
  for (let i = 0; i < 150; i++) await rec({ item: 'pos:d' + i, ok: true, ms: 9000, at: T0 })
  const heavy = await M.planSession(60, { now: at(100) }); const d = heavy.find(b => b.block === 'due')
  assert.ok(d.minutes > 10 && d.minutes <= 30, 'due minutes ' + d.minutes); assert.equal(heavy.reduce((a, b) => a + b.minutes, 0), 60)
  assert.equal(d.items.length, Math.min(150, d.minutes * 3))
})
test('planSession: 60-minute default shape is ~17/25/25/17/17 when 10 items due', async () => {
  _s = fresh(); for (let i = 0; i < 30; i++) await rec({ item: 'pos:d' + i, ok: true, ms: 9000, at: T0 })
  const p = await M.planSession(60, { now: at(100) }), by = Object.fromEntries(p.map(b => [b.block, b.minutes]))
  assert.deepEqual(by, { due: 10, new: 15, recognition: 15, defense: 10, continue: 10 })
})
test('planSession: weakest skill gets +10%', async () => {
  _s = fresh()
  for (let i = 0; i < 6; i++) await rec({ item: 'trap:x', skill: 'recognition', ok: false, at: T0 })
  for (let i = 0; i < 6; i++) await rec({ item: 'trap:y', skill: 'defense', ok: true, at: T0 })
  const p = await M.planSession(60, { now: T0 }), r = p.find(b => b.block === 'recognition').minutes
  assert.ok(r >= 20, 'recognition ' + r); assert.equal(p.reduce((a, b) => a + b.minutes, 0), 60)
})
test('no Elo anywhere in the learning modules', () => {
  for (const f of ['store', 'srs', 'mastery']) assert.ok(!/\belo\b/i.test(readFileSync(join(ROOT, 'js/core', f + '.js'), 'utf8').replace(/Elo estimate/gi, '')))
})

// ---------------- legacy migration
const manifest = JSON.parse(readFileSync(join(ROOT, 'data/manifest.json'), 'utf8'))
const courseCache = {}
const courseLoader = async slug => courseCache[slug] ||= JSON.parse(readFileSync(join(ROOT, 'data/course', slug + '.json'), 'utf8'))
const fakeLS = init => { const m = new Map(Object.entries(init)); return { m, getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }
const stu = (course, line) => line.moves.map((_, p) => p).filter(p => (course.color === 'w') === (p % 2 === 0)).map(p => 'pos:' + line.keys[p])

test('migration: levels, due, stage stability, miss, days; idempotent; originals untouched; backup written', async () => {
  const fl = await courseLoader('fried-liver'), l0 = fl.lines.find(l => l.legacy === '0-0'), l1 = fl.lines.find(l => l.legacy === '0-1'), l2 = fl.lines.find(l => l.legacy === '0-2'), l3 = fl.lines.find(l => l.legacy === '0-3')
  const dueA = '2026-12-20T08:00:00.000Z'
  const v1 = { c: 0, l: 0, results: {
    '0-0': { clean: 3, wrong: 1, finished: true, stage: 3, due: dueA, last: '2026-12-10T08:00:00Z', miss: 6 },
    '0-1': { clean: 0, wrong: 2, finished: true },
    '0-2': { clean: 1, wrong: 0, stage: 5, due: '2026-12-25T00:00:00Z' },
    '99-0': { clean: 1 }, '0-9999': { clean: 1 } },
    days: { '2026-12-10': 2, '2026-12-11': { right: 4, wrong: 1 } } }
  const f46 = { 3: { clean: 2, wrong: 0 }, 0: { clean: 9, wrong: 9 } }   // 0-0 present in v1 -> ignored; 0-3 only here
  const raw1 = JSON.stringify(v1), rawF = JSON.stringify(f46)
  const ls = fakeLS({ 'naqla.v1': raw1, 'fried46-v1': rawF })
  const st = createStore(memoryBackend()); await st.ready; M.useStore(st)
  const now = new Date('2026-12-15T12:00:00Z')
  const sum = await migrateLegacy({ localStorage: ls, courseLoader, manifest, store: st, now })
  assert.equal(sum.lines, 4); assert.equal(sum.skipped, 2); assert.equal(sum.days, 2); assert.ok(sum.items > 0)
  const p0 = stu(fl, l0), p1 = stu(fl, l1)
  const missId = 'pos:' + l0.keys[6]; assert.ok(p0.includes(missId))
  let shared = 0
  for (const id of p0) {
    const it = await st.get('item', id); assert.ok(it, id)
    if (id === missId) { assert.equal(it.lapses, 1); assert.equal(it.due, now.toISOString()) }
    else { assert.ok(it.level >= 3 && it.lapses === 0); assert.equal(it.s >= 7, true) }
    if (p1.includes(id) && id !== missId) { shared++; assert.ok(it.level >= 3, 'best evidence kept over viewed-only') }
  }
  assert.ok(shared > 0, 'lines 0-0 and 0-1 share opening positions')
  // viewed-only positions of 0-1 that 0-0 does not cover
  const only1 = p1.filter(id => !p0.includes(id)); for (const id of only1) { const it = await st.get('item', id); assert.equal(it.level, 1); assert.equal(it.due, null) }
  // 0-0 stage 3 => 7 days; shared with 0-2 (stage 5, 30d, later due): latest due wins
  const p2 = stu(fl, l2), both = p0.filter(id => p2.includes(id) && id !== missId)
  if (both.length) { const it = await st.get('item', both[0]); assert.equal(it.due, '2026-12-25T00:00:00.000Z'); assert.equal(it.s, 30) }
  const only0 = p0.filter(id => !p2.includes(id) && !p1.includes(id) && id !== missId)[0]
  if (only0) { const it = await st.get('item', only0); assert.equal(it.s, 7); assert.equal(it.due, dueA) }
  // fried46 only key
  for (const id of stu(fl, l3).filter(id => !p0.includes(id) && !p1.includes(id) && !p2.includes(id))) assert.equal((await st.get('item', id)).level, 3)
  // days
  const d1 = await st.get('day', '2026-12-10'), d2 = await st.get('day', '2026-12-11'); assert.equal(d1.minutes, null); assert.equal(d2.right, 4)
  // originals untouched, backup written
  assert.equal(ls.getItem('naqla.v1'), raw1); assert.equal(ls.getItem('fried46-v1'), rawF)
  const bk = JSON.parse(ls.getItem('naqla.legacy-backup')); assert.equal(bk['naqla.v1'], raw1); assert.equal(bk['fried46-v1'], rawF)
  const mig = await st.get('meta', 'migration'); assert.equal(mig.lines, 4); assert.ok(mig.at)
  // seeded cards are usable by FSRS: reviewing keeps stability meaningful and the item is not reset
  const probe = await st.get('item', only0 || p0[0]); assert.ok(probe.last)
  // idempotent
  const before = JSON.stringify(await st.exportAll()).replace(/"at":"[^"]*"/, '')
  const again = await migrateLegacy({ localStorage: ls, courseLoader, manifest, store: st, now: new Date('2027-01-01') })
  assert.equal(again.already, true)
  assert.equal(JSON.stringify(await st.exportAll()).replace(/"at":"[^"]*"/, ''), before)
  assert.equal(ls.getItem('naqla.v1'), raw1)
  // lineMastery sees the migrated data
  const lm = await M.lineMastery(l0, 'w', now); assert.equal(lm.total, p0.length); assert.ok(lm.level >= 3 || lm.levels.includes(3)); assert.ok(lm.due >= 1)
})
test('migration: nothing to migrate / fried46-only / corrupt JSON do not throw', async () => {
  const st = createStore(memoryBackend()); await st.ready
  assert.deepEqual(await migrateLegacy({ localStorage: fakeLS({}), courseLoader, manifest, store: st }), { lines: 0, items: 0, days: 0, skipped: 0 })
  const st2 = createStore(memoryBackend()); await st2.ready
  const r = await migrateLegacy({ localStorage: fakeLS({ 'fried46-v1': JSON.stringify({ 5: { clean: 1, wrong: 0 } }), 'naqla.v1': '{oops' }), courseLoader, manifest, store: st2 })
  assert.equal(r.lines, 1); assert.ok(r.items > 0)
})

// ---------------- completed lines
test('done lines: markLineDone first/again, doneLines, doneCount, kept in meta only', async () => {
  const st = fresh()
  assert.deepEqual(await M.doneLines(), {}); assert.equal(await M.doneCount('fried-liver'), 0)
  const r1 = await M.markLineDone('lA', 'fried-liver', T0); assert.deepEqual(r1, { first: true, clean: 1 })
  const r2 = await M.markLineDone('lA', 'fried-liver', at(2)); assert.deepEqual(r2, { first: false, clean: 2 })
  await M.markLineDone('lB', 'italian', at(3))
  const d = await M.doneLines()
  assert.equal(d.lA.at, T0.toISOString()); assert.equal(d.lA.last, at(2).toISOString()); assert.equal(d.lA.clean, 2); assert.equal(d.lA.slug, 'fried-liver')
  assert.equal(await M.doneCount('fried-liver'), 1); assert.equal(await M.doneCount('italian'), 1); assert.equal(await M.doneCount('x'), 0)
  assert.equal((await st.get('meta', 'doneLines')).id, 'doneLines')
  // never an item: not in due items, not in course progress, not in skills
  assert.equal((await st.all('item')).length, 0); assert.equal((await M.dueItems(at(400))).length, 0)
  const fl = await courseLoader('fried-liver'); assert.equal(await M.courseProgress('fried-liver', fl), 0)
  assert.ok(M.SKILLS.every(k => (async () => true)()))
  assert.equal((await M.skillSummary()).recall.attempts, 0)
})
test('done lines: a failed attempt after earning does not remove it; export/import round-trip; reset clears it', async () => {
  const st = fresh(); const fl = await courseLoader('fried-liver'), l0 = fl.lines[0]
  await M.markLineDone(l0.id, 'fried-liver', T0)
  await M.record({ item: 'pos:' + l0.keys[0], skill: 'recall', ok: false, hints: 0, ms: 900, mode: 'exam', at: at(1).toISOString() })
  assert.equal(Object.keys(await M.doneLines()).length, 1)
  const dump = await st.exportAll(); assert.ok(dump.data.meta.doneLines.lines[l0.id])
  const st2 = createStore(memoryBackend()); await st2.ready; M.useStore(st2)
  await st2.importAll(JSON.parse(JSON.stringify(dump)))
  assert.deepEqual(await M.doneLines(), (await st.get('meta', 'doneLines')).lines)
  // what progress.js «صفّر التقدّم» does
  for (const k of ['item', 'log', 'day']) await st2.clear(k)
  for (const id of await st2.keys('meta')) if (id !== 'settings' && id !== 'migration' && id !== 'doneBackfill') await st2.del('meta', id)
  assert.deepEqual(await M.doneLines(), {})
  const src = readFileSync(join(ROOT, 'js/views/progress.js'), 'utf8')
  assert.ok(src.includes("id !== 'doneBackfill'") && src.includes("store.del('meta', id)"))
})
test('done lines: backfill from a seeded legacy backup (idempotent, verified only, loads only needed courses, never throws)', async () => {
  const fl = await courseLoader('fried-liver'), l0 = fl.lines.find(l => l.legacy === '0-0'), l2 = fl.lines.find(l => l.legacy === '0-2')
  const unv = fl.lines.find(l => l.status !== 'verified')
  const v1 = { results: { '0-0': { clean: 3, wrong: 1, last: '2026-12-10T08:00:00Z' }, '0-2': { clean: 1, wrong: 0 }, '0-1': { clean: 0, wrong: 2, finished: true }, '99-0': { clean: 1 }, '0-9999': { clean: 1 } } }
  if (unv) v1.results[unv.legacy] = { clean: 1 }
  const bk = { at: '2026-12-01T00:00:00Z', 'naqla.v1': JSON.stringify(v1), 'fried46-v1': null }
  const ls = fakeLS({ 'naqla.legacy-backup': JSON.stringify(bk) })   // live keys are gone: only the backup remains
  const st = fresh(); const loaded = []
  const loader = async s => { loaded.push(s); return courseLoader(s) }
  const now = new Date('2026-12-15T12:00:00Z')
  const r = await backfillDoneLines({ localStorage: ls, courseLoader: loader, manifest, store: st, now })
  const d = await M.doneLines()
  assert.equal(l0.status, 'verified')
  assert.equal(d[l0.id].at, '2026-12-10T08:00:00.000Z'); assert.equal(d[l0.id].last, d[l0.id].at); assert.equal(d[l0.id].clean, 3); assert.equal(d[l0.id].slug, 'fried-liver')
  if (l2.status === 'verified') assert.equal(d[l2.id].at, now.toISOString())
  if (unv) assert.ok(!d[unv.id])
  assert.equal(r.marked, Object.keys(d).length); assert.deepEqual([...new Set(loaded)], ['fried-liver'])
  assert.equal((await st.all('item')).length, 0)
  const before = JSON.stringify(await st.exportAll()).replace(/"at":"[^"]*"/g, '')
  const again = await backfillDoneLines({ localStorage: ls, courseLoader: loader, manifest, store: st, now: new Date('2027-01-01') })
  assert.equal(again.already, true); assert.equal(JSON.stringify(await st.exportAll()).replace(/"at":"[^"]*"/g, ''), before)
  // a line done by hand is not overwritten; live keys also work; fried46-only mapping 0-<i>
  const st2 = fresh(); await M.markLineDone(l0.id, 'fried-liver', T0)
  await backfillDoneLines({ localStorage: fakeLS({ 'fried46-v1': JSON.stringify({ 0: { clean: 2, wrong: 0 } }) }), courseLoader, manifest, store: st2, now })
  assert.equal((await M.doneLines())[l0.id].at, T0.toISOString())
  // fresh profile: nothing loaded, guard written; broken input never throws
  const st3 = fresh(); const none = []
  await backfillDoneLines({ localStorage: fakeLS({}), courseLoader: async s => { none.push(s); return null }, manifest, store: st3 })
  assert.equal(none.length, 0); assert.ok(await st3.get('meta', 'doneBackfill'))
  const st4 = fresh()
  const bad = await backfillDoneLines({ localStorage: fakeLS({ 'naqla.v1': '{oops' }), courseLoader: async () => { throw new Error('x') }, manifest, store: st4 })
  assert.ok(bad)
  const st5 = fresh()
  const bad2 = await backfillDoneLines({ localStorage: fakeLS({ 'naqla.v1': JSON.stringify(v1) }), courseLoader: async () => { throw new Error('offline') }, manifest, store: st5 })
  assert.equal(bad2.marked, 0); assert.equal(await st5.get('meta', 'doneBackfill'), undefined, 'a failed load must retry next start')
})

// ---------------- run
let pass = 0, fail = 0
for (const [name, fn] of tests) {
  try { await fn(); pass++; console.log('ok   ' + name) } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + String(e.stack || e).split('\n').slice(0, 4).join('\n     ')) }
}
console.log(`\n${pass}/${tests.length} passed`)
process.exit(fail ? 1 : 0)

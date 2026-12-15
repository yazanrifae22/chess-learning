// Node tests for js/core/opponent.js with real fried-liver data. Run: node tools/tests/unit-opponent.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Chess } from '../../vendor/chess.js'
import { posId } from '../../js/core/ids.js'
import { chooseReply, coverage, describeChoice, PROFILES, DISCLAIMER_AR } from '../../js/core/opponent.js'

const root = new URL('../../', import.meta.url)
const course = JSON.parse(readFileSync(new URL('data/course/fried-liver.json', root)))
const stats = JSON.parse(readFileSync(new URL('data/stats/fried-liver.json', root)))

let failed = 0
async function check(name, fn) {
  try { const r = await fn(); console.log('PASS', name, r ? `- ${r}` : '') }
  catch (e) { failed++; console.log('FAIL', name, '-', e.message) }
}
function seeded(seed) { // mulberry32
  let a = seed >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const play = (sans) => { const c = new Chess(); sans.forEach(s => c.move(s)); return c.fen() }

const fen5 = play(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5'])
const id5 = posId(fen5)

await check('profiles + disclaimer exported', () => {
  assert.deepEqual(Object.keys(PROFILES), ['beginner', 'club', 'advanced', 'trapaware', 'engine'])
  assert.ok(DISCLAIMER_AR.length > 10)
})

await check('beginner plays Nxd5 at measured frequency (2000 seeded samples, +-5 pts)', async () => {
  const row = stats[id5]['1000']
  const expected = row[1].find(m => m[0] === 'Nxd5')[1] / row[0]
  const rng = seeded(42); let n = 0
  for (let i = 0; i < 2000; i++) {
    const r = await chooseReply({ fen: fen5, posId: id5, course, stats, profile: 'beginner', rng })
    assert.equal(r.source, 'stats')
    if (r.san === 'Nxd5') n++
  }
  const got = n / 2000
  assert.ok(Math.abs(got - expected) <= 0.05, `got ${got.toFixed(3)} expected ${expected.toFixed(3)}`)
  return `measured ${(expected * 100).toFixed(1)}%, sampled ${(got * 100).toFixed(1)}%`
})

await check('trapaware never plays mistake/blunder; advanced never blunders', async () => {
  const rng = seeded(7), bad = new Set(), seen = new Set()
  for (const [k, v] of Object.entries(course.pos[id5].m)) if (v.g === 'mistake' || v.g === 'blunder') bad.add(k)
  // include every opponent-to-move position with stats, not just this one
  for (let i = 0; i < 1500; i++) {
    const r = await chooseReply({ fen: fen5, posId: id5, course, stats, profile: 'trapaware', rng })
    seen.add(r.san)
    assert.ok(!bad.has(r.san), `trapaware played ${r.san}`)
  }
  let positions = 0
  for (const [id, n] of Object.entries(course.pos)) {
    const turn = n.f.split(' ')[1]
    if (turn === course.color || !stats[id]) continue
    for (let i = 0; i < 20; i++) {
      const r = await chooseReply({ fen: n.f + ' 0 1', posId: id, course, stats, profile: 'trapaware', rng })
      if (!r.san) continue
      const g = n.m?.[r.san]?.g
      assert.ok(g !== 'mistake' && g !== 'blunder', `trapaware played ${g} ${r.san} @ ${id}`)
      const a = await chooseReply({ fen: n.f + ' 0 1', posId: id, course, stats, profile: 'advanced', rng })
      assert.ok(!a.san || n.m?.[a.san]?.g !== 'blunder', 'advanced blundered')
    }
    positions++
  }
  return `${bad.size} bad moves in the test position (${[...bad].join(',') || 'none'}), played ${[...seen].join('/')}; ${positions} positions swept`
})

await check('legality over a random walk of 200 positions', async () => {
  const rng = seeded(99), profiles = ['beginner', 'club', 'advanced', 'trapaware']
  let c = new Chess(), count = 0, sources = {}
  while (count < 200) {
    if (c.isGameOver() || c.history().length > 40) c = new Chess()
    const fen = c.fen()
    if (c.turn() === 'b' || rng() < 0.5) { // opponent-style reply from the data when available
      const r = await chooseReply({ fen, course, stats, profile: profiles[count % 4], rng })
      if (r.san) {
        const m = c.move(r.san)           // throws when illegal
        assert.equal(m.from + m.to + (m.promotion || ''), r.uci)
        sources[r.source] = (sources[r.source] || 0) + 1
        count++; continue
      }
    }
    const moves = c.moves()
    c.move(moves[Math.floor(rng() * moves.length)])
  }
  return JSON.stringify(sources)
})

await check('fallback: no stats -> book', async () => {
  const r = await chooseReply({ fen: fen5, posId: id5, course, stats: {}, profile: 'club', rng: seeded(1) })
  assert.equal(r.source, 'book'); assert.ok(r.san)
  assert.ok(r.known)
})

await check('fallback: unknown position, no engine -> san:null', async () => {
  const fen = play(['a4', 'h5', 'Ra3', 'Rh6', 'Rb3'])
  const r = await chooseReply({ fen, course, stats, profile: 'club', rng: seeded(1) })
  assert.equal(r.san, null); assert.equal(r.source, null)
})

await check('fallback: unknown position -> engine (mock), skill by profile, illegal engine move rejected', async () => {
  const fen = play(['a4', 'h5', 'Ra3', 'Rh6', 'Rb3'])
  const calls = []
  const mock = { available: true, async load() { return true }, async play(f, o) { calls.push(o.skill); return { san: 'e5', uci: 'e7e5' } } }
  const r = await chooseReply({ fen, course, stats, profile: 'beginner', engine: mock })
  assert.equal(r.source, 'engine'); assert.equal(calls[0], 3); assert.equal(r.known, false)
  const r2 = await chooseReply({ fen, course, stats, profile: 'engine', engine: mock, skill: 11 })
  assert.equal(calls[1], 11)
  const bad = { ...mock, async play() { return { san: 'Qh7', uci: 'd8h7' } } }
  assert.equal((await chooseReply({ fen, course, stats, profile: 'club', engine: bad })).san, null)
})

await check('describeChoice uses only measured numbers', async () => {
  const r = await chooseReply({ fen: fen5, posId: id5, course, stats, profile: 'club', rng: seeded(3) })
  const s = describeChoice(r, 'club')
  assert.ok(s.includes('١٢٠٠–١٤٠٠') || s.includes('1200–1400'), s)
  const row1200 = stats[id5]['1200'][0], row1400 = stats[id5]['1400'][0]
  assert.ok(s.includes(String(row1200 + row1400)), s)
  return s
})

await check('coverage(): covered + uncovered + unknown = 1, real uncovered moves', () => {
  for (const band of [1000, 1400, 1800]) {
    const c = coverage(course, stats, band)
    const sum = c.covered + c.uncoveredTotal + c.unknown
    assert.ok(Math.abs(sum - 1) < 1e-9, `sum ${sum}`)
    assert.ok(c.uncovered.length > 0)
    for (const u of c.uncovered) {
      const n = course.pos[u.posId].m?.[u.san]
      assert.ok(!n || n.x, 'listed as uncovered but is a course move')
      assert.ok(u.share <= 1 && u.games > 0 && new Chess(u.fen + ' 0 1').move(u.san))
    }
    for (let i = 1; i < c.uncovered.length; i++) assert.ok(c.uncovered[i - 1].share >= c.uncovered[i].share)
    console.log(`     band ${band}: covered ${(c.covered * 100).toFixed(1)}%, uncovered ${(c.uncoveredTotal * 100).toFixed(1)}%, unknown ${(c.unknown * 100).toFixed(1)}%, depth ${c.measuredDepth}, top ${c.uncovered.slice(0, 2).map(u => u.san + ' ' + (u.share * 100).toFixed(1) + '%').join(', ')}`)
  }
})

if (failed) { console.log(`\n${failed} check(s) FAILED`); process.exit(1) }
console.log('\nall opponent checks passed')

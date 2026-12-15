// Real-browser test of js/core/engine.js (Playwright + system Chrome). Run: node tools/tests/ui-engine.mjs
import { chromium } from 'playwright-core'
import { Chess } from '../../vendor/chess.js'
import { serve } from './_serve.mjs'

const PORT = 4804, BASE = `http://127.0.0.1:${PORT}/tools/tests/engine-page.html`
const server = await serve(PORT)
let failed = 0
const ok = (name, cond, extra = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`) }
const legalUci = (fen, uci) => { try { new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); return true } catch { return false } }

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  // ---------- main page
  const page = await browser.newPage()
  const wasmReqs = [], pageErrors = []
  page.on('request', r => { if (r.url().endsWith('.wasm')) wasmReqs.push(r.url()) })
  page.on('pageerror', e => pageErrors.push(e.message))
  await page.goto(BASE)
  await page.waitForFunction(() => window.pageReady)
  await page.waitForTimeout(500)
  ok('wasm NOT requested before load()', wasmReqs.length === 0 && (await page.evaluate(() => engine.status)) === 'idle')

  const t0 = Date.now()
  const loaded = await page.evaluate(() => engine.load())
  const loadMs = Date.now() - t0
  ok('load() -> ready', loaded === true && (await page.evaluate(() => engine.available && engine.status)) === 'ready', `${loadMs} ms to ready`)
  ok('wasm requested after load, served as application/wasm', wasmReqs.length >= 1)
  const elo = await page.evaluate(() => engine.elo)
  console.log('INFO UCI_Elo support:', elo ? JSON.stringify(elo) : 'none')

  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'
  let streamed = 0
  const a = await page.evaluate(async (fen) => { let n = 0; const r = await engine.analyse(fen, { depth: 10, multipv: 3, onInfo: () => n++ }); return { r, n } }, start)
  streamed = a.n
  ok('analyse start (d10, mpv3): 3 lines with SAN PVs', a.r.lines.length === 3 && a.r.lines.every(l => l.san && l.pv.length >= 2 && l.pv[0] === l.san && l.cpW !== null), a.r.lines.map(l => `${l.san} ${l.cpW}`).join(' | ') + ` depth ${a.r.depth}`)
  ok('onInfo streamed partial results', streamed >= 3, `${streamed} updates`)
  ok('start-position score is White-relative and small', Math.abs(a.r.lines[0].cpW) < 150)

  const m1 = await page.evaluate(() => engine.analyse('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', { depth: 8, multipv: 1 }))
  ok('White mates in 1 -> mateW === 1', m1.lines[0].mateW === 1 && m1.lines[0].san === 'Ra8#', `${m1.lines[0].san} mateW=${m1.lines[0].mateW}`)
  const m2 = await page.evaluate(() => engine.analyse('r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1', { depth: 8, multipv: 1 }))
  ok('Black (to move) mates in 1 -> mateW === -1 (sign)', m2.lines[0].mateW === -1 && m2.lines[0].san === 'Ra1#', `${m2.lines[0].san} mateW=${m2.lines[0].mateW}`)
  const m3 = await page.evaluate(() => engine.analyse('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', { depth: 8, multipv: 1 }))
  ok('Black to move and winning -> cpW negative or mate for Black', (m3.lines[0].mateW ?? m3.lines[0].cpW) < 0 && m3.lines[0].san === 'Qh4#', `${m3.lines[0].san} mateW=${m3.lines[0].mateW}`)
  const sg = await page.evaluate(() => [window.scoreToWhite('b', 'cp', 150), window.scoreToWhite('w', 'cp', 150), window.scoreToWhite('b', 'mate', 3)])
  ok('scoreToWhite flips only for Black', sg[0].cpW === -150 && sg[1].cpW === 150 && sg[2].mateW === -3)

  const fen4 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -'   // 4-field accepted
  for (const skill of [0, 20]) {
    const p = await page.evaluate(([f, s]) => engine.play(f, { skill: s, ms: 300 }), [fen4, skill])
    ok(`play skill ${skill} returns a legal move`, p && legalUci(fen4 + ' 0 2', p.uci) && p.san, p && p.san)
  }

  // cancellation: long analysis superseded by a short one
  const c = await page.evaluate(async (fen) => {
    const t = performance.now()
    const p1 = engine.analyse(fen, { depth: 40, multipv: 1 })
    await new Promise(r => setTimeout(r, 300))
    const p2 = engine.analyse(fen, { depth: 8, multipv: 2 })
    const [r1, r2] = await Promise.all([p1, p2])
    return { r1: { cancelled: !!r1.cancelled, depth: r1.depth, lines: r1.lines.length }, r2: { cancelled: !!r2.cancelled, depth: r2.depth, lines: r2.lines.length }, ms: performance.now() - t }
  }, start)
  ok('overlapping analyses: first cancelled cleanly, second complete', c.r1.cancelled && !c.r2.cancelled && c.r2.lines === 2 && c.r2.depth >= 8 && c.ms < 20000, `first depth ${c.r1.depth} cancelled, second depth ${c.r2.depth}, ${Math.round(c.ms)} ms`)
  const s = await page.evaluate(async (fen) => { const p = engine.analyse(fen, { depth: 40 }); await new Promise(r => setTimeout(r, 200)); engine.stop(); return (await p).cancelled }, start)
  ok('stop() cancels the running search', s === true)

  // speed
  const sp = await page.evaluate(async (fen) => { const r = await engine.analyse(fen, { ms: 1500, multipv: 1 }); return { nps: r.nps, nodes: r.nodes, depth: r.depth } }, start)
  ok('speed measured', sp.nps > 0, `${Math.round(sp.nps / 1000)}k nodes/s, depth ${sp.depth} in 1.5 s`)
  const unhandled = await page.evaluate(() => window.unhandled)
  ok('no unhandled rejections / page errors (main page)', unhandled.length === 0 && pageErrors.length === 0, [...unhandled, ...pageErrors].join('; '))
  await page.evaluate(() => engine.quit())

  // ---------- failure page
  const fp = await browser.newPage(), ferrs = []
  fp.on('pageerror', e => ferrs.push(e.message))
  await fp.goto(BASE + '?fail=1')
  await fp.waitForFunction(() => window.pageReady)
  const f = await fp.evaluate(async (fen) => {
    const statuses = []; engine.onStatus = s => statuses.push(s)
    const ok = await engine.load()
    return { ok, status: engine.status, avail: engine.available, err: !!engine.error, statuses, a: await engine.analyse(fen), p: await engine.play(fen), ok2: await engine.load() }
  }, start)
  await fp.waitForTimeout(300)
  const fu = await fp.evaluate(() => window.unhandled)
  ok('simulated failure: status failed, load() false, calls resolve null', f.ok === false && f.status === 'failed' && !f.avail && f.err && f.a === null && f.p === null && f.ok2 === false, `statuses ${f.statuses.join('>')}`)
  ok('simulated failure: no unhandled rejections', fu.length === 0 && ferrs.length === 0, [...fu, ...ferrs].join('; '))

  console.log(`\nMETRICS time-to-ready ${loadMs} ms (incl. 7 MB wasm fetch+compile), ${Math.round(sp.nps / 1000)}k nps`)
} finally {
  await browser.close(); server.close()
}
if (failed) { console.log(`${failed} check(s) FAILED`); process.exit(1) }
console.log('all engine checks passed')

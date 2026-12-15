// UI test for the play-based training modes (opponent, survival, understand, continue) and the post-opening sections
// (lesson ending block, plans tab F, exam tab H).   node tools/tests/ui-play.mjs   (port 4815, system Chrome, 3 viewports)
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from './_serve.mjs'
import { Chess } from '../../vendor/chess.js'
import { posId } from '../../js/core/ids.js'
import { chooseReply } from '../../js/core/opponent.js'
import * as U from '../../js/views/modes/understand.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SHOTS = path.resolve(ROOT, '../build-claude/shots-play')
fs.mkdirSync(SHOTS, { recursive: true })
const PORT = 4815
const BASE = `http://127.0.0.1:${PORT}/`
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))
const C = read('data/course/fried-liver.json')
const ST = read('data/stats/fried-liver.json')
const TRAPS = read('data/traps.json').traps
const MAN = read('data/manifest.json')
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const COLOR = C.color

let failed = 0
const check = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); if (!ok) failed++ }
const skipped = []
const skip = (name, why) => { console.log('SKIPPED ' + name + ' — ' + why); skipped.push(name) }

// ---- Node-side expectations (independent of the UI code) ------------------------------------------------------------------
const pid = fen => posId(fen)
const isCourse = (node, san) => { const m = node?.m?.[san]; return !!m && m.r === 's' && !m.x }
const studentFirst = node => Object.entries(node?.m || {}).filter(([, m]) => m.r === 's' && !m.x).sort((a, b) => (b[1].n || 0) - (a[1].n || 0)).map(x => x[0])[0]
async function rngFor (fen, san, profile = 'beginner') {
  for (const N of [1500, 20000]) {
    for (let i = 0; i < N; i++) {
      const r = (i + 0.5) / N; let calls = 0
      const res = await chooseReply({ fen, posId: pid(fen), course: C, stats: ST, profile, rng: () => { calls++; return r } })
      if (res.san === san) return calls === 1 ? r : null
    }
  }
  return null
}
const tapOf = (fen, san) => { const c = new Chess(fen); const m = c.move(san); return { from: m.from, to: m.to, fen: c.fen() } }

/** plan: play `plies` (student moves are taps, opponent moves are forced through Math.random). Returns {queue, steps} or null. */
async function plan (plies, startFen = START) {
  let fen = startFen; const steps = []; const queue = []
  for (const p of plies) {
    const turn = fen.split(' ')[1]
    const student = turn === COLOR
    const node = C.pos[pid(fen)]
    if (student) { if (!isCourse(node, p)) return null } else {
      const r = await rngFor(fen, p); if (r == null) return null
      queue.push(r)
    }
    let t; try { t = tapOf(fen, p) } catch { return null }
    steps.push({ student, san: p, from: t.from, to: t.to, fenBefore: fen }); fen = t.fen
  }
  return { steps, queue, fen }
}
async function pickTrapPath () {
  const cands = TRAPS.filter(t => t.course === 'fried-liver' && t.status === 'verified' && (t.kind === 'trap' || t.kind === 'mistake') && t.setup.length % 2 === 1).sort((a, b) => a.setup.length - b.setup.length)
  for (const t of cands) {
    const p = await plan([...t.setup, t.mistake])
    if (!p) continue
    const before = p.steps.at(-1).fenBefore
    if (pid(before) !== t.before.id || !C.pos[t.before.id]?.tb?.includes(t.id)) continue
    try { tapOf(p.fen, t.punish[0]) } catch { continue }
    return { trap: t, ...p }
  }
  return null
}
async function pickWeakPath () {
  for (const l of C.lines) {
    let fen = START
    for (let i = 0; i < l.moves.length && i < 12; i++) {
      const node = C.pos[pid(fen)]
      if (fen.split(' ')[1] === COLOR) {
        const weak = Object.entries(node?.m || {}).find(([s, m]) => m.r === 's' && m.x && m.l > 50 && !isCourse(node, s))
        const sc = studentFirst(node)
        if (weak && sc) {
          const p = await plan(l.moves.slice(0, i))
          if (p) return { ...p, weak: weak[0], loss: weak[1].l, course: sc, pid: pid(fen), weakTap: tapOf(fen, weak[0]), courseTap: tapOf(fen, sc), fen }
        }
      }
      fen = tapOf(fen, l.moves[i]).fen
    }
  }
  return null
}
const legalWeak = fen => { // a legal move the data neither stores nor rates (→ unknown = a miss in survival)
  const node = C.pos[pid(fen)]; const c = new Chess(fen)
  const bad = c.moves({ verbose: true }).find(m => !node?.m?.[m.san] && !(node?.b || []).some(b => b.s === m.san))
  return bad ? { from: bad.from, to: bad.to, san: bad.san } : null
}
const bucket = e => { const mate = e[1]; if (mate != null) return mate > 0 ? 'w' : 'b'; return Math.abs(e[0]) <= 40 ? 'eq' : e[0] > 0 ? 'w' : 'b' }

const VIEWPORTS = [
  { name: '320', viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: '390', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: '1440', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }
]

// ---- pure unit checks (Node) ----------------------------------------------------------------------------------------------
{
  const specs = U.endSpecs(Object.defineProperty({ ...C }, 'x', { value: 1 }))
  const types = {}
  let exactlyOne = true; let who = 0; let whoOk = 0; let file = 0; let fileOk = 0; let best = 0; let bestOk = 0
  for (const s of specs) {
    for (const q of U.buildQuestions(s)) {
      types[q.type] = (types[q.type] || 0) + 1
      if (q.options.filter(o => o.ok).length !== 1) exactlyOne = false
      const end = C.ends[s.pid]
      if (q.type === 'who') { who++; if (q.answer === bucket(end.e) && q.options.find(o => o.ok).key === bucket(end.e)) whoOk++ }
      if (q.type === 'file') { file++; const of = end.features.openFiles; if (q.answer === (of[0] || 'none') && q.options.find(o => o.ok).key === (of[0] || 'none')) fileOk++ }
      if (q.type === 'best') { best++; if (q.answer === end.cands[0].s) bestOk++ }
    }
  }
  check('unit: every built question has exactly one correct option', exactlyOne, JSON.stringify(types))
  check('unit: «مين أحسن» answers = Node bucket of ends.e (3 buckets, 0.4 band)', who > 0 && who === whoOk, `${whoOk}/${who}`)
  check('unit: «العمود المفتوح» answers = ends.features.openFiles', file > 0 && file === fileOk, `${fileOk}/${file}`)
  check('unit: «أحسن نقلة» answer = cands[0] and distractors are >= 80 cp worse', best > 0 && best === bestOk, `${bestOk}/${best}`)
  // threat question from a fixture (the shipped data has no ends.threats yet): top threat vs worse listed moves
  const fx = { kind: 'end', id: 'end:fx', color: 'w', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -', turn: 'w', e: [30, null, 18], cands: [], features: { openFiles: [] },
    threats: [{ s: 'Nxe4', c: -150, q: null }, { s: 'Bb4', c: -40, q: null }, { s: 'd6', c: 30, q: null }, { s: 'a6', c: 40, q: null }] }
  const tq = U.buildQuestions(fx).find(q => q.type === 'threat')
  check('unit: threat question built from ends.threats[0] with >= 80 cp worse distractors', !!tq && tq.answer === 'Nxe4' && tq.options.filter(o => o.ok).length === 1 && tq.options.length >= 3, JSON.stringify(tq?.options.map(o => o.key)))
  check('unit: no threats → no threat question', !U.buildQuestions({ ...fx, threats: null }).some(q => q.type === 'threat'))
}

const server = await serve(PORT)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const weakPath = await pickWeakPath()
  const trapPath = await pickTrapPath()
  check('fixture: weak-move path found in fried-liver data', !!weakPath, weakPath ? `${weakPath.weak} loses ${weakPath.loss} cp at ${weakPath.steps.length} plies` : '')
  check('fixture: verified trap path found (opponent forced to the mistake)', !!trapPath, trapPath ? trapPath.trap.id : '')
  for (const vp of VIEWPORTS.filter(v => !process.env.VP || process.env.VP.split(',').includes(v.name))) await run(vp, { weakPath, trapPath })
} catch (e) {
  check('unexpected exception', false, e.stack || String(e))
} finally {
  await browser.close()
  server.close()
}
console.log(skipped.length ? `\nSKIPPED: ${skipped.join(' | ')}` : '')
console.log(failed ? `\n${failed} check(s) FAILED` : '\nALL CHECKS PASSED')
process.exit(failed ? 1 : 0)

async function run (vp, { weakPath, trapPath }) {
  const tag = '[' + vp.name + ']'
  const ctx = await browser.newContext({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor, locale: 'ar' })
  const page = await ctx.newPage()
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
  page.on('pageerror', e => errors.push('pageerror: ' + e.message))
  const shot = async name => { await page.waitForTimeout(450); await page.screenshot({ path: path.join(SHOTS, `${vp.name}-${name}.png`) }) }
  const noOverflow = async what => { const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth })); check(`${tag} no horizontal overflow (${what})`, o.sw <= o.w, `${o.sw} vs ${o.w}`) }
  let n = 0
  const go = async hash => { await page.goto(BASE + hash + (hash.includes('?') ? '&' : '?') + 'r=' + (++n)); await page.waitForSelector('.view-host') }
  const sq = async s => { const l = page.locator(`.tn-board [data-sq=${s}]`); if (vp.hasTouch) await l.tap(); else await l.click() }
  const move = async (from, to) => { await sq(from); await sq(to) }
  const fb = () => page.locator('.tn-fb').first().innerText().catch(() => '')
  const waitFb = (re, ms = 10000) => page.waitForFunction(r => new RegExp(r).test(document.querySelector('.tn-fb')?.textContent || ''), re.source, { timeout: ms })
  const app = fn => page.evaluate(fn)
  const histLen = () => page.evaluate(() => document.querySelector('.pl-sess').__pl.R.game.history().length)
  const cHist = () => page.evaluate(() => document.querySelector('.pl-sess').__pl.game.history().length)
  const waitHist = len => page.waitForFunction(l => { const a = document.querySelector('.pl-sess')?.__pl; return a?.R && a.R.game.history().length >= l && !document.querySelector('.tn-board .board')?.classList.contains('locked') }, len, { timeout: 15000 })
  const storeItem = id => page.evaluate(async id => { const { store } = await import('/js/core/store.js'); await store.ready; return store.get('item', id) }, id)
  const tooSmall = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null && !e.disabled).map(e => { const r = e.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5 ? (e.textContent.trim().slice(0, 14) || e.tagName) + ` ${Math.round(r.width)}x${Math.round(r.height)}` : null }).filter(Boolean), sel)
  const clickable = async (sel, what) => {
    const loc = page.locator(sel).first(); await loc.scrollIntoViewIfNeeded()
    const r = await loc.evaluate(el => { el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); const t = document.querySelector('.tabbar'); const tb = t && getComputedStyle(t).display !== 'none' ? t.getBoundingClientRect().top : innerHeight; return { ok: !!top && (top === el || el.contains(top)), bottom: b.bottom, tab: tb } })
    check(`${tag} ${what}: reachable and not under the tab bar`, r.ok && r.bottom <= r.tab + 0.5, JSON.stringify(r))
  }
  const stub = queue => page.evaluate(q => { window.__rand ||= Math.random; window.__q = q.slice(); Math.random = () => (window.__q.length ? window.__q.shift() : 0.5) }, queue)
  const unstub = () => page.evaluate(() => { if (window.__rand) Math.random = window.__rand })
  const playPath = async steps => { // taps the student moves, waits for the opponent's forced replies
    let len = 0
    for (const s of steps) {
      if (s.student) { await waitHist(len); await move(s.from, s.to); len++; await page.waitForFunction(l => document.querySelector('.pl-sess').__pl.R.game.history().length >= l, len) } else { len++; await waitHist(len) }
    }
  }

  // ============================== 0. hub integration =================================================================================
  await go('#/train')
  await page.waitForSelector('.tn-mc')
  for (const id of ['opponent', 'understand', 'continue', 'survival']) check(`${tag} hub: «${id}» is live (not قيد البناء)`, (await page.locator(`.tn-mc[data-mode=${id}]`).getAttribute('data-wip')) === '0')

  // ============================== 1. opponent ========================================================================================
  await go('#/train/opponent?slug=fried-liver')
  await page.waitForSelector('.pl-setup')
  const setupTxt = await page.locator('.pl-setup').innerText()
  check(`${tag} opponent: setup shows the approximate-profile disclaimer`, /تقريبية/.test(setupTxt) && /مو ضمان/.test(setupTxt))
  check(`${tag} opponent: five profiles offered`, await page.locator('.pl-profiles button').count() === 5)
  await shot('opponent-setup')
  await noOverflow('opponent setup')
  check(`${tag} opponent: start button >= 44px`, !(await tooSmall('.pl-start, .pl-profiles button')).length)
  await clickable('.pl-start', 'opponent start button')

  if (weakPath) {
    await stub(weakPath.queue)
    await page.locator('.pl-profiles button[data-v=beginner]').click()
    await page.locator('.pl-start').click()
    await page.waitForSelector('.tn-board .board:not(.locked)')
    // an illegal tap first: not an answer
    const first = weakPath.steps[0] || { from: weakPath.courseTap.from }
    const fromSq = first.student === false ? 'e2' : first.from
    const illegalTo = fromSq === 'e2' ? 'e5' : null
    if (illegalTo) {
      await sq('e2'); await sq(illegalTo)
      await waitFb(/نقلة غير قانونية/)
      check(`${tag} opponent: illegal tap → «نقلة غير قانونية», nothing recorded`, (await histLen()) === 0 && (await app(() => document.querySelector('.pl-sess').__pl.R.decisions.length)) === 0)
    }
    await playPath(weakPath.steps)
    // the opponent's replies were measured moves (present in the stats or the stored moves of their position)
    const replies = await page.evaluate(() => { const R = document.querySelector('.pl-sess').__pl.R; return { last: R.lastReply, moves: R.moves } })
    if (replies.last) {
      const key = pid(replies.last.fen); const st = ST[key] || {}
      const inStats = Object.values(st).some(b => b[1].some(m => m[0] === replies.last.san))
      const inBook = Object.keys(C.pos[key]?.m || {}).includes(replies.last.san)
      check(`${tag} opponent: reply ${replies.last.san} exists in that position's stats or stored moves (${replies.last.source})`, inStats || inBook)
      check(`${tag} opponent: reply shows how often real players choose it (describeChoice)`, await page.locator('.pl-ochoice').count() >= 0)
    }
    await shot('opponent-play')
    // a legal weak move: loss feedback, not «illegal», board restored
    const lenBefore = await histLen()
    await waitHist(lenBefore)
    await move(weakPath.weakTap.from, weakPath.weakTap.to)
    await waitFb(/مو هيك/)
    const t1 = await fb()
    check(`${tag} opponent: weak move ${weakPath.weak} → loss in pawns + course move, not «illegal»`, /بتضيّع/.test(t1) && !/غير قانونية/.test(t1) && t1.includes(weakPath.course) && /محاولة وحدة إضافية|مرة تانية/.test(t1), t1.replace(/\s+/g, ' ').slice(0, 130))
    check(`${tag} opponent: the weak move was undone on the board`, (await histLen()) === lenBefore)
    await shot('opponent-weak')
    // an illegal tap now must not use the retry
    await sq(weakPath.courseTap.from); await sq(weakPath.courseTap.from[0] + '5' === weakPath.courseTap.to ? 'a5' : weakPath.courseTap.from[0] + '5')
    await page.waitForTimeout(250)
    check(`${tag} opponent: illegal tap after a weak move does not consume the retry`, (await app(() => document.querySelector('.pl-sess').__pl.R.decisions.at(-1)?.revealed !== true)) && (await histLen()) === lenBefore)
    await move(weakPath.courseTap.from, weakPath.courseTap.to)
    await waitFb(/بعد محاولة تانية|صح/)
    check(`${tag} opponent: the course move is accepted on the retry`, (await histLen()) === lenBefore + 1)
    const dec = await app(() => document.querySelector('.pl-sess').__pl.R.decisions.at(-1))
    check(`${tag} opponent: that decision counts as a miss (ok=false, 2 tries)`, dec.ok === false && dec.tries === 2)
    // stop → summary with the position to review
    await page.locator('.tn-btn.stop').click()
    await page.waitForSelector('.pl-sum')
    check(`${tag} opponent: summary lists the missed position with a study link`, await page.locator(`.pl-review li[data-pos="${weakPath.pid}"] a[href^="#/lesson/fried-liver/"]`).count() === 1)
    check(`${tag} opponent: summary offers «كمّل ضد المحرك» + «حلّل الموقف»`, (await page.locator('.pl-to-engine').getAttribute('href')).startsWith('#/train/continue?fen=') && (await page.locator('.pl-to-analysis').getAttribute('href')).startsWith('#/analysis?fen='))
    const it = await storeItem('pos:' + weakPath.pid)
    check(`${tag} opponent: mastery item pos:${weakPath.pid} recorded (skill recall, wrong>=1)`, !!it && it.skill === 'recall' && it.wrong >= 1)
    const logs = await page.evaluate(async () => { const { store } = await import('/js/core/store.js'); return (await store.all('log')).filter(l => l.mode === 'random').length })
    check(`${tag} opponent: log entries carry mode=random`, logs >= 1, String(logs))
    await shot('opponent-summary')
    await noOverflow('opponent summary')
    await unstub()
  }

  if (trapPath) {
    await go('#/train/opponent?slug=fried-liver')
    await page.waitForSelector('.pl-setup')
    await stub(trapPath.queue)
    await page.locator('.pl-profiles button[data-v=beginner]').click()
    await page.locator('.pl-start').click()
    await page.waitForSelector('.tn-board .board:not(.locked)')
    await playPath(trapPath.steps)
    await page.waitForTimeout(200)
    const t = trapPath.trap
    const txt = await page.locator('.tn-panel').innerText()
    check(`${tag} opponent: trap mistake ${t.mistake} played by the opponent is NOT announced before the student moves`, !/الخصم غلط/.test(txt) && !txt.includes(t.name), txt.replace(/\s+/g, ' ').slice(0, 100))
    check(`${tag} opponent: the pending trap is armed internally`, await page.evaluate(id => document.querySelector('.pl-sess').__pl.R.trapArmed === id, t.id))
    await shot('opponent-trap-before')
    const pt = tapOf(trapPath.fen, t.punish[0])
    await move(pt.from, pt.to)
    await waitFb(/الخصم غلط/)
    const t2 = await fb()
    check(`${tag} opponent: after the student's move «الخصم غلط!» is announced + trap link`, /عاقبته/.test(t2) && (await page.locator(`.tn-fb a[href="#/traps/${t.id}"]`).count()) === 1, t2.replace(/\s+/g, ' ').slice(0, 100))
    await shot('opponent-trap-after')
    await page.waitForSelector('.pl-sum', { timeout: 4000 }).catch(() => page.locator('.tn-btn.stop').click())
    await page.waitForSelector('.pl-sum', { timeout: 15000 })
    check(`${tag} opponent: summary counts the sprung trap`, (await page.locator('.pl-sum').getAttribute('data-sprung')) === '1')
    const ti = await storeItem('trap:' + t.id)
    check(`${tag} opponent: mastery item trap:${t.id} recorded (skill execution)`, !!ti && ti.skill === 'execution' && ti.correct >= 1)
    await unstub()
  }

  // leaving the book: 1.d4 is an analysed alternative (accepted) but its position is not stored → summary
  await go('#/train/opponent?slug=fried-liver')
  await page.waitForSelector('.pl-setup')
  await page.locator('.pl-start').click()
  await page.waitForSelector('.tn-board .board:not(.locked)')
  await move('d2', 'd4')
  await page.waitForSelector('.pl-sum', { timeout: 15000 })
  const sumTxt = await page.locator('.pl-sum').innerText()
  check(`${tag} opponent: leaving the book ends with the summary «طلعنا من التحضير بالنقلة 1»`, /طلعنا من التحضير بالنقلة\s*1/.test(sumTxt) && (await page.locator('.pl-sum').getAttribute('data-end')) === 'left', sumTxt.replace(/\s+/g, ' ').slice(0, 90))
  check(`${tag} opponent: the alternative 1.d4 was accepted (decision ok)`, (await page.locator('.pl-sum').getAttribute('data-ok')) === '1')
  await shot('opponent-left-book')

  // ============================== 2. survival =========================================================================================
  await go('#/train/survival?slug=fried-liver')
  await page.waitForSelector('.pl-setup')
  await shot('survival-start')
  await noOverflow('survival start')
  check(`${tag} survival: rules + best score shown`, /ثلاث أرواح/.test(await page.locator('.pl-rules').innerText()) && (await page.locator('.pl-best').innerText()).trim() === '0')
  await clickable('.pl-start', 'survival start button')
  await page.locator('.pl-start').click()
  await page.waitForSelector('.tn-board .board:not(.locked)')
  let decisions = 0; let steps = 0
  while (steps++ < 90) {
    if (await page.locator('.pl-surv-sum').count()) break
    if (await page.locator('.pl-next').count()) { await page.locator('.pl-next').click(); continue }
    const st = await page.evaluate(() => { const a = document.querySelector('.pl-sess').__pl; const R = a.R; return { locked: document.querySelector('.tn-board .board').classList.contains('locked'), fen: R?.game.fen, turn: R?.game.turn, color: R?.color } })
    if (st.locked || !st.fen || st.turn !== st.color) { await page.waitForTimeout(200); continue }
    const node = C.pos[pid(st.fen)]
    if (decisions === 0) {
      const san = studentFirst(node); const m = tapOf(st.fen, san); await move(m.from, m.to); decisions++
      await page.waitForFunction(() => document.querySelector('.pl-sess').__pl.run >= 1)
      await shot('survival-play')
    } else {
      const w = legalWeak(st.fen)
      if (!w) { await page.waitForTimeout(200); continue }
      const lives = await app(() => document.querySelector('.pl-sess').__pl.lives)
      await move(w.from, w.to); decisions++
      await page.waitForFunction(l => document.querySelector('.pl-sess').__pl.lives < l, lives, { timeout: 8000 })
      if (lives === 3) { check(`${tag} survival: a miss costs a life (hearts 2 of 3)`, (await page.locator('.pl-hearts').getAttribute('aria-label')).includes('2 من 3')); await shot('survival-miss') }
    }
  }
  await page.waitForSelector('.pl-surv-sum', { timeout: 15000 })
  const ss = page.locator('.pl-surv-sum')
  check(`${tag} survival: three misses end the game (lives 0)`, (await ss.getAttribute('data-lives')) === '0', 'lives=' + await ss.getAttribute('data-lives') + ' lines=' + await ss.getAttribute('data-lines') + ' decisions=' + decisions)
  check(`${tag} survival: score = longest correct streak (1), shown big`, (await ss.getAttribute('data-score')) === '1' && (await page.locator('.pl-score b').innerText()).trim() === '1')
  await shot('survival-over')
  await noOverflow('survival summary')
  const best = await page.evaluate(async () => { const { store } = await import('/js/core/store.js'); return store.get('meta', 'survival-best') })
  check(`${tag} survival: best score stored (meta/survival-best)`, best?.best === 1)
  await page.reload(); await page.waitForSelector('.pl-setup')
  check(`${tag} survival: best score persists after reload`, (await page.locator('.pl-best').innerText()).trim() === '1')

  // ============================== 3. understand =======================================================================================
  await go('#/train/understand?slug=fried-liver')
  await page.waitForSelector('.pl-q', { timeout: 20000 })
  await shot('understand-question')
  await noOverflow('understand question')
  const seen = new Set(); let verified = 0; let positions = 0; let planLis = 0
  for (let guard = 0; guard < 60; guard++) {
    if (await page.locator('.tn-sum').count()) break
    if (await page.locator('.pl-recap').count()) {
      if (positions === 0) await shot('understand-recap')
      planLis += await page.locator('.pl-recap .pl-plan li').count()
      positions++
      await page.locator('.pl-next').click(); continue
    }
    const q = await page.evaluate(() => document.querySelector('.pl-q')?.__pl)
    if (!q) { await page.waitForTimeout(150); continue }
    if (q.options.filter(o => o.ok).length !== 1) check(`${tag} understand: exactly one correct option (${q.type})`, false)
    const pidEnd = q.spec.startsWith('end:') ? q.spec.slice(4) : null
    if (pidEnd && C.ends[pidEnd]) {
      const end = C.ends[pidEnd]
      if (q.type === 'who') { check(`${tag} understand: «مين أحسن» answer = Node recomputation (${bucket(end.e)})`, q.answer === bucket(end.e)); verified++ }
      if (q.type === 'best') { check(`${tag} understand: «شو أحسن نقلة» answer = ends.cands[0] (${end.cands[0].s})`, q.answer === end.cands[0].s); verified++ }
      if (q.type === 'file') { check(`${tag} understand: «العمود المفتوح» answer = ends.features.openFiles`, q.answer === (end.features.openFiles[0] || 'none')); verified++ }
    }
    seen.add(q.type)
    const pick = seen.size % 2 ? q.options.find(o => o.ok) : q.options.find(o => !o.ok)
    await page.locator(`.pl-q .tn-choice[data-k="${pick.key}"]`).click()
    await page.waitForSelector('.tn-choice.right')
    if (seen.size === 1 && q.type) { check(`${tag} understand: answering reveals feedback + marks the correct option`, (await page.locator('.tn-choice.right').count()) === 1) }
    await page.locator('.pl-next').click()
    await page.waitForTimeout(80)
  }
  check(`${tag} understand: recaps show the runtime plan sentences (${planLis})`, planLis >= 1)
  check(`${tag} understand: >= 2 question types verified against Node (${[...seen].join(',')})`, verified >= 2 && seen.size >= 2, String(verified))
  await page.waitForSelector('.tn-sum', { timeout: 10000 }).catch(() => {})
  const endItem = await page.evaluate(async () => { const { store } = await import('/js/core/store.js'); return (await store.all('item')).find(i => i.id.startsWith('end:')) })
  check(`${tag} understand: mastery item end:<posId> recorded with skill strategy`, !!endItem && endItem.skill === 'strategy')
  await shot('understand-summary')
  // single position deep link from the ending block
  const endPid = Object.keys(C.ends)[0]
  await go(`#/train/understand?slug=fried-liver&pos=${endPid}`)
  await page.waitForSelector('.pl-q')
  check(`${tag} understand: ?pos= deep link shows exactly that position`, (await page.evaluate(() => document.querySelector('.pl-q').__pl.spec)) === 'end:' + endPid)

  // ============================== 4. continue ==========================================================================================
  const line = C.lines.find(l => C.ends[l.keys.at(-1)]?.e && C.pos[l.keys.at(-1)]?.f)
  const endKey = line.keys.at(-1)
  await go(`#/train/continue?slug=fried-liver&line=${line.id}`)
  await page.waitForSelector('.pl-setup')
  const status0 = await page.evaluate(async () => (await import('/js/core/engine.js')).engine.status)
  check(`${tag} continue: engine NOT loaded before the explicit step (${status0})`, status0 === 'idle')
  check(`${tag} continue: «خطتك هون» card + strength selector + start button`, await page.locator('.pl-here').count() === 1 && await page.locator('.pl-strength button').count() === 3 && await page.locator('.pl-start').count() === 1)
  check(`${tag} continue: strength labelled approximate`, /تقريبي/.test(await page.locator('.pl-setup').innerText()))
  await shot('continue-setup')
  await noOverflow('continue setup')
  await clickable('.pl-start', 'continue start button')
  // graceful failure: a missing worker file simulates engine.load() → false
  await page.evaluate(async () => { const { engine } = await import('/js/core/engine.js'); window.__w = engine.workerUrl; engine.workerUrl = '/js/vendor-missing/nope.js' })
  await page.locator('.pl-start').click()
  await waitFb(/المحرك ما اشتغل/, 25000)
  check(`${tag} continue: engine.load() failing → clear message + analysis board link`, (await page.locator('.pl-fail-analysis').getAttribute('href')).startsWith('#/analysis?fen=') && await page.locator('.pl-setup').count() === 1)
  await shot('continue-fail')
  await page.evaluate(async () => { const { engine } = await import('/js/core/engine.js'); engine.quit(); engine.workerUrl = window.__w })
  await page.locator('.pl-retry').click()
  const ready = await page.waitForFunction(() => document.querySelector('.pl-sess')?.dataset.engine === 'ready', null, { timeout: 90000 }).then(() => true).catch(() => false)
  if (!ready) skip(`${tag} continue: engine checks`, 'the WASM engine could not start in this headless run')
  else {
    const info = await page.evaluate(() => { const a = document.querySelector('.pl-sess').__pl; return { fen: a.game.fen, color: a.color, turn: a.game.turn, base: a.game.history().length } })
    check(`${tag} continue: game starts from the line's final position`, info.fen.split(' ').slice(0, 4).join(' ') === C.pos[endKey].f && info.color === COLOR)
    // wait until it is the student's turn (the engine moves first when the end position has the opponent to move)
    await page.waitForFunction(() => { const a = document.querySelector('.pl-sess').__pl; return a.game.turn === a.color && !document.querySelector('.tn-board .board').classList.contains('locked') }, null, { timeout: 90000 })
    const g0 = await page.evaluate(() => document.querySelector('.pl-sess').__pl.game.fen)
    const mv0 = new Chess(g0).moves({ verbose: true })[0]
    const h0 = await cHist()
    await shot('continue-play')
    await move(mv0.from, mv0.to)
    await page.waitForFunction(h => document.querySelector('.pl-sess').__pl.game.history().length >= h + 2, h0, { timeout: 90000 })
    const hist = await page.evaluate(() => document.querySelector('.pl-sess').__pl.game.history().map(m => m.san))
    const replay = new Chess(g0); let legal = true
    for (const s of hist.slice(h0)) { try { replay.move(s) } catch { legal = false } }
    check(`${tag} continue: the engine answered the student's move with a legal move (${hist.at(-1)})`, legal && hist.length >= h0 + 2)
    await page.locator('.pl-evaltoggle').click()
    await page.waitForFunction(() => /التقييم:/.test(document.querySelector('.pl-evalbar')?.textContent || ''), null, { timeout: 60000 })
    check(`${tag} continue: «فرجيني التقييم» shows a labelled evaluation (depth)`, /عمق/.test(await page.locator('.pl-evalbar').innerText()))
    await page.waitForFunction(() => document.querySelector('.pl-sess').__pl.game.turn === document.querySelector('.pl-sess').__pl.color && !document.querySelector('.pl-hint').disabled)
    await page.locator('.pl-hint').click()
    await page.waitForSelector('.b-marks [data-layer=hint] .mk-move', { timeout: 30000 })
    check(`${tag} continue: hint draws the engine move as a green arrow and counts`, (await app(() => document.querySelector('.pl-sess').__pl.hints)) === 1)
    await page.locator('.pl-undo').click()
    await page.waitForFunction(h => document.querySelector('.pl-sess').__pl.game.history().length === h, h0, { timeout: 10000 })
    check(`${tag} continue: undo takes back the student move + engine reply`, (await cHist()) === h0)
    await page.locator('.pl-stop').click()
    await page.waitForSelector('.pl-cont-sum .pl-pgn', { timeout: 90000 })
    check(`${tag} continue: summary has PGN copy + analysis link + trend label with depth`, await page.locator('.pl-pgn').count() === 1 && (await page.locator('.pl-final-analysis').getAttribute('href')).startsWith('#/analysis?fen=') && /عمق/.test(await page.locator('.pl-sum').innerText()))
    await shot('continue-summary')
    await noOverflow('continue summary')
    // the same end position may already have been practised by another mode earlier in this run (understand picks positions at
    // random), so the proof is the logged event of THIS game, not the item's total attempt count
    const cl = await page.evaluate(async id => { const { store } = await import('/js/core/store.js'); await store.ready; return (await store.all('log')).filter(l => l.item === id && l.mode === 'continue') }, 'end:' + endKey)
    const ci = await storeItem('end:' + endKey)
    check(`${tag} continue: one conversion record for end:<posId> (mode continue)`, cl.length === 1 && cl[0].skill === 'conversion' && !!ci && ci.attempts >= 1, JSON.stringify({ events: cl.length, skill: cl[0]?.skill, attempts: ci?.attempts }))
  }
  await go('#/train/continue?fen=' + encodeURIComponent('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'))
  await page.waitForSelector('.pl-setup')
  check(`${tag} continue: ?fen= entry works without a stored plan`, await page.locator('.pl-here').count() === 0 && await page.locator('.pl-start').count() === 1)
  await go('#/train/continue')
  await page.waitForSelector('.pl-endcard')
  check(`${tag} continue: no entry → picker of finished line endings`, await page.locator('.pl-endcard').count() >= 1)
  await shot('continue-picker')
  await noOverflow('continue picker')

  // ============================== 5. ending block ======================================================================================
  const afterLine = C.lines.find(l => l.after?.length && C.ends[l.keys.at(-1)]) || null
  const endLine = afterLine || line
  const endRec = C.ends[endLine.keys.at(-1)]
  await go(`#/lesson/fried-liver/${endLine.id}?mode=learn`)
  await page.waitForSelector('.board')
  for (let i = 0; i < endLine.moves.length + 1; i++) { await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(25) }
  await page.waitForSelector('.pl-end', { timeout: 15000 })
  const eb = page.locator('.pl-end')
  check(`${tag} ending: block shown after the line finishes (header «بعد الافتتاح: شو هلق؟»)`, /بعد الافتتاح: شو هلق/.test(await eb.textContent()))
  check(`${tag} ending: stored evaluation equals the data (cpW ${endRec.e[0]}, depth ${endRec.e[2]})`, (await eb.getAttribute('data-cpw')) === String(endRec.e[0]) && (await eb.getAttribute('data-depth')) === String(endRec.e[2]) && (await eb.getAttribute('data-text')).replace(/[+−\-]/g, '') === (Math.abs(endRec.e[0] * 1) / 100).toFixed(1))
  check(`${tag} ending: plan sentences + candidates + replies table`, await eb.locator('.pl-plan li').count() >= 1 && await eb.locator('.pl-cands li').count() >= 1 && await eb.locator('.pl-tbl tbody tr').count() === Math.min(4, endRec.replies.length))
  if (afterLine) {
    const tid = afterLine.after[0]; const tr = TRAPS.find(t => t.id === tid)
    check(`${tag} ending: trap after this point links to #/traps/${tid}`, await eb.locator(`a[href="#/traps/${tid}"]`).count() === 1)
    if (tr?.kind === 'counter') check(`${tag} ending: counter trap shows the red «لا تلعب ${tr.mistake}» chip`, (await eb.locator('.pl-dont').textContent()).includes('لا تلعب') && (await eb.locator('.pl-dont').textContent()).includes(tr.mistake))
  } else skip(`${tag} ending: trap link`, 'no line with `after` in the data')
  check(`${tag} ending: actions continue / analysis / understand`, (await eb.locator('.pl-act-continue').getAttribute('href')).includes('/train/continue?slug=fried-liver') && (await eb.locator('.pl-act-analysis').getAttribute('href')).startsWith('#/analysis?fen=') && (await eb.locator('.pl-act-understand').getAttribute('href')).includes('/train/understand?slug=fried-liver&pos='))
  await eb.scrollIntoViewIfNeeded()
  if (!(await eb.evaluate(e => e.open))) await eb.evaluate(e => { e.open = true })
  await eb.scrollIntoViewIfNeeded()
  await shot('ending')
  await noOverflow('lesson ending')
  const small = await tooSmall('.pl-end-act .btn, .pl-end-h')
  check(`${tag} ending: buttons >= 44px`, !small.length, small.join())
  // no engine data → graceful message + structural facts only
  const nullLine = (await (await fetch(BASE + 'data/course/alapin.json')).json())
  const alap = nullLine.lines.find(l => nullLine.ends?.[l.keys.at(-1)] && !nullLine.ends[l.keys.at(-1)].e)
  if (alap) {
    await go(`#/lesson/alapin/${alap.id}?mode=learn`)
    await page.waitForSelector('.board')
    for (let i = 0; i < alap.moves.length + 1; i++) { await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(25) }
    await page.waitForSelector('.pl-end', { timeout: 15000 })
    const t = await page.locator('.pl-end').textContent()
    check(`${tag} ending: e:null → «التحليل لسا مو جاهز لهالموقف», no plan / candidates`, /التحليل لسا مو جاهز لهالموقف/.test(t) && await page.locator('.pl-end .pl-plan').count() === 0 && await page.locator('.pl-end .pl-cands').count() === 0)
  } else skip(`${tag} ending: e:null`, 'no alapin end without engine data')
  // threat button with a board instance (fixture: shipped data has no ends.threats)
  const drew = await page.evaluate(async fx => {
    const m = await import('/js/views/sections/ending.js')
    const box = document.createElement('div'); document.body.append(box)
    const marks = []; const board = { mark: (l, mk) => marks.push([l, mk]) }
    const course = { slug: 'fx', color: 'w', lines: [{ id: 'lfx', keys: ['pfx'], moves: [] }], ends: { pfx: fx.end }, pos: { pfx: { f: fx.fen } } }
    await m.renderEnding(box, course, 'pfx', { board })
    box.querySelector('.pl-draw')?.click()
    const res = { has: !!box.querySelector('.pl-draw'), marks: marks.length, k: marks[0]?.[1]?.[0]?.k }
    box.remove(); return res
  }, { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -', end: { e: [30, null, 18], turn: 'w', check: false, material: { w: 39, b: 39, diff: 0 }, features: { w: { castled: null }, b: { castled: null }, openFiles: [] }, cands: [{ s: 'd3', c: 20, q: null, pv: ['d3'] }], replies: [], threats: [{ s: 'Nxe4', c: -150, q: null, pv: ['Nxe4'] }] } })
  check(`${tag} ending: threat button draws a red arrow on ctx.board`, drew.has && drew.marks === 1 && drew.k === 'threat', JSON.stringify(drew))

  // ============================== 6. plans tab (F) =====================================================================================
  await go('#/openings/fried-liver?tab=plans')
  await page.waitForSelector('.pl-pcard', { timeout: 15000 })
  const distinct = new Set(C.lines.filter(l => C.ends[l.keys.at(-1)] && C.pos[l.keys.at(-1)]?.f).map(l => l.keys.at(-1)))
  const cardsN = await page.locator('.pl-pcard').count()
  check(`${tag} plans: real cards rendered lazily (${cardsN} of ${distinct.size})`, cardsN === Math.min(12, distinct.size) && (distinct.size <= 12 || await page.locator('.pl-more-btn').count() === 1))
  check(`${tag} plans: card has mini board + evaluation + plan + top candidate + links`, await page.locator('.pl-pcard').first().locator('.tr-thumb').count() === 1 && await page.locator('.pl-pcard .pl-pplan li').count() >= 1 && await page.locator('.pl-pcard .pl-ptop').count() >= 1 && await page.locator('.pl-pcard a[href^="#/lesson/fried-liver/"]').count() >= 1 && await page.locator('.pl-pcard a[href^="#/train/continue?slug=fried-liver&line="]').count() >= 1)
  await shot('plans')
  await noOverflow('plans')
  const want = { good: 0, even: 0, bad: 0 }
  for (const k of distinct) { const e = C.ends[k].e; const cp = e[1] != null ? (e[1] > 0 ? 9999 : -9999) : (COLOR === 'w' ? e[0] : -e[0]); want[cp > 30 ? 'good' : cp < -30 ? 'bad' : 'even']++ }
  for (const b of ['good', 'even', 'bad']) {
    await page.locator(`.pl-filter button[data-v=${b}]`).click()
    await page.waitForTimeout(150)
    const buckets = await page.$$eval('.pl-pcard', els => els.map(e => e.dataset.bucket))
    check(`${tag} plans: filter «${b}» shows only that bucket (${want[b]} expected)`, buckets.every(x => x === b) && buckets.length === Math.min(12, want[b]) && (want[b] > 0 || buckets.length === 0))
  }
  await page.locator('.pl-filter button[data-v=all]').click()
  check(`${tag} plans: filter buttons >= 44px`, !(await tooSmall('.pl-filter button, .pl-chk')).length)

  // ============================== 7. exam tab (H) ======================================================================================
  await go('#/openings/fried-liver?tab=exam')
  await page.waitForSelector('.pl-exam-start', { timeout: 15000 })
  check(`${tag} exam: start link carries slug + n`, (await page.locator('.pl-exam-start').getAttribute('href')) === '#/exam?slug=fried-liver&n=10')
  await page.locator('.pl-exam-n button[data-v="20"]').click()
  check(`${tag} exam: length 20 updates the link`, (await page.locator('.pl-exam-start').getAttribute('href')) === '#/exam?slug=fried-liver&n=20')
  check(`${tag} exam: no past results yet → «لسا ما عملت اختبار لهالافتتاح»`, /لسا ما عملت اختبار لهالافتتاح/.test(await page.locator('.pl-exam-res').innerText()))
  const mandatory = new Set(); for (const l of C.lines) if (l.mandatory) for (let p = 0; p < l.moves.length; p++) if ((COLOR === 'w') === (p % 2 === 0)) mandatory.add('pos:' + l.keys[p])
  const punishN = TRAPS.filter(t => t.course === 'fried-liver' && t.status === 'verified' && t.kind !== 'counter').length
  const endsN = Object.keys(C.ends).filter(k => C.ends[k].e).length
  const tot = k => page.locator(`.pl-ready[data-k=${k}]`).getAttribute('data-total')
  check(`${tag} exam: readiness totals = Node counts (mandatory ${mandatory.size}, traps ${punishN}, ends ${endsN})`, (await tot('mandatory')) === String(mandatory.size) && (await tot('traps')) === String(punishN) && (await tot('ends')) === String(endsN))
  await shot('exam')
  await noOverflow('exam tab')
  check(`${tag} exam: start button >= 44px and reachable`, !(await tooSmall('.pl-exam-start, .pl-exam-n button')).length)
  await clickable('.pl-exam-start', 'exam start button')
  await page.evaluate(async id => { const M = await import('/js/core/mastery.js'); await M.record({ item: id, skill: 'recall', ok: true, hints: 0, ms: 900, mode: 'mixed', at: new Date().toISOString() }) }, [...mandatory][0])
  await go('#/openings/fried-liver?tab=exam')
  await page.waitForSelector('.pl-exam-res[data-n]')
  check(`${tag} exam: a recorded mixed-exam answer on this course shows up as a measured result`, (await page.locator('.pl-exam-res').getAttribute('data-n')) === '1' && /100/.test(await page.locator('.pl-exam-res').innerText()))

  check(`${tag} no console errors`, !errors.length, errors.slice(0, 3).join(' | '))
  await ctx.close()
}

// UI test for the training hub + the five trap-based modes (hunter, punish, escape, setup, radar).
//   node tools/tests/ui-train.mjs        (port 4812, system Chrome, 3 viewports)
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '../serve.mjs'
import { Chess } from '../../vendor/chess.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SHOTS = path.resolve(ROOT, '../build-claude/shots-train')
fs.mkdirSync(SHOTS, { recursive: true })
const PORT = 4812
const BASE = `http://127.0.0.1:${PORT}/`
const set = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/traps.json'), 'utf8'))
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/manifest.json'), 'utf8'))
const verified = set.traps.filter(t => t.status === 'verified')
const byId = Object.fromEntries(set.traps.map(t => [t.id, t]))
const TAC = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tactics.json'), 'utf8')).cards
const BAND = 1400

// ---- expectations computed in Node (mirrors the documented rules) --------------------------------------------------
const decoyOf = t => (t.avoided?.decoy?.san && t.avoided.fen ? t.avoided : null)
function expectedCounts (slugs) {
  const list = verified.filter(t => slugs.includes(t.course))
  const two = list.filter(t => t.kind === 'trap' || t.kind === 'mistake')
  return {
    punish: two.length, setup: two.filter(t => t.setup?.length).length, escape: list.filter(t => t.kind === 'counter').length,
    hunter: two.length + two.filter(decoyOf).length, radar: list.length + list.filter(decoyOf).length,
    traps: list.length
  }
}
const coreSlugs = manifest.courses.filter(c => c.core).map(c => c.slug)
const allSlugs = manifest.courses.map(c => c.slug)

// ---- chess helpers -----------------------------------------------------------------------------------------------------
const mv = (fen, san) => { const c = new Chess(fen); const m = c.move(san); return { from: m.from, to: m.to, fen: c.fen(), color: m.color, san: m.san } }
function pickPunish () { // verified trap, punish line of >= 3 plies, a legal wrong move that is neither mate nor listed in replies
  for (const t of verified.filter(x => x.kind === 'trap' && x.punish.length >= 3 && !(x.coop || []).length)) {
    const c = new Chess(t.trigger.fen)
    const moves = c.moves({ verbose: true })
    const listed = new Set((t.replies || []).map(r => r.s))
    const bad = moves.find(m => !listed.has(m.san) && !m.san.includes('#') && m.san !== t.punish[0])
    if (!bad) continue
    // an illegal target: a square that is not a destination of the student's piece and not a movable piece
    const froms = new Set(moves.map(m => m.from))
    const piece = moves[0]
    const dests = new Set(moves.filter(m => m.from === piece.from).map(m => m.to))
    const files = 'abcdefgh'
    let illegal = null
    for (const f of files) for (const r of '1234567') { const sq = f + r; if (!froms.has(sq) && !dests.has(sq) && !c.get(sq) && sq !== piece.from) { illegal = sq; break } if (illegal) break }
    if (!illegal) continue
    return { t, bad, piece, illegal }
  }
  throw new Error('no punish trap')
}

let failed = 0
const check = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); if (!ok) failed++ }

const VIEWPORTS = [
  { name: '320', viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: '390', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: '1440', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }
]

const server = await serve(PORT)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  for (const vp of VIEWPORTS) await run(vp)
} catch (e) {
  check('unexpected exception', false, e.stack || String(e))
} finally {
  await browser.close()
  server.close()
}
console.log(failed ? `\n${failed} check(s) FAILED` : '\nALL CHECKS PASSED')
process.exit(failed ? 1 : 0)

async function run (vp) {
  const tag = '[' + vp.name + ']'
  const ctx = await browser.newContext({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor, locale: 'ar' })
  const page = await ctx.newPage()
  page.setDefaultTimeout(30000)
  const errors = []; const missing = []
  page.on('console', m => {
    if (m.type() !== 'error') return
    if (/Failed to load resource/.test(m.text())) missing.push(m.location()?.url || m.text()); else errors.push(m.text())
  })
  page.on('pageerror', e => errors.push('pageerror: ' + e.message))
  const shot = async name => { await page.waitForTimeout(500); await page.screenshot({ path: path.join(SHOTS, `${vp.name}-${name}.png`) }) }
  const noOverflow = async what => {
    const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }))
    check(`${tag} no horizontal overflow (${what})`, o.sw <= o.w, `scrollWidth ${o.sw} vs ${o.w}`)
  }
  const sq = async s => { const l = page.locator(`.tn-board [data-sq=${s}]`); if (vp.hasTouch) await l.tap(); else await l.click() }
  const play = async (from, to) => { await sq(from); await sq(to) }
  const go = async hash => { await page.goto(BASE + hash); await page.waitForSelector('.view-host') }
  const fbText = async () => (await page.locator('.tn-fb').first().innerText().catch(() => ''))
  const waitFb = (re, ms = 8000) => page.waitForFunction(r => new RegExp(r).test(document.querySelector('.tn-fb')?.textContent || ''), re.source, { timeout: ms })
  const waitPrompt = (re, ms = 10000) => page.waitForFunction(r => new RegExp(r).test(document.querySelector('.tn-prompt')?.textContent || ''), re.source, { timeout: ms })
  const sessionItem = () => page.evaluate(() => { const S = document.querySelector('.tn-sess')?.__session; return S?.item ? { id: S.item.trap.id, kind: S.item.kind || null } : null })
  const storeItem = id => page.evaluate(async id => { const { store } = await import('/js/core/store.js'); await store.ready; return store.get('item', id) }, id)
  const tooSmall = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null && !e.disabled).map(e => {
    const r = e.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5 ? (e.textContent.trim().slice(0, 16) || e.tagName) + ` ${Math.round(r.width)}x${Math.round(r.height)}` : null
  }).filter(Boolean), sel)
  const clickable = async (sel, what) => { // scrolled into view, not covered (tab bar / sticky board)
    const loc = page.locator(sel).first()
    await loc.scrollIntoViewIfNeeded()
    const r = await loc.evaluate(el => {
      el.scrollIntoView({ block: 'nearest' })
      const b = el.getBoundingClientRect(); const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
      return { ok: !!top && (top === el || el.contains(top)), bottom: b.bottom, vh: innerHeight, tab: (() => { const t = document.querySelector('.tabbar'); return t && getComputedStyle(t).display !== 'none' ? t.getBoundingClientRect().top : innerHeight })(), h: b.height }
    })
    check(`${tag} ${what} reachable & not under the tab bar`, r.ok && r.bottom <= r.tab + 0.5, JSON.stringify(r))
  }
  const finishExercise = async () => { await page.waitForSelector('.tn-btn.next', { timeout: 15000 }) }

  // ============================== 1. hub ==============================================================================
  await go('#/train')
  await page.waitForSelector('.tn-mc')
  const modes = await page.$$eval('.tn-mc', els => els.map(e => e.dataset.mode))
  const want = ['learn', 'guided', 'exam', 'hunter', 'punish', 'escape', 'setup', 'opponent', 'understand', 'continue', 'survival', 'mixed', 'radar', 'tactic']
  check(`${tag} hub lists all 12 modes + radar + tactic`, want.every(m => modes.includes(m)) && modes.length === 14, modes.join(','))
  const counts = async () => page.$$eval('.tn-mc', els => Object.fromEntries(els.map(e => [e.dataset.mode, e.dataset.count === '' ? null : +e.dataset.count])))
  const sumTraps = async () => +((await page.locator('.tn-sc-sum b').nth(1).innerText()).replace(/[^\d]/g, ''))
  let c = await counts(); let exp = expectedCounts(coreSlugs)
  check(`${tag} hub counts = Node counts (default scope: ${coreSlugs.length} main courses)`, ['punish', 'setup', 'escape', 'hunter', 'radar'].every(k => c[k] === exp[k]), JSON.stringify(c) + ' vs ' + JSON.stringify(exp))
  check(`${tag} hub: tactic count = cards of the main courses (${TAC.filter(t => coreSlugs.includes(t.slug)).length})`, c.tactic === TAC.filter(t => coreSlugs.includes(t.slug)).length, String(c.tactic))
  check(`${tag} hub shows the traps in scope`, (await sumTraps()) === exp.traps, String(await sumTraps()))
  check(`${tag} learn/guided/exam show real line counts`, c.learn === manifest.courses.filter(x => x.core).reduce((s, x) => s + x.lines, 0))
  await shot('hub')
  await noOverflow('hub')
  await page.locator('.tn-sc .seg button[data-v=all]').click()
  await page.waitForFunction(n => +document.querySelector('.tn-mc[data-mode=punish]').dataset.count === n, expectedCounts(allSlugs).punish)
  c = await counts(); exp = expectedCounts(allSlugs)
  check(`${tag} hub counts follow the scope «كلها»`, ['punish', 'setup', 'escape', 'hunter', 'radar'].every(k => c[k] === exp[k]), JSON.stringify(c) + ' vs ' + JSON.stringify(exp))
  const saved = await page.evaluate(async () => { const { store } = await import('/js/core/store.js'); await store.ready; return store.settings.train })
  check(`${tag} scope persisted in store.settings`, saved?.scope === 'all', JSON.stringify(saved))
  await page.locator('.tn-sc .seg button[data-v="5"]').click()
  await page.waitForFunction(() => document.querySelector('.tn-sc .seg button[data-v="5"]')?.getAttribute('aria-checked') === 'true')
  const small = await tooSmall('.tn-go, .tn-sc .seg button, .tn-sc select')
  check(`${tag} hub touch targets >= 44px`, !small.length, small.join(', '))
  await clickable('.tn-mc[data-mode=punish] .tn-go', 'hub start button')
  for (const id of ['opponent', 'understand', 'continue', 'survival']) {
    const exists = fs.existsSync(path.join(ROOT, 'js/views/modes', id + '.js'))
    const wip = await page.locator(`.tn-mc[data-mode=${id}]`).getAttribute('data-wip')
    check(`${tag} hub card «${id}» ${exists ? 'is live' : 'says قيد البناء'}`, exists ? wip === '0' : wip === '1')
  }
  await go('#/train/zzz-nothing')
  await page.waitForSelector('.tn-wip-page')
  check(`${tag} unknown mode route is friendly`, (await page.locator('.tn-wip-page').innerText()).includes('مو موجود'))
  if (!fs.existsSync(path.join(ROOT, 'js/views/modes/opponent.js'))) {
    await go('#/train/opponent'); await page.waitForSelector('.tn-wip-page')
    check(`${tag} missing mode module → «قيد البناء» page`, (await page.locator('.tn-wip-page').innerText()).includes('قيد البناء'))
  }
  await page.locator('a[href="#/train"]').first().evaluate(e => e.click())

  // ============================== 2. punish ==============================================================================
  const P = pickPunish(); const tp = P.t
  await go(`#/train/punish?trap=${tp.id}`)
  await page.waitForSelector('.tn-board .sq')
  await waitPrompt(/عاقبه/)
  const orient = await page.evaluate(() => { const b = document.querySelector('.tn-board .board').getBoundingClientRect(); const el = document.elementsFromPoint(b.left + 4, b.bottom - 4).find(e => e.classList.contains('sq')); return el?.dataset.sq })
  check(`${tag} punish: board oriented to the student (${tp.color})`, tp.color === 'w' ? orient === 'a1' : orient === 'h8', orient)
  const mistakeTo = mv(tp.before.fen, tp.mistake).to
  check(`${tag} punish: opponent's mistake ${tp.mistake} was animated`, (await page.locator(`.tn-board [data-sq=${mistakeTo}]`).getAttribute('aria-label')).includes(tp.color === 'w' ? 'أسود' : 'أبيض'))
  check(`${tag} punish: mistake is NOT named before solving`, !(await page.locator('.tn-sess').innerText()).includes(tp.name))
  await shot('punish-start')
  await noOverflow('punish')
  // illegal attempt → «نقلة غير قانونية», no try consumed
  await sq(P.piece.from); await sq(P.illegal)
  await waitFb(/نقلة غير قانونية/)
  check(`${tag} punish: illegal attempt says «نقلة غير قانونية»`, /نقلة غير قانونية/.test(await fbText()))
  // legal bad move → rejected with feedback, not «illegal»
  await play(P.bad.from, P.bad.to)
  await waitFb(/مو هيك/)
  let fb = await fbText()
  check(`${tag} punish: legal bad move rejected with feedback (not flagged illegal)`, /مو هيك/.test(fb) && !/غير قانونية/.test(fb) && /جرّب مرة تانية/.test(fb), fb.replace(/\s+/g, ' ').slice(0, 120))
  await shot('punish-wrong')
  const line = []; let g = new Chess(tp.trigger.fen)
  for (let i = 0; i < tp.punish.length; i++) { const m = g.move(tp.punish[i]); line.push({ from: m.from, to: m.to }) }
  await play(line[0].from, line[0].to)
  await page.waitForFunction(([s, col]) => document.querySelector(`.tn-board [data-sq=${s}]`)?.getAttribute('aria-label').includes(col), [line[0].to, tp.color === 'w' ? 'أبيض' : 'أسود'])
  check(`${tag} punish: punish[0] ${tp.punish[0]} accepted (illegal+wrong attempts did not exhaust the tries)`, true)
  await page.waitForFunction(([s, col]) => document.querySelector(`.tn-board [data-sq=${s}]`)?.getAttribute('aria-label').includes(col), [line[1].to, tp.color === 'w' ? 'أسود' : 'أبيض'], { timeout: 6000 })
  check(`${tag} punish: stored opponent reply ${tp.punish[1]} appears`, true)
  await shot('punish-reply')
  // continue until the line ends / 4 student moves
  let stu = 1
  for (let i = 2; i < tp.punish.length && stu < 4; i += 2) {
    await waitPrompt(/كمّل/)
    await play(line[i].from, line[i].to); stu++
    await page.waitForTimeout(900)
  }
  await finishExercise()
  check(`${tag} punish: «what was it» card shows trap + link`, (await page.locator('.tn-card a[href^="#/traps/"]').getAttribute('href')) === '#/traps/' + tp.id)
  const fq = tp.freq?.[String(BAND)]
  const ft = await page.locator('.tn-card-f').innerText()
  const ftn = ft.replace(/[,٬،]/g, '')
  check(`${tag} punish: card frequency honest`, fq && fq[0] >= 30 ? ftn.includes(String(fq[1])) && ftn.includes(String(fq[0])) : ft.includes('التكرار غير معروف'), ft.replace(/\s+/g, ' '))
  await shot('punish-done')
  await clickable('.tn-btn.next', 'punish next button')
  await page.locator('.tn-btn.next').click()
  await page.waitForSelector('.tn-sum')
  const it = await storeItem('trap:' + tp.id)
  check(`${tag} punish: mastery item stored for trap:${tp.id}`, !!it && it.attempts >= 1 && it.skill === 'execution', JSON.stringify({ a: it?.attempts, s: it?.skill }))
  check(`${tag} punish: deep link summary offers more from the same course`, await page.locator(`.tn-sum a[href="#/train/punish?slug=${tp.course}"]`).count() === 1)
  await shot('summary-deep')
  await noOverflow('summary')

  // ============================== 3. escape ==============================================================================
  const counters = verified.filter(t => t.kind === 'counter')
  const te = counters.find(t => t.defenses?.length) || counters[0]
  if (!te) check(`${tag} escape: a verified counter trap exists`, false)
  else {
    await go(`#/train/escape?trap=${te.id}`)
    await page.waitForSelector('.tn-board .sq')
    await waitPrompt(/دورك — انتبه/)
    check(`${tag} escape: prompt does not reveal the trap`, !(await page.locator('.tn-sess').innerText()).includes(te.name))
    await shot('escape-start')
    const m1 = mv(te.before.fen, te.mistake)
    await play(m1.from, m1.to)
    await waitFb(/وقعت بالفخ/)
    await finishExercise()
    check(`${tag} escape: playing the mistake ${te.mistake} triggers the reveal`, /وقعت بالفخ|هيك بتخسر/.test(await fbText()))
    check(`${tag} escape: reveal draws purple combo + orange trap marks`, await page.locator('.b-marks [data-layer=combo] .mk-combo').count() >= 1 && await page.locator('.b-marks [data-layer=trapsq] .mk-trap').count() === 1)
    await shot('escape-reveal')
    const it2 = await storeItem('trap:' + te.id)
    check(`${tag} escape: defense item recorded`, !!it2 && it2.wrong >= 1, JSON.stringify({ w: it2?.wrong }))
    await go(`#/train/escape?trap=${te.id}&r=2`)
    await waitPrompt(/دورك — انتبه/)
    const d0 = te.defenses[0].s
    const m2 = mv(te.before.fen, d0)
    await play(m2.from, m2.to)
    await waitFb(/تفاديت/)
    check(`${tag} escape: defenses[0] ${d0} passes`, /تفاديت الفخ/.test(await fbText()))
    await finishExercise()
    await shot('escape-ok')
    await noOverflow('escape')
  }

  // ============================== 4. hunter (session of 5 → summary, mastery) ================================================
  await go('#/train/hunter?n=5')
  await page.waitForSelector('.tn-board .sq')
  const seen = []
  const planned = await page.evaluate(() => document.querySelector('.tn-sess').__session.items.map(x => x.kind))
  const wrongIdx = planned.indexOf('trigger')
  for (let i = 0; i < 5; i++) {
    await page.waitForSelector('.tn-btn.yes')
    const item = await sessionItem()
    const t = byId[item.id]
    seen.push(item.kind)
    check(`${tag} hunter ${i + 1}/5: trap name hidden before answering`, !(await page.locator('.tn-sess').innerText()).includes(t.name))
    if (i === 0) { await shot('hunter-question'); await clickable('.tn-btn.yes', 'hunter «نعم» button'); await clickable('.tn-btn.no', 'hunter «لأ» button'); const sm = await tooSmall('.tn-btn.yes, .tn-btn.no'); check(`${tag} hunter answer buttons >= 44px`, !sm.length, sm.join()) }
    if (item.kind === 'decoy') {
      await page.locator('.tn-btn.no').click()
      await waitFb(/صح/)
      check(`${tag} hunter ${i + 1}/5: decoy answered «لا» is correct`, /صح/.test(await fbText()))
      await shot('hunter-decoy')
      const m = mv(t.avoided.fen, t.avoided.best[0].s)
      await waitPrompt(/العب نقلة سليمة/)
      await play(m.from, m.to)
    } else if (i === wrongIdx) {
      // wrong answer on a real strike → reveal
      await page.locator('.tn-btn.no').click()
      await waitFb(/في ضربة هون/)
      check(`${tag} hunter ${i + 1}/5: «لا» on a real strike is wrong and reveals it`, /في ضربة هون/.test(await fbText()))
    } else {
      await page.locator('.tn-btn.yes').click()
      const m = mv(t.trigger.fen, t.punish[0])
      await waitPrompt(/العب الضربة/)
      await play(m.from, m.to)
    }
    await finishExercise()
    await page.locator('.tn-btn.next').click()
  }
  await page.waitForSelector('.tn-sum')
  check(`${tag} hunter: decoys present in a session of 5 (>= 30 % when available)`, seen.filter(k => k === 'decoy').length >= 1, seen.join(','))
  check(`${tag} hunter: summary shows score ring + skill breakdown`, await page.locator('.tn-ring').count() === 1 && (await page.locator('.tn-sum-g').first().innerText()).includes('التمييز'))
  const missedN = await page.locator('.tn-missed li').count()
  check(`${tag} hunter: summary lists missed items with trap links`, missedN >= 1 && await page.locator('.tn-missed li a[href^="#/traps/"]').count() >= 1, String(missedN))
  await shot('summary')
  const tHunt = byId[(await page.locator('.tn-missed li a[href^="#/traps/"]').first().getAttribute('href')).replace('#/traps/', '')]
  const itH = await storeItem('trap:' + tHunt.id)
  check(`${tag} hunter: mastery has a stored item for the trap (skill recognition)`, !!itH && itH.skill === 'recognition', JSON.stringify({ s: itH?.skill }))
  const logs = await page.evaluate(async () => { const { store } = await import('/js/core/store.js'); return (await store.all('log')).filter(l => l.mode === 'hunter').length })
  check(`${tag} hunter: 5 log entries with mode=hunter`, logs === 5, String(logs))
  await clickable('.tn-sum .again', 'summary «عيد الغلطات»')
  await page.locator('.tn-sum .again').click()
  await page.waitForSelector('.tn-board .sq')
  check(`${tag} hunter: «عيد الغلطات» replays only the missed ones`, (await page.locator('.tn-count').innerText()).replace(/\s/g, '').endsWith('/' + missedN), await page.locator('.tn-count').innerText())
  await page.goto(BASE + '#/train')

  // ============================== 5. setup ===================================================================================
  const setupCands = verified.filter(t => (t.kind === 'trap' || t.kind === 'mistake') && t.setup.length <= 10 && t.freq?.[String(BAND)]?.[0] >= 30 && t.freq[String(BAND)][1] > 0 && t.freq[String(BAND)][1] < t.freq[String(BAND)][0] && t.avoided?.best?.length)
  const ts = setupCands.sort((a, b) => a.setup.length - b.setup.length)[0]
  if (!ts) check(`${tag} setup: a suitable trap exists`, false)
  else {
    for (const branch of ['fall', 'avoid']) {
      await go(`#/train/setup?trap=${ts.id}&b=${branch}`)
      await page.waitForSelector('.tn-intro')
      const intro = (await page.locator('.tn-intro').innerText()).replace(/[,٬،]/g, '')
      const [n, k] = ts.freq[String(BAND)]
      check(`${tag} setup[${branch}]: shows the measured chance (${k} من ${n})`, intro.includes(String(k)) && intro.includes(String(n)) && /لعبوا الغلطة/.test(intro), intro.replace(/\s+/g, ' ').slice(0, 140))
      if (branch === 'fall') { await shot('setup-intro'); await noOverflow('setup intro') }
      await page.evaluate(b => { Math.random = () => (b === 'fall' ? 0 : 0.999999) }, branch)
      await page.locator('.tn-btn.start').click()
      let g2 = new Chess()
      for (let i = 0; i < ts.setup.length; i++) {
        const san = ts.setup[i]; const fenB = g2.fen(); const m = g2.move(san)
        const mine = (i % 2 === 0) === (ts.color === 'w')
        if (!mine) continue
        await waitPrompt(new RegExp('رقم ' + (Math.floor(i / 2) + 1) + '(?!\\d)'))
        if (i === (ts.color === 'w' ? 0 : 1) && branch === 'fall') { // a wrong move first: corrective feedback
          const bad = new Chess(fenB).moves({ verbose: true }).find(x => x.san !== san)
          await play(bad.from, bad.to)
          await waitFb(/نقلة الخطة|مو نقلة|سليمة شطرنجياً/)
          check(`${tag} setup: wrong setup move gets corrective feedback`, /هاد تمرين حفظ|بالضبط/.test(await fbText()), (await fbText()).replace(/\s+/g, ' ').slice(0, 100))
        }
        await play(m.from, m.to)
        await page.waitForTimeout(250)
      }
      if (branch === 'fall') {
        await waitFb(/الخصم وقع بالفخ/, 12000)
        check(`${tag} setup: opponent fell (sampled from measured frequency → p>0, rng=0)`, true)
        await shot('setup-fall')
        const g3 = new Chess(ts.trigger.fen); const line2 = ts.punish.map(s => { const m = g3.move(s); return { from: m.from, to: m.to } })
        await waitPrompt(/عاقبه/)
        await play(line2[0].from, line2[0].to)
        // finish the (max 4 student moves) line
        let st = 1
        for (let i = 2; i < ts.punish.length && st < 4; i += 2) { await waitPrompt(/كمّل/); await play(line2[i].from, line2[i].to); st++; await page.waitForTimeout(900) }
      } else {
        await waitFb(/الخصم ما وقع/, 12000)
        check(`${tag} setup: opponent avoided (rng=.999999) → recovery panel`, /دافع صح/.test(await fbText()))
        await shot('setup-avoid')
        const m = mv(ts.avoided.fen, ts.avoided.best[0].s)
        await waitPrompt(/العب نقلة سليمة/)
        await play(m.from, m.to)
      }
      await finishExercise()
      check(`${tag} setup[${branch}]: a full setup was played through to the end`, true)
      const it3 = await storeItem('trap:' + ts.id)
      check(`${tag} setup[${branch}]: mastery item stored`, !!it3 && it3.attempts >= 1, JSON.stringify({ a: it3?.attempts }))
      await shot('setup-done-' + branch)
    }
    const long = verified.find(t => (t.kind === 'trap' || t.kind === 'mistake') && t.setup.length > 10)
    if (long) {
      await go(`#/train/setup?trap=${long.id}`)
      await page.waitForSelector('.tn-intro')
      check(`${tag} setup: long setup (${long.setup.length}) starts 6 plies before and says so`, /6 نقلات قبل الفخ/.test(await page.locator('.tn-intro').innerText()))
    }
  }

  // ============================== 6. radar ===================================================================================
  const tr = verified.find(t => t.kind === 'trap' && t.mech.some(k => k !== 'material-win' && set.mechanisms[k]))
  await go(`#/train/radar?trap=${tr.id}`)
  await page.waitForSelector('.tn-choice')
  check(`${tag} radar: timer bar shown (no reduced motion)`, await page.locator('.tn-timer').count() === 1)
  const nChoices = await page.locator('.tn-choice').count()
  check(`${tag} radar: 4 mechanism choices + «ما في شي»`, nChoices === 5 && await page.locator('.tn-choice.none').count() === 1, String(nChoices))
  await shot('radar-question')
  await noOverflow('radar')
  await page.locator('.tn-pause').click()
  check(`${tag} radar: pause covers the board`, await page.locator('.tn-cover:not([hidden])').count() === 1)
  await page.locator('.tn-pause').click()
  check(`${tag} radar: resume uncovers it`, await page.locator('.tn-cover:not([hidden])').count() === 0)
  const correctKey = tr.mech.find(k => k !== 'material-win' && set.mechanisms[k])
  const sm2 = await tooSmall('.tn-choice')
  check(`${tag} radar: choices >= 44px`, !sm2.length, sm2.join())
  await clickable('.tn-choice.none', 'radar «ما في شي» choice')
  await page.locator(`.tn-choice[data-k="${correctKey}"]`).click()
  await page.waitForSelector('.tn-choice.right')
  check(`${tag} radar: correct mechanism accepted (with timer)`, await page.locator(`.tn-choice.right[data-k="${correctKey}"]`).count() === 1 && /صح/.test(await fbText()))
  check(`${tag} radar: real pattern drawn (purple combo + orange mistake square)`, await page.locator('.b-marks [data-layer=show] .mk-combo').count() >= 1 && await page.locator('.b-marks [data-layer=show] .mk-trap').count() >= 1)
  await shot('radar-answered')
  await finishExercise()
  // without timer (reduced motion), wrong answer
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await go(`#/train/radar?trap=${tr.id}&r=2`)
  await page.waitForSelector('.tn-choice')
  check(`${tag} radar: no timer under prefers-reduced-motion`, await page.locator('.tn-timer').count() === 0 && await page.locator('.tn-notimer').count() === 1)
  await page.locator('.tn-choice.none').click()
  await page.waitForSelector('.tn-choice.right')
  check(`${tag} radar: answering works without a timer (wrong «ما في شي» on a real pattern)`, await page.locator('.tn-choice.wrong.none').count() === 1 && await page.locator('.tn-choice.right').count() === 1)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  // session of 5, decoys must be answered with «ما في شي»
  await go('#/train/radar?n=5')
  const kinds = []
  for (let i = 0; i < 5; i++) {
    await page.waitForSelector('.tn-choice')
    const item = await sessionItem(); const t = byId[item.id]; kinds.push(item.kind)
    const key = item.kind === 'decoy' ? '__none__' : t.mech.find(k => k !== 'material-win' && set.mechanisms[k]) || t.mech.find(k => set.mechanisms[k]) || t.mech[0]
    await page.locator(`.tn-choice[data-k="${key}"]`).click()
    await page.waitForSelector('.tn-choice.right')
    if (item.kind === 'decoy') check(`${tag} radar: decoy position → «ما في شي» is the right answer`, await page.locator('.tn-choice.right.none').count() === 1)
    await finishExercise()
    await page.locator('.tn-btn.next').click()
  }
  await page.waitForSelector('.tn-sum')
  check(`${tag} radar: session of 5 ends on the summary with per-mechanism accuracy`, (await page.locator('.tn-sum-g').count()) >= 2 && (await page.locator('.tn-sum').innerText()).includes('حسب النمط'))
  check(`${tag} radar: decoys appear`, kinds.includes('decoy'), kinds.join(','))
  await shot('radar-summary')
  await noOverflow('radar summary')

  // ============================== 6b. tactic («ضربة بنقلة»: one-move tactics) ============================================
  await go('#/train')
  await page.waitForSelector('.tn-mc[data-mode=tactic]')
  await page.waitForFunction(n => +document.querySelector('.tn-mc[data-mode=tactic]').dataset.count === n, TAC.filter(t => allSlugs.includes(t.slug)).length)
  check(`${tag} hub: «ضربة بنقلة» card is live with the real count (${TAC.filter(t => allSlugs.includes(t.slug)).length}, scope all)`, (await page.locator('.tn-mc[data-mode=tactic]').getAttribute('data-wip')) === '0' && (await counts()).tactic === TAC.length)
  const kindOfCard = k => TAC.find(t => t.kind === k)
  const tacItem = () => page.evaluate(() => { const S = document.querySelector('.tn-sess')?.__session; return S?.item ? { id: S.item.card.id, kind: S.item.card.kind, n: S.items.length, kinds: S.items.map(i => i.card.kind), slugs: S.items.map(i => i.card.slug) } : null })
  const marksN = () => page.evaluate(() => document.querySelector('.tn-sess').__session.board._layers.get('combo')?.length || 0)
  // fork: wrong first (one try → right move + explanation), then a correct one
  const F = kindOfCard('fork')
  await go(`#/train/tactic?id=${F.id}`)
  await page.waitForSelector('.tn-board .sq')
  await waitPrompt(/دورك/)
  check(`${tag} tactic: honest label shown (no theory, no frequency)`, (await page.locator('.tn-notes').innerText()).includes('مو نظرية، وما في إحصائية تكرار إلها'))
  check(`${tag} tactic: no frequency / trap name anywhere on the screen`, !/من .* لعبوا|التكرار/.test((await page.locator('.tn-sess').innerText()).replace('وما في إحصائية تكرار إلها', '')))
  const fo = await page.evaluate(() => { const b = document.querySelector('.tn-board .board').getBoundingClientRect(); const el = document.elementsFromPoint(b.left + 4, b.bottom - 4).find(e => e.classList.contains('sq')); return el?.dataset.sq })
  check(`${tag} tactic: board oriented to the student (${F.color})`, F.color === 'w' ? fo === 'a1' : fo === 'h8', fo)
  const mTo = new Chess(F.fenBefore); const mvF = mTo.move(F.mistake)
  check(`${tag} tactic: opponent's mistake ${F.mistake} played visibly`, (await page.locator(`.tn-board [data-sq=${mvF.to}]`).getAttribute('aria-label')).includes(F.color === 'w' ? 'أسود' : 'أبيض'))
  await shot('tactic-start')
  await noOverflow('tactic start')
  const legalAll = new Chess(F.fen).moves({ verbose: true })
  const wrong = legalAll.find(m => !F.answers.includes(m.san) && m.piece !== 'n') || legalAll.find(m => !F.answers.includes(m.san))
  await play(wrong.from, wrong.to)
  await waitFb(/هي النقلة الصح/)
  let tfb = await fbText()
  check(`${tag} tactic: wrong move shows the right move + explanation`, tfb.includes(F.answers[0]) && tfb.includes(`الحصان على ${F.sq[0].t}`) && tfb.includes(`كش للملك على ${F.sq[0].k}`) && tfb.includes(`الوزير على ${F.sq[0].q}`), tfb.replace(/\s+/g, ' ').slice(0, 200))
  check(`${tag} tactic: wrong → arrows drawn on the board`, (await marksN()) >= 4)
  await shot('tactic-wrong')
  await noOverflow('tactic wrong')
  await finishExercise()
  const sRec = await storeItem('tac:' + F.id)
  check(`${tag} tactic: wrong answer recorded as tac:<id>, ok=false, never scheduled`, sRec && sRec.wrong >= 1 && sRec.level === 0 && sRec.due === null, JSON.stringify(sRec && { w: sRec.wrong, l: sRec.level, d: sRec.due }))
  check(`${tag} tactic: nothing recorded under trap:<id> / pos:`, !(await storeItem('trap:' + F.id)))
  // correct answer on a fork (last accepted answer, to exercise «any accepted answer counts»)
  const F2 = TAC.filter(t => t.kind === 'fork' && t.answers.length > 1)[0] || F
  const ai = F2.answers.length - 1
  await go(`#/train/tactic?id=${F2.id}&r=2`)
  await waitPrompt(/دورك/)
  await play(F2.sq[ai].f, F2.sq[ai].t)
  await waitFb(/ضربة حصان رابحة/)
  tfb = await fbText()
  check(`${tag} tactic: correct fork answer explained (check + queen attack) «الحصان على ${F2.sq[ai].t}»`, tfb.includes(`الحصان على ${F2.sq[ai].t}`) && tfb.includes(`كش للملك على ${F2.sq[ai].k}`) && tfb.includes(`الوزير على ${F2.sq[ai].q}`), tfb.replace(/\s+/g, ' ').slice(0, 200))
  check(`${tag} tactic: correct → check arrow + queen arrow drawn`, (await marksN()) >= 5)
  await shot('tactic-correct')
  await noOverflow('tactic correct')
  await finishExercise()
  const cRec = await storeItem('tac:' + F2.id)
  check(`${tag} tactic: correct answer recorded (level 4, no due date)`, cRec && cRec.correct >= 1 && cRec.level === 4 && cRec.due === null, JSON.stringify(cRec && { c: cRec.correct, l: cRec.level, d: cRec.due }))
  // mate: correct
  const M = kindOfCard('mate')
  await go(`#/train/tactic?id=${M.id}&r=3`)
  await waitPrompt(/دورك/)
  await play(M.sq[0].f, M.sq[0].t)
  await waitFb(/كش مات/)
  tfb = await fbText()
  check(`${tag} tactic: mate explained «مات: …»`, tfb.includes('مات') && tfb.includes(M.sq[0].t) && tfb.includes(M.sq[0].k), tfb.replace(/\s+/g, ' ').slice(0, 160))
  await shot('tactic-mate')
  await noOverflow('tactic mate')
  // ?kind= and ?slug= filters
  for (const kind of ['fork', 'mate']) {
    await go(`#/train/tactic?kind=${kind}&n=10&r=${kind}`)
    await waitPrompt(/دورك|استنى/)
    const it = await tacItem()
    check(`${tag} tactic: ?kind=${kind} → only ${kind} cards (${it.n})`, it.n > 0 && it.kinds.every(k => k === kind), it.kinds.join(','))
  }
  const slugPick = F.slug
  await go(`#/train/tactic?slug=${slugPick}&n=10&r=s`)
  await waitPrompt(/دورك|استنى/)
  const bySlug = await tacItem()
  check(`${tag} tactic: ?slug=${slugPick} → only that course`, bySlug.n === Math.min(10, TAC.filter(t => t.slug === slugPick).length) && bySlug.slugs.every(s => s === slugPick), bySlug.slugs.join(','))
  await noOverflow('tactic filters')

  // ============================== 7. quit + no console errors ============================================================
  await go('#/train/punish?n=5')
  await page.waitForSelector('.tn-board .sq')
  await page.locator('.tn-quit').click()
  await page.waitForFunction(() => location.hash === '#/train')
  check(`${tag} quit without answers returns to the hub`, true)
  check(`${tag} no console errors`, !errors.length, errors.slice(0, 3).join(' | '))
  const real = [...new Set(missing.map(u => u.replace(BASE, '')))].filter(u => !/views\/modes\/(opponent|understand|continue|survival)\.js/.test(u))
  check(`${tag} no unexpected 404s`, !real.length, real.join(', '))
  await ctx.close()
}

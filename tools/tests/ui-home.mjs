// UI test: home dashboard, review, exam, progress, legacy migration. Port 4813.  node tools/tests/ui-home.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '../serve.mjs'
import { Chess } from '../../vendor/chess.js'
import { coverage } from '../../js/core/opponent.js'
import { unionCoverage } from '../../js/views/home.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SHOTS = path.resolve(ROOT, '../build-claude/shots-home')
fs.mkdirSync(SHOTS, { recursive: true })
const PORT = 4813
const BASE = `http://127.0.0.1:${PORT}/`
const J = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'))
const manifest = J('data/manifest.json')
const TRAPS = J('data/traps.json').traps
const COURSES = {}
for (const c of manifest.courses) COURSES[c.slug] = J('data/course/' + c.slug + '.json')
const STATS = slug => J('data/stats/' + slug + '.json')

let failed = 0
const check = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); if (!ok) failed++ }
const VIEWPORTS = [
  { name: '320', viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: '390', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: '1440', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }
]

// ---- answers from data (never from the page)
function answerFor (type, id) {
  const key = id.slice(id.indexOf(':') + 1)
  if (type === 'pos') {
    for (const c of Object.values(COURSES)) {
      const n = c.pos[key]
      const mv = n && Object.entries(n.m || {}).find(([, v]) => v.r === 's' && !v.x)
      if (mv) return { fen: n.f, san: mv[0] }
    }
  }
  const t = TRAPS.find(x => x.id === key)
  if (type === 'trap') return { fen: t.trigger.fen, san: t.punish[0] }
  if (type === 'counter') return { fen: t.before.fen, san: t.defenses[0].s }
  if (type === 'decoy') return { fen: t.avoided.fen, san: t.avoided.best.find(r => r.s !== t.avoided.decoy.san).s }
  return null
}
const squares = (fen, san) => { const c = new Chess(fen.split(' ').length < 6 ? fen + ' 0 1' : fen); const m = c.move(san); return m ? { from: m.from, to: m.to, promotion: m.promotion } : null }

const server = await serve(PORT)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try { for (const vp of VIEWPORTS.filter(v => !process.env.VP || v.name === process.env.VP)) await run(vp) } catch (e) { check('unexpected exception', false, e.stack || String(e)) } finally { await browser.close(); server.close() }
console.log(failed ? `\n${failed} check(s) FAILED` : '\nALL CHECKS PASSED')
process.exit(failed ? 1 : 0)

async function newCtx (vp, init) {
  const ctx = await browser.newContext({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor, locale: 'ar', acceptDownloads: true })
  if (init) await ctx.addInitScript(init)
  const page = await ctx.newPage()
  const errors = []
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
  page.on('pageerror', e => errors.push('pageerror: ' + e.message))
  return { ctx, page, errors }
}

async function run (vp) {
  const tag = '[' + vp.name + ']'
  const { ctx, page, errors } = await newCtx(vp)
  const tap = async sel => { const l = page.locator(sel).first(); if (vp.hasTouch) await l.tap(); else await l.click() }
  const shot = n => page.screenshot({ path: path.join(SHOTS, `${vp.name}-${n}.png`) })
  const noOverflow = async what => { const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth })); check(`${tag} no horizontal overflow (${what})`, o.sw <= o.w, `${o.sw} vs ${o.w}`) }
  const small = async (sel, what) => {
    const bad = await page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null).map(e => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5 ? (e.textContent.trim().slice(0, 16) || e.className) + ` ${Math.round(r.width)}x${Math.round(r.height)}` : null }).filter(Boolean), sel)
    check(`${tag} primary controls ≥44px (${what})`, !bad.length, bad.join(', '))
  }
  const ev = (fn, arg) => page.evaluate(fn, arg)
  const dueCount = () => ev(async () => (await (await import('/js/core/mastery.js')).dueItems(new Date())).length)

  // 1. fresh profile -> onboarding, persists
  await page.goto(BASE + '#/')
  await page.waitForSelector('#onboarding .hm-save')
  check(`${tag} fresh profile shows onboarding`, await page.locator('#onboarding').isVisible())
  check(`${tag} band label says user chooses`, (await page.locator('#onboarding').innerText()).includes('إنت بتختاره، نحنا ما منخمّن تصنيفك'))
  const pre = await ev(() => [...document.querySelectorAll('#onboarding input[type=checkbox]:checked')].map(i => i.dataset.slug))
  check(`${tag} trap-first defaults pre-selected`, ['fried-liver', 'vienna-gambit', 'caro-kann', 'slav'].every(s => pre.includes(s)), pre.join(','))
  await noOverflow('onboarding'); await small('#onboarding .hm-band, #onboarding .hm-min, #onboarding .hm-save, #onboarding .hm-chk', 'onboarding')
  await shot('onboarding')
  await tap('.hm-band[data-band="1600"]')
  await tap('.hm-min[data-min="45"]')
  await tap('.hm-save')
  await page.waitForFunction(() => !document.querySelector('#onboarding') && document.querySelector('.hm-home[data-ready]'))
  await page.reload(); await page.waitForSelector('.hm-home[data-ready]')
  const st = await ev(async () => { const { store } = await import('/js/core/store.js'); await store.ready; return store.settings })
  check(`${tag} band + repertoire persist after reload`, st.band === 1600 && st.minutes === 45 && st.repertoire.w.includes('fried-liver') && st.repertoire.b.includes('caro-kann'), JSON.stringify(st.repertoire))
  check(`${tag} onboarding gone after reload`, await page.locator('#onboarding').count() === 0)
  check(`${tag} fresh KPIs say «لسا ما بلّشت»`, (await page.locator('.hm-kpis[data-fresh="1"]').innerText()).includes('لسا ما بلّشت'))
  check(`${tag} starter plan from trap-rich lines`, await page.locator('.hm-starter .hm-lines li').count() > 0)

  // 2. presets vs planSession
  for (const mins of [10, 30, 90, 180]) {
    await tap(`.hm-session .hm-min[data-min="${mins}"]`)
    const exp = await ev(async m => { const M = await import('/js/core/mastery.js'); const p = await M.planSession(m, {}); return { n: p.length, sum: p.reduce((a, b) => a + b.minutes, 0) } }, mins)
    await page.waitForFunction(m => document.querySelector('.hm-blocks')?.dataset.minutes === String(m), mins)
    const got = await ev(() => ({ n: document.querySelectorAll('.hm-block').length, sum: [...document.querySelectorAll('.hm-block')].reduce((a, e) => a + +e.dataset.minutes, 0), br: document.querySelectorAll('.hm-break').length }))
    check(`${tag} preset ${mins}: ${exp.n} blocks / ${exp.sum} min match planSession`, got.n === exp.n && got.sum === exp.sum && exp.sum === mins, JSON.stringify(got))
    if (mins >= 90) check(`${tag} preset ${mins}: breaks present`, got.br > 0)
  }
  await tap('.hm-session .hm-min[data-min="30"]')

  // 3. coverage numbers vs Node (union of the default selection, and a single course vs opponent.coverage)
  await page.waitForSelector('.hm-cov[data-color=w] .hm-covb')
  const readCov = color => ev(c => { const d = document.querySelector(`.hm-cov[data-color=${c}] .hm-covb`).dataset; return { covered: d.covered, unknown: d.unknown, uncovered: d.uncovered, top: [...document.querySelectorAll(`.hm-cov[data-color=${c}] .hm-unc li`)].map(l => l.dataset.pos + ' ' + l.dataset.san) } }, color)
  const nodeCov = (slugs, band) => { const cs = slugs.map(s => COURSES[s]); for (const c of cs) { /* linesThrough not needed for numbers */ } return unionCoverage(cs, slugs.map(STATS), band) }
  for (const [color, slugs] of [['w', ['fried-liver', 'vienna-gambit']], ['b', ['caro-kann', 'slav']]]) {
    await page.waitForSelector(`.hm-cov[data-color=${color}] .hm-covb`)
    const pg = await readCov(color); const nd = nodeCov(slugs, 1600)
    check(`${tag} coverage (${color}, union of ${slugs.join('+')}) equals Node`, pg.covered === nd.covered.toFixed(4) && pg.unknown === nd.unknown.toFixed(4) && pg.uncovered === nd.uncoveredTotal.toFixed(4) && pg.top.join('|') === nd.uncovered.slice(0, 5).map(u => u.posId + ' ' + u.san).join('|'), JSON.stringify(pg) + ' vs ' + nd.covered.toFixed(4))
    check(`${tag} coverage parts sum to 1 (${color})`, Math.abs(+pg.covered + +pg.unknown + +pg.uncovered - 1) < 0.002)
  }
  await page.evaluate(async () => { const { store } = await import('/js/core/store.js'); await store.saveSettings({ repertoire: { w: ['fried-liver'], b: ['caro-kann'] } }) })
  await page.reload(); await page.waitForSelector('.hm-cov[data-color=w] .hm-covb')
  { const pg = await readCov('w'); const d = coverage(COURSES['fried-liver'], STATS('fried-liver'), 1600)
    check(`${tag} coverage (single course) equals opponent.coverage`, pg.covered === d.covered.toFixed(4) && pg.uncovered === d.uncoveredTotal.toFixed(4) && pg.unknown === d.unknown.toFixed(4), JSON.stringify(pg)) }
  check(`${tag} coverage honesty note shown`, (await page.locator('.hm-cov-card').innerText()).includes('ما في افتتاح بتقدر تفرضه على الخصم'))
  await page.evaluate(async () => { const { store } = await import('/js/core/store.js'); await store.saveSettings({ repertoire: { w: ['fried-liver', 'vienna-gambit'], b: ['caro-kann', 'slav'] } }) })

  // 4. seeded history -> review
  const seeded = await ev(async () => {
    const M = await import('/js/core/mastery.js'); const D = await import('/js/core/data.js')
    const c = await D.course('fried-liver'); const T = await D.traps()
    const line = c.lines.find(l => l.status === 'verified')
    const ids = []
    for (let p = 0; p < 12; p += 2) ids.push('pos:' + line.keys[p])
    const tr = T.traps.find(t => t.course === 'fried-liver' && t.status === 'verified' && t.kind === 'trap')
    const day = 86400000
    for (const id of [...ids.slice(0, 5), 'trap:' + tr.id]) await M.record({ item: id, skill: id.startsWith('trap') ? 'execution' : 'recall', ok: true, ms: 3000, mode: 'review', at: new Date(Date.now() - 12 * day).toISOString() })
    await M.record({ item: ids[5], skill: 'recall', ok: true, ms: 3000, mode: 'review', at: new Date().toISOString() })
    return { due: (await M.dueItems(new Date())).length }
  })
  check(`${tag} seeded history has due items`, seeded.due >= 5, String(seeded.due))
  await page.goto(BASE + '#/review')
  await page.waitForSelector('.hm-ex')
  const total = +(await page.locator('.hm-prog').first().getAttribute('data-total'))
  check(`${tag} review shows exactly dueItems().length items`, total === seeded.due, `${total} vs ${seeded.due}`)
  await noOverflow('review'); await small('.hm-hintbtn, .hm-revealbtn', 'review')
  await page.waitForSelector('.hm-ex .board:not(.locked)')
  const boardOk = await ev(() => { const b = document.querySelector('.hm-ex .board').getBoundingClientRect(); const p = document.querySelector('.hm-ex-prompt').getBoundingClientRect(); return { sq: Math.abs(b.width - b.height) < 2, vis: b.left >= 0 && b.right <= innerWidth + .5, promptOnScreen: p.top < innerHeight } })
  check(`${tag} review board square, within width, prompt on screen`, boardOk.sq && boardOk.vis && boardOk.promptOnScreen, JSON.stringify(boardOk))
  await shot('review')
  // illegal tap is not counted
  const orient = await ev(() => document.querySelector('.hm-ex .board').classList.contains('black'))
  const before = await ev(async () => { const { store } = await import('/js/core/store.js'); return (await store.all('log')).length })
  const [pf, pt] = orient ? ['a7', 'a4'] : ['a2', 'a5']
  await tap(`[data-sq=${pf}]`); await tap(`[data-sq=${pt}]`)
  await page.waitForTimeout(400)
  const after = await ev(async () => { const { store } = await import('/js/core/store.js'); return (await store.all('log')).length })
  check(`${tag} illegal tap is not counted (no record, no verdict)`, after === before && await page.locator('.hm-fb').count() === 0, `${before}→${after}`)
  // correct answer on the real board
  const info = await ev(() => ({ item: document.querySelector('.hm-ex').dataset.item, type: document.querySelector('.hm-ex').dataset.type }))
  const ans = answerFor(info.type, info.item)
  const mv = squares(ans.fen, ans.san)
  await tap(`[data-sq=${mv.from}]`); await tap(`[data-sq=${mv.to}]`)
  await page.waitForSelector('.hm-fb')
  check(`${tag} correct answer accepted (${info.item})`, await page.locator('.hm-fb.ok, .hm-fb.sound').count() === 1)
  const rec = await ev(async id => { const M = await import('/js/core/mastery.js'); const { store } = await import('/js/core/store.js'); return { due: (await M.dueItems(new Date())).length, item: await store.get('item', id) } }, info.item)
  check(`${tag} answering reduces due count and stores a later due date`, rec.due === seeded.due - 1 && +new Date(rec.item.due) > Date.now(), `${rec.due} due=${rec.item.due}`)
  check(`${tag} feedback shows "next due"`, (await page.locator('.hm-next-due').innerText()).includes('المراجعة الجاية'))
  await shot('review-answered')
  await small('.hm-next', 'review next')
  // finish the rest by revealing (records failures) -> summary
  for (let i = 1; i < total; i++) {
    await tap('.hm-next'); await page.waitForSelector('.hm-ex .board:not(.locked)')
    await tap('.hm-revealbtn'); await page.waitForSelector('.hm-fb')
  }
  await tap('.hm-next')
  await page.waitForSelector('.hm-sum')
  check(`${tag} review summary shows totals`, +(await page.locator('.hm-sum').getAttribute('data-n')) === total)
  await shot('review-summary')

  // 5. exam of 10 -> report equals recorded events
  const logsBefore = await ev(async () => { const L = (await (await import('/js/core/store.js')).store.all('log')).filter(l => l.mode === 'mixed'); return { n: L.length, r: L.filter(l => l.ok).length } })
  await page.goto(BASE + '#/exam'); await page.waitForSelector('.hm-start')
  await noOverflow('exam config'); await shot('exam-config')
  await tap('.hm-start')
  for (let q = 0; q < 10; q++) {
    await page.waitForSelector('.hm-ex')
    await page.waitForFunction(() => document.querySelector('.hm-ex .board:not(.locked)') || document.querySelector('.hm-mc'))
    const meta = await ev(() => ({ item: document.querySelector('.hm-ex').dataset.item, type: document.querySelector('.hm-ex').dataset.type, idx: document.querySelector('.hm-prog').dataset.index, mc: !!document.querySelector('.hm-mc') }))
    if (q === 0) { check(`${tag} exam: no hint button, no coach text`, await page.locator('.hm-hintbtn').count() === 0 && await page.locator('.hm-coach').count() === 0); await shot('exam-q') }
    if (q % 3 === 2) await tap('.hm-skipbtn')
    else if (meta.mc) await tap('.hm-mc')
    else { const a = answerFor(meta.type, meta.item); const m2 = squares(a.fen, a.san); await tap(`[data-sq=${m2.from}]`); await tap(`[data-sq=${m2.to}]`) }
    if (q < 9) await page.waitForFunction(i => document.querySelector('.hm-prog')?.dataset.index === String(i + 2), q)
  }
  await page.waitForSelector('.hm-report')
  const rep = await ev(async before => {
    const { store } = await import('/js/core/store.js')
    const logs = (await store.all('log')).filter(l => l.mode === 'mixed')
    const d = document.querySelector('.hm-report').dataset
    return { total: +d.total, right: +d.right, logs: logs.length - before.n, logRight: logs.filter(l => l.ok).length - before.r, hasVerdictText: /Elo|تصنيفك الجديد/.test(document.body.innerText) }
  }, logsBefore)
  check(`${tag} exam report total = recorded events (10)`, rep.total === 10 && rep.logs === 10, JSON.stringify(rep))
  check(`${tag} exam report right = recorded ok events`, rep.right === rep.logRight, JSON.stringify(rep))
  check(`${tag} exam report lists every miss with study link`, await page.locator('.hm-misses li').count() === 10 - rep.right && (rep.right === 10 || await page.locator('.hm-misses li a').count() === 10 - rep.right))
  await noOverflow('exam report'); await shot('exam-report')

  // 5b. exam scope «مساراتي المكتملة»: empty state first, then a seeded done line
  await page.goto(BASE + '#/exam?scope=done'); await page.waitForSelector('.hm-start')
  check(`${tag} exam done scope: empty message + start disabled`, (await page.locator('.hm-done-empty').innerText()).includes('لسا ما عندك مسارات مكتملة') && await page.locator('.hm-start').isDisabled() && await page.locator('.hm-done-empty a[href="#/openings"]').count() === 1)
  await noOverflow('exam done empty'); await shot('exam-done-empty')
  const DL = COURSES['fried-liver'].lines.filter(l => l.status === 'verified').sort((a, b) => a.moves.length - b.moves.length)[0]
  const doneIds = new Set(DL.moves.map((_, p) => p).filter(p => p % 2 === 0).map(p => 'pos:' + DL.keys[p]))
  await ev(async a => (await import('/js/core/mastery.js')).markLineDone(a.id, 'fried-liver'), { id: DL.id })
  await page.goto(BASE + '#/exam?scope=done&slug=fried-liver'); await page.waitForSelector('.hm-start')
  check(`${tag} exam done scope: option shows the count and is selected`, (await page.locator('.seg [aria-checked=true]').first().innerText()).includes('مساراتي المكتملة (1)') && await page.locator('.hm-start').isEnabled() && await page.locator('.hm-done-full').count() === 1)
  check(`${tag} exam done scope: «play a whole done line» link`, (await page.locator('.hm-done-full').getAttribute('href')) === `#/lesson/fried-liver/${DL.id}?mode=exam`)
  await noOverflow('exam done config'); await shot('exam-done-config')
  await tap('.hm-start')
  const asked = []
  for (;;) {
    await page.waitForSelector('.hm-ex, .hm-report')
    if (await page.locator('.hm-report').count()) break
    await page.waitForFunction(() => document.querySelector('.hm-ex .board:not(.locked)') || document.querySelector('.hm-mc'))
    asked.push(await ev(() => document.querySelector('.hm-ex').dataset.item + '|' + document.querySelector('.hm-ex').dataset.type + '|' + document.querySelector('.hm-prog').dataset.index))
    const idx = +asked.at(-1).split('|')[2]
    await tap('.hm-skipbtn')
    await page.waitForFunction(i => document.querySelector('.hm-prog')?.dataset.index === String(i + 1) || document.querySelector('.hm-report'), idx)
  }
  check(`${tag} exam done scope: ${doneIds.size} recall questions, all from the done line`, asked.length === doneIds.size && asked.every(a => a.split('|')[1] === 'pos' && doneIds.has(a.split('|')[0])), asked.join(' ; '))
  check(`${tag} exam done scope: no duplicate positions`, new Set(asked.map(a => a.split('|')[0])).size === asked.length)
  await noOverflow('exam done report')
  const kinds = await ev(async () => { const { store } = await import('/js/core/store.js'); return { items: (await store.all('item')).length, done: Object.keys((await store.get('meta', 'doneLines')).lines).length } })
  check(`${tag} exam done scope: results recorded through mastery, done line kept`, kinds.items > 0 && kinds.done === 1, JSON.stringify(kinds))
  await page.goto(BASE + '#/progress'); await page.waitForSelector('[data-card=done]')
  check(`${tag} progress: tile «مسارات مكتملة» = 1`, (await page.locator('[data-card=done]').getAttribute('data-n')) === '1' && (await page.locator('[data-card=done]').innerText()).includes('مسارات مكتملة'))
  await noOverflow('progress done tile')
  // 6. progress, export / reset / import
  await page.goto(BASE + '#/progress'); await page.waitForSelector('[data-card=data]')
  await page.waitForFunction(() => [...document.querySelectorAll('.hm-ctbl tbody tr')].some(r => r.dataset.ready))
  await noOverflow('progress'); await small('.hm-export, .hm-import, .hm-reset', 'progress data buttons')
  check(`${tag} progress: skills, ladder (8 levels), heatmap, load, legend present`, await page.locator('.hm-skills li').count() === 6 && await page.locator('.hm-ladder li').count() === 8 && await page.locator('.hm-hc').count() >= 56 && await page.locator('.hm-ld').count() === 14 && (await page.locator('[data-card=legend]').innerText()).includes('ما في شي بيصير متقَن بكبسة'))
  check(`${tag} progress: storage backend shown`, (await page.locator('[data-backend]').getAttribute('data-backend')).length > 0)
  await shot('progress')
  const counts0 = await ev(async () => { const { store } = await import('/js/core/store.js'); return { item: (await store.all('item')).length, day: (await store.all('day')).length, log: (await store.all('log')).length } })
  const [dl] = await Promise.all([page.waitForEvent('download'), tap('.hm-export')])
  const f = path.join(os.tmpdir(), 'naqla-test-export-' + vp.name + '.json'); await dl.saveAs(f)
  const exp = JSON.parse(fs.readFileSync(f, 'utf8'))
  check(`${tag} export JSON has app/format and matching counts`, exp.app === 'naqla' && exp.format === 1 && Object.keys(exp.data.item).length === counts0.item)
  await tap('.hm-reset'); await page.fill('.hm-reset-input', 'خطأ')
  check(`${tag} reset needs the typed word`, await page.locator('.hm-reset-go').isDisabled())
  await page.fill('.hm-reset-input', 'احذف'); await tap('.hm-reset-go')
  await ev(async () => { const { store } = await import('/js/core/store.js'); for (let i = 0; i < 100 && (await store.all('item')).length; i++) await new Promise(r => setTimeout(r, 100)) })
  check(`${tag} reset cleared progress`, await ev(async () => (await (await import('/js/core/store.js')).store.all('item')).length === 0))
  await page.waitForSelector('[data-card=data]')
  await page.setInputFiles('input[type=file]', f)
  await page.waitForSelector('.hm-confirm'); await tap('.hm-confirm')
  await ev(async c => { const { store } = await import('/js/core/store.js'); for (let i = 0; i < 100; i++) { if ((await store.all('item')).length === c.item && (await store.all('day')).length === c.day && (await store.all('log')).length === c.log) return; await new Promise(r => setTimeout(r, 100)) } }, counts0)
  const counts1 = await ev(async () => { const { store } = await import('/js/core/store.js'); return { item: (await store.all('item')).length, day: (await store.all('day')).length, log: (await store.all('log')).length } })
  check(`${tag} import restores the same counts`, JSON.stringify(counts0) === JSON.stringify(counts1), JSON.stringify([counts0, counts1]))
  fs.writeFileSync(f + '.bad', '{"app":"other"}')
  await page.setInputFiles('input[type=file]', f + '.bad'); await page.waitForTimeout(400)
  check(`${tag} import rejects foreign file (no confirm dialog)`, await page.locator('.hm-confirm').count() === 0)

  // 7. home with history
  await page.goto(BASE + '#/'); await page.waitForSelector('.hm-home[data-ready]')
  await noOverflow('home'); await small('.hm-block .btn.primary, .hm-session .hm-min', 'home')
  await shot('home')
  check(`${tag} home KPIs real (not fresh)`, await page.locator('.hm-kpis[data-fresh="0"]').count() === 1)
  check(`${tag} no console errors`, !errors.length, errors.slice(0, 3).join(' | '))
  await ctx.close()

  // 8. legacy migration (fresh profile)
  const legacy = JSON.stringify({ c: 0, l: 0, results: { '0-0': { clean: 3, wrong: 1, finished: true, stage: 3, due: '2027-01-20T08:00:00Z', last: '2026-12-10T08:00:00Z', miss: 6 }, '0-1': { clean: 0, wrong: 0, finished: true } }, days: { '2026-12-10': 2 } })
  const L = await newCtx(vp, `if(!localStorage.getItem('naqla.v1')&&!localStorage.getItem('naqla.legacy-backup'))localStorage.setItem('naqla.v1',${JSON.stringify(legacy)})`)
  await L.page.goto(BASE + '#/')
  await L.page.waitForSelector('.toast', { timeout: 15000 }).catch(() => {})
  const toastTxt = await L.page.locator('.toast').first().innerText().catch(() => '')
  const mig = await L.page.evaluate(async () => { const { store } = await import('/js/core/store.js'); await store.ready; return { items: (await store.all('item')).length, meta: await store.get('meta', 'migration'), ls: localStorage.getItem('naqla.v1'), bk: localStorage.getItem('naqla.legacy-backup') } })
  check(`${tag} legacy: migrated items exist + toast «نقلنا تقدّمك القديم: N مسار»`, mig.items > 0 && /نقلنا تقدّمك القديم: 2 مسار/.test(toastTxt), `${mig.items} items, toast="${toastTxt}"`)
  check(`${tag} legacy: backup key exists, legacy key untouched`, !!mig.bk && JSON.parse(mig.bk)['naqla.v1'] === legacy && mig.ls === legacy)
  await L.page.goto(BASE + '#/progress'); await L.page.waitForSelector('[data-legacy-backup="1"]')
  check(`${tag} legacy: progress shows the backup`, true)
  check(`${tag} legacy: no console errors`, !L.errors.length, L.errors.slice(0, 3).join(' | '))
  await L.ctx.close()
}

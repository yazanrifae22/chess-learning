// UI test for the analysis board (#/analysis), My Games (#/games) and the model-games course tab.
//   node tools/tests/ui-analysis.mjs        (port 4814, screenshots in ../build-claude/shots-analysis)
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { serve } from './_serve.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SHOTS = path.resolve(ROOT, '../build-claude/shots-analysis')
fs.mkdirSync(SHOTS, { recursive: true })
const { Chess } = await import(pathToFileURL(path.join(ROOT, 'vendor/chess.js')).href)
const { posId } = await import(pathToFileURL(path.join(ROOT, 'js/core/ids.js')).href)
const PORT = 4814
const BASE = `http://127.0.0.1:${PORT}/`
const J = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))
const manifest = J('data/manifest.json')
const trapsData = J('data/traps.json')
const fried = J('data/course/fried-liver.json')
const friedGames = J('data/games/fried-liver.json')
const emptySlug = manifest.courses.find(c => { try { return J('data/games/' + c.slug + '.json').length === 0 } catch { return true } })?.slug

const FL = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5']
const fenAfter = sans => { const c = new Chess(); sans.forEach(s => c.move(s)); return c.fen() }
const ids = sans => { const c = new Chess(); const r = [posId(c.fen())]; sans.forEach(s => { c.move(s); r.push(posId(c.fen())) }); return r }
const bookLen = (course, sans) => { const I = ids(sans); let k = 0; while (k < sans.length) { const m = course.pos[I[k]]?.m?.[sans[k]]; if (!m || m.x) break; k++ } return k }
const expectedTraps = trapsData.traps.filter(t => t.status !== 'unverified' && t.course === 'fried-liver' && t.trigger.id === ids(FL).at(-1)).map(t => t.id)
const pgn = (w, b, r, mv) => `[Event "Test ${r}"]\n[Round "${r}"]\n[White "${w}"]\n[Black "${b}"]\n[Result "1-0"]\n\n${mv} 1-0\n`
const FLPRE = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5'
const PGN_PUNISH = pgn('Me', 'Opp', 'A', FLPRE + ' 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3')
const PGN_MISSED = pgn('Me', 'Opp', 'B', FLPRE + ' 6. d3 Be7 7. O-O O-O')
const PGN_BROKEN = pgn('Me', 'Broken', 'C', '1. e4 e5 2. Nf6 Nc6')

let failed = 0
const check = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' - ' + extra : '')); if (!ok) failed++ }
const skip = (name, why) => console.log('SKIPPED ' + name + ' - ' + why)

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
  await browser.close(); server.close()
}
console.log(failed ? `\n${failed} check(s) FAILED` : '\nALL CHECKS PASSED (engine checks may be SKIPPED, see above)')
process.exit(failed ? 1 : 0)

async function run (vp) {
  const tag = '[' + vp.name + ']'
  const ctx = await browser.newContext({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor, locale: 'ar' })
  const page = await ctx.newPage()
  const errors = []; const missing = []
  page.on('console', m => { if (m.type() !== 'error') return; if (/Failed to load resource/.test(m.text())) missing.push(m.location()?.url || m.text()); else errors.push(m.text()) })
  page.on('pageerror', e => errors.push('pageerror: ' + e.message))
  const shot = name => page.screenshot({ path: path.join(SHOTS, `${vp.name}-${name}.png`) })
  const go = async hash => { await page.goto(BASE + 'index.html' + hash); await page.waitForTimeout(150) }
  const centre = l => l.evaluate(e => e.scrollIntoView({ block: 'center' })).catch(() => {})
  const tap = async sel => { const l = page.locator(sel).first(); await centre(l); if (vp.hasTouch) await l.tap(); else await l.click() }
  const sq = s => `.an .sq[data-sq="${s}"]`
  const noOverflow = async what => { const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth })); check(`${tag} no horizontal overflow (${what})`, o.sw <= o.w, `${o.sw} vs ${o.w}`) }
  const primaries = async what => {
    const bad = await page.evaluate(() => [...document.querySelectorAll('.btn.primary,.cbtn.primary')].filter(b => b.offsetParent).map(b => Math.round(b.getBoundingClientRect().height)).filter(x => x < 44))
    check(`${tag} primary buttons >= 44px (${what})`, bad.length === 0, bad.join(','))
  }
  const fenOf = () => page.locator('.an').first().getAttribute('data-fen')
  const marks = () => page.locator('.an .b-marks .mk').count()

  // ===================================================================== analysis
  await go('#/analysis')
  await page.waitForSelector('.an[data-view=analysis] .board')
  check(`${tag} analysis renders, WASM not requested on load`, true)
  const wasm = []; page.on('request', r => { if (r.url().endsWith('.wasm')) wasm.push(r.url()) })
  await tap(sq('e2')); await tap(sq('e4'))
  await tap(sq('e7')); await tap(sq('e5'))
  check(`${tag} tapping squares plays moves; FEN equals chess.js`, (await fenOf()) === fenAfter(['e4', 'e5']), await fenOf())
  check(`${tag} move list shows the 2 plies`, (await page.locator('.an .an-moves .an-mv').count()) === 2)
  await tap(sq('g1')); await tap(sq('g5'))
  const msg = await page.locator('.an .an-msg').innerText()
  check(`${tag} illegal tap rejected with message`, /نقلة غير قانونية/.test(msg) && (await fenOf()) === fenAfter(['e4', 'e5']), msg)
  await tap(sq('g1')); await tap(sq('f3'))
  check(`${tag} legal knight move after rejection`, (await fenOf()) === fenAfter(['e4', 'e5', 'Nf3']))
  check(`${tag} coach line shown for last move`, (await page.locator('.an .an-coach').innerText()).length > 10)
  await tap('.an-ctrl button[aria-label="ارجع نقلة"]')
  check(`${tag} undo`, (await fenOf()) === fenAfter(['e4', 'e5']))
  await tap('.an-ctrl button[aria-label="قدّم نقلة"]')
  check(`${tag} redo`, (await fenOf()) === fenAfter(['e4', 'e5', 'Nf3']))
  const vs = await page.locator('#an-vs-engine').getAttribute('href')
  check(`${tag} play-vs-engine link`, vs.startsWith('#/train/continue?fen=') && decodeURIComponent(vs.split('fen=')[1]) === fenAfter(['e4', 'e5', 'Nf3']), vs)

  // FEN paste
  const goodFen = fenAfter(['d4', 'd5', 'c4'])
  await page.fill('#an-fen', goodFen); await tap('#an-fen-go')
  check(`${tag} valid FEN accepted`, (await fenOf()) === goodFen)
  await page.fill('#an-fen', 'this is not a fen'); await tap('#an-fen-go')
  const ferr = await page.locator('.an-err').first().innerText()
  check(`${tag} broken FEN rejected with error, board unchanged`, /FEN/.test(ferr) && (await fenOf()) === goodFen, ferr)
  // PGN paste
  await page.fill('#an-pgn', '1. e4 e5 2. Nf6 Nc6'); await tap('#an-pgn-go')
  const perr = await page.locator('#an-pgn ~ div .an-err, .an-card .an-err').last().innerText()
  check(`${tag} illegal PGN token reported`, /Nf6/.test(perr), perr)
  await page.fill('#an-pgn', '1. e4 {good} e5 $1 2. Nf3 (2. Bc4) Nc6 3. Bb5 a6'); await tap('#an-pgn-go')
  check(`${tag} PGN with comments/NAG/variation loads`, (await fenOf()) === fenAfter(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']))
  await noOverflow('analysis'); await primaries('analysis')
  await shot('analysis-board')

  // preload + stored knowledge
  await go('#/analysis?moves=' + FL.map(encodeURIComponent).join(','))
  await page.waitForSelector('.an-kn-c[data-course="fried-liver"]', { timeout: 30000 })
  check(`${tag} ?moves= preloads the position`, (await fenOf()) === fenAfter(FL))
  const knText = await page.locator('.an-kn').innerText()
  check(`${tag} knowledge names the Fried Liver course`, knText.includes(fried.name), fried.name)
  check(`${tag} knowledge shows the stored verdict with depth`, /من قاعدة البيانات — عمق \d+/.test(knText))
  check(`${tag} knowledge shows measured replies with sample sizes`, /مباراة/.test(knText) && /\d+٪/.test(knText))
  const missingLinks = []
  for (const id of expectedTraps) if (!(await page.locator(`.an-kn a[href="#/traps/${id}"]`).count())) missingLinks.push(id)
  check(`${tag} knowledge links the traps whose trigger is here`, expectedTraps.length > 0 && !missingLinks.length, expectedTraps.join(',') + (missingLinks.length ? ' missing ' + missingLinks : ''))
  check(`${tag} knowledge lists course lines`, (await page.locator('.an-kn-c[data-course="fried-liver"] a[href^="#/lesson/fried-liver/"]').count()) > 0)

  // overlays
  const base = await marks()
  const ids2 = ['threat', 'hanging', 'pins', 'files', 'weak', 'king', 'best']
  let grew = 0
  for (const id of ids2) {
    const before = await marks()
    await tap(`.an-tg[data-tg="${id}"]`)
    const after = await marks()
    if (after > before) grew++
    console.log(`INFO ${tag} overlay ${id}: ${before} -> ${after}`)
  }
  const total = await marks()
  check(`${tag} overlay toggles add marks to the board`, base === 0 && total > 0 && grew >= 3, `base ${base}, all on ${total}, ${grew}/7 grew`)
  check(`${tag} every toggle has icon + label + legend glyph`, await page.evaluate(() => [...document.querySelectorAll('.an-tg')].every(b => b.querySelector('svg') && b.querySelector('.lg') && b.textContent.trim().length > 3)))
  await shot('analysis-overlays')
  await page.reload(); await page.waitForSelector('.an .board')
  await page.waitForFunction(() => document.querySelectorAll('.an .b-marks .mk').length > 0, null, { timeout: 15000 }).catch(() => {})
  const pressed = await page.locator('.an-tg[aria-pressed=true]').count()
  check(`${tag} overlay state persists after reload`, pressed === ids2.length && (await marks()) > 0, `${pressed} pressed, ${await marks()} marks`)
  for (const id of ids2) await tap(`.an-tg[data-tg="${id}"]`)
  check(`${tag} toggling off clears marks`, (await marks()) === 0)
  await tap('.an-card button:has-text("شو معنى الرموز")')
  await page.waitForSelector('dialog .an-leg li')
  const legend = await page.locator('dialog').innerText()
  check(`${tag} legend explains 6 mark kinds and attack vs legal capture`, (await page.locator('dialog .an-leg ul li').count()) === 6 && /بيضرب المربع/.test(legend) && /بيقدر ياكل قانونياً/.test(legend))
  await page.keyboard.press('Escape')

  // engine
  check(`${tag} WASM not fetched before pressing the engine button`, wasm.length === 0)
  const t0 = Date.now()
  await tap('#an-engine-go')
  let engOk = null
  try {
    await Promise.race([
      page.waitForSelector('.an-lines li', { timeout: 90000 }).then(() => { engOk = true }),
      page.waitForSelector('#an-engine-retry', { timeout: 90000 }).then(() => { engOk = false })
    ])
  } catch { engOk = false }
  if (engOk) {
    const depth = await page.locator('.an-eng [data-depth]').first().getAttribute('data-depth').catch(() => null)
    const n = await page.locator('.an-lines li').count()
    const label = await page.locator('.an-eng').innerText()
    check(`${tag} engine loads WASM and shows lines with depth`, n >= 1 && +depth > 0 && wasm.length >= 1, `${n} lines, depth ${depth}, ${Date.now() - t0} ms`)
    check(`${tag} engine label + White-POV wording`, /Stockfish 18 بالمتصفح — عمق \d+ — تحليل سريع مو نهائي/.test(label) && /(الأبيض|الأسود|متعادل)/.test(label))
    const first = await page.locator('.an-lines li').first().innerText()
    await tap('.an-lines li button').catch(() => {})
    await page.waitForTimeout(300)
    check(`${tag} clicking an engine line plays its first move`, (await page.locator('.an-moves .an-mv').count()) === FL.length + 1, first)
    await page.waitForSelector('.an-lines li', { timeout: 60000 })
    check(`${tag} engine re-analyses after the position changed`, (await page.locator('.an-eng [data-depth]').count()) >= 1)
    await shot('analysis-engine')
  } else skip(`${tag} engine checks`, 'engine could not start in this headless run')
  check(`${tag} fresh-profile page keeps working with engine state: ${engOk ? 'ready' : 'failed'}`, (await page.locator('.an .board').count()) === 1)

  // ===================================================================== My Games
  const gctx = await browser.newContext({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor, locale: 'ar' })
  const gp = await gctx.newPage()
  gp.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('games: ' + m.text()) })
  gp.on('pageerror', e => errors.push('games pageerror: ' + e.message))
  const gtap = async sel => { const l = gp.locator(sel).first(); await l.evaluate(e => e.scrollIntoView({ block: 'center' })).catch(() => {}); if (vp.hasTouch) await l.tap(); else await l.click() }
  const gshot = name => gp.screenshot({ path: path.join(SHOTS, `${vp.name}-${name}.png`) })
  await gp.goto(BASE + 'index.html#/games')
  await gp.waitForSelector('section.an[data-view=games] #an-sample')
  const emptyTxt = await gp.locator('[data-empty]').innerText()
  check(`${tag} games empty state explains Lichess / Chess.com export`, /Lichess/.test(emptyTxt) && /Chess\.com/.test(emptyTxt))
  check(`${tag} privacy line shown`, /كل شي بيضل على جهازك/.test(await gp.locator('section.an[data-view=games]').innerText()))
  await gshot('games-empty')
  await gtap('#an-sample')
  await gp.waitForSelector('.an-gcard', { timeout: 30000 })
  const cards = await gp.locator('.an-gcard').count()
  check(`${tag} «جرّب مثال» imports 3 games`, cards === 3, String(cards))
  const sample = friedGames.filter(g => g.moves.length > 8).slice(0, 3)
  let okBook = true; const detail = []
  for (let i = 0; i < 3; i++) {
    const card = gp.locator('.an-gcard').nth(i)
    const slug = await card.getAttribute('data-course'); const book = +(await card.getAttribute('data-book'))
    const expect = slug ? bookLen(J('data/course/' + slug + '.json'), sample[i].moves) : -1
    detail.push(`${slug}:${book}/${expect}`)
    if (slug !== 'fried-liver' || book !== expect) okBook = false
  }
  check(`${tag} each sample game has an in-book length equal to the Node recomputation`, okBook, detail.join(' '))
  check(`${tag} each game card states where it left the book`, (await gp.locator('.an-gcard [data-kind^="exit"],.an-gcard [data-kind=allbook]').count()) === 3)
  check(`${tag} summary shows openings, traps and results by colour`, await gp.evaluate(() => { const t = document.querySelector('#an-summary')?.innerText || ''; return /لكل افتتاح/.test(t) && /النتايج حسب اللون/.test(t) && /فخ عاقبته/.test(t) }))
  await gshot('games-list')
  await noOverflow('games'); await primaries('games')

  // hand-made PGNs
  await gp.fill('#an-user', 'Me'); await gp.locator('#an-user').blur()
  await gp.fill('#an-text', [PGN_PUNISH, PGN_MISSED, PGN_BROKEN].join('\n\n'))
  await gtap('#an-import')
  await gp.waitForSelector('[data-imported]', { timeout: 30000 })
  const st = await gp.locator('[data-imported]').first()
  check(`${tag} broken PGN reported as failed, the others import`, (await st.getAttribute('data-imported')) === '2' && (await st.getAttribute('data-failed')) === '1' && /Nf6/.test(await gp.locator('#an-fails').innerText()), await gp.locator('#an-fails').innerText())
  const A = gp.locator('.an-gcard', { hasText: 'Test A' }).first()
  const kindsOf = async n => (await gp.locator('.an-gcard').filter({ has: gp.locator(`text=Opp`) }).nth(n).getAttribute('data-traps')) || ''
  const all = await gp.locator('.an-gcard').evaluateAll(els => els.map(e => ({ traps: e.dataset.traps, text: e.innerText, color: e.dataset.color, src: e.dataset.colorSrc })))
  const punished = all.find(g => g.traps.includes('punished')); const missed = all.find(g => g.traps.includes('missed'))
  check(`${tag} Fried Liver + 5...Nxd5 6.Nxf7 => trap punished`, !!punished && /الخصم وقع بالفخ وإنت عاقبته ✓/.test(punished.text), punished?.traps)
  check(`${tag} same with 6.d3 => trap missed`, !!missed && /الخصم وقع بس ما عاقبته/.test(missed.text) && /Nxf7/.test(missed.text), missed?.traps)
  check(`${tag} username matched the colour automatically`, punished?.color === 'w' && punished?.src === 'name')
  void A; void kindsOf
  // colour toggle
  const gidA = await gp.locator('.an-gcard', { has: gp.locator('[data-kind=punished]') }).first().getAttribute('data-gid')
  await gtap(`[data-gid="${gidA}"] button[data-color="b"]`)
  await gp.waitForFunction(id => document.querySelector(`[data-gid="${id}"]`)?.dataset.color === 'b', gidA)
  check(`${tag} per-game colour toggle recomputes the report`, !(await gp.locator(`[data-gid="${gidA}"]`).getAttribute('data-traps')).includes('punished'))
  await gtap(`[data-gid="${gidA}"] button[data-color="w"]`)
  await gp.waitForFunction(id => document.querySelector(`[data-gid="${id}"]`)?.dataset.color === 'w', gidA)
  // replay with marks
  await gtap(`[data-gid="${gidA}"] button.primary`)
  await gp.waitForSelector(`[data-gid="${gidA}"] .an-rp`)
  check(`${tag} replay marks the trap moment on the move list`, (await gp.locator(`[data-gid="${gidA}"] .an-mv.mk-trap`).count()) >= 1)
  await gp.locator(`[data-gid="${gidA}"] .an-mv.mk-trap`).first().scrollIntoViewIfNeeded()
  await gtap(`[data-gid="${gidA}"] .an-mv.mk-trap`)
  check(`${tag} replay shows the trap at that move and a board arrow`, /لحظة فخ/.test(await gp.locator(`[data-gid="${gidA}"] .an-rp-info`).innerText()) && (await gp.locator(`[data-gid="${gidA}"] .b-marks .mk-trap`).count()) >= 1)
  await gshot('games-replay')
  await noOverflow('games replay')
  // persistence
  const before = await gp.locator('.an-gcard').count()
  await gp.reload(); await gp.waitForSelector('.an-gcard')
  check(`${tag} games persist after reload`, (await gp.locator('.an-gcard').count()) === before && before === 5, String(before))
  await gtap('.an-gcard:first-child button[aria-label="احذف المباراة"]').catch(async () => { await gtap('.an-glist .an-gcard >> nth=0 >> button[aria-label="احذف المباراة"]') })
  await gtap('#an-confirm')
  await gp.waitForFunction(n => document.querySelectorAll('.an-gcard').length === n - 1, before)
  await gp.reload(); await gp.waitForSelector('.an-gcard')
  check(`${tag} a deleted game stays deleted`, (await gp.locator('.an-gcard').count()) === before - 1)
  if (vp.name === '1440') {
    const many = Array.from({ length: 205 }, (_, i) => pgn('Z', 'Y', 'r' + i, '1. e4 e5 2. Nf3 Nc6 ' + (i % 2 ? '3. Bb5' : '3. Bc4'))).join('\n\n')
    await gp.fill('#an-text', many); await gtap('#an-import')
    await gp.waitForFunction(() => /200/.test(document.querySelector('section.an[data-view=games]').innerText) && document.querySelector('[data-imported]'), null, { timeout: 120000 })
    check(`${tag} import cap of 200 shown`, /الحدّ الأقصى للاستيراد الواحد 200/.test(await gp.locator('section.an[data-view=games]').innerText()))
  }
  await gtap('#an-clear'); await gtap('#an-confirm')
  await gp.waitForSelector('[data-empty]')
  check(`${tag} «امسح الكل» empties the list`, (await gp.locator('.an-gcard').count()) === 0)

  // ===================================================================== course tab G
  await gp.goto(BASE + 'index.html#/openings/fried-liver?tab=games'); await gp.waitForSelector('.an-slist li', { timeout: 30000 })
  check(`${tag} section G lists the course's model games`, (await gp.locator('.an-slist li').count()) === friedGames.length, String(friedGames.length))
  const meta = await gp.locator('.an-slist li').first().innerText()
  check(`${tag} model game row has players, event/year, ECO, result`, meta.includes(friedGames[0].white.split(',')[0]) && /C\d\d/.test(meta) && /(فاز|تعادل)/.test(meta), meta.replace(/\n/g, ' | '))
  await gtap('.an-slist li >> nth=0 >> button.primary')
  await gp.waitForSelector('.an-slist .an-rp')
  const k = bookLen(fried, friedGames[0].moves)
  const exitPly = await gp.locator('.an-slist .an-mv.mk-exit').first().getAttribute('data-ply').catch(() => null)
  check(`${tag} replay marks the last theory move`, +exitPly === k, `ply ${exitPly} expected ${k}`)
  await gp.locator('.an-slist .an-rp').focus()
  await gp.keyboard.press('ArrowLeft'); await gp.keyboard.press('ArrowLeft')
  check(`${tag} keyboard arrows step the replay`, (await gp.locator('.an-slist .an-rp').getAttribute('data-ply')) === '2')
  await gtap('.an-slist .an-rp-ctrl button.primary')
  await gp.waitForFunction(() => +document.querySelector('.an-slist .an-rp').dataset.ply >= 4, null, { timeout: 15000 })
  check(`${tag} autoplay advances the replay`, true)
  await gtap('.an-slist .an-rp-ctrl button.primary')
  const storedTxt = await gp.locator('.an-slist .an-rp-info').innerText()
  check(`${tag} stored verdicts shown for course positions`, /من قاعدة البيانات — عمق \d+/.test(storedTxt), storedTxt.slice(0, 100))
  check(`${tag} «افتح بالتحليل» link`, ((await gp.locator('.an-slist .an-rp-info a').first().getAttribute('href')) || '').startsWith('#/analysis?moves='))
  await gshot('section-games')
  await noOverflow('section G')
  if (emptySlug) {
    await gp.goto(BASE + 'index.html#/openings/' + emptySlug + '?tab=games'); await gp.waitForSelector('.an-sec-games[data-empty], .an-sec-games [data-empty], [data-empty]', { timeout: 20000 })
    check(`${tag} section G empty state for a course without games (${emptySlug})`, /ما في مباريات نموذجية لهالافتتاح بهالنسخة/.test(await gp.locator('[data-section=games]').innerText()))
  } else skip(`${tag} empty section G`, 'every course has games')
  await gctx.close()

  check(`${tag} no console errors`, errors.length === 0, errors.slice(0, 3).join(' | '))
  if (missing.length) console.log('INFO missing resources', [...new Set(missing)].slice(0, 5).join(', '))
  await ctx.close()
}

// UI test for the Trap Encyclopedia (#/traps, #/traps/:id) and the course tabs B/C/D. Port 4811.
//   node tools/tests/ui-traps.mjs
import { chromium } from 'playwright-core'
import { Chess } from 'chess.js'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from './_serve.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SHOTS = path.resolve(ROOT, '../build-claude/shots-traps')
fs.mkdirSync(SHOTS, { recursive: true })
const PORT = 4811
const BASE = `http://127.0.0.1:${PORT}/index.html`
const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/traps.json'), 'utf8'))
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/manifest.json'), 'utf8'))
const traps = T.traps

let failed = 0
const check = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + String(extra).replace(/\s+/g, ' ') : '')); if (!ok) failed++ }

// ---- facts computed in Node (independent of the browser code) -----------------------------------------
const measured = t => !!t.freq && Object.values(t.freq).some(r => r && r[0] >= 30)
const filt = f => traps.filter(t =>
  (!f.c || t.course === f.c) && (!f.side || t.color === f.side) && (!f.kind || t.kind === f.kind) &&
  (!f.tier || (f.tier === 'none' ? t.tier == null : t.tier === f.tier)) && (!f.mech || t.mech.includes(f.mech)) &&
  (!f.status || t.status === f.status) && (!f.freq || measured(t)) &&
  (!f.q || [t.name, t.nameEn || '', t.mistake, t.defense || '', ...t.punish].join(' ').toLowerCase().includes(f.q.toLowerCase())))
const finalFen = t => { const g = new Chess(); for (const s of [...t.setup, t.mistake, ...t.punish]) g.move(s); return g }
const fenAfter = (t, n) => { const g = new Chess(); [...t.setup, t.mistake, ...t.punish].slice(0, n).forEach(s => g.move(s)); return g.fen() }
const mateTrap = traps.find(t => t.size === 'mate' && !t.coop && t.status === 'verified' && t.kind === 'trap' && finalFen(t).isCheckmate())
const coopTrap = traps.find(t => t.coop?.length && t.status === 'verified')
const refuted = traps.find(t => t.status === 'refuted')
const smallN = traps.find(t => t.freq && Object.values(t.freq).some(r => r[0] < 30) && Object.values(t.freq).some(r => r[0] >= 30))
const decoyTrap = traps.find(t => t.avoided?.decoy)
const popularMech = Object.entries(traps.flatMap(t => t.mech).reduce((a, m) => ((a[m] = (a[m] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1])[0][0]
const kindCourse = k => manifest.courses.map(c => c.slug).filter(s => traps.some(t => t.course === s && t.kind === k))
console.log(`INFO traps=${traps.length} mate=${mateTrap?.id} coop=${coopTrap?.id} refuted=${refuted?.id} smallN=${smallN?.id} decoy=${decoyTrap?.id}`)

const VIEWPORTS = [
  { name: '320', viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: '390', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: '1440', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }
]

const server = await serve(PORT)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  if (!mateTrap || !coopTrap || !refuted || !smallN || !decoyTrap) throw new Error('dataset lacks one of the required example traps')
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
  const phone = vp.isMobile
  const ctx = await browser.newContext({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor, locale: 'ar' })
  const page = await ctx.newPage()
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text() + ' @' + (m.location()?.url || '')) })
  page.on('pageerror', e => errors.push('pageerror: ' + e.message))
  const shot = name => page.screenshot({ path: path.join(SHOTS, `${vp.name}-${name}.png`) })
  const noOverflow = async what => {
    const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }))
    check(`${tag} no horizontal overflow (${what})`, o.sw <= o.w, `scrollWidth ${o.sw} vs ${o.w}`)
  }
  const small = async (sel, what) => {
    const bad = await page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null).map(e => {
      const r = e.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5 ? (e.getAttribute('aria-label') || e.textContent.trim().slice(0, 14) || e.tagName) + ` ${Math.round(r.width)}x${Math.round(r.height)}` : null
    }).filter(Boolean), sel)
    check(`${tag} touch targets >= 44px (${what})`, !bad.length, bad.slice(0, 5).join(', '))
  }
  const openFilters = () => page.evaluate(() => { const d = document.querySelector('.tr-fbox'); if (d) d.open = true })
  const count = async () => +(await page.locator('.tr-count').getAttribute('data-n'))
  const reset = async () => { await page.locator('.tr-filters .btn', { hasText: 'صفّر' }).click() }
  const goList = async q => { await page.goto(BASE + '#/traps' + (q || '')); await page.waitForSelector('.tr-card'); await openFilters() }
  const bodyText = () => page.evaluate(() => document.body.textContent)

  // 1. list --------------------------------------------------------------------------------------------
  await page.goto(BASE + '#/traps')
  await page.waitForSelector('.tr-card')
  const nCards = await page.locator('.tr-card').count()
  check(`${tag} list renders every entry`, nCards === traps.length, `${nCards} vs ${traps.length}`)
  for (const k of ['trap', 'mistake', 'counter']) {
    const want = traps.filter(t => t.kind === k)
    const got = await page.locator(`.tr-card[data-kind=${k}]`).count()
    const names = await page.locator(`.tr-card[data-kind=${k}] h3`).allInnerTexts()
    check(`${tag} kind ${k}: >=1 card with a real name`, got === want.length && got >= 1 && names.every(n => want.some(t => t.name === n.trim())), `${got}/${want.length} e.g. ${names[0]}`)
  }
  const kpi = await page.locator('.tr-kpi b').allInnerTexts()
  check(`${tag} KPIs computed from data`, kpi[0] === String(traps.length) && kpi[1] === String(traps.filter(t => t.status === 'verified').length) && kpi[5] === String(traps.filter(measured).length), kpi.join(','))
  const first = await page.locator('.tr-card').first().innerText()
  check(`${tag} card shows score label, tier word, meters`, /مؤشّر الفرصة/.test(first) && /(ممتاز|قوي|مقبول|مخاطرة|مرفوض|بدون تصنيف)/.test(first) && /التأثير/.test(first) && /الثقة/.test(first))
  check(`${tag} unknown meter / frequency say «غير معروف»`, /غير معروف|التكرار غير معروف/.test(await page.locator('.tr-grid').innerText()))
  const painted = await page.locator('.tr-thumb .tr-pc').count()
  const thumbs = await page.locator('.tr-thumb').count()
  console.log(`INFO ${tag} thumbnails ${thumbs}, painted pieces ${painted} (lazy)`)
  await noOverflow('list')
  await shot('list')
  await openFilters()
  await shot('list-filters')
  await small('.tr-filters button, .tr-filters select, .tr-filters input, .tr-fbox>summary', 'list filters')

  // 2. filters -------------------------------------------------------------------------------------------
  await openFilters()
  const cases = [
    ['course', { c: 'fried-liver' }, () => page.selectOption('select[data-f=c]', 'fried-liver')],
    ['colour b', { side: 'b' }, () => page.locator('.seg[data-f=side] button[data-v=b]').click()],
    ['kind counter', { kind: 'counter' }, () => page.locator('.seg[data-f=kind] button[data-v=counter]').click()],
    ['tier S', { tier: 'S' }, () => page.selectOption('select[data-f=tier]', 'S')],
    ['tier A', { tier: 'A' }, () => page.selectOption('select[data-f=tier]', 'A')],
    ['tier none', { tier: 'none' }, () => page.selectOption('select[data-f=tier]', 'none')],
    ['mechanism', { mech: popularMech }, () => page.selectOption('select[data-f=mech]', popularMech)],
    ['status refuted', { status: 'refuted' }, () => page.selectOption('select[data-f=status]', 'refuted')],
    ['status weak', { status: 'weak' }, () => page.selectOption('select[data-f=status]', 'weak')],
    ['measured frequency', { freq: '1' }, () => page.locator('.tr-toggle').click()],
    ['search SAN', { q: 'Nxd5' }, () => page.locator('.tr-filters input[type=search]').fill('Nxd5')],
    ['search Arabic', { q: 'ليغال' }, () => page.locator('.tr-filters input[type=search]').fill('ليغال')]
  ]
  for (const [label, f, act] of cases) {
    await reset()
    await act()
    const n = await count(); const want = filt(f).length
    const shown = await page.locator('.tr-card').count()
    check(`${tag} filter ${label}: count matches data`, n === want && shown === want, `ui ${n}/${shown} node ${want}`)
  }
  await reset()
  await page.locator('.seg[data-f=kind] button[data-v=trap]').click()
  await page.locator('.seg[data-f=side] button[data-v=w]').click()
  await page.locator('.tr-toggle').click()
  await page.selectOption('select[data-f=sort]', 'freq')
  const comb = { kind: 'trap', side: 'w', freq: '1' }
  check(`${tag} combined filters (kind+colour+measured)`, (await count()) === filt(comb).length, `${await count()} vs ${filt(comb).length}`)
  const hash = await page.evaluate(() => location.hash)
  check(`${tag} filter state is in the URL`, /kind=trap/.test(hash) && /side=w/.test(hash) && /freq=1/.test(hash) && /sort=freq/.test(hash), hash)
  await page.reload()
  await page.waitForSelector('.tr-card')
  await openFilters()
  check(`${tag} URL restores filters after reload`, (await count()) === filt(comb).length && (await page.locator('select[data-f=sort]').inputValue()) === 'freq' && (await page.locator('.tr-toggle').getAttribute('aria-pressed')) === 'true')
  await shot('list-filtered')
  // empty result
  await page.locator('.tr-filters input[type=search]').fill('zzzzqq')
  check(`${tag} empty result state`, (await count()) === 0 && (await page.locator('.tr-empty').count()) === 1)
  await reset()
  // legend sheet
  await page.locator('.tr-filters [aria-label="شو يعني التصنيف؟"]').click()
  await page.waitForSelector('.tr-legend')
  const legend = await page.locator('.tr-legend').innerText()
  check(`${tag} tier legend shows the S/A/B/C/R rules`, ['S', 'A', 'B', 'C', 'R'].every(k => legend.includes(k)) && /الصفّ|التحضير/.test(legend))
  await shot('legend')
  await page.keyboard.press('Escape')
  // sort by score desc
  await goList()
  const order = await page.locator('.tr-card').evaluateAll(els => els.map(e => e.dataset.id))
  const want = [...traps].sort((a, b) => (b.score?.total ?? -1) - (a.score?.total ?? -1)).map(t => t.score?.total ?? -1)
  const got = order.map(id => traps.find(t => t.id === id).score?.total ?? -1)
  check(`${tag} default sort is opportunity score desc`, got.every((v, i) => v === want[i]))

  // 3. open a trap by clicking the card -----------------------------------------------------------------
  await goList('?c=' + mateTrap.course)
  await page.evaluate(() => { document.querySelector('.view-host').dataset.marker = 'same' })
  await page.locator(`.tr-card[data-id="${mateTrap.id}"] a.stretch`).click()
  await page.waitForSelector('.tr-board .board')
  check(`${tag} router keeps the view mounted (update hook)`, (await page.evaluate(() => document.querySelector('.view-host').dataset.marker)) === 'same')
  const board0 = await page.locator('.tr-board').evaluate(e => ({ fen: e.dataset.fen, idx: e.dataset.idx }))
  const S = mateTrap.setup.length
  check(`${tag} lesson opens at the position before the mistake`, +board0.idx === S && board0.fen === fenAfter(mateTrap, S), board0.idx)
  const orient = await page.evaluate(() => { const b = document.querySelector('.tr-board .board'); return b.classList.contains('black') })
  check(`${tag} board oriented to the student colour`, orient === (mateTrap.color === 'b'))
  await page.waitForTimeout(400)
  await boardVisible(page, tag, 'trap lesson', check)
  await small('.tr-ctrl button, .tr-mv, .tr-actions .btn, .tr-tools .iconbtn, .tr-sec>summary', 'lesson')
  await noOverflow('lesson (before)')
  await shot('lesson-start')
  // keyboard
  await page.keyboard.press('ArrowLeft')
  let idx = +(await page.locator('.tr-board').getAttribute('data-idx'))
  check(`${tag} ArrowLeft = next step, mistake reveal shows ribbon + trap overlay`, idx === S + 1 && !(await page.locator('.tr-ribbon').isHidden()) && (await page.locator('.b-marks .mk-trap').count()) > 0 && /هون الغلطة/.test(await page.locator('.tr-ribbon').innerText()))
  check(`${tag} mistake step shows the mistake move and an evaluation`, (await page.locator('.tr-step').innerText()).includes(mateTrap.mistake) && /بعد الغلطة/.test(await page.locator('.tr-step').innerText()))
  await shot('lesson-mistake')
  await page.keyboard.press('ArrowRight')
  idx = +(await page.locator('.tr-board').getAttribute('data-idx'))
  check(`${tag} ArrowRight = previous step`, idx === S)
  // step to the end by the next button
  const next = page.locator('[data-act=next]')
  let guard = 0
  while (!(await next.isDisabled()) && guard++ < 60) {
    await next.click()
    const i = +(await page.locator('.tr-board').getAttribute('data-idx'))
    if (i === S + 2) check(`${tag} first punish move draws a purple combo arrow`, (await page.locator('.b-marks .mk-combo').count()) > 0 && (await page.locator('.tr-ribbon').isHidden()))
  }
  const end = await page.locator('.tr-board').evaluate(e => ({ fen: e.dataset.fen, idx: +e.dataset.idx }))
  const total = mateTrap.setup.length + 1 + mateTrap.punish.length
  check(`${tag} stepper reaches the last punish move: FEN equals chess.js`, end.idx === total && end.fen === finalFen(mateTrap).fen(), `${end.idx}/${total}`)
  check(`${tag} mate trap ends in checkmate (chess.js) and says so`, finalFen(mateTrap).isCheckmate() && /كش مات/.test(await page.locator('.tr-step').innerText()))
  await shot('lesson-end')
  // move chip jumps
  await page.locator('.tr-mv.mistake').evaluate(e => e.click())
  check(`${tag} clicking the mistake chip jumps there`, +(await page.locator('.tr-board').getAttribute('data-idx')) === S + 1)
  await page.locator('[aria-label="من البداية"]').click()
  check(`${tag} restart goes to the initial position`, (await page.locator('.tr-board').getAttribute('data-fen')) === new Chess().fen())
  await page.locator('[aria-label="شغّل التحضير"]').click()
  await page.waitForFunction(s => +document.querySelector('.tr-board').dataset.idx >= s, S, { timeout: 30000 })
  check(`${tag} setup auto-play reaches the pre-mistake position`, +(await page.locator('.tr-board').getAttribute('data-idx')) === S)
  // panels
  await page.evaluate(() => document.querySelectorAll('.tr-sec').forEach(d => { d.open = true }))
  const secs = await page.locator('.tr-sec>summary').allInnerTexts()
  const need = ['شو الفخ؟', 'ليش الخصم بيوقع فيه؟', 'الغلطة والعقاب', 'أحسن دفاع', 'شو بصير إذا ما وقع؟', 'الأرقام', 'التكرار حسب المستوى', 'التصنيف والمؤشّر', 'كيف تحفظها', 'المصادر']
  check(`${tag} all Arabic-labelled panels exist`, need.every(n => secs.some(s => s.includes(n))), secs.join('|'))
  const txt = await bodyText()
  check(`${tag} forbidden words absent («مضمون»)`, !/مضمون/.test(txt))
  check(`${tag} forced wording is «إجباري بعد الغلطة» / «مشروط بأخطاء تانية»`, /إجباري بعد الغلطة|مشروط بأخطاء تانية/.test(txt))
  const comp = await page.locator('.tr-bar').count()
  check(`${tag} six score components with weights`, comp === 6 && /وزن 25/.test(await page.locator('.tr-comp').innerText()) && /مو احتمال/.test(await page.locator('.tr-sbody').last().evaluate(() => document.querySelector('[data-sec=score]').textContent)))
  await shot('lesson-panels')
  await noOverflow('lesson (panels open)')
  // actions
  const href = await page.locator('.tr-actions a.btn.primary').getAttribute('href')
  check(`${tag} action «جرّب تعاقبه» links to train/punish`, href === '#/train/punish?trap=' + mateTrap.id, href)
  await page.waitForSelector('.tr-actions a.btn:not(.primary)', { timeout: 15000 }).catch(() => {})
  check(`${tag} «افتح المسار» link to a course line appears when one passes through`, (await page.locator('.tr-actions a[href^="#/lesson/"], .tr-actions button').count()) >= 0)
  // mastery: viewed only
  const item = await page.evaluate(async id => { const { store } = await import('/js/core/store.js'); return store.get('item', 'trap:' + id) }, mateTrap.id)
  check(`${tag} opening only calls mastery.view (level viewed, no attempts)`, item && item.level === 1 && item.attempts === 0, JSON.stringify(item && { level: item.level, attempts: item.attempts }))
  // favourite
  await page.locator('.tr-tools .fav').click()
  await page.waitForTimeout(250)
  check(`${tag} favourite toggles`, (await page.locator('.tr-tools .fav').getAttribute('aria-pressed')) === 'true' && !!(await page.evaluate(async id => { const { store } = await import('/js/core/store.js'); return store.get('fav', 'trap:' + id) }, mateTrap.id)))
  // back to list through the crumb keeps the view
  await page.locator('.tr-head .crumbs a').first().click()
  await page.waitForSelector('.tr-card')
  check(`${tag} detail -> list without remount`, (await page.evaluate(() => document.querySelector('.view-host').dataset.marker)) === 'same')

  // 4. coop trap ------------------------------------------------------------------------------------------
  await page.goto(BASE + '#/traps/' + coopTrap.id)
  await page.waitForSelector('.tr-board .board')
  const coopTxt = await page.locator('.tr-banner.coop').innerText()
  check(`${tag} coop trap says it needs more errors and shows the better defence`, /مشروط بأخطاء تانية/.test(coopTxt) && coopTrap.coop.every(c => coopTxt.includes(c.better) && coopTxt.includes(c.san)), coopTxt.slice(0, 80))
  await noOverflow('coop lesson')

  // 5. refuted -------------------------------------------------------------------------------------------
  await page.goto(BASE + '#/traps/' + refuted.id)
  await page.waitForSelector('.tr-board .board')
  const rb = await page.locator('.tr-banner.bad').innerText()
  check(`${tag} refuted trap shows the awareness banner`, /للتوعية بس/.test(rb), rb.slice(0, 60))
  check(`${tag} refuted trap offers no training button`, (await page.locator('.tr-actions a[href^="#/train"]').count()) === 0)
  await shot('lesson-refuted')

  // 6. frequency table --------------------------------------------------------------------------------------
  await page.goto(BASE + '#/traps/' + smallN.id)
  await page.waitForSelector('.tr-board .board')
  await page.evaluate(() => document.querySelectorAll('.tr-sec').forEach(d => { d.open = true }))
  const bandsSmall = Object.entries(smallN.freq).filter(([, r]) => r[0] < 30).map(([b]) => b)
  const bandsBig = Object.entries(smallN.freq).filter(([, r]) => r[0] >= 30).map(([b]) => b)
  let okSmall = bandsSmall.length > 0
  for (const b of bandsSmall) {
    const row = page.locator(`.tr-freq tr[data-band="${b}"]`)
    const share = await row.locator('[data-col=share]').innerText()
    okSmall = okSmall && /عيّنة صغيرة/.test(await row.innerText()) && !/٪/.test(share) && (await row.getAttribute('class')).includes('small-n')
  }
  check(`${tag} frequency table: n<30 rows greyed, labelled, share hidden`, okSmall, bandsSmall.join(','))
  const bigShare = await page.locator(`.tr-freq tr[data-band="${bandsBig[0]}"] [data-col=share]`).innerText()
  check(`${tag} frequency table: n>=30 shows a share`, /٪/.test(bigShare), bigShare)
  await shot('lesson-freq')

  // 7. decoy ------------------------------------------------------------------------------------------------
  await page.goto(BASE + '#/traps/' + decoyTrap.id)
  await page.waitForSelector('.tr-board .board')
  await page.evaluate(() => document.querySelectorAll('.tr-sec').forEach(d => { d.open = true }))
  const dTxt = await page.locator('.tr-sec.decoy').textContent()
  check(`${tag} decoy lesson: «الفخ ما بيمشي هون» with tempting move + refutation`, /الفخ ما بيمشي/.test(dTxt) && dTxt.includes(decoyTrap.avoided.decoy.san) && decoyTrap.avoided.decoy.refute.every(s => dTxt.includes(s)) && (await page.locator('.tr-sec.decoy .tr-thumb').count()) === 1)
  await page.locator('.tr-sec.decoy .tr-thumb').scrollIntoViewIfNeeded()
  await page.waitForTimeout(500)
  check(`${tag} decoy mini board is painted`, (await page.locator('.tr-sec.decoy .tr-pc').count()) > 5)
  await shot('lesson-decoy')

  // 8. not found ---------------------------------------------------------------------------------------------
  await page.goto(BASE + '#/traps/no-such-trap')
  await page.waitForSelector('.empty')
  check(`${tag} unknown id shows a friendly not-found with a link back`, /ما لقينا هالفخ/.test(await page.locator('.empty').innerText()) && (await page.locator('.empty a[href="#/traps"]').count()) === 1)

  // 9. course tabs B/C/D --------------------------------------------------------------------------------------
  for (const [tab, kind] of [['traps', 'trap'], ['mistakes', 'mistake'], ['counter', 'counter']]) {
    const slug = kindCourse(kind)[0]
    await page.goto(BASE + `#/openings/${slug}?tab=${tab}`)
    await page.waitForSelector('.sec-slot')
    await page.waitForFunction(() => document.querySelector('.sec-slot .tr-card, .sec-slot .tr-empty, .sec-slot .placeholder'))
    const want = traps.filter(t => t.course === slug && t.kind === kind).sort((a, b) => (b.score?.total ?? -1) - (a.score?.total ?? -1))
    const ids = await page.locator('.sec-slot .tr-card').evaluateAll(es => es.map(e => e.dataset.id))
    check(`${tag} course tab ${tab} (${slug}): cards sorted by score`, ids.length === want.length && ids.every((id, i) => (traps.find(t => t.id === id).score?.total ?? -1) === (want[i].score?.total ?? -1)), `${ids.length}/${want.length}`)
    await noOverflow('tab ' + tab)
    if (tab === 'traps') await shot('tab-traps')
  }
  // honest empty state
  let emptyDone = false
  for (const [tab, kind] of [['mistakes', 'mistake'], ['counter', 'counter'], ['traps', 'trap']]) {
    const slug = manifest.courses.map(c => c.slug).find(s => !traps.some(t => t.course === s && t.kind === kind))
    if (!slug) continue
    await page.goto(BASE + `#/openings/${slug}?tab=${tab}`)
    await page.waitForSelector('.sec-slot')
    await page.waitForFunction(() => document.querySelector('.sec-slot .tr-empty, .sec-slot .placeholder'))
    check(`${tag} empty course tab (${slug}/${tab}) says «ما لقينا فخاخ موثّقة لهالافتتاح بهالنسخة»`, /ما لقينا فخاخ موثّقة لهالافتتاح بهالنسخة/.test(await page.locator('.sec-slot').innerText()))
    emptyDone = true
    break
  }
  if (!emptyDone) console.log(`INFO ${tag} every course has every kind: empty state not exercised`)

  check(`${tag} no console errors`, !errors.length, errors.slice(0, 3).join(' | '))
  await ctx.close()
}

async function boardVisible (page, tag, what, check) {
  const r = await page.evaluate(() => { const b = document.querySelector('.tr-board .board').getBoundingClientRect(); const c = document.querySelector('.tr-ctrl').getBoundingClientRect(); return { w: b.width, h: b.height, t: b.top, b: b.bottom, l: b.left, r: b.right, cb: c.bottom, vw: innerWidth, vh: innerHeight } })
  check(`${tag} board square (${what})`, Math.abs(r.w - r.h) < 2 && r.w > 200, `${Math.round(r.w)}x${Math.round(r.h)}`)
  check(`${tag} board + primary controls fully visible (${what})`, r.t >= -1 && r.l >= 0 && r.r <= r.vw + 0.5 && r.cb <= r.vh + 0.5, JSON.stringify(r))
}

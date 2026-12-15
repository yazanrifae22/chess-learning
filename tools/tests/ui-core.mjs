// UI core test: shell/router, library, course page, board, lesson modes. Prints one line per check, exits 1 on failure.
//   node tools/tests/ui-core.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '../serve.mjs'
import { Chess } from '../../vendor/chess.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SHOTS = path.resolve(ROOT, '../build-claude/shots-core')
fs.mkdirSync(SHOTS, { recursive: true })
const PORT = 4801
const BASE = `http://127.0.0.1:${PORT}/`
const fried = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/course/fried-liver.json'), 'utf8'))
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/manifest.json'), 'utf8'))
const L0 = fried.lines[0]
// a sound off-book first move for White in fried-liver (g best/ok, not in repertoire)
const startPos = fried.pos[L0.keys[0]]
const soundSan = Object.entries(startPos.m).find(([s, m]) => m.x && (m.g === 'best' || m.g === 'ok'))?.[0]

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
  const errors = []; const missing = []; const requests = []
  page.on('console', m => {
    if (m.type() !== 'error') return
    if (/Failed to load resource/.test(m.text())) missing.push(m.location()?.url || m.text()); else errors.push(m.text())
  })
  page.on('pageerror', e => errors.push('pageerror: ' + e.message))
  page.on('request', r => requests.push(r.url()))
  const tap = async sel => { const l = page.locator(sel).first(); if (vp.hasTouch) await l.tap(); else await l.click() }
  const noOverflow = async what => {
    const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }))
    check(`${tag} no horizontal overflow (${what})`, o.sw <= o.w, `scrollWidth ${o.sw} vs ${o.w}`)
  }
  const shot = name => page.screenshot({ path: path.join(SHOTS, `${vp.name}-${name}.png`) })

  // 1. first load: library, no course file fetched
  await page.goto(BASE + '#/')
  await page.waitForSelector('.view-host')
  await page.waitForTimeout(400)
  check(`${tag} first load (#/) fetches no course/stats file`, !requests.some(u => /\/data\/(course|stats)\//.test(u)))
  await page.goto(BASE + '#/openings')
  await page.waitForSelector('.course-card')
  const cards = await page.locator('.course-card').count()
  check(`${tag} library renders ${manifest.courses.length} courses on #/`, cards === manifest.courses.length, String(cards))
  const groups = await page.locator('.lib-group').count()
  check(`${tag} library has 3 groups`, groups === 3, String(groups))
  await noOverflow('library')
  await shot('library')
  const smallTargets = await tooSmall(page, '.tabbar a, .tabbar button, .topnav a, .course-card .btn, .lib-tools button, .lib-tools input')
  check(`${tag} touch targets ≥44px (library)`, !smallTargets.length, smallTargets.join(', '))

  // 2. course page
  await page.goto(BASE + '#/openings/fried-liver')
  await page.waitForSelector('.line-row')
  const rows = await page.locator('.line-row').count()
  check(`${tag} course page lists ${fried.lines.length} lines`, rows === fried.lines.length, String(rows))
  check(`${tag} course page has 8 section tabs`, await page.locator('.sec-tab').count() === 8)
  await noOverflow('course')
  await shot('course')
  await tap('.sec-tab[data-id=traps]')
  check(`${tag} placeholder section has data-section`, await page.locator('[data-section=traps]').count() === 1)
  await tap('.sec-tab[data-id=defenses]')
  await page.waitForSelector('.sec-intro')
  check(`${tag} defenses section renders`, true)
  await tap('.sec-tab[data-id=lines]')
  await page.waitForSelector('.line-row')

  // 3. open a line (learn)
  await tap('.line-row .lr-name')
  await page.waitForSelector('.lesson .board .sq')
  await page.waitForSelector('.move-card')
  await boardVisible(page, tag, 'learn')
  await noOverflow('lesson learn')
  const smallL = await tooSmall(page, '.ls-ctrl button, .ls-bar button, .ls-bar select, .tool, .tabbar a')
  check(`${tag} touch targets ≥44px (lesson)`, !smallL.length, smallL.join(', '))
  const coordPx = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.co-r')).fontSize))
  check(`${tag} coordinates readable (≥10px)`, coordPx >= 10, coordPx + 'px')
  await shot('learn-0')
  await tap('.ls-ctrl .cbtn.primary')
  await page.waitForTimeout(350)
  check(`${tag} learn: next plays e4`, (await sqLabel(page, 'e4')).includes('بيدق') && (await sqLabel(page, 'e2')).includes('فارغ'))
  check(`${tag} learn: current move highlighted`, (await page.locator('.mv.cur').textContent()) === L0.moves[0])
  await tap('.ls-ctrl .cbtn.primary'); await tap('.ls-ctrl .cbtn.primary')
  await page.waitForTimeout(350)
  await page.locator('.tool').first().evaluate(e => e.click()) // evaluation toggle (panel scrolls under the sticky board on phones)
  await page.waitForSelector('.ls-eval:not([hidden])')
  check(`${tag} learn: evaluation panel shows`, (await page.locator('.ls-eval').innerText()).length > 5)
  await shot('learn-3')

  // 4. guided: correct first move via the board, opponent replies
  await page.goto(BASE + `#/lesson/fried-liver/${L0.id}?mode=guided`)
  await page.waitForSelector('.prompt:not(.wait)')
  if (vp.hasTouch) { await tap('[data-sq=e2]'); await tap('[data-sq=e4]') } else await drag(page, 'e2', 'e4')
  await page.waitForFunction(() => document.querySelectorAll('.ls-moves .mv').length >= 2, null, { timeout: 4000 }).catch(() => {})
  const mvs = await page.locator('.ls-moves .mv').allTextContents()
  check(`${tag} guided: correct move accepted + opponent replied`, mvs[0] === L0.moves[0] && mvs[1] === L0.moves[1], mvs.join(' '))
  check(`${tag} guided: board shows reply`, (await sqLabel(page, sqTo(L0.moves[1]))).includes('أسود'))
  await page.waitForSelector('.prompt:not(.wait)')
  await shot('guided')

  // 5. guided: sound off-book move is not a mistake
  await page.goto(BASE + `#/lesson/fried-liver/${L0.id}?mode=guided&r=1`)
  await page.waitForSelector('.prompt:not(.wait)')
  const [f, t] = [soundSan === 'Nf3' ? 'g1' : soundSan === 'c4' ? 'c2' : 'd2', soundSan === 'Nf3' ? 'f3' : soundSan === 'c4' ? 'c4' : 'd4']
  await tap(`[data-sq=${f}]`); await tap(`[data-sq=${t}]`)
  await page.waitForSelector('.fb', { timeout: 3000 }).catch(() => {})
  const fbClass = await page.locator('.fb').getAttribute('class').catch(() => '')
  const fbText = await page.locator('.fb').innerText().catch(() => '')
  check(`${tag} guided: sound off-book ${soundSan} → «نقلة سليمة», not an error`, /sound/.test(fbClass) && !/error/.test(fbClass) && fbText.includes('نقلة سليمة'), fbClass)
  await shot('guided-sound')
  await page.locator('.fb-act .btn.primary').evaluate(e => e.click()) // retry
  await page.waitForTimeout(300)
  check(`${tag} guided: retry restores position`, (await sqLabel(page, f)).includes('أبيض'))

  // 6. exam hides the line name
  await page.goto(BASE + `#/lesson/fried-liver/${L0.id}?mode=exam`)
  await page.waitForSelector('.banner.exam')
  const txt = await page.evaluate(() => document.body.innerText + [...document.querySelectorAll('option')].map(o => o.textContent).join(' '))
  check(`${tag} exam: line name hidden`, !txt.includes(L0.name))
  check(`${tag} exam: recall notice shown`, txt.includes('اختبار حفظ: المطلوب نقلة المنهج بالضبط'))
  await shot('exam')

  // 6b. completed lines: a clean memory exam earns the line, one wrong move does not
  const shortV = fried.lines.filter(l => l.status === 'verified').sort((x, y) => x.moves.length - y.moves.length)
  const [LA, LB] = [shortV[0], shortV[1]]
  const playExam = async (line, wrongFirst) => {
    await page.goto(BASE + `#/lesson/fried-liver/${line.id}?mode=exam`)
    await page.waitForSelector('.banner.exam')
    const ch = new Chess()
    for (let p = 0; p < line.moves.length; p++) {
      const mv = ch.move(line.moves[p])
      if (p % 2) continue
      await page.waitForFunction(n => document.querySelectorAll('.ls-moves .mv').length === n && document.querySelector('.prompt:not(.wait)'), p, { timeout: 8000 })
      if (p === 0 && wrongFirst) {   // a legal move that is not the book move
        await tap('[data-sq=d2]'); await tap('[data-sq=d4]')
        await page.waitForSelector('.fb.miss', { timeout: 4000 }); await page.waitForTimeout(1200)
      }
      if (vp.hasTouch) { await tap(`[data-sq=${mv.from}]`); await tap(`[data-sq=${mv.to}]`) } else await drag(page, mv.from, mv.to)
    }
    await page.waitForSelector('.summary', { timeout: 8000 })
  }
  await playExam(LA, false)
  const noteA = await page.locator('.done-note').first().innerText()
  check(`${tag} done lines: clean exam shows the «added» sentence`, noteA.includes('انضاف المسار للمكتملة') && noteA.includes('صار عندك 1 من ' + fried.lines.length), noteA)
  check(`${tag} done lines: select shows ✓ on the earned line`, (await page.locator('.line-sel option:checked').textContent()).startsWith('✓ '))
  check(`${tag} done lines: counter says 1`, (await page.locator('.done-ctr').getAttribute('data-done')) === '1' && (await page.locator('.done-ctr').innerText()).includes('المكتملة: 1 من ' + fried.lines.length))
  check(`${tag} done lines: «test from done lines» button`, (await page.locator('.done-exam').getAttribute('href')) === '#/exam?scope=done&slug=fried-liver')
  const stored = await page.evaluate(async () => Object.keys((await (await import('/js/core/mastery.js')).doneLines())))
  check(`${tag} done lines: saved in the store`, stored.length === 1 && stored[0] === LA.id, stored.join(','))
  await noOverflow('lesson summary (done)')
  await shot('done-summary')
  await playExam(LB, true)
  const noteB = await page.locator('.done-note').first().innerText()
  check(`${tag} done lines: exam with a wrong move is not added`, noteB.includes('لينحسب المسار مكتمل') && (await page.locator('.done-ctr').getAttribute('data-done')) === '1' && !(await page.locator('.line-sel option:checked').textContent()).startsWith('✓'), noteB)
  await playExam(LA, false)
  check(`${tag} done lines: clean again says «ثبّتّه مرة تانية»`, (await page.locator('.done-note').first().innerText()).includes('ثبّتّه مرة تانية (2 مرات)'))
  await page.goto(BASE + '#/openings/fried-liver'); await page.waitForSelector('.line-row')
  check(`${tag} done lines: course page chip + ✓ row`, (await page.locator('.done-chip').getAttribute('data-done')) === '1' && await page.locator(`.line-row[data-id=${LA.id}] .chip.ok`).count() >= 1)

  // 7. Black course orientation + flip keeps coordinates correct
  await page.goto(BASE + '#/lesson/polerio')
  await page.waitForSelector('.lesson .board .sq')
  await page.waitForTimeout(300)
  const bl1 = await corner(page)
  check(`${tag} polerio: black at bottom (bottom-left h8)`, bl1.sq === 'h8' && bl1.file === 'h' && bl1.rank === '8', JSON.stringify(bl1))
  await tap('.ls-ctrl [aria-label="اقلب الرقعة"]')
  await page.waitForTimeout(300)
  const bl2 = await corner(page)
  check(`${tag} flip: bottom-left a1 with labels a/1`, bl2.sq === 'a1' && bl2.file === 'a' && bl2.rank === '1', JSON.stringify(bl2))
  const pcOk = await page.evaluate(() => {
    const b = document.querySelector('.board').getBoundingClientRect()
    const cell = document.querySelector('[data-sq=e1]').getBoundingClientRect()
    const pcs = [...document.querySelectorAll('.pc[data-p=wk]')].map(p => p.getBoundingClientRect())
    return pcs.some(r => Math.abs(r.left - cell.left) < 3 && Math.abs(r.top - cell.top) < 3) && b.width > 0
  })
  check(`${tag} flip: white king drawn on e1 cell`, pcOk)
  await shot('polerio-flip')
  await page.goto(BASE + '#/lesson/polerio/' + JSON.parse(fs.readFileSync(path.join(ROOT, 'data/course/polerio.json'), 'utf8')).lines.find(l => l.status === 'review').id)
  await page.waitForSelector('.banner.warn')
  check(`${tag} review line shows issues banner`, (await page.locator('.banner.warn').innerText()).includes('قيد المراجعة'))
  // an unverified line, wherever the data currently has one (none left = nothing to show, reported as SKIPPED)
  let unv = null
  for (const m of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/manifest.json'), 'utf8')).courses) {
    if (!m.unverified) continue
    const l = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/course', m.slug + '.json'), 'utf8')).lines.find(l => l.status === 'unverified')
    if (l) { unv = [m.slug, l.id]; break }
  }
  if (unv) {
    await page.goto(BASE + '#/lesson/' + unv[0] + '/' + unv[1])
    await page.waitForSelector('.banner.muted')
    check(`${tag} unverified line shows banner`, (await page.locator('.banner.muted').innerText()).includes('غير موثّق بعد'))
  } else console.log(`SKIPPED ${tag} unverified line banner — the data has no unverified line`)
  await page.goto(BASE + '#/lesson/vienna-gambit')
  await page.waitForSelector('.ls-ctrl')
  await page.locator('.tool').first().evaluate(e => e.click())
  await page.waitForTimeout(100)
  check(`${tag} unverified: eval panel honest`, /غير معروف|[+−]\d/.test(await page.locator('.ls-eval').innerText()))
  await noOverflow('vienna')

  // 8. stub route
  await page.goto(BASE + '#/games')
  await page.waitForSelector('.view-host')
  check(`${tag} unknown module route renders`, await page.locator('.view-host').count() === 1)

  check(`${tag} no console errors`, !errors.length, errors.slice(0, 3).join(' | '))
  if (missing.length) console.log(`INFO ${tag} optional modules missing (404, expected while others build): ${[...new Set(missing.map(u => u.replace(BASE, '')))].join(', ')}`)
  await ctx.close()
}

async function tooSmall (page, sel) {
  return page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null).map(e => {
    const r = e.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5 ? (e.getAttribute('aria-label') || e.textContent.trim().slice(0, 14) || e.tagName) + ` ${Math.round(r.width)}x${Math.round(r.height)}` : null
  }).filter(Boolean), sel)
}
async function boardVisible (page, tag, what) {
  const r = await page.evaluate(() => { const b = document.querySelector('.lesson .board').getBoundingClientRect(); return { w: b.width, h: b.height, t: b.top, b: b.bottom, l: b.left, r: b.right, vw: innerWidth, vh: innerHeight } })
  check(`${tag} board square (${what})`, Math.abs(r.w - r.h) < 2 && r.w > 200, `${Math.round(r.w)}x${Math.round(r.h)}`)
  check(`${tag} board fully visible (${what})`, r.t >= 0 && r.l >= 0 && r.r <= r.vw + 0.5 && r.b <= r.vh + 0.5, JSON.stringify(r))
}
function sqLabel (page, sq) { return page.locator(`[data-sq=${sq}]`).getAttribute('aria-label') }
function sqTo (san) { return san.replace(/[+#]/, '').slice(-2) }
async function corner (page) {
  return page.evaluate(() => {
    const b = document.querySelector('.lesson .board').getBoundingClientRect()
    const el = document.elementsFromPoint(b.left + 4, b.bottom - 4).find(e => e.classList.contains('sq'))
    return { sq: el?.dataset.sq, file: el?.querySelector('.co-f').textContent, rank: el?.querySelector('.co-r').textContent }
  })
}
async function drag (page, from, to) {
  const a = await page.locator(`[data-sq=${from}]`).boundingBox(); const b = await page.locator(`[data-sq=${to}]`).boundingBox()
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 - 10, { steps: 3 })
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 })
  await page.mouse.up()
}

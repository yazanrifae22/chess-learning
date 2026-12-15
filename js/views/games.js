// مبارياتي — PGN import + opening report computed from shipped data (#/games). Namespace: an-
// Everything stays on the device: files are read with FileReader, games live in store kind "game".
import { Chess } from '../../vendor/chess.js'
import { cyrb53, posId } from '../core/ids.js'
import { manifest, course as loadCourse, stats as loadStats, statsFor, studentMoves, LOSS_AR } from '../core/data.js'
import { h, icon, chip, bdi, num, pct, toast, modal, rich, clear } from '../core/ui.js'
import { store } from '../core/store.js'
import * as O from '../core/overlays.js'
import { engine } from '../core/engine.js'
import {
  loadCss, parsePgnGame, splitPgn, trapIndex, prefixCandidates, courseName, Replay, analysisHref, whiteEval, COLOR_AR, TRAP_KIND_AR, copy
} from './analysis.js'

export const MAX_GAMES = 200
const MIN_BOOK = 4
const GRADE_ORDER = ['best', 'ok', 'inacc', 'mistake', 'blunder']
export const gradeOfLoss = l => (l <= 10 ? 'best' : l <= 50 ? 'ok' : l <= 100 ? 'inacc' : l <= 250 ? 'mistake' : 'blunder')
const RESULT_AR = { '1-0': 'فاز الأبيض', '0-1': 'فاز الأسود', '1/2-1/2': 'تعادل', '*': 'غير منتهية' }
const nameOf = hd => (hd.White || '؟') + ' ضد ' + (hd.Black || '؟')
const tick = () => new Promise(r => setTimeout(r, 0))

// ---- report ------------------------------------------------------------------------------------------------------
async function makeEnv () {
  const [m, ti] = await Promise.all([manifest(), trapIndex()])
  return { m, ti, band: store.settings.band || 1400, rep: store.settings.repertoire || { w: [], b: [] } }
}

/** Number of consecutive plies from the start that are "in book" for a course: position stored and move not off-book (!m.x). */
export function bookLength (c, ids, moves) {
  let k = 0
  while (k < moves.length) {
    const m = c.pos[ids[k]]?.m?.[moves[k]]
    if (!m || m.x) break
    k++
  }
  return k
}

function isPunish (t, san) {
  if (san === t.punish[0]) return true
  const r0 = t.replies?.[0]; const r = t.replies?.find(x => x.s === san)
  if (!r0 || !r) return false
  if (r.q != null && r0.q != null) return Math.sign(r.q) === Math.sign(r0.q)
  return r.c != null && r0.c != null && Math.abs(r0.c - r.c) <= 50
}

export async function computeReport (rec, env) {
  const { moves, color } = rec
  const ch = new Chess(); const ids = [posId(ch.fen())]
  for (const s of moves) { ch.move(s); ids.push(posId(ch.fen())) }
  const n = moves.length

  // 1. course: repertoire first, then courses whose trap lines share the opening, then (only if nothing found) a few others of the colour
  const ofColor = env.m.courses.filter(c => c.color === color).map(c => c.slug)
  const order = []
  const add = s => { if (ofColor.includes(s) && !order.includes(s)) order.push(s) }
  ;(env.rep[color] || []).forEach(add)
  ;(await prefixCandidates(moves, { color })).forEach(x => add(x.slug))
  let best = { slug: null, len: 0, c: null }
  const tryCourse = async s => {
    const c = await loadCourse(s); if (!c) return
    const len = bookLength(c, ids, moves)
    if (len > best.len) best = { slug: s, len, c }
  }
  for (const s of order.slice(0, 6)) await tryCourse(s)
  if (best.len < MIN_BOOK) for (const s of ofColor.filter(x => !order.includes(x)).slice(0, 4)) await tryCourse(s)
  const matched = best.len >= MIN_BOOK
  const rep = { v: 1, n, bookPlies: matched ? best.len : 0, course: matched ? best.slug : null, courseName: matched ? await courseName(best.slug) : null,
    opening: rec.headers.Opening || (rec.headers.ECO ? 'ECO ' + rec.headers.ECO : null), exit: null, cls: [], traps: [], eng: null, band: env.band }
  const c = matched ? best.c : null

  // 2. who left the book first
  if (c && best.len < n) {
    const k = best.len
    const who = (k % 2 === 0 ? 'w' : 'b') === color ? 'user' : 'opp'
    const p = c.pos[ids[k]]; const mv = p?.m?.[moves[k]]
    const ex = { ply: k, san: moves[k], moveNo: Math.floor(k / 2) + 1, who, stored: !!p, known: !!mv, g: mv?.g ?? null, loss: mv?.l ?? null }
    if (who === 'opp') {
      const st = await loadStats(best.slug)
      const sf = statsFor(st, ids[k], env.band)
      const ent = sf?.moves.find(x => x.san === moves[k])
      ex.freq = ent && ent.n >= 30 ? ent.share : null; ex.n = ent?.n ?? null
      ex.played = moves[k + 1] ?? null
      if (mv?.t && c.pos[mv.t]) {
        const sm = studentMoves(c, mv.t)[0]
        ex.rec = sm?.san ?? c.pos[mv.t].b?.[0]?.s ?? null; ex.recKind = sm ? 'course' : 'engine'
      }
    } else ex.best = studentMoves(c, ids[k])[0]?.san ?? p?.b?.[0]?.s ?? null
    rep.exit = ex
  }

  // 3. the user's own moves while the position is stored
  if (c) {
    for (let i = 0; i < n; i++) {
      if ((i % 2 === 0 ? 'w' : 'b') !== color) continue
      const p = c.pos[ids[i]]; if (!p) continue
      const m = p.m?.[moves[i]]
      rep.cls.push({ ply: i, san: moves[i], g: m?.g ?? null, l: m?.l ?? null, best: p.b?.[0]?.s ?? null, inBook: i < best.len })
    }
  }

  // 4. trap events (index over data/traps.json, any course)
  const seen = new Set()
  for (let i = 0; i < n; i++) {
    const mover = i % 2 === 0 ? 'w' : 'b'
    for (const t of env.ti.trigger.get(ids[i + 1]) || []) {
      if (t.status === 'refuted' || moves[i] !== t.mistake || seen.has('t' + t.id + i)) continue
      seen.add('t' + t.id + i)
      const base = { id: t.id, name: t.name, trapKind: t.kind, mistake: t.mistake, punish: t.punish[0], ply: i }
      if (mover === color) rep.traps.push({ ...base, kind: 'fell', at: i })
      else if (i + 1 >= n) rep.traps.push({ ...base, kind: 'noreply', at: i })
      else rep.traps.push({ ...base, kind: isPunish(t, moves[i + 1]) ? 'punished' : 'missed', at: i + 1, played: moves[i + 1] })
    }
    for (const t of env.ti.before.get(ids[i]) || []) {
      if (t.status !== 'verified' || t.kind === 'mistake' || mover !== color || t.before.fen.split(' ')[1] !== color) continue
      if (moves[i] === t.mistake || ids[i + 1] === t.trigger.id || seen.has('a' + t.id)) continue
      seen.add('a' + t.id)
      rep.traps.push({ id: t.id, name: t.name, trapKind: t.kind, mistake: t.mistake, punish: t.punish[0], ply: i, at: i, kind: 'avoided' })
    }
  }
  // one event per moment: several library entries can describe the same mistake in the same position (a trap seen from
  // White's side and the same line seen as a counter-trap from Black's side) — keep the entry written for the user's colour
  const pick = new Map()
  for (const t of rep.traps) {
    const k = t.kind + ':' + t.at + ':' + (t.kind === 'avoided' ? '' : t.mistake), cur = pick.get(k)
    if (!cur || (env.ti.byId?.get(t.id)?.color === color && env.ti.byId?.get(cur.id)?.color !== color)) pick.set(k, t)
  }
  rep.traps = [...pick.values()].sort((x, y) => x.at - y.at)
  return rep
}

/** Quick browser analysis of the out-of-book plies among the first 12 moves. onProgress(done,total); cancel() -> bool. */
export async function engineReport (rec, onProgress, cancel) {
  const rep = rec.report; const ch = new Chess(); const fens = [ch.fen()]
  for (const s of rec.moves) { ch.move(s); fens.push(ch.fen()) }
  const last = Math.min(24, rec.moves.length)
  const from = Math.min(rep.bookPlies || 0, last)
  const cps = []; const bestSan = []
  const total = last - from + 1
  const toCp = l => (l.mateW != null ? (l.mateW > 0 ? 10000 : -10000) : l.cpW)
  for (let i = from; i <= last; i++) {
    if (cancel()) return null
    let r = null
    try { r = await engine.analyse(fens[i], { depth: 12, multipv: 1 }) } catch { r = null }
    if (!r || r.cancelled || !r.lines?.[0]) { if (cancel()) return null; cps[i] = null; bestSan[i] = null } else { cps[i] = toCp(r.lines[0]); bestSan[i] = r.lines[0].san }
    onProgress?.(i - from + 1, total)
  }
  const out = []
  for (let i = from; i < last; i++) {
    if (cps[i] == null || cps[i + 1] == null) continue
    const sgn = i % 2 === 0 ? 1 : -1
    const loss = Math.max(0, sgn * (cps[i] - cps[i + 1]))
    out.push({ ply: i, san: rec.moves[i], loss, g: gradeOfLoss(loss), cpBefore: cps[i], cpAfter: cps[i + 1], best: bestSan[i] })
  }
  return { depth: 12, upto: last, items: out }
}

// ---- aggregate -----------------------------------------------------------------------------------------------------
export function summarise (games) {
  const openings = new Map(); const book = new Map(); const dev = new Map()
  const traps = { punished: 0, missed: 0, fell: 0, avoided: 0 }
  const res = { w: { win: 0, draw: 0, loss: 0, other: 0 }, b: { win: 0, draw: 0, loss: 0, other: 0 } }
  for (const g of games) {
    const r = g.report; if (!r) continue
    const key = r.courseName || r.opening || 'غير معروف'
    const o = openings.get(key) || { name: key, slug: r.course, n: 0 }; o.n++; openings.set(key, o)
    if (r.course) { const b = book.get(r.course) || { slug: r.course, name: r.courseName, sum: 0, n: 0 }; b.sum += r.bookPlies; b.n++; book.set(r.course, b) }
    if (r.exit?.who === 'opp') {
      const k = r.course + '|' + g.moves.slice(0, r.exit.ply + 1).join(' ')
      const d = dev.get(k) || { san: r.exit.san, count: 0, course: r.courseName, slug: r.course, moves: g.moves.slice(0, r.exit.ply + 1), known: r.exit.known, freq: r.exit.freq, rec: r.exit.rec }
      d.count++; dev.set(k, d)
    }
    for (const t of r.traps) if (traps[t.kind] != null) traps[t.kind]++
    const R = g.headers.Result
    const row = res[g.color]
    if (R === '1/2-1/2') row.draw++
    else if (R === '1-0') row[g.color === 'w' ? 'win' : 'loss']++
    else if (R === '0-1') row[g.color === 'b' ? 'win' : 'loss']++
    else row.other++
  }
  return {
    openings: [...openings.values()].sort((a, b) => b.n - a.n),
    book: [...book.values()].map(b => ({ ...b, avg: b.sum / b.n })).sort((a, b) => b.n - a.n),
    dev: [...dev.values()].sort((a, b) => b.count - a.count).slice(0, 8),
    traps, res
  }
}

// ---- helpers --------------------------------------------------------------------------------------------------------
const norm = s => String(s || '').trim().toLowerCase()
function decideColor (headers, username) {
  const u = norm(username)
  if (u) {
    const w = norm(headers.White) === u; const b = norm(headers.Black) === u
    if (w && !b) return { color: 'w', src: 'name' }
    if (b && !w) return { color: 'b', src: 'name' }
  }
  return { color: 'w', src: 'assumed' }
}
const gameId = (moves, hd) => 'g' + cyrb53(moves.join(' ') + '|' + [hd.White, hd.Black, hd.Date, hd.Event, hd.Round].join('|')).toString(36)

function toPgn (g) {
  const hd = { Event: g.event || '?', Site: g.site || '?', Date: g.date || '????.??.??', Round: '?', White: g.white || '?', Black: g.black || '?', Result: g.result || '*' }
  if (g.whiteElo) hd.WhiteElo = String(g.whiteElo)
  if (g.blackElo) hd.BlackElo = String(g.blackElo)
  if (g.eco) hd.ECO = g.eco
  const head = Object.entries(hd).map(([k, v]) => '[' + k + ' "' + String(v).replace(/"/g, "'") + '"]').join('\n')
  const mt = g.moves.map((s, i) => (i % 2 === 0 ? (i / 2 + 1) + '. ' : '') + s).join(' ')
  return head + '\n\n' + mt + ' ' + hd.Result
}

// ===========================================================================================================
export async function mount (el, params, query) {
  loadCss()
  await store.ready
  const V = new View(el)
  await V.init()
  return () => V.destroy()
}

class View {
  constructor (el) { this.el = el; this.games = []; this.openId = null; this.replay = null; this.alive = true; this.eng = null }

  async init () {
    this.env = await makeEnv()
    this.games = (await store.all('game')).filter(g => g && g.moves && g.report).sort((a, b) => (b.at || 0) - (a.at || 0))
    this.build()
    this.renderAll()
  }

  destroy () { this.alive = false; this.replay?.destroy(); if (this.eng) { this.eng.cancelled = true; try { engine.stop() } catch { /* ignore */ } } }

  build () {
    this.status = h('div', { role: 'status', 'aria-live': 'polite' })
    this.user = h('input#an-user.rtl', { type: 'text', value: store.settings.username || '', placeholder: 'اسمك على Lichess أو Chess.com', 'aria-label': 'اسم المستخدم', autocomplete: 'off', spellcheck: 'false',
      onchange: () => this.saveUser() })
    this.text = h('textarea#an-text', { placeholder: 'الصق PGN هون (مباراة وحدة أو كتير)…', 'aria-label': 'نص PGN', spellcheck: 'false' })
    this.file = h('input#an-file.sr-only', { type: 'file', accept: '.pgn,.txt,text/plain', multiple: true, onchange: () => this.onFiles() })
    this.importCard = h('section.an-card',
      h('h2', icon('clipboard'), 'استورد مبارياتك'),
      h('div.an-privacy', icon('shield'), 'كل شي بيضل على جهازك — ما في أي رفع لأي مكان.'),
      h('div.an-fld', h('label.an-hint', { for: 'an-user' }, 'اسمك باللعب (لنعرف أي لون إنت):'), this.user),
      h('div.an-drop', this.text,
        h('div.an-row',
          h('button.btn.primary#an-import', { type: 'button', onclick: () => this.importText(this.text.value) }, icon('check'), 'استورد'),
          h('label.btn', { for: 'an-file' }, icon('book'), 'اختار ملف PGN'), this.file,
          h('button.btn#an-sample', { type: 'button', onclick: () => this.loadSample() }, icon('star'), 'جرّب مثال'))),
      this.status)
    this.summary = h('div')
    this.listBox = h('div')
    this.root = h('section.an.an-enter', { dataset: { view: 'games' } },
      h('header.an-head', h('div', h('h1', 'مبارياتي'), h('p.sub', 'استورد مبارياتك وشوف وين طلعت من التحضير، وين وقع الخصم بفخ، وين غلطت — من بيانات الأكاديمية المحفوظة.'))),
      this.importCard, this.summary, this.listBox)
    this.el.append(this.root)
  }

  say (nodes, kind = 'info') { clear(this.status); if (nodes) this.status.append(h('div.banner.' + (kind === 'ok' ? 'info' : kind), icon(kind === 'warn' ? 'warn' : kind === 'ok' ? 'check' : 'info'), h('div', nodes))) }

  async saveUser () {
    const u = this.user.value.trim()
    await store.saveSettings({ username: u })
    let changed = 0
    for (const g of this.games) {
      if (g.colorSrc === 'manual' || g.colorSrc === 'sample') continue
      const d = decideColor(g.headers, u)
      if (d.color !== g.color || d.src !== g.colorSrc) { g.color = d.color; g.colorSrc = d.src; await this.rebuildReport(g); changed++ }
    }
    toast(changed ? 'حدّثنا ' + num(changed) + ' مباراة' : 'انحفظ الاسم', 'ok')
    this.renderAll()
  }

  async onFiles () {
    const files = [...this.file.files]
    if (!files.length) return
    const read = f => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result || '')); fr.onerror = () => res(''); fr.readAsText(f) })
    const texts = []
    for (const f of files) texts.push(await read(f))
    this.file.value = ''
    await this.importText(texts.join('\n\n'))
  }

  async loadSample () {
    let arr = []
    try { const r = await fetch(new URL('../../data/games/fried-liver.json', import.meta.url)); arr = r.ok ? await r.json() : [] } catch { arr = [] }
    arr = arr.filter(g => g.moves?.length > 8).slice(0, 3)
    if (!arr.length) { this.say('ما قدرنا نحمّل الأمثلة.', 'warn'); return }
    await this.importText(arr.map(toPgn).join('\n\n'), { sample: true })
  }

  async rebuildReport (g) {
    try { g.report = await computeReport(g, this.env) } catch (e) { console.warn('[naqla] report', e); g.report = g.report || null }
    await store.put('game', g.id, g)
  }

  async importText (text, { sample = false } = {}) {
    if (!String(text || '').trim()) { this.say('الصق PGN أو اختار ملف أول.', 'warn'); return }
    this.env = await makeEnv()
    let chunks = splitPgn(text)
    const total = chunks.length
    const capped = total > MAX_GAMES
    if (capped) chunks = chunks.slice(0, MAX_GAMES)
    const fails = []; let added = 0; let dup = 0
    const user = this.user.value.trim() || store.settings.username || ''
    const have = new Set(this.games.map(g => g.id))
    const t0 = Date.now()
    for (let i = 0; i < chunks.length; i++) {
      if (!this.alive) return
      this.say(h('span', h('span.an-spin'), ' عم نحلّل ' + num(i + 1) + ' من ' + num(chunks.length) + '…'))
      let p
      try {
        p = parsePgnGame(chunks[i])
        if (p.startFen !== new Chess().fen()) throw new Error('المباراة بتبدأ من وضع خاص (FEN) — ما بنحسب لها تقرير افتتاح')
      } catch (e) {
        const hd = (/\[White\s+"([^"]*)"\][\s\S]*?\[Black\s+"([^"]*)"\]/.exec(chunks[i]) || [])
        fails.push({ n: i + 1, name: hd[1] ? hd[1] + ' ضد ' + hd[2] : 'المباراة رقم ' + (i + 1), reason: e.message || 'نص غير صالح' })
        continue
      }
      const hd = p.headers
      const d = sample ? { color: 'w', src: 'sample' } : decideColor(hd, user)
      const rec = { id: gameId(p.sans, hd), headers: hd, moves: p.sans, color: d.color, colorSrc: d.src, sample, at: t0 - i, report: null }
      if (have.has(rec.id)) { dup++; const old = this.games.find(g => g.id === rec.id); if (old && old.colorSrc === 'manual') continue }
      try { rec.report = await computeReport(rec, this.env) } catch (e) { fails.push({ n: i + 1, name: nameOf(hd), reason: 'تعذّر حساب التقرير: ' + (e.message || e) }); continue }
      await store.put('game', rec.id, rec)
      const idx = this.games.findIndex(g => g.id === rec.id)
      if (idx >= 0) this.games[idx] = rec; else { this.games.unshift(rec); have.add(rec.id); added++ }
      if (i % 4 === 3) await tick()
    }
    this.games.sort((a, b) => (b.at || 0) - (a.at || 0))
    const msg = []
    msg.push(h('div', { dataset: { imported: added, failed: fails.length } }, h('b', 'تم: '), 'استوردنا ' + num(added) + ' مباراة' + (dup ? ' (و' + num(dup) + ' كانت موجودة من قبل)' : '') + (fails.length ? '، و' + num(fails.length) + ' ما انقرت.' : '.')))
    if (capped) msg.push(h('div', 'الحدّ الأقصى للاستيراد الواحد ' + num(MAX_GAMES) + ' مباراة — استوردنا أول ' + num(MAX_GAMES) + ' من ' + num(total) + '.'))
    if (fails.length) msg.push(h('div.an-fail', { role: 'alert', id: 'an-fails' }, h('b', 'مباريات ما انقرت:'), h('ul', fails.slice(0, 20).map(f => h('li', '#' + num(f.n) + ' — ', bdi(f.name), ': ', f.reason))), fails.length > 20 ? h('div', '… و' + num(fails.length - 20) + ' كمان') : null))
    this.say(msg, fails.length ? 'warn' : 'ok')
    this.text.value = ''
    this.renderAll()
  }

  // ---- render -----------------------------------------------------------------------------------------------
  renderAll () {
    this.replay?.destroy(); this.replay = null
    clear(this.summary); clear(this.listBox)
    if (!this.games.length) { this.listBox.append(this.emptyState()); return }
    this.summary.append(this.summaryCard())
    this.listBox.append(h('section.an-card',
      h('h2', icon('trophy'), 'مبارياتك (' + num(this.games.length) + ')', h('button.btn.sm', { type: 'button', style: { marginInlineStart: 'auto' }, id: 'an-clear', onclick: () => this.confirm('امسح كل المباريات', 'رح تنمسح ' + num(this.games.length) + ' مباراة من جهازك. ما بيتراجع عنها.', () => this.clearAll()) }, icon('x'), 'امسح الكل')),
      h('div.an-glist', this.games.map(g => this.gameCard(g)))))
    if (this.openId) { const g = this.games.find(x => x.id === this.openId); if (g) this.openReplay(g) }
  }

  emptyState () {
    return h('section.an-card', { dataset: { empty: '1' } },
      h('h2', icon('info'), 'ما في مباريات لسا'),
      h('p', 'استورد مبارياتك من Lichess أو Chess.com وبنحلّل لك افتتاحك من بيانات الأكاديمية.'),
      h('div.an-how',
        h('div', h('b', 'من Lichess'), 'افتح المباراة ← زر «مشاركة وتصدير» ← «تحميل PGN». أو من صفحة ملفك: «تصدير المباريات».'),
        h('div', h('b', 'من Chess.com'), 'افتح المباراة ← زر المشاركة ← تبويب «PGN» ← انسخ أو نزّل الملف.')),
      h('p.small.muted', 'بدك تشوف كيف بيشتغل؟ جرّب مثال: بنحمّل 3 مباريات حقيقية من أبطال لعبوا هجوم الكبد المقلي.'))
  }

  summaryCard () {
    const S = summarise(this.games)
    const resRow = (c, label) => {
      const r = S.res[c]; const t = r.win + r.draw + r.loss + r.other
      return h('tr', h('td', label), h('td', num(t)), h('td', num(r.win)), h('td', num(r.draw)), h('td', num(r.loss)), h('td', num(r.other)))
    }
    return h('section.an-card', { id: 'an-summary' },
      h('h2', icon('chart'), 'ملخّص كل مبارياتك'),
      h('div.an-kp',
        h('div.an-kpi', h('b', num(this.games.length)), h('small', 'مباراة')),
        h('div.an-kpi', h('b', num(S.traps.punished)), h('small', 'فخ عاقبته')),
        h('div.an-kpi', h('b', num(S.traps.missed)), h('small', 'فخ ما عاقبته')),
        h('div.an-kpi', h('b', num(S.traps.fell)), h('small', 'وقعت بفخ')),
        h('div.an-kpi', h('b', num(S.traps.avoided)), h('small', 'تجنّبت فخ'))),
      h('div.an-sum',
        h('div', h('h3', 'عدد المباريات لكل افتتاح'), h('table.an-tbl', h('tbody', S.openings.slice(0, 8).map(o => h('tr', h('td', o.slug ? h('a', { href: '#/openings/' + o.slug }, o.name) : o.name), h('td', num(o.n))))))),
        h('div', h('h3', 'كم نقلة بتضل بالتحضير (معدّل)'), S.book.length ? h('table.an-tbl', h('tbody', S.book.map(b => h('tr', h('td', h('a', { href: '#/openings/' + b.slug }, b.name)), h('td', num(Math.round(b.avg * 10) / 10) + ' نقلة نصف (ply)'), h('td.muted', num(b.n) + ' مباراة'))))) : h('p.small.muted', 'ما تطابقت أي مباراة مع تحضير بعد.')),
        h('div', h('h3', 'النتايج حسب اللون'), h('table.an-tbl', h('thead', h('tr', ['اللون', 'مباريات', 'فوز', 'تعادل', 'خسارة', 'غير منتهية'].map(t => h('th', t)))), h('tbody', resRow('w', 'بالأبيض'), resRow('b', 'بالأسود'))), h('p.an-hint', 'من خانة النتيجة بالـ PGN بس، بدون أي تقدير للتصنيف.')),
        h('div', h('h3', 'أكتر نقلات الخصم يلي طلّعتك من التحضير'),
          S.dev.length ? h('table.an-tbl', h('tbody', S.dev.map(d => h('tr', h('td', bdi(d.san)), h('td', num(d.count) + ' مرة'), h('td.small', d.course), h('td', h('a.chip', { href: analysisHref(d.moves) }, icon('board'), 'حلّلها')))))) : h('p.small.muted', 'ما طلّعك الخصم من التحضير بأي مباراة — أو ما في تطابق.'),
          h('p.an-hint', 'هي الخطوط يلي لازم تضيفها لدراستك.'))))
  }

  gameCard (g) {
    const r = g.report; const hd = g.headers
    const me = g.color; const open = this.openId === g.id
    const evs = this.eventLines(g)
    return h('article.an-gcard' + (open ? '.open' : ''), { dataset: { gid: g.id, course: r.course || '', book: r.bookPlies, color: g.color, plies: r.n, traps: r.traps.map(t => t.kind).join(','), colorSrc: g.colorSrc } },
      h('div.an-gtop',
        h('div', h('div.an-gname', bdi(hd.White || '؟'), ' ضد ', bdi(hd.Black || '؟')),
          h('div.small.muted', [hd.Event, hd.Date && hd.Date !== '????.??.??' ? hd.Date : null, hd.ECO].filter(Boolean).join(' · '))),
        h('div.an-row', chip(RESULT_AR[hd.Result] || 'غير منتهية', 'muted'), r.course ? h('a.chip.purple', { href: '#/openings/' + r.course }, icon('book'), r.courseName) : chip('ما تطابقت مع تحضير', 'muted'),
          r.course ? chip('بالتحضير ' + num(r.bookPlies) + ' نقلة نصف', 'ok', 'check') : null, g.sample ? chip('مثال', 'cls') : null)),
      h('div.an-row',
        h('span.small.muted', 'إنت:'),
        h('div.seg.sm', { role: 'radiogroup', 'aria-label': 'لونك بهالمباراة' }, ['w', 'b'].map(c => h('button', { type: 'button', role: 'radio', 'aria-checked': String(me === c), dataset: { color: c }, onclick: () => this.setColor(g, c) }, COLOR_AR[c]))),
        g.colorSrc === 'assumed' ? chip('لونك مفترض — صحّحه إذا لزم', 'warn', 'info') : null),
      h('div.an-gev', evs.map(e => h('div.ev.' + e.cls, { dataset: { kind: e.kind } }, icon(e.ic), h('div', e.nodes)))),
      h('div.an-row',
        h('button.btn.sm.primary', { type: 'button', onclick: () => { this.openId = open ? null : g.id; this.renderAll(); if (!open) document.querySelector('[data-gid="' + g.id + '"]')?.scrollIntoView({ block: 'nearest' }) } }, icon('play'), open ? 'سكّر العرض' : 'شغّل المباراة'),
        h('a.btn.sm', { href: analysisHref(g.moves) }, icon('board'), 'افتح بالتحليل'),
        h('button.btn.sm', { type: 'button', 'aria-label': 'احذف المباراة', onclick: () => this.confirm('احذف المباراة', 'رح تنمسح هالمباراة من جهازك.', () => this.del(g)) }, icon('x'), 'احذف')),
      open ? h('div.an-replay-slot', { dataset: { slot: g.id } }) : null)
  }

  eventLines (g) {
    const r = g.report; const L = []
    const move = (n, san) => [' النقلة ', h('b', num(n)), ' (', bdi(san), ')']
    if (!r.course) L.push({ kind: 'nocourse', cls: 'info', ic: 'info', nodes: ['ما تطابقت المباراة مع أي تحضير عندنا (بأول ' + num(MIN_BOOK) + ' نقلات نصف)' + (r.opening ? ' — ' + r.opening : '') + '.'] })
    else if (!r.exit) L.push({ kind: 'allbook', cls: 'ok', ic: 'check', nodes: ['كل المباراة ضمن التحضير المحفوظ (' + num(r.n) + ' نقلة نصف).'] })
    else {
      const x = r.exit
      if (x.who === 'user') L.push({ kind: 'exit-user', cls: 'info', ic: 'right', nodes: ['طلعت من التحضير بالنقلة ' + num(x.moveNo) + ' (', bdi(x.san), ')', x.g ? ' — ' + LOSS_AR[x.g] : '', x.best && x.best !== x.san ? [' · المقترح بالمنهج: ', bdi(x.best)] : ''] })
      else {
        const nodes = ['الخصم طلع من التحضير بالنقلة ' + num(x.moveNo) + ' بـ', bdi(x.san)]
        if (x.known) {
          nodes.push(x.freq != null ? ' · لعبها ' + pct(x.freq) + ' من اللاعبين عند مستوى ' + num(r.band) : ' · التكرار غير معروف')
          if (x.g) nodes.push(' · تقييمها: ' + LOSS_AR[x.g])
          if (x.rec) nodes.push(' · ' + (x.recKind === 'course' ? 'المنهج بيقترح: ' : 'أول اختيار للمحرك: '), bdi(x.rec))
        } else nodes.push(' · نقلة ما عندنا بياناتها')
        L.push({ kind: 'exit-opp', cls: 'info', ic: 'right', nodes })
      }
    }
    const gc = { best: 0, ok: 0, inacc: 0, mistake: 0, blunder: 0 }
    r.cls.forEach(c => { if (c.g) gc[c.g]++ })
    const graded = Object.values(gc).reduce((a, b) => a + b, 0)
    if (graded) L.push({ kind: 'grades', cls: gc.mistake + gc.blunder ? 'bad' : 'ok', ic: gc.mistake + gc.blunder ? 'warn' : 'check', nodes: ['نقلاتك المحفوظة: ' + num(gc.best + gc.ok) + ' ممتازة/جيدة' + (gc.inacc ? '، ' + num(gc.inacc) + ' عدم دقة' : '') + (gc.mistake ? '، ' + num(gc.mistake) + ' غلطة' : '') + (gc.blunder ? '، ' + num(gc.blunder) + ' غلطة كبيرة' : '') + '.'] })
    for (const t of r.traps) {
      const link = h('a', { href: '#/traps/' + t.id }, t.name)
      if (t.kind === 'punished') L.push({ kind: 'punished', cls: 'ok', ic: 'trap', nodes: ['الخصم وقع بالفخ وإنت عاقبته ✓ — ', link] })
      else if (t.kind === 'missed') L.push({ kind: 'missed', cls: 'trap', ic: 'trap', nodes: ['الخصم وقع بس ما عاقبته — ', link, ' · لعبت ', bdi(t.played), ' والعقاب: ', bdi(t.punish)] })
      else if (t.kind === 'noreply') L.push({ kind: 'noreply', cls: 'info', ic: 'trap', nodes: ['الخصم وقع بالفخ بآخر نقلة — ', link] })
      else if (t.kind === 'fell') L.push({ kind: 'fell', cls: 'bad', ic: 'warn', nodes: [t.trapKind === 'counter' ? 'إنت وقعت بفخ مضاد — ' : 'إنت وقعت بفخ — ', link, ' · الأحسن: تتجنّب ', bdi(t.mistake)] })
      else if (t.kind === 'avoided') L.push({ kind: 'avoided', cls: 'ok', ic: 'shield', nodes: ['تجنّبت الفخ ✓ — ', link] })
    }
    if (r.eng) {
      const bad = r.eng.items.filter(i => (i.ply % 2 === 0 ? 'w' : 'b') === g.color && (i.g === 'mistake' || i.g === 'blunder'))
      L.push({ kind: 'engine', cls: bad.length ? 'bad' : 'info', ic: 'gauge', nodes: ['تحليل المتصفح السريع (عمق ' + num(r.eng.depth) + ' — مو نهائي): ' + (bad.length ? num(bad.length) + ' نقلة منك خسّرتك أكتر من 1.0 بيدق تقريباً.' : 'ما لقينا غلطات كبيرة منك بالنقلات يلي حلّلناها.')] })
    }
    return L
  }

  async setColor (g, c) {
    if (g.color === c && g.colorSrc === 'manual') return
    g.color = c; g.colorSrc = 'manual'
    await this.rebuildReport(g)
    this.renderAll()
  }

  async del (g) {
    await store.del('game', g.id)
    this.games = this.games.filter(x => x.id !== g.id)
    if (this.openId === g.id) this.openId = null
    toast('انحذفت المباراة', 'ok'); this.renderAll()
  }

  async clearAll () {
    await store.clear('game'); this.games = []; this.openId = null
    toast('انمسحت كل المباريات', 'ok'); this.renderAll()
  }

  confirm (title, text, fn) {
    modal(title, (body, close) => body.append(h('p', text),
      h('div.an-row', { style: { marginTop: '12px' } },
        h('button.btn.primary#an-confirm', { type: 'button', onclick: async () => { close(); await fn() } }, icon('check'), 'أكيد'),
        h('button.btn', { type: 'button', onclick: close }, 'إلغاء'))))
  }

  // ---- replay of one game --------------------------------------------------------------------------------------
  marksOf (g) {
    const r = g.report; const m = new Map()
    const put = (ply, k, extra) => { if (!m.has(ply)) m.set(ply, { kind: k, ...extra }) }
    r.traps.forEach(t => { if (t.kind !== 'avoided') put(t.at, 'trap', { cls: 'mk-trap', badge: '!', title: 'لحظة فخ: ' + t.name }) })
    r.cls.forEach(c => { if (c.g === 'mistake' || c.g === 'blunder') put(c.ply, 'bad', { cls: 'mk-bad', badge: '✗', title: 'غلطة منك (' + LOSS_AR[c.g] + ')' }) })
    ;(r.eng?.items || []).forEach(c => { if ((c.ply % 2 === 0 ? 'w' : 'b') === g.color && (c.g === 'mistake' || c.g === 'blunder')) put(c.ply, 'bad', { cls: 'mk-bad', badge: '✗', title: 'غلطة منك حسب تحليل المتصفح' }) })
    r.cls.forEach(c => { if (c.g === 'best') put(c.ply, 'best', { cls: 'mk-best', badge: '✓', title: 'أفضل نقلة' }) })
    if (r.exit) put(r.exit.ply, 'exit', { cls: 'mk-exit', badge: '⚑', title: 'هون طلعت المباراة من التحضير' })
    return m
  }

  async openReplay (g) {
    const slot = this.listBox.querySelector('[data-slot="' + g.id + '"]'); if (!slot) return
    const marks = this.marksOf(g)
    const r = g.report
    const c = r.course ? await loadCourse(r.course) : null
    const info = h('div')
    const rp = new Replay(slot, {
      sans: g.moves, orientation: g.color, globalKeys: true,
      plyMark: i => marks.get(i) || null,
      onPly: (p, ctx) => {
        const i = p - 1
        const mk = marks.get(i)
        const layer = []
        if (ctx.step) {
          const k = mk ? { trap: 'trap', bad: 'threat', best: 'move', exit: 'key' }[mk.kind] : null
          if (k) layer.push({ t: 'arrow', from: ctx.step.from, to: ctx.step.to, k })
          const cl = r.cls.find(x => x.ply === i)
          if (cl && (cl.g === 'mistake' || cl.g === 'blunder' || cl.g === 'inacc') && cl.best && cl.best !== cl.san) { try { layer.push(...O.moveMarks(ctx.step.before, cl.best)) } catch { /* ignore */ } }
        }
        ctx.board.mark('rp', layer)
        const lines = []
        if (ctx.step) {
          const mover = i % 2 === 0 ? 'w' : 'b'
          lines.push(h('div', h('b', (mover === g.color ? 'نقلتك' : 'نقلة الخصم') + ': '), bdi(ctx.step.san)))
          const cl = r.cls.find(x => x.ply === i)
          if (cl) lines.push(h('div.small', cl.g ? 'حسب البيانات: ' + LOSS_AR[cl.g] + (cl.l ? ' (خسارة ' + (cl.l / 100).toFixed(1) + ' بيدق)' : '') : 'ما عندنا تقييم لهالنقلة', cl.best && cl.best !== cl.san ? [' · أول اختيار للمحرك: ', bdi(cl.best)] : null))
          r.traps.filter(t => t.at === i).forEach(t => lines.push(h('div.small', { style: { color: '#ffc082' } }, icon('trap'), ' لحظة فخ: ', h('a', { href: '#/traps/' + t.id }, t.name))))
          if (r.exit && r.exit.ply === i) lines.push(h('div.small', { style: { color: '#ffe08a' } }, '⚑ هون طلعت المباراة من التحضير.'))
          const e = r.eng?.items.find(x => x.ply === i)
          if (e) lines.push(h('div.small', 'تحليل المتصفح السريع (عمق ' + num(r.eng.depth) + '): خسارة ' + (e.loss / 100).toFixed(1) + ' بيدق · أفضل: ', bdi(e.best || '—')))
        } else lines.push(h('div.small.muted', 'الوضع الأول. تنقّل بالأسهم أو بالأزرار.'))
        const pos = c?.pos?.[(function () { try { return posId(ctx.fen) } catch { return '' } })()]
        if (pos?.e) { const ev = whiteEval(pos.e); lines.push(h('div.small.muted', 'تقييم الوضع من قاعدة البيانات: ' + ev.text + ' — ' + ev.who + ' (عمق ' + (ev.depth ?? 'غير معروف') + ')')) }
        clear(info); info.append(...lines)
      }
    })
    this.replay = rp
    rp.info.append(info)
    this.engineBox(g, rp)
  }

  engineBox (g, rp) {
    const box = h('div.an-pos')
    const render = (state = 'idle', prog = null) => {
      clear(box)
      if (state === 'idle') box.append(h('button.btn.sm#an-eng-go', { type: 'button', onclick: () => run() }, icon('bolt'), 'حلّل أول 12 نقلة بالمحرك'), h('span.an-hint', ' تحليل سريع بالمتصفح (عمق 12) — مو نهائي. بيحمّل المحرك (حوالي 7 ميغا).'))
      else if (state === 'loading') box.append(h('span.an-spin'), ' عم نحمّل المحرك…')
      else if (state === 'run') box.append(h('div', 'عم نحلّل ' + num(prog[0]) + ' من ' + num(prog[1]) + '…'), h('div.an-prog', h('i', { style: { width: (prog[0] / prog[1] * 100) + '%' } })), h('button.btn.sm#an-eng-cancel', { type: 'button', onclick: () => { if (this.eng) this.eng.cancelled = true; try { engine.stop() } catch { /* ignore */ } } }, icon('x'), 'إلغاء'))
      else if (state === 'failed') box.append(h('span.small', 'المحرك ما اشتغل عندك — التقرير من البيانات المحفوظة بيضل شغّال.'))
      else if (state === 'done') box.append(h('span.small.muted', 'انضاف تحليل المتصفح السريع (عمق 12 — مو نهائي) للنقلات برا التحضير.'))
    }
    const run = async () => {
      this.eng = { cancelled: false }; const me = this.eng
      render('loading')
      const ok = await engine.load()
      if (!this.alive || this.eng !== me) return
      if (!ok) { render('failed'); return }
      render('run', [0, 1])
      const res = await engineReport(g, (d, t) => { if (this.eng === me) render('run', [d, t]) }, () => me.cancelled || !this.alive)
      if (!this.alive || this.eng !== me) return
      this.eng = null
      if (!res) { render('idle'); toast('انلغى التحليل', 'info'); return }
      g.report.eng = res
      await store.put('game', g.id, g)
      toast('انضاف التحليل السريع', 'ok')
      this.renderAll()
    }
    render(g.report.eng ? 'done' : 'idle')
    rp.info.append(box)
  }
}

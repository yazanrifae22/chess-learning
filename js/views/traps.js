// موسوعة الفخاخ — encyclopedia (#/traps) and trap lesson (#/traps/:id). Namespace: tr-
// Optional modules (feature-detected): coach, overlays, mastery, store. Every number comes from data/traps.json.
import { Chess } from '../../vendor/chess.js'
import { Board } from '../core/board.js'
import { course as loadCourse, evalFor } from '../core/data.js'
import { h, icon, chip, bdi, num, pct, pawns, toast, sheet, optional, rich } from '../core/ui.js'
import {
  loadCss, context, levels, levelsAr, trapCard, miniBoard, moveSquares, tierBadge, meter, sortTraps, freqAt, hasMeasured, sideOf,
  KIND_AR, KIND_ICON, STATUS_AR, STATUS_K, STATUS_ICON, TIERS, NO_TIER, SIZE_AR, STAR_LABELS, COLOR_AR, mechLabel, courseName
} from './sections/_trapcard.js'

const opt = p => optional(new URL(p, import.meta.url).href)
const START = new Chess().fen()
const FILTER_KEYS = ['c', 'side', 'kind', 'tier', 'mech', 'status', 'freq', 'q', 'sort']
const SORTS = [['score', 'مؤشّر الفرصة'], ['freq', 'التكرار عند مستواك'], ['reward', 'حجم الربح'], ['order', 'حسب ترتيب الافتتاحيات']]

export async function mount (el, params, query) {
  loadCss()
  const V = new View(el)
  await V.show(params, query)
  const un = () => V.destroy()
  un.update = (p, q) => { V.show(p, q); return true }
  return un
}

/** The single predicate behind every filter (the test recomputes the same rules in Node). */
export function matches (t, f) {
  if (f.c && t.course !== f.c) return false
  if (f.side && t.color !== f.side) return false
  if (f.kind && t.kind !== f.kind) return false
  if (f.tier && (f.tier === 'none' ? t.tier != null : t.tier !== f.tier)) return false
  if (f.mech && !(t.mech || []).includes(f.mech)) return false
  if (f.status && t.status !== f.status) return false
  if (f.freq && !hasMeasured(t)) return false
  const q = (f.q || '').trim().toLowerCase()
  if (q) {
    const hay = [t.name, t.nameEn || '', t.mistake, t.defense || '', ...t.punish].join(' ').toLowerCase()
    if (!hay.includes(q)) return false
  }
  return true
}

class View {
  constructor (el) { this.el = el; this.cur = null; this.token = 0; this.listY = 0; this.mode = null }

  async show (params, query) {
    const my = ++this.token
    const ctx = await context()
    if (my !== this.token) return
    const fromDetail = this.mode === 'detail'
    if (this.mode === 'list') this.listY = scrollY
    this.cur?.destroy?.()
    this.cur = null
    this.el.replaceChildren()
    const wasShown = this.firstShown; this.firstShown = true
    if (params.id) {
      this.mode = 'detail'
      const d = new Detail(this.el, ctx, params.id)
      this.cur = d
      if (wasShown) window.scrollTo({ top: 0, behavior: 'instant' })
      await d.open(() => my === this.token)
    } else {
      this.mode = 'list'
      const l = new Listing(this.el, ctx, query)
      this.cur = l
      await l.open()
      if (fromDetail && this.listY) requestAnimationFrame(() => window.scrollTo({ top: this.listY, behavior: 'instant' }))
    }
  }

  destroy () { this.token++; this.cur?.destroy?.(); this.cur = null }
}

// =================================================================================================
// List
// =================================================================================================
class Listing {
  constructor (el, ctx, query) {
    this.el = el; this.ctx = ctx
    this.f = { c: '', side: '', kind: '', tier: '', mech: '', status: '', freq: '', q: '', sort: 'score' }
    for (const k of FILTER_KEYS) if (query?.[k] != null && query[k] !== '') this.f[k] = String(query[k])
    if (!SORTS.some(s => s[0] === this.f.sort)) this.f.sort = 'score'
  }

  async open () {
    const { T, M, band } = this.ctx
    const all = T.traps
    this.lv = await levels(all.map(t => t.id)); this.lvAr = await levelsAr()
    const count = fn => all.filter(fn).length
    const kpis = [
      ['إجمالي المدخلات', all.length, 'list'],
      ['موثّقة بالمحرك', count(t => t.status === 'verified'), 'check'],
      ['فخاخ', count(t => t.kind === 'trap'), 'trap'],
      ['غلطات خصم', count(t => t.kind === 'mistake'), 'bolt'],
      ['فخاخ مضادة', count(t => t.kind === 'counter'), 'shield'],
      ['تكرارها مقاس', count(hasMeasured), 'chart']
    ]
    const courses = (M?.courses || []).filter(c => all.some(t => t.course === c.slug))
    const sel = (key, label, opts) => h('label.tr-fld', h('span', label),
      h('select.select', { dataset: { f: key }, 'aria-label': label, onchange: e => { this.f[key] = e.target.value; this.draw() } },
        opts.map(([v, t]) => h('option', { value: v, selected: String(this.f[key]) === String(v) }, t))))
    const seg = (key, label, opts, wide = false) => h('div.tr-fld.segf' + (wide ? '.wide' : ''), h('span', label),
      h('div.seg', { role: 'radiogroup', 'aria-label': label, dataset: { f: key } },
        opts.map(([v, t]) => h('button', { type: 'button', role: 'radio', dataset: { v }, 'aria-checked': String(this.f[key] === v), onclick: () => { this.f[key] = v; this.syncSeg(); this.draw() } }, t))))
    const mechs = [...new Set(all.flatMap(t => t.mech || []))].sort((a, b) => mechLabel(this.ctx, a).localeCompare(mechLabel(this.ctx, b), 'ar'))
    this.search = h('input.input', { type: 'search', value: this.f.q, placeholder: 'اسم الفخ أو نقلة (مثلاً Nxd5)…', 'aria-label': 'بحث بالاسم أو النقلة', oninput: e => { this.f.q = e.target.value; this.draw() } })
    this.freqBtn = h('button.tr-toggle', { type: 'button', 'aria-pressed': String(!!this.f.freq), onclick: () => { this.f.freq = this.f.freq ? '' : '1'; this.freqBtn.setAttribute('aria-pressed', String(!!this.f.freq)); this.draw() } }, icon('chart'), 'عندها تكرار مقاس')
    const filters = h('div.tr-filters',
      h('div.tr-fld.wide', h('span', 'بحث'), h('div.search', icon('search'), this.search)),
      sel('c', 'الافتتاح', [['', 'كل الافتتاحيات'], ...courses.map(c => [c.slug, c.name + ' (' + all.filter(t => t.course === c.slug).length + ')'])]),
      seg('side', 'لون الطالب', [['', 'الكل'], ['w', 'أبيض'], ['b', 'أسود']]),
      seg('kind', 'النوع', [['', 'الكل'], ['trap', 'فخ'], ['mistake', 'غلطة خصم'], ['counter', 'فخ مضاد']], true),
      h('div.tr-fld', h('span', 'التصنيف'),
        h('div.tr-row',
          h('select.select', { dataset: { f: 'tier' }, 'aria-label': 'التصنيف', onchange: e => { this.f.tier = e.target.value; this.draw() } },
            [['', 'كل التصنيفات'], ...['S', 'A', 'B', 'C', 'R'].map(k => [k, k + ' — ' + TIERS[k].word]), ['none', 'بدون تصنيف']].map(([v, t]) => h('option', { value: v, selected: this.f.tier === v }, t))),
          h('button.iconbtn', { type: 'button', 'aria-label': 'شو يعني التصنيف؟', title: 'شو يعني التصنيف؟', onclick: () => this.legend() }, icon('help')))),
      sel('mech', 'الفكرة التكتيكية', [['', 'كل الأفكار'], ...mechs.map(m => [m, mechLabel(this.ctx, m) + ' (' + all.filter(t => (t.mech || []).includes(m)).length + ')'])]),
      sel('status', 'الحالة', [['', 'كل الحالات'], ...Object.entries(STATUS_AR).filter(([k]) => all.some(t => t.status === k))]),
      sel('sort', 'الترتيب', SORTS.map(([v, t]) => [v, v === 'freq' ? t + ' (' + band + ')' : t])),
      h('div.tr-fld', h('span', 'خيارات'), h('div.tr-row', this.freqBtn, h('button.btn.sm', { type: 'button', onclick: () => this.reset() }, icon('restart'), 'صفّر'))))
    this.filterBox = h('details.tr-fbox', { open: matchMedia('(min-width: 960px)').matches }, h('summary', icon('search'), 'الفلاتر', h('b.tr-active', '')), filters)
    this.countEl = h('div.tr-count', { 'aria-live': 'polite' })
    this.grid = h('div.tr-grid')
    this.el.append(h('section.tr-list',
      h('header.page-head',
        h('div', h('h1', 'موسوعة الفخاخ'), h('p.sub', 'الفخاخ وغلطات الخصم والفخاخ المضادة، كلها مفحوصة بالمحرك. الترتيب بـ«مؤشّر الفرصة» وهو ترتيب مو احتمال ربح.'))),
      h('div.tr-kpis', kpis.map(([l, n, ic]) => h('div.tr-kpi', icon(ic), h('b', num(n)), h('small', l)))),
      this.filterBox, this.countEl, this.grid))
    this.draw()
  }

  syncSeg () { this.el.querySelectorAll('.seg[data-f]').forEach(s => s.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(this.f[s.dataset.f] === b.dataset.v)))) }

  reset () {
    this.f = { c: '', side: '', kind: '', tier: '', mech: '', status: '', freq: '', q: '', sort: 'score' }
    this.search.value = ''
    this.el.querySelectorAll('select[data-f]').forEach(s => { s.value = this.f[s.dataset.f] })
    this.freqBtn.setAttribute('aria-pressed', 'false')
    this.syncSeg(); this.draw()
  }

  legend () {
    sheet('شو يعني التصنيف (S / A / B / C / R)؟', body => {
      body.append(h('div.tr-legend',
        ...['S', 'A', 'B', 'C', 'R'].map(k => h('div.tr-lg', h('span', { class: 'tr-tier t-' + k }, h('b', k), h('span', TIERS[k].word)), h('p', TIERS[k].rule))),
        h('div.tr-lg', h('span.tr-tier.t-none', h('b', '—'), h('span', NO_TIER.word)), h('p', NO_TIER.rule)),
        h('p.muted.small', 'التصنيف بيطلع من قياسات المحرك وتكرار الغلطة بمباريات حقيقية. «مؤشّر الفرصة» رقم لترتيب القائمة بس، مو احتمال تربح فيه.')))
    })
  }

  draw () {
    const { T } = this.ctx
    const list = sortTraps(T.traps.filter(t => matches(t, this.f)), this.ctx, this.f.sort)
    this.grid.replaceChildren(...list.map(t => trapCard(t, this.ctx, { lv: this.lv.get(t.id) || 0, lvAr: this.lvAr })))
    if (!list.length) this.grid.append(h('div.tr-empty', icon('search'), h('p', 'ما في فخاخ بتطابق هالفلاتر.'), h('button.btn.sm', { type: 'button', onclick: () => this.reset() }, icon('restart'), 'صفّر الفلاتر')))
    this.countEl.textContent = 'عم نعرض ' + num(list.length) + ' من ' + num(T.traps.length)
    this.countEl.dataset.n = String(list.length)
    const active = FILTER_KEYS.filter(k => k !== 'sort' && this.f[k]).length
    this.filterBox.querySelector('.tr-active').textContent = active ? ' (' + active + ')' : ''
    // keep the URL shareable without triggering the router
    const qs = new URLSearchParams()
    for (const k of FILTER_KEYS) if (this.f[k] && !(k === 'sort' && this.f[k] === 'score')) qs.set(k, this.f[k])
    const url = '#/traps' + (qs.toString() ? '?' + qs : '')
    if (location.hash !== url) history.replaceState(null, '', url)
  }

  destroy () {}
}

// =================================================================================================
// Trap lesson
// =================================================================================================
const trapperWord = (t, trapper) => (trapper === t.color ? 'أنت' : 'الخصم')

class Detail {
  constructor (el, ctx, id) {
    this.el = el; this.ctx = ctx; this.id = id
    this.t = ctx.T.traps.find(x => x.id === id) || null
    this.timers = new Set(); this.idx = 0; this.playing = false; this.threatOn = true
    this.onKey = e => this.key(e)
  }

  async open (alive) {
    const t = this.t
    if (!t) {
      this.el.append(h('section.empty', icon('trap'), h('h1', 'ما لقينا هالفخ'), h('p', 'الرابط ممكن يكون قديم أو الفخ انشال من هالنسخة.'), h('a.btn.primary', { href: '#/traps' }, icon('book'), 'رجوع لموسوعة الفخاخ')))
      return
    }
    const [coach, overlays, M, st] = await Promise.all([opt('../core/coach.js'), opt('../core/overlays.js'), opt('../core/mastery.js'), opt('../core/store.js')])
    if (!alive()) return
    Object.assign(this, { coach, overlays, M, store: st?.store })
    // the whole sequence, validated by chess.js
    try {
      const g = new Chess()
      this.fens = [g.fen()]; this.moves = []
      this.sans = [...t.setup, t.mistake, ...t.punish]
      for (const s of this.sans) { const m = g.move(s); if (!m) throw new Error('illegal ' + s); this.moves.push(m); this.fens.push(g.fen()) }
    } catch (e) {
      console.error('[naqla] trap sequence', t.id, e)
      this.el.append(h('section.empty', icon('warn'), h('h1', 'ما قدرنا نعرض تسلسل هالفخ'), h('a.btn.primary', { href: '#/traps' }, 'رجوع للموسوعة')))
      return
    }
    this.S = t.setup.length
    this.trapper = sideOf(t)
    this.idx = this.S
    this.build()
    this.go(this.S, { animate: false })
    document.addEventListener('keydown', this.onKey)
    this.focusBoard()
    // watching only: mastery.view('trap:<id>'), then show the level
    try {
      await this.M?.view?.('trap:' + t.id)
      const lv = await this.M?.levelOf?.('trap:' + t.id)
      if (lv > 0 && this.lvSlot) this.lvSlot.replaceWith(chip(this.M.LEVELS_AR?.[lv] || String(lv), 'lvl' + lv, 'medal', { title: 'مستوى الإتقان' }))
    } catch { /* progress is optional */ }
    this.loadLines()
    this.refreshFav()
  }

  destroy () {
    document.removeEventListener('keydown', this.onKey)
    for (const x of this.timers) clearTimeout(x)
    this.timers.clear()
    try { this.board?.destroy() } catch { /* already gone */ }
  }

  later (fn, ms) { const x = setTimeout(() => { this.timers.delete(x); fn() }, ms); this.timers.add(x) }

  focusBoard () {
    if (!matchMedia('(max-width: 959px)').matches) return
    requestAnimationFrame(() => {
      const r = this.boardCol.getBoundingClientRect()
      if (r.bottom > innerHeight - 70) window.scrollTo({ top: Math.max(0, r.top + scrollY - 2), behavior: 'instant' })
    })
  }

  // ---- layout -------------------------------------------------------------------------------------
  build () {
    const { t, ctx } = this
    this.favBtn = h('button.iconbtn.fav', { type: 'button', 'aria-label': 'أضف للمفضّلة', 'aria-pressed': 'false', onclick: () => this.toggleFav() }, icon('star'))
    this.lvSlot = h('span.tr-lvslot')
    const f = freqAt(t, ctx.band)
    const head = h('header.tr-head',
      h('nav.crumbs', { 'aria-label': 'مسار التنقّل' }, h('a', { href: '#/traps' }, 'موسوعة الفخاخ'), icon('left'), h('a', { href: '#/traps?c=' + t.course }, courseName(ctx, t.course)), icon('left'), h('span', t.name)),
      h('div.tr-title',
        h('div.tr-tt', h('h1', t.name), t.nameEn ? h('div.en', { dir: 'ltr' }, t.nameEn) : null, t.named === false ? h('small.muted', 'اسم وصفي: هالفخ ما إله اسم معروف بالمراجع') : null),
        h('div.tr-tools', this.favBtn, h('button.iconbtn', { type: 'button', 'aria-label': 'شارك الرابط', title: 'شارك الرابط', onclick: () => this.share() }, icon('flip')))),
      h('div.tr-chips.scroll',
        chip(courseName(ctx, t.course) + ' · ' + (t.color === 'w' ? 'أبيض' : 'أسود'), 'side-' + t.color),
        chip(KIND_AR[t.kind], 'tr-kind k-' + t.kind, KIND_ICON[t.kind]),
        tierBadge(t),
        chip(STATUS_AR[t.status] || t.status, STATUS_K[t.status] || 'muted', STATUS_ICON[t.status]),
        t.size ? chip(SIZE_AR[t.size], 'purple') : null,
        t.score?.total != null ? chip('مؤشّر الفرصة ' + num(t.score.total), 'tr-opp') : null,
        f ? chip('عند ' + ctx.band + ': ' + num(f.k) + ' من ' + num(f.n), 'cls', 'chart') : chip('التكرار غير معروف', 'muted'),
        this.lvSlot),
      this.actions())
    const banners = this.banners()

    // board column
    this.boardHost = h('div.tr-board')
    this.board = new Board(this.boardHost, { orientation: t.color, interactive: false })
    this.ribbon = h('div.tr-ribbon', { hidden: true, 'aria-hidden': 'true' })
    this.boardWrap = h('div.tr-boardwrap', this.boardHost, this.ribbon)
    this.ctrl = h('div.tr-ctrl')
    this.boardCol = h('div.tr-boardcol', this.boardWrap, this.ctrl)
    this.stepBox = h('div.tr-step', { 'aria-live': 'polite' })
    this.movesBox = h('div.tr-moves', { dir: 'ltr' })
    this.panel = h('div.tr-panel',
      this.stepBox,
      h('div.tr-movewrap', h('h3.mini', 'تسلسل النقلات'), this.movesBox),
      h('div.tr-secs', this.sections()))
    this.el.append(h('section.tr-lesson', head, banners, h('div.tr-main', this.boardCol, this.panel)))
    this.renderCtrl()
    this.renderMoves()
  }

  actions () {
    const { t } = this
    const trainable = t.status === 'verified' || t.status === 'weak'
    this.lineSlot = h('span.tr-lineslot')
    const out = []
    if (trainable) {
      if (t.kind === 'counter') out.push(h('a.btn.primary', { href: '#/train/escape?trap=' + t.id }, icon('shield'), 'جرّب تهرب منه'))
      else out.push(h('a.btn.primary', { href: '#/train/punish?trap=' + t.id }, icon('target'), 'جرّب تعاقبه'))
    }
    out.push(this.lineSlot)
    return h('div.tr-actions', out, !trainable ? h('small.muted', 'هالمدخل مو للتدريب لأنه ' + (t.status === 'refuted' ? 'مدحوض' : 'غير موثّق') + '.') : null)
  }

  async loadLines () {
    const { t } = this
    try {
      const c = await loadCourse(t.course)
      const through = c?.linesThrough?.(t.before.id) || []
      if (!through.length) { this.lineSlot.replaceWith(h('small.muted', 'ما لقينا مسار بالكورس بيمرّ بهالموقف')); return }
      const href = l => '#/lesson/' + t.course + '/' + l.id
      if (through.length === 1) this.lineSlot.replaceWith(h('a.btn', { href: href(through[0].line) }, icon('book'), 'افتح المسار'))
      else {
        this.lineSlot.replaceWith(h('button.btn', { type: 'button', onclick: () => sheet('المسارات يلي بتمرّ بهالموقف', body => body.append(h('ul.tr-lines', through.map(({ line }) => h('li', h('a.btn', { href: href(line) }, icon('book'), line.name)))))) }, icon('book'), 'افتح المسار (' + through.length + ')'))
      }
    } catch { this.lineSlot.replaceWith(h('small.muted', '')) }
  }

  banners () {
    const { t } = this
    const out = []
    const sn = this.statusNote(); const why = sn ? sn.lastElementChild : null // Arabic, computed from the record's numbers
    if (t.status === 'refuted') {
      out.push(h('div.tr-banner.bad', { role: 'note' }, icon('x'), h('div', h('b', 'مدحوض — محفوظ للتوعية بس'),
        h('p', 'المحرك ما أكّد إنو هاي غلطة، يعني اللي بيلعبها الخصم ممكن تكون نقلة منيحة. ما بنعتمد عليه للتدريب ولا تنصب فيه حدا.'), why)))
    } else if (t.status === 'weak') {
      out.push(h('div.tr-banner.warn', { role: 'note' }, icon('warn'), h('div', h('b', 'غلطة صغيرة'),
        h('p', 'خطأ حقيقي بس صغير، أو الأفضلية يلي بتطلع منه أقل من +1.0. مو فخ رابح.'), why)))
    } else if (t.status === 'unverified') {
      out.push(h('div.tr-banner.muted', { role: 'note' }, icon('info'), h('div', h('b', 'غير موثّق بعد'), h('p', 'ما في قياس كافي من المحرك لهالمدخل، فما بيدخل بالتدريب.'))))
    }
    if (t.kind === 'counter') out.push(h('div.tr-banner.info', { role: 'note' }, icon('shield'), h('div', h('b', 'فخ مضاد — لازم تتجنّبه'), h('p', 'هون الخصم هو يلي بينصب الفخ. الغلطة المعروضة هي النقلة يلي ممكن تلعبها إنت، والهدف تعرف تتفاداها.'))))
    if (t.coop?.length) {
      out.push(h('div.tr-banner.info.coop', { role: 'note' }, icon('info'), h('div', h('b', 'مشروط بأخطاء تانية'),
        h('p', 'الخط ما بيكتمل لحاله: الخصم لازم يغلط مرة تانية داخل العقاب.'),
        h('ul', t.coop.map(c => h('li', 'بالنقلة ' + num(c.i + 1) + ' من العقاب (', bdi(c.san), ') — الدفاع الأحسن إلو: ', bdi(c.better), ' (الغلطة بتكلّف ' + pawns(c.loss) + ' بيدق)'))))))
    }
    return h('div.tr-banners', out)
  }

  // ---- sections -----------------------------------------------------------------------------------
  sections () {
    const phone = matchMedia('(max-width: 959px)').matches
    const mk = (key, title, ic, body, { open = false, cls = '' } = {}) => body && h('details.tr-sec' + (cls ? '.' + cls : ''), { dataset: { sec: key }, open: open && !phone || (open === 'always') },
      h('summary', icon(ic), h('span', title), icon('down', 'tr-chev')), h('div.tr-sbody', body))
    const { t } = this
    return [
      mk('story', 'شو الفخ؟', 'trap', this.secStory(), { open: 'always' }),
      t.avoided?.decoy ? mk('decoy', 'الفخ ما بيمشي هون', 'warn', this.secDecoy(), { open: true, cls: 'decoy' }) : null,
      mk('why', 'ليش الخصم بيوقع فيه؟', 'help', this.secWhy(), { open: true }),
      mk('seq', 'الغلطة والعقاب', 'swords', this.secSeq(), { open: true }),
      mk('defense', 'أحسن دفاع', 'shield', this.secDefense()),
      mk('avoided', 'شو بصير إذا ما وقع؟', 'branch', this.secAvoided()),
      mk('numbers', 'الأرقام', 'gauge', this.secNumbers()),
      mk('freq', 'التكرار حسب المستوى', 'chart', this.secFreq()),
      mk('score', 'التصنيف والمؤشّر', 'medal', this.secScore()),
      mk('pattern', 'كيف تحفظها', 'bulb', this.secPattern()),
      mk('sources', 'المصادر', 'book', this.secSources())
    ].filter(Boolean)
  }

  noText (what) { return h('p.muted', 'ما في ' + what + ' مكتوب لهالمدخل بعد.') }

  secStory () {
    const { t, ctx } = this
    const mechs = (t.mech || []).map(m => mechLabel(ctx, m))
    const reward = { attack: 'هجوم قوي', mate: 'كش مات', queen: 'ربح الوزير', rook: 'ربح رخ', piece: 'ربح قطعة', exchange: 'ربح الجودة (رخ مقابل قطعة)', pawn: 'ربح بيدق' }[t.reward]
    return h('div',
      t.story ? h('p', rich(t.story)) : null,
      // data-derived summary, always shown (it is the facts of the entry, not a curated story)
      h('p.tr-auto', t.kind === 'counter' ? 'لو لعبت ' : 'لو الخصم لعب ', bdi(t.mistake), ' من هالموقف، ', t.kind === 'counter' ? 'الخصم بيرد ب' : 'بتقدر ترد ب', bdi(t.punish[0] || '—'),
        reward ? ' والنتيجة: ' + reward : '', '.'),
      mechs.length ? h('div.tr-mechs', mechs.map(m => h('span.tr-mech', m))) : null,
      !t.story ? h('p.muted.small', 'ما في شرح مكتوب بخط اليد لهالفخ بعد، الملخّص فوق طالع من بيانات المحرك.') : null)
  }

  secWhy () {
    const { t } = this
    const f = freqAt(t, this.ctx.band)
    return h('div',
      t.why ? h('p', rich(t.why)) : this.noText('تفسير'),
      f ? h('p', 'بمباريات مستوى ' + this.ctx.band + ': وصلوا للموقف ' + num(f.n) + ' مرة ولعبوا ', bdi(t.mistake), ' ' + num(f.k) + ' مرة (' + pct(f.share, f.share < 0.1 ? 1 : 0) + ').') : h('p.muted', 'التكرار غير معروف عند مستواك: العيّنة أقل من 30 مباراة أو ما انقاست.'))
  }

  secSeq () {
    const { t } = this
    const orient = this.t.color
    const row = (fen, san, k, label) => h('li', { class: 'tr-seqrow ' + k },
      h('span.tr-seqtag', label), h('span.tr-san.' + (k === 'mistake' ? 'bad' : 'good'), bdi(san)),
      h('span.tr-seqtxt', this.describe(fen, san, orient)))
    const items = [row(this.fens[this.S], t.mistake, 'mistake', 'الغلطة')]
    t.punish.forEach((s, j) => items.push(row(this.fens[this.S + 1 + j], s, 'punish', 'عقاب ' + num(j + 1))))
    return h('div',
      h('ol.tr-seq', items),
      t.punishBest ? h('p.tr-note', 'أحسن لعب (حسب المحرك) بعد أول نقلة عقاب: ', ...t.punishBest.flatMap((s, i) => [i ? ' ' : '', bdi(s)])) : null)
  }

  secDefense () {
    const { t } = this
    const tp = this.trapper
    const evalTxt = d => { const r = evalFor(tp, { c: d.c, q: d.q }); return r.cp == null && r.mate == null ? 'غير معروف' : r.text }
    return h('div',
      t.defense
        ? h('p', h('b', 'الدفاع الأحسن: '), bdi(t.defense), t.defense === t.mistake ? h('span.tr-note', ' — هاي نفسها «الغلطة»: حسب المحرك هي أحسن نقلة، يعني الفخ مدحوض.') : null)
        : this.noText('دفاع محسوب'),
      t.claimedDefense && t.claimedDefense !== t.defense ? h('p.muted', 'المراجع بتذكر الدفاع ', bdi(t.claimedDefense), '؛ المحرك فضّل ', bdi(t.defense || '—'), '.') : null,
      t.defenses?.length ? h('table.tr-table.tr-def', h('caption.sr-only', 'بدائل الخصم'),
        h('thead', h('tr', h('th', 'الدفاع'), h('th', 'تقييم الموقف (من وجهة نظر ' + trapperWord(t, tp) + ')'))),
        h('tbody', t.defenses.map(d => h('tr', h('td', bdi(d.s)), h('td', h('b', evalTxt(d)), ' ', h('small.muted', whoText(evalFor(tp, { c: d.c, q: d.q })))))))) : null)
  }

  secAvoided () {
    const { t } = this
    const a = t.avoided
    const tp = this.trapper
    const v = t.vBefore
    const sound = v == null ? 'غير معروف' : v >= -30 ? 'التحضير سليم: حتى لو الخصم لعب أحسن دفاع بتضل أحسن أو متساوي' : v > -70 ? 'التحضير معقول: خسارة بسيطة لو الخصم دافع صح' : v > -150 ? 'التحضير فيه مخاطرة: لو الخصم دافع صح بتتأخّر' : 'التحضير بيخسر مع الدفاع الصح'
    return h('div',
      a?.san ? h('p', 'لو الخصم لعب ', bdi(a.san), ' بدل الغلطة، الفخ بيروح وبنكمّل لعب عادي.') : this.noText('خط بديل'),
      t.recover ? h('p', rich(t.recover)) : h('p.muted', 'ما في شرح مكتوب لكيف تكمّل بعد ما الخصم يتفادى الفخ.'),
      a?.best?.length ? h('div', h('p', h('b', 'أحسن نقلاتك بهالموقف (حسب المحرك):')), h('ul.tr-best', a.best.map(b => { const r = evalFor(tp, { c: b.c, q: b.q }); return h('li', bdi(b.s), ' ', h('b', r.cp == null && r.mate == null ? 'غير معروف' : r.text), ' ', h('small.muted', whoText(r))) }))) : null,
      h('p.tr-sound', h('b', 'سلامة التحضير: '), v == null ? 'غير معروف' : (v >= 10000 ? 'كش مات' : fmtCp(v)) + ' — ' + sound))
  }

  secDecoy () {
    const { t } = this
    const d = t.avoided.decoy
    const sq = moveSquares(t.avoided.fen, d.san)
    return h('div.tr-decoy',
      h('p', 'هالموقف شبه الفخ بس ', h('b', 'الفخ ما بيمشي'), ': النقلة المغرية ', bdi(d.san), ' بتخسّرك ', h('b', pawns(d.loss) + ' بيدق'), ' حسب المحرك.'),
      h('div.tr-decoybox', miniBoard(t.avoided.fen, t.color, { hl: sq, cls: 'big', label: 'موقف شبيه: النقلة المغرية ' + d.san }),
        h('div', h('p', h('b', 'التفنيد: ')), h('div.tr-chipline', bdi(d.san), icon('left'), ...(d.refute || []).flatMap((s, i) => [i ? icon('left') : null, bdi(s)]).filter(Boolean)),
          h('p.muted.small', 'هاد درس «الإيجابية الكاذبة»: ما كل موقف شبيه فيه فخ. تأكّد من الموقف قبل ما تضحّي.'))))
  }

  secNumbers () {
    const { t } = this
    const tp = this.trapper
    const E = x => { if (!x) return h('span.muted', 'غير معروف'); const r = evalFor(tp, x); return r.cp == null && r.mate == null ? h('span.muted', 'غير معروف') : h('span', h('b', r.text), ' ', h('small.muted', whoText(r) + (r.depth ? ' · عمق ' + r.depth : ''))) }
    const rows = [['قبل الغلطة', t.ev?.before], ['بعد الغلطة (موقف الفخ)', t.ev?.mistake], ['بعد العقاب', t.ev?.punished], ['لو الخصم تفادى', t.ev?.avoided]]
    const kv = (k, v) => h('div.tr-kv', h('span', k), h('b', v))
    return h('div',
      h('p.muted.small', 'كل التقييمات من وجهة نظر المُنصِب للفخ (' + trapperWord(t, tp) + ' — ' + COLOR_AR[tp] + ').'),
      h('table.tr-table', h('caption.sr-only', 'التقييم قبل وبعد'), h('thead', h('tr', h('th', 'اللحظة'), h('th', 'التقييم'))), h('tbody', rows.map(([l, e]) => h('tr', h('td', l), h('td', E(e)))))),
      h('div.tr-kvs',
        kv('ربح التقييم بسبب الغلطة', t.gain != null ? '+' + pawns(t.gain) + ' بيدق' : (t.mateIn != null ? 'ما انحسب (في كش مات)' : 'غير معروف')),
        kv('حجم الربح', SIZE_AR[t.size] || 'غير معروف'),
        kv('كش مات', t.mateIn != null ? 'بعد ' + num(t.mateIn) + ' نقلة من موقف الفخ' : 'ما في كش مات بالخط المحسوب'),
        kv('فرق المادّة بخط المحرك', t.mat != null ? num(t.mat) : 'غير معروف'),
        kv('عمق التحليل', t.depth ? num(t.depth) : 'غير معروف'),
        kv('بعد الغلطة', t.forced === true ? 'إجباري بعد الغلطة' : t.forced === false ? 'مشروط بأخطاء تانية' : 'غير معروف')),
      t.forced === true ? h('p.muted.small', 'يعني المُنصِب بيضل متفوّق بـ +1.5 أو أكتر حتى لو الخصم دافع بأحسن طريقة بعد الغلطة. هاد مو كش مات إجباري.') : null,
      t.coop?.length ? h('div', h('p', h('b', 'أخطاء تانية لازم تصير:')), h('ul', t.coop.map(c => h('li', 'بالنقلة ' + num(c.i + 1) + ' من العقاب لازم الخصم يلعب ', bdi(c.san), ' (غلطة بـ ' + pawns(c.loss) + ' بيدق)؛ لو لعب ', bdi(c.better), ' الدفاع أحسن له.')))) : null)
  }

  secFreq () {
    const { t, ctx } = this
    const bands = ctx.M?.bands || [1000, 1200, 1400, 1600, 1800, 2000]
    if (!t.freq && !t.found) return h('p.muted', 'التكرار غير معروف: ما انقاس هالموقف بمباريات حقيقية.')
    const rows = bands.map(b => {
      const fr = t.freq?.[String(b)]; const fd = t.found?.[String(b)]
      const small = !fr || fr[0] < 30
      const smallFound = !fd || fd[0] < 30
      return h('tr', { class: (small ? 'small-n ' : '') + (b === ctx.band ? 'mine' : ''), dataset: { band: String(b) } },
        h('th', { scope: 'row' }, String(b), b === ctx.band ? h('small', ' (مستواك)') : null, small && fr ? h('div', chip('عيّنة صغيرة', 'muted')) : null, !fr ? h('div', h('small.muted', 'ما في بيانات')) : null),
        h('td', fr ? num(fr[0]) : '—'), h('td', fr ? num(fr[1]) : '—'),
        h('td', { dataset: { col: 'share' } }, fr && !small ? pct(fr[1] / fr[0], fr[1] / fr[0] < 0.1 ? 1 : 0) : '—'),
        h('td', fd ? num(fd[0]) : '—'), h('td', fd ? num(fd[1]) : '—'),
        h('td', { dataset: { col: 'fshare' } }, fd && !smallFound ? pct(fd[1] / fd[0], 0) : '—'))
    })
    return h('div',
      h('div.tr-tablewrap', h('table.tr-table.tr-freq', h('caption.sr-only', 'تكرار الغلطة حسب المستوى'),
        h('thead', h('tr', h('th', 'المستوى'), h('th', 'وصلوا للموقف'), h('th', 'لعبوا الغلطة'), h('th', 'النسبة'), h('th', 'وصلوا لموقف الفخ'), h('th', 'لقوا العقاب'), h('th', 'نسبة اللقاء'))),
        h('tbody', rows))),
      h('p.muted.small', 'النسب بتظهر بس لما العيّنة 30 مباراة أو أكتر. «لقوا العقاب» بينحسب من الموقف بكل ترتيبات النقلات، فممكن يزيد عن عدد مرات الغلطة.'))
  }

  secScore () {
    const { t, ctx } = this
    const s = t.score; const W = ctx.T.weights || {}
    const names = { sound: 'سلامة التحضير', freq: 'تكرار الغلطة', reward: 'حجم الربح', simple: 'سهولة التنفيذ', safety: 'أمان الخط', evidence: 'قوّة الدليل' }
    const d = t.tier && TIERS[t.tier] ? TIERS[t.tier] : NO_TIER
    return h('div',
      h('div.tr-tierline', tierBadge(t), h('span', t.tierWhy || d.rule)),
      s ? h('div.tr-comp', Object.keys(names).map(k => {
        const v = s[k]
        return h('div.tr-bar', { dataset: { k } }, h('span', names[k], h('small.muted', ' · وزن ' + (W[k] ?? '—'))),
          v == null ? h('em', 'غير معروف (ما انحسب بالمؤشّر)') : h('span.bar', { role: 'img', 'aria-label': names[k] + ' ' + Math.round(v * 100) + ' من 100' }, h('i', { style: { width: Math.round(v * 100) + '%' } })),
          v == null ? null : h('b', num(Math.round(v * 100))))
      })) : h('p.muted', 'ما في مؤشّر لهالمدخل (مدحوض أو غير موثّق).'),
      s ? h('p', h('b', 'مؤشّر الفرصة: ' + num(s.total) + ' من 100'), s.simpleFrom === 'heuristic' ? h('small.muted', ' · «سهولة التنفيذ» تقدير مو مقاس') : null) : null,
      h('div.tr-meters.lg', STAR_LABELS.map(([k, l]) => meter(l, t.stars?.[k] ?? null))),
      h('p.tr-note', 'مؤشّر الفرصة أداة ترتيب بتجمع هالمكوّنات بأوزانها (المعروف منها بس). مو احتمال إنك تربح، ولا بيعني إنو الفخ بيمشي مع كل الخصوم.'))
  }

  secPattern () {
    const { t, ctx } = this
    return h('div',
      t.pattern ? h('p', rich(t.pattern)) : this.noText('نصيحة حفظ'),
      (t.mech || []).length ? h('p', h('b', 'الفكرة التكتيكية: '), t.mech.map(m => mechLabel(ctx, m)).join(' · ')) : null,
      h('p.muted.small', 'التدريب الفعلي (التنفيذ من الذاكرة) بيصير بشاشة التدريب، هون بتشوف وبتفهم بس.'))
  }

  secSources () {
    const { t } = this
    const ori = { documented: 'موثّق بالمراجع: الفخ معروف بالكتب أو المواقع', mined: 'مكتشف من مباريات حقيقية (عيّنة ليشس): ما لقينا له اسم بالمراجع', 'documented+mined': 'موثّق بالمراجع ومؤكّد كمان بمباريات حقيقية' }[t.origin] || 'غير معروف'
    return h('div',
      h('p', h('b', 'الأصل: '), ori),
      t.sources?.length ? h('ul.tr-sources', t.sources.map(s => h('li', s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title || s.url, h('span.sr-only', ' (يفتح بتبويب جديد)')) : h('span', s.title || ''))))
        : h('p.muted', 'ما في مراجع مكتوبة لهالمدخل' + (t.origin === 'mined' ? ': اكتشفناه من المباريات والمحرك.' : '.')),
      t.reanchored ? h('p.tr-note', 'ملاحظة: المراجع بتحط الغلطة عند ', bdi(t.reanchored.declared), ' (خسارتها ' + pawns(t.reanchored.declaredLoss) + ' بيدق حسب المحرك)، بس المحرك لقى الغلطة الحاسمة عند ', bdi(t.mistake), '.') : null,
      t.sourceChecked === false ? h('p.tr-note', 'ما قدرنا نفتح صفحة المرجع ونتأكد من نصّها. الخط نفسه مفحوص نقلة نقلة بالمحرك، والحكم عليه من المحرك مو من المرجع.') : null,
      this.statusNote())
  }

  /** Arabic explanation of the verdict, computed from the record's numbers (the build's own diagnostics are English and stay in the data). */
  statusNote () {
    const { t } = this; const p = x => pawns(x)
    if (t.status === 'verified' || t.gain == null || t.vTrigger == null) return null
    const who = t.kind === 'counter' ? 'الخصم' : 'إنت'
    const txt = t.status === 'weak'
      ? 'غلطة حقيقية بس صغيرة: بتكلّف صاحبها حوالي ' + p(t.gain) + ' بيدق حسب المحرك (عمق ' + num(t.depth) + ')، وبعدها ' + who + ' بأفضلية حوالي ' + p(t.vTrigger) + ' بيدق — مو ربح. منعلّمها كفكرة عملية، مو كفخ مضمون.'
      : t.status === 'refuted'
        ? 'المحرك ما أكّد إنو هالنقلة غلطة: التقييم قبلها ' + (t.vBefore >= 0 ? '+' : '−') + p(t.vBefore) + ' وبعدها ' + (t.vTrigger >= 0 ? '+' : '−') + p(t.vTrigger) + ' (من جهة اللي ناصب الفخ). موجودة هون للتوعية بس.'
        : 'ما في تحليل محرك كافي لهالمدخل بعد.'
    return h('div', h('p', h('b', 'ليش هالحالة (' + (STATUS_AR[t.status] || t.status) + ')؟')), h('p', txt))
  }

  // ---- stepper ------------------------------------------------------------------------------------
  get N () { return this.sans.length }
  lastMove (i) { return i > 0 ? this.moves[i - 1] : null }

  go (i, { animate = true } = {}) {
    this.idx = Math.max(0, Math.min(this.N, i))
    const idx = this.idx; const { t, S } = this
    const fen = this.fens[idx]
    const lm = this.lastMove(idx)
    this.board.set(fen, { last: lm ? [lm.from, lm.to] : null, animate })
    this.boardHost.dataset.fen = fen
    this.boardHost.dataset.idx = String(idx)
    this.board.clearMarks()
    this.ribbon.hidden = true
    if (lm && idx === S + 1) { // the reveal
      this.board.mark('trap', [{ t: 'arrow', from: lm.from, to: lm.to, k: 'trap' }, { t: 'badge', sq: lm.to, k: 'trap' }])
      this.board.flash(lm.to, 'bad')
      this.ribbon.hidden = false
      this.ribbon.replaceChildren(icon('warn'), h('b', 'هون الغلطة'), bdi(lm.san))
      this.ribbon.classList.remove('in'); void this.ribbon.offsetWidth; this.ribbon.classList.add('in')
      if (this.threatOn && this.overlays?.threatMarks) {
        try { const m = this.overlays.threatMarks(new Chess(fen), { max: 3 }); if (m.length) this.board.mark('threat', m) } catch { /* optional */ }
      }
    } else if (lm && idx > S + 1) {
      const j = idx - S - 1 // 1-based punish number
      this.board.mark('combo', [{ t: 'arrow', from: lm.from, to: lm.to, k: 'combo', n: j }])
    }
    this.renderStep()
    this.renderCtrl()
    this.renderMoves()
    void t
  }

  describe (fen, san, orientation) {
    try { const d = this.coach?.describeMove?.(fen, san, { orientation }); return d ? rich(d) : '' } catch { return '' }
  }

  factLine (fen, san) {
    try {
      const F = this.coach?.facts?.(fen, san); if (!F) return ''
      const piece = ty => this.coach.pieceName?.(ty, { definite: true }) || ''
      const bits = []
      if (F.mate) bits.push('كش مات'); else if (F.check) bits.push('كش')
      if (F.captures) bits.push('بياكل ' + piece(F.captures.type) + (F.captures.free ? ' وما حدا بيقدر يرد عليه' : ''))
      if (F.fork) bits.push('شوكة: بيهدّد أكتر من قطعة بنفس الوقت')
      if (F.pinCreated?.length) bits.push('بيسمّر قطعة')
      if (F.promotion) bits.push('ترقية')
      if (F.castles) bits.push('تبييت')
      return bits.join(' · ')
    } catch { return '' }
  }

  renderStep () {
    const { t, S, idx } = this
    const mine = c => (c === t.color ? 'أنت' : 'الخصم')
    let head; let body = []; let cls = 'tr-card-step'
    if (idx === 0) { head = h('b', 'موقف البداية'); body = [h('p', 'ضغط «التالي» بيمشّي التحضير نقلة نقلة، أو «شغّل التحضير» بيلعبه لحاله.')] }
    else if (idx <= S) {
      const m = this.moves[idx - 1]; const prev = this.fens[idx - 1]
      if (idx === S) {
        head = h('b', 'قبل الغلطة'); cls += ' before'
        const victim = this.moves[S] ? this.moves[S].color : (t.kind === 'counter' ? t.color : (t.color === 'w' ? 'b' : 'w'))
        body = [h('p', 'الدور على ' + (victim === t.color ? 'إنت' : 'الخصم') + ' (' + COLOR_AR[victim] + ') وهون الموقف يلي بيصير فيه الغلطة. آخر نقلة تحضير: ', bdi(m ? m.san : '—'), '.'),
          h('p.muted', 'ضغط «التالي» لتشوف شو بتصير.')]
      } else {
        head = h('span', h('b', 'تحضير'), ' · ', mine(m.color), ' ', bdi(m.san)); cls += ' setup'
        body = [h('p', this.describe(prev, m.san, t.color))]
      }
    } else {
      const m = this.moves[idx - 1]; const prev = this.fens[idx - 1]
      const k = idx - S - 1 // index into [mistake, ...punish]
      const curated = t.steps?.[k]?.text
      const isMistake = k === 0
      head = isMistake ? h('span', h('b.tr-orange', 'هون الغلطة'), ' · ', mine(m.color), ' ', bdi(m.san)) : h('span', h('b.tr-purple', 'عقاب ' + num(k)), ' · ', mine(m.color), ' ', bdi(m.san))
      cls += isMistake ? ' mistake' : ' punish'
      const fl = this.factLine(prev, m.san)
      body = [h('p', this.describe(prev, m.san, t.color)),
        curated ? h('p.tr-curated', rich(curated)) : (fl ? h('p.tr-fact', fl) : null)]
      if (isMistake) {
        const r = t.ev?.mistake ? evalFor(this.trapper, t.ev.mistake) : null
        body.push(h('p.mc-eval', 'بعد الغلطة: ', r && (r.cp != null || r.mate != null) ? h('b', r.text) : 'غير معروف', ' ', h('small.muted', r ? whoText(r) + ' (من وجهة نظر ' + trapperWord(t, this.trapper) + ')' : '')))
        if (t.defense) body.push(h('p.muted', 'الدفاع الأحسن كان ', bdi(t.defense), '.'))
      }
      if (idx === this.N) {
        const g = new Chess(this.fens[idx])
        body.push(h('p.tr-end', g.isCheckmate() ? 'كش مات! انتهى الفخ.' : g.isDraw() ? 'تعادل.' : 'هون بتنتهي سلسلة العقاب المحسوبة؛ ' + (t.size === 'mate' || t.size === 'winning' ? 'الوضع رابح للمُنصِب حسب المحرك.' : 'الأفضلية للمُنصِب حسب المحرك.')))
      }
    }
    this.stepBox.className = 'tr-step ' + cls
    this.stepBox.replaceChildren(h('div.tr-sh', head, h('small.cnt', num(idx) + ' / ' + num(this.N))), ...body.filter(Boolean))
    this.stepBox.classList.remove('pop'); void this.stepBox.offsetWidth; this.stepBox.classList.add('pop')
    this.board.say(this.stepBox.textContent.slice(0, 200))
  }

  renderCtrl () {
    const b = (ic, label, fn, extra = '', dis = false) => h('button.tr-cb' + extra, { type: 'button', 'aria-label': label, title: label, disabled: dis, onclick: fn }, icon(ic))
    const { idx, S } = this
    this.ctrl.replaceChildren(
      b('restart', 'من البداية', () => { this.stopPlay(); this.go(0) }, '', idx === 0),
      b('right', 'السابق', () => { this.stopPlay(); this.go(idx - 1) }, '', idx === 0),
      h('button.tr-cb.wide.primary', { type: 'button', dataset: { act: 'next' }, disabled: idx >= this.N, onclick: () => { this.stopPlay(); this.go(idx + 1) } }, h('span', idx >= this.N ? 'خلص التسلسل' : idx === S ? 'شوف الغلطة' : 'التالي'), icon('left')),
      this.playing ? b('bolt', 'تخطّي التحضير', () => { this.stopPlay(); this.go(S) }, '.on') : b('play', 'شغّل التحضير', () => this.playSetup(), '', S === 0),
      b('flip', 'اقلب الرقعة', () => this.board.flip()))
  }

  playSetup () {
    this.playing = true
    this.go(0)
    const tick = () => {
      if (!this.playing) return
      if (this.idx >= this.S) { this.stopPlay(); return }
      this.go(this.idx + 1)
      this.later(tick, 650)
    }
    this.later(tick, 650)
  }

  stopPlay () { if (this.playing) { this.playing = false; this.renderCtrl() } }

  renderMoves () {
    const { S, idx } = this
    this.movesBox.replaceChildren(...this.moves.flatMap((m, i) => {
      const cls = 'tr-mv' + (i < S ? ' setup' : i === S ? ' mistake' : ' punish') + (i + 1 === idx ? ' cur' : '') + (i + 1 > idx ? ' fut' : '')
      const out = []
      if (m.color === 'w') out.push(h('span.mn', Math.floor(i / 2) + 1 + '.' ))
      else if (i === 0 || i === S) out.push(h('span.mn', Math.floor(i / 2) + 1 + '…'))
      out.push(h('button', { type: 'button', class: cls, dataset: { i: String(i + 1) }, 'aria-current': i + 1 === idx ? 'step' : null, 'aria-label': (i === S ? 'الغلطة ' : '') + m.san, onclick: () => { this.stopPlay(); this.go(i + 1) } }, m.san))
      return out
    }))
    const cur = this.movesBox.querySelector('.cur')
    if (cur) { const bx = this.movesBox; const off = cur.offsetTop - bx.clientHeight / 2; if (bx.scrollHeight > bx.clientHeight) bx.scrollTop = Math.max(0, off) }
  }

  key (e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
    if (document.querySelector('dialog[open]')) return
    const tg = e.target
    if (tg && /^(INPUT|SELECT|TEXTAREA)$/.test(tg.tagName)) return
    if (e.key === 'ArrowLeft') { e.preventDefault(); this.stopPlay(); this.go(this.idx + 1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); this.stopPlay(); this.go(this.idx - 1) }
    else if (e.key === 'Home') { e.preventDefault(); this.stopPlay(); this.go(0) }
    else if (e.key === 'End') { e.preventDefault(); this.stopPlay(); this.go(this.N) }
    else if (e.key === 'f' || e.key === 'F') this.board.flip()
  }

  // ---- favourites + share -------------------------------------------------------------------------
  async isFav () {
    const id = 'trap:' + this.t.id
    try { if (this.store?.get) return !!(await this.store.get('fav', id)) } catch { /* fall back */ }
    try { return JSON.parse(localStorage.getItem('naqla.fav') || '[]').includes(id) } catch { return false }
  }

  async refreshFav () {
    const on = await this.isFav()
    this.favBtn.setAttribute('aria-pressed', String(on)); this.favBtn.classList.toggle('on', on)
    this.favBtn.setAttribute('aria-label', on ? 'شيل من المفضّلة' : 'أضف للمفضّلة')
  }

  async toggleFav () {
    const id = 'trap:' + this.t.id; const on = !(await this.isFav())
    try {
      if (this.store?.put) { if (on) await this.store.put('fav', id, { id, kind: 'trap', slug: this.t.course, at: Date.now() }); else await this.store.del('fav', id) }
      else { const a = new Set(JSON.parse(localStorage.getItem('naqla.fav') || '[]')); on ? a.add(id) : a.delete(id); localStorage.setItem('naqla.fav', JSON.stringify([...a])) }
    } catch { /* storage unavailable */ }
    toast(on ? 'انضاف للمفضّلة' : 'انشال من المفضّلة', 'ok', 1400)
    this.refreshFav()
  }

  async share () {
    const url = location.href
    try {
      if (navigator.share) { await navigator.share({ title: this.t.name, url }); return }
      await navigator.clipboard.writeText(url)
      toast('انسخ الرابط', 'ok', 1500)
    } catch { toast(url, 'info', 4000) }
  }
}

// ---- helpers ---------------------------------------------------------------------------------------
function whoText (r) {
  if (!r || (r.cp == null && r.mate == null)) return ''
  if (r.mate != null) return r.mate > 0 ? 'كش مات للمُنصِب' : 'كش مات ضد المُنصِب'
  if (Math.abs(r.cp) <= 30) return 'متعادل تقريباً'
  return r.cp > 0 ? (r.cp >= 150 ? 'أفضلية واضحة للمُنصِب' : 'أفضلية بسيطة للمُنصِب') : (r.cp <= -150 ? 'أفضلية واضحة للضحية' : 'أفضلية بسيطة للضحية')
}
const fmtCp = cp => (cp > 0 ? '+' : cp < 0 ? '−' : '') + (Math.abs(cp) / 100).toFixed(1)

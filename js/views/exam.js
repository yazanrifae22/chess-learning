// #/exam — اختبار شامل: mixed examination (recall positions, punish, escape, look-alike, end-of-line plan).
// No hints, no coach text and no verdicts until the report; one attempt per question; everything is written through mastery.record(mode:'mixed').
import { frac, loadCss, createEnv, buildSpec, decoySpec, endSpecFrom, runExercise } from './_exercise.js'
import { h, icon, chip, num, pct, clear, bdi, rich } from '../core/ui.js'
import { store } from '../core/store.js'
import * as M from '../core/mastery.js'

const LENGTHS = [10, 20, 30]
const TIMERS = [[0, 'بدون وقت'], [30, '30 ثانية'], [60, '60 ثانية']]
const SECTIONS = [['recall', 'استرجاع مواقف', 0.4], ['punish', 'عاقب الغلطة', 0.2], ['escape', 'اهرب من الفخ', 0.15], ['decoy', 'موقف بيشبه فخ', 0.1], ['end', 'خطة بعد الافتتاح', 0.15]]

export async function mount (el, params, query) {
  loadCss('home.css')
  const E = new Exam(el, query || {})
  await E.start()
  return () => E.destroy()
}

const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

class Exam {
  constructor (el, query = {}) {
    this.el = el; this.dead = false; this.cur = null; this.query = query
    this.cfg = { scope: 'rep', picked: new Set(), length: 10, timer: 0 }
  }
  destroy () { this.dead = true; this.cur?.destroy?.() }

  async start () {
    this.el.append(h('div.loading', 'عم نجهّز الاختبار…'))
    await store.ready
    this.env = await createEnv()
    this.done = await M.doneLines()
    this.root = h('section.hm-exam')
    clear(this.el); this.el.append(this.root)
    // deep link from a course page: #/exam?slug=<course>&n=<length> preselects that course and length
    const q = this.query, n = parseInt(q.n, 10)
    if (q.slug && this.env.meta(q.slug)) { this.cfg.scope = 'pick'; this.cfg.picked = new Set([q.slug]) }
    if (LENGTHS.includes(n)) this.cfg.length = n
    // deep link #/exam?scope=done[&slug=<course>]: only the student positions of completed lines (of that course when given)
    if (q.scope === 'done') { this.cfg.scope = 'done'; this.doneSlug = q.slug && this.env.meta(q.slug) ? q.slug : null; this.cfg.picked = new Set() }
    this.config()
  }

  repSlugs () { const r = store.settings.repertoire || {}; return [...(r.w || []), ...(r.b || [])].filter(s => this.env.meta(s)) }
  doneList () { return Object.entries(this.done || {}).filter(([, e]) => e && e.slug && (!this.doneSlug || e.slug === this.doneSlug) && this.env.meta(e.slug)).map(([id, e]) => ({ id, slug: e.slug })) }
  eligible () { return (this.env.manifest?.courses || []).filter(c => c.verified > 0 || c.traps > 0) }

  config () {
    const c = this.cfg; const rep = this.repSlugs()
    const doneN = this.doneList().length; const doneMode = c.scope === 'done'
    clear(this.root)
    const seg = (items, cur, set, label) => h('div.seg', { role: 'radiogroup', 'aria-label': label },
      items.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(cur === v), dataset: { v: String(v) }, onclick: () => { set(v); this.config() } }, t)))
    const list = h('div.hm-pick', { hidden: c.scope !== 'pick' },
      this.eligible().map(m => h('label.hm-chk', h('input', { type: 'checkbox', checked: c.picked.has(m.slug), onchange: e => { e.target.checked ? c.picked.add(m.slug) : c.picked.delete(m.slug) } }),
        h('span', m.name), h('small', m.color === 'w' ? 'أبيض' : 'أسود'))))
    this.root.append(
      h('header.page-head', h('div', h('h1', 'اختبار شامل'), h('p.sub', 'أسئلة مخلوطة من المنهج والفخاخ. بدون تلميحات وبدون شرح، ونتيجتك بتنعرض بالآخر — ومقاسة بس، بدون أي تقدير لتصنيفك.'))),
      h('div.hm-card.hm-exam-cfg',
        h('div.hm-field', h('h3', 'شو بدّك تختبر؟'),
          seg([['rep', 'ريبرتواري' + (rep.length ? ' (' + num(rep.length) + ')' : '')], ['pick', 'اختيار افتتاحيات'], ['done', 'مساراتي المكتملة (' + num(doneN) + ')']], c.scope, v => { c.scope = v }, 'النطاق'),
          doneMode && !doneN ? h('div.hm-done-empty', { dataset: { empty: 'done' } }, h('p', 'لسا ما عندك مسارات مكتملة. خلّص «اختبار حفظ» لمسار بلا ولا غلطة وبينضاف لهون.'), h('a.btn.sm', { href: '#/openings' }, icon('book'), 'الافتتاحيات')) : null,
          doneMode && doneN ? h('p.small.muted', 'أسئلة استرجاع بس، من مواقفك بالمسارات المكتملة' + (this.doneSlug ? ' بهالافتتاح' : '') + '.') : null,
          c.scope === 'rep' && !rep.length ? h('p.small.muted', 'لسا ما اخترت ريبرتوار — بنستعمل كل الافتتاحيات الموثّقة. بتقدر تختار من الرئيسية.') : null, list),
        h('div.hm-field', h('h3', 'عدد الأسئلة'), seg(LENGTHS.map(n => [n, String(n)]), c.length, v => { c.length = v }, 'عدد الأسئلة')),
        h('div.hm-field', h('h3', 'مؤقّت لكل سؤال (اختياري)'), seg(TIMERS, c.timer, v => { c.timer = v }, 'المؤقّت')),
        h('ul.hm-notes', h('li', 'سؤال واحد = محاولة وحدة. النقلة غير القانونية ما بتنحسب.'), h('li', 'بقسم الاسترجاع المطلوب نقلة المنهج بالضبط (وضع حفظ).'), h('li', 'كل جواب بيتسجّل بتقدّمك، والمراجعات بتنجدول على أساسه.')),
        h('div.fb-act', h('button.btn.primary.hm-start', { type: 'button', disabled: doneMode && !doneN, onclick: () => this.run() }, icon('play'), 'ابدأ الاختبار'),
          doneMode && doneN ? h('a.btn.hm-done-full', { href: this.randomDoneHref() }, icon('medal'), 'العب مسار مكتمل كامل') : null,
          h('a.btn', { href: '#/' }, icon('home'), 'الرئيسية'))))
  }

  randomDoneHref () {
    const l = this.doneList(); if (!l.length) return '#/openings'
    const x = l[Math.floor(Math.random() * l.length)]
    return '#/lesson/' + x.slug + '/' + x.id + '?mode=exam'
  }

  // scope «مساراتي المكتملة»: 100% recall, only the student positions of completed lines (deduplicated); quotas ignored
  async buildDoneQuestions () {
    const { env } = this; const c = this.cfg
    const pos = new Map()   // 'pos:<id>' -> slug
    for (const { id, slug } of this.doneList()) {
      const co = await env.course(slug); const l = co?.line?.(id) || co?.lines?.find(x => x.id === id)
      if (!l) continue
      for (let p = 0; p < l.moves.length; p++) if ((co.color === 'w') === (p % 2 === 0) && !pos.has('pos:' + l.keys[p])) pos.set('pos:' + l.keys[p], slug)
    }
    const out = []
    for (const [id, slug] of shuffle([...pos])) {
      if (out.length >= c.length) break
      const spec = await buildSpec(env, id, { prefer: [slug] })
      if (!spec) continue
      spec.section = 'recall'; out.push(spec)
    }
    return out
  }

  async buildQuestions () {
    if (this.cfg.scope === 'done') return this.buildDoneQuestions()
    const { env } = this; const c = this.cfg
    let slugs = c.scope === 'pick' ? [...c.picked] : this.repSlugs()
    if (!slugs.length) slugs = this.eligible().map(m => m.slug)
    const courses = (await Promise.all(slugs.map(s => env.course(s)))).filter(Boolean)
    const set = new Set(slugs)
    const pools = { recall: [], punish: [], escape: [], decoy: [], end: [] }
    for (const co of courses) {
      const ids = new Set()
      for (const l of co.lines) {
        if (l.status !== 'verified') continue
        for (let p = 0; p < l.moves.length; p++) if ((co.color === 'w') === (p % 2 === 0)) ids.add(l.keys[p])
      }
      for (const id of ids) pools.recall.push({ kind: 'pos', id: 'pos:' + id, slug: co.slug })
      for (const id of Object.keys(co.ends || {})) { const s = endSpecFrom(env, co, id); if (s) pools.end.push({ kind: 'spec', spec: s }) }
    }
    for (const t of env.traps) {
      if (!set.has(t.course) || t.status !== 'verified') continue
      if (t.kind === 'counter') pools.escape.push({ kind: 'trap', id: 'trap:' + t.id, slug: t.course })
      else pools.punish.push({ kind: 'trap', id: 'trap:' + t.id, slug: t.course })
      if (t.avoided?.decoy) pools.decoy.push({ kind: 'decoy', id: t.id })
    }
    for (const k of Object.keys(pools)) pools[k] = shuffle(pools[k])
    // quotas, then fill the remainder from whatever is left
    const want = Object.fromEntries(SECTIONS.map(([k, , w]) => [k, Math.round(c.length * w)]))
    const out = []; const used = new Map(SECTIONS.map(([k]) => [k, 0]))
    const take = async (k, n) => {
      while (n > 0 && pools[k].length) {
        const q = pools[k].shift()
        const spec = q.kind === 'spec' ? q.spec : q.kind === 'decoy' ? await decoySpec(env, q.id) : await buildSpec(env, q.id, { prefer: [q.slug] })
        if (!spec) continue
        spec.section = k
        out.push(spec); used.set(k, used.get(k) + 1); n--
      }
    }
    for (const [k] of SECTIONS) await take(k, want[k])
    for (const [k] of SECTIONS) { if (out.length >= c.length) break; await take(k, c.length - out.length) }
    return shuffle(out).slice(0, c.length)
  }

  async run () {
    clear(this.root); this.root.append(h('div.loading', 'عم نركّب الأسئلة…'))
    const specs = await this.buildQuestions()
    if (this.dead) return
    if (!specs.length) {
      clear(this.root)
      this.root.append(h('div.hm-empty', h('div.stub-ico', icon('warn')), h('h2', 'ما قدرنا نركّب أسئلة'), h('p', 'ما في بيانات كافية بالافتتاحيات المختارة. جرّب تختار افتتاحيات تانية.'), h('button.btn.primary', { type: 'button', onclick: () => this.config() }, 'رجوع')))
      return
    }
    this.specs = specs; this.results = []; this.idx = 0
    this.area = h('div.hm-rv-area')
    clear(this.root); this.root.append(h('header.page-head', h('div', h('h1', 'اختبار شامل'), h('p.sub', 'بدون تلميحات — جوابك بيتسجّل وبيظهر التصحيح بالتقرير.'))), this.area)
    this.next()
  }

  next () {
    if (this.dead) return
    if (this.idx >= this.specs.length) return this.report()
    const spec = this.specs[this.idx]; const n = this.specs.length
    const host = h('div.hm-rv-run'); clear(this.area); this.area.append(host)
    const header = h('div.hm-prog', { 'data-total': n, 'data-index': this.idx + 1 },
      h('b', 'اختبار'), h('span.cnt', num(this.idx + 1) + ' / ' + num(n)),
      h('div.bar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': n, 'aria-valuenow': this.idx, 'aria-label': 'تقدّم الاختبار' }, h('i', { style: { width: (this.idx / n * 100) + '%' } })))
    this.cur = runExercise(host, spec, {
      mode: 'exam', strict: true, hints: false, env: this.env, header, hideNames: true, timerSec: this.cfg.timer || 0,
      onResult: async res => {
        await M.record({ item: spec.id, skill: spec.skill, ok: res.ok, hints: 0, ms: res.ms, mode: 'mixed', at: new Date().toISOString(), played: res.played, tags: spec.tags || undefined })
        res.recorded = true
      }
    })
    this.cur.done.then(res => { if (this.dead) return; this.results.push(res); this.idx++; this.next() })
  }

  report () {
    this.cur?.destroy?.(); this.cur = null
    const r = this.results; const n = r.length; const right = r.filter(x => x.ok).length
    const group = keyOf => { const m = new Map(); for (const x of r) { const k = keyOf(x); const e = m.get(k) || { n: 0, right: 0 }; e.n++; if (x.ok) e.right++; m.set(k, e) } return m }
    const bySkill = group(x => x.spec.skill); const byCourse = group(x => x.spec.slug)
    const misses = r.filter(x => !x.ok)
    const physical = (spec, san) => { try { const t = this.env.coach?.describeMove?.(spec.fen, san, { orientation: spec.orientation }); return t ? rich(t) : null } catch { return null } }
    clear(this.root)
    this.root.append(
      h('header.page-head', h('div', h('h1', 'تقرير الاختبار'), h('p.sub', 'هاد قياس لأدائك بهالأسئلة بس — مو تقدير لتصنيفك ولا لمستواك.'))),
      h('div.hm-report', { dataset: { total: n, right, miss: misses.length } },
        h('div.hm-card',
          h('div.kpis',
            h('div.kpi.ok', h('b', frac(right, n)), h('small', 'إجابات صح')), h('div.kpi', h('b', pct(n ? right / n : 0)), h('small', 'النسبة')),
            h('div.kpi', h('b', num(misses.length)), h('small', 'أخطاء')),
            h('div.kpi', h('b', num(r.filter(x => x.timedOut).length)), h('small', 'خلص وقتها')))),
        h('div.hm-grid2',
          h('div.hm-card', h('h3', 'حسب المهارة'), table([...bySkill].map(([k, v]) => [M.SKILLS_AR[M.SKILLS.indexOf(k)] || k, v]))),
          h('div.hm-card', h('h3', 'حسب الافتتاح'), table([...byCourse].map(([k, v]) => [this.env.name(k), v])))),
        h('div.hm-card', h('h3', 'كل الأخطاء (' + num(misses.length) + ')'),
          misses.length ? h('ol.hm-misses', misses.map(x => {
            const s = x.spec; const ans = s.answers[0]
            return h('li', { dataset: { item: s.id } },
              h('div.hm-miss-top', chip(s.section === 'recall' ? 'استرجاع' : s.section === 'punish' ? 'عاقب الغلطة' : s.section === 'escape' ? 'اهرب من الفخ' : s.section === 'decoy' ? 'موقف بيشبه فخ' : 'خطة بعد الافتتاح', 'purple'), chip(this.env.name(s.slug), 'muted')),
              h('p', 'الجواب الصحيح: ', physical(s, ans) || bdi(ans)),
              h('p.small.muted', x.timedOut ? 'خلص الوقت.' : x.played ? ['لعبت: ', bdi(x.played), x.unknown ? ' — ما عنا تحليل لهالنقلة، فاعتبرناها خارج المنهج.' : ''] : 'تخطّيت السؤال.'),
              h('a.btn.sm', { href: s.study }, icon('book'), 'ادرسها'))
          })) : h('p.muted', 'ما في أخطاء — ممتاز!')),
        h('div.fb-act',
          h('button.btn.primary', { type: 'button', onclick: () => this.config() }, icon('restart'), 'اختبار جديد'),
          h('a.btn', { href: '#/review' }, icon('calendar'), 'مراجعة اليوم'), h('a.btn', { href: '#/progress' }, icon('chart'), 'تقدّمي'))))
  }
}

function table (rows) {
  return h('table.hm-tbl', h('tbody', rows.map(([name, v]) => h('tr', h('th', { scope: 'row' }, name), h('td', frac(v.right, v.n)), h('td.hm-pc', pct(v.n ? v.right / v.n : 0))))))
}

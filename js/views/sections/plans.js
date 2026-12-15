// Course tab F — «الخطط بعد الافتتاح»: every distinct end position of the course, grouped by line family, as compact cards
// (mini board, evaluation, first two plan sentences, top candidate, links). Cards are rendered lazily in chunks (namespace pl-).
import { evalFor } from '../../core/data.js'
import { h, icon, chip, bdi, num, clear, rich } from '../../core/ui.js'
import * as coach from '../../core/coach.js'
import { loadCss } from '../modes/_session.js'
import { miniBoard, loadCss as loadTrapCss } from './_trapcard.js'

const full = fen => { const f = fen.trim().split(/\s+/); while (f.length < 6) f.push(f.length === 4 ? '0' : '1'); return f.join(' ') }
const BUCKETS = [['all', 'الكل'], ['good', 'أفضلية إلك'], ['even', 'متعادل'], ['bad', 'أفضلية للخصم']]
const CHUNK = 12

/** bucket of an end record for the student: 'good' | 'even' | 'bad' | null (unknown). */
export function bucketOf (end, color) {
  if (!end?.e || (end.e[0] == null && end.e[1] == null)) return null
  const ev = evalFor(color, end.e)
  return ev.good === true ? 'good' : ev.good === false ? 'bad' : 'even'
}

function physical (fen, san, orientation) {
  let t = ''
  try { t = coach.describeMove(fen, san, { orientation }) } catch { /* ignore */ }
  const f = document.createDocumentFragment(); f.append(t ? rich(t) : bdi(san)); return f
}

export async function renderSection (box, course) {
  await Promise.all([loadCss('css/play.css'), Promise.resolve(loadTrapCss())])
  clear(box)
  const color = course.color
  // distinct end positions (first line that reaches it names the card)
  const seen = new Map()
  for (const l of course.lines) {
    const k = l.keys[l.keys.length - 1]
    const end = course.ends?.[k]; const node = course.pos[k]
    if (!end || !node?.f) continue
    if (!seen.has(k)) seen.set(k, { pid: k, end, node, lines: [l], group: l.group || 'عام' })
    else seen.get(k).lines.push(l)
  }
  const cards = [...seen.values()]
  if (!cards.length) {
    box.append(h('div.pl-empty', icon('map'), h('p', 'ما في وضعيات نهاية محلّلة بهالافتتاح بعد.')))
    return
  }
  const st = { bucket: 'all', threats: false }
  const counts = { all: cards.length, good: 0, even: 0, bad: 0 }
  for (const c of cards) { const b = bucketOf(c.end, color); if (b) counts[b]++ }
  const list = h('div.pl-plans')
  const more = h('div.pl-more')
  const seg = h('div.seg.sm.pl-filter', { role: 'radiogroup', 'aria-label': 'فلتر التقييم' }, BUCKETS.map(([k, t]) =>
    h('button', { type: 'button', role: 'radio', dataset: { v: k }, 'aria-checked': String(st.bucket === k), onclick: () => { st.bucket = k; sync(); draw() } }, t + ' (' + num(counts[k]) + ')')))
  const thr = h('label.pl-chk', h('input', { type: 'checkbox', onchange: e => { st.threats = e.target.checked; draw() } }), h('span', 'فيها تهديدات'))
  const sum = h('p.small.muted.pl-plans-sum')
  const sync = () => seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === st.bucket)))
  box.append(h('div.pl-plans-wrap',
    h('div.sec-intro', icon('map'), h('p', 'وين بتروح الوضعية بعد ما يخلص كل مسار؟ لكل نهاية: التقييم، الخطة (جمل شرطية من ميزات الموقف)، وأقوى نقلة محسوبة بالمحرك.')),
    h('div.pl-filters', seg, thr), sum, list, more))

  let shown = 0; let current = []
  let io = null
  const card = c => {
    const { end, node, pid } = c; const fen = full(node.f)
    const ev = end.e && (end.e[0] != null || end.e[1] != null) ? evalFor(color, end.e) : null
    const plan = ev ? coach.planFromFeatures(end, color).slice(0, 2) : []
    const top = end.cands?.[0]
    const line = c.lines[0]
    const hasThr = !!end.threats?.length
    return h('article.pl-pcard', { dataset: { pos: pid, bucket: bucketOf(end, color) || 'unknown', threats: hasThr ? '1' : '0', group: c.group } },
      miniBoard(fen, color, { label: 'وضعية نهاية المسار ' + (line.name || '') }),
      h('div.pl-pbody',
        h('h4', line.name || 'مسار', c.lines.length > 1 ? h('small.muted', ' (+' + num(c.lines.length - 1) + ' مسار)') : null),
        h('div.pl-chips',
          ev ? chip(ev.text, ev.good === true ? 'ok' : ev.good === false ? 'opp' : 'muted') : chip('التحليل غير جاهز', 'muted', 'info'),
          ev ? h('small', ev.who) : null, ev?.depth ? h('small.muted', 'عمق ' + num(ev.depth)) : null,
          hasThr ? chip('فيها تهديدات', 'warn', 'warn') : null,
          h('small.muted', end.turn === color ? 'دورك' : 'دور الخصم')),
        plan.length ? h('ul.pl-pplan', plan.map(t => h('li', rich(t)))) : h('p.small.muted', ev ? '' : 'بس الملامح الهيكلية متاحة، والخطة لسا مو جاهزة.'),
        top ? h('p.small.pl-ptop', icon('star'), ' ', end.turn === color ? 'أقوى نقلة إلك: ' : 'أقوى رد للخصم: ', physical(fen, top.s, color)) : null, // the physical description already ends with the move in notation
        h('div.pl-pact',
          h('a.btn.sm', { href: '#/lesson/' + course.slug + '/' + line.id }, icon('book'), 'افتح المسار'),
          h('a.btn.sm.primary', { href: '#/train/continue?slug=' + course.slug + '&line=' + line.id }, icon('swords'), 'كمّل ضد المحرك'))))
  }
  const visible = () => cards.filter(c => (st.bucket === 'all' || bucketOf(c.end, color) === st.bucket) && (!st.threats || c.end.threats?.length))
  const append = () => {
    const next = current.slice(shown, shown + CHUNK)
    for (const c of next) {
      let sec = list.querySelector(`[data-g="${CSS.escape(c.group)}"]`)
      if (!sec) { sec = h('section.pl-pgroup', { dataset: { g: c.group } }, h('h3', icon('branch'), c.group), h('div.pl-pgrid')); list.append(sec) }
      sec.querySelector('.pl-pgrid').append(card(c))
    }
    shown += next.length
    more.replaceChildren(shown < current.length ? h('button.btn.pl-more-btn', { type: 'button', onclick: () => append() }, icon('down'), 'اعرض أكتر (' + num(current.length - shown) + ')') : null)
    sum.textContent = 'عم نعرض ' + num(shown) + ' من ' + num(current.length) + ' وضعية' + (current.length < cards.length ? ' (بعد الفلتر، من أصل ' + num(cards.length) + ')' : '')
    watch()
  }
  const watch = () => {
    io?.disconnect()
    if (typeof IntersectionObserver === 'undefined' || shown >= current.length) return
    io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) append() }, { rootMargin: '400px 0px' })
    io.observe(more)
  }
  const draw = () => {
    current = visible(); shown = 0; list.replaceChildren()
    if (!current.length) { list.append(h('p.empty-note', 'ما في وضعيات بهالفلتر.')); more.replaceChildren(); sum.textContent = ''; return }
    append()
  }
  draw()
}

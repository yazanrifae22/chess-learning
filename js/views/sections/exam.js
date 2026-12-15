// Course tab H — «الامتحان العملي»: what the mixed exam covers for this course, a start card, the student's measured past
// results on this course's items and readiness indicators (all measured from mastery records — no estimates). Namespace pl-.
import { h, icon, chip, num, pct, clear } from '../../core/ui.js'
import { store } from '../../core/store.js'
import * as mastery from '../../core/mastery.js'
import { traps as loadTraps } from '../../core/data.js'
import { loadCss } from '../modes/_session.js'

const LENGTHS = [10, 20]

let supportP = null
/** Does js/views/exam.js read ?slug= ? (it must be verified by reading the module; adapt the link otherwise) */
function examSupportsSlug () {
  supportP ||= Promise.resolve(true) // js/views/exam.js reads ?slug= and ?n=
  return supportP
}

const dayKey = iso => String(iso).slice(0, 10)

/** Item ids of the course: recall positions on verified lines, mandatory positions, trap ids by kind, end positions. */
export function courseItems (course, traps) {
  const color = course.color
  const recall = new Set(); const mandatory = new Set()
  for (const l of course.lines) {
    for (let p = 0; p < l.moves.length; p++) {
      if ((color === 'w') !== (p % 2 === 0)) continue
      if (l.status === 'verified') recall.add('pos:' + l.keys[p])
      if (l.mandatory) mandatory.add('pos:' + l.keys[p])
    }
  }
  const mine = traps.filter(t => t.course === course.slug && t.status === 'verified')
  const punish = mine.filter(t => t.kind !== 'counter').map(t => 'trap:' + t.id)
  const counter = mine.filter(t => t.kind === 'counter').map(t => 'trap:' + t.id)
  const ends = Object.keys(course.ends || {}).filter(k => course.ends[k]?.e).map(k => 'end:' + k)
  return { recall, mandatory, punish, counter, ends }
}

export async function renderSection (box, course) {
  await loadCss('css/play.css')
  clear(box)
  const [set, items, logs, supports] = await Promise.all([loadTraps(), store.ready.then(() => store.all('item')).catch(() => []), store.all('log').catch(() => []), examSupportsSlug()])
  const I = courseItems(course, set.traps)
  const mine = new Set([...I.recall, ...I.punish, ...I.counter, ...I.ends])
  const lvl = new Map(items.map(i => [i.id, i.level || 0]))
  const st = { n: 10 }

  // --- config card -------------------------------------------------------------------------------------------------------
  const link = h('a.btn.primary.pl-exam-start', { href: '' }, icon('play'), 'ابدأ الاختبار')
  const setHref = () => { link.href = '#/exam?slug=' + course.slug + '&n=' + st.n }
  const seg = h('div.seg.sm.pl-exam-n', { role: 'radiogroup', 'aria-label': 'عدد الأسئلة' }, LENGTHS.map(n => h('button', {
    type: 'button', role: 'radio', dataset: { v: String(n) }, 'aria-checked': String(n === st.n),
    onclick: () => { st.n = n; seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.v === n))); setHref() }
  }, num(n) + ' سؤال')))
  setHref()
  const row = (ic, label, n, hint) => h('li', { dataset: { kind: label } }, icon(ic), h('span', h('b', label), ' ', h('small.muted', hint)), h('b.pl-n', num(n)))
  box.append(h('div.pl-exam',
    h('section.pl-card.pl-exam-cfg',
      h('h3', icon('clipboard'), 'امتحان عملي على هالافتتاح'),
      h('p', 'اختبار مختلط: أسئلة بدون تلميحات وبدون شرح، وكل جواب بيتسجّل بتقدّمك. بيمتحنك على أربع أشياء:'),
      h('ul.pl-exam-in',
        row('target', 'استرجاع مواقف', I.recall.size, 'نقلتك من الذاكرة بمواقف المسارات الموثّقة'),
        row('bolt', 'فخاخ تعاقبها', I.punish.length, 'غلطات الخصم الموثّقة بالمحرك'),
        row('shield', 'فخاخ مضادة تتجنّبها', I.counter.length, 'نقلات لازم ما تلعبها'),
        row('bulb', 'فهم وضعيات النهاية', I.ends.length, 'خطة بعد الافتتاح')),
      h('div.fld', h('span', 'عدد الأسئلة'), seg),
      h('div.pl-exam-act', link, h('a.btn', { href: '#/train/understand?slug=' + course.slug }, icon('bulb'), 'تمرّن على الفهم أول')),
      supports ? null : h('p.small.muted.pl-exam-note', icon('info'), ' شاشة الاختبار الشامل بتاخد الافتتاحيات من ريبرتوارك أو من «اختيار افتتاحيات» — اختار «', course.name, '» هناك إذا ما اتفلتر لحاله.')),
    results(), readiness()))

  // --- past results ---------------------------------------------------------------------------------------------------------
  function results () {
    const mixed = logs.filter(l => l.mode === 'mixed' && mine.has(l.item)).sort((a, b) => (a.at < b.at ? -1 : 1))
    const sec = h('section.pl-card.pl-exam-res', { dataset: { n: String(mixed.length) } }, h('h3', icon('chart'), 'نتائجك السابقة بهالافتتاح'))
    if (!mixed.length) { sec.append(h('p.muted.pl-exam-none', 'لسا ما عملت اختبار لهالافتتاح')); return sec }
    const days = new Map()
    for (const l of mixed) { const k = dayKey(l.at); const d = days.get(k) || { n: 0, ok: 0 }; d.n++; if (l.ok) d.ok++; days.set(k, d) }
    const okAll = mixed.filter(l => l.ok).length
    sec.append(h('div.kpis', h('div.kpi', h('b', num(mixed.length)), h('small', 'سؤال أجبته')), h('div.kpi', h('b', pct(okAll / mixed.length)), h('small', 'نسبة الصح')), h('div.kpi', h('b', num(days.size)), h('small', 'يوم امتحنت فيه'))),
      h('ul.pl-days', [...days].slice(-8).reverse().map(([k, d]) => h('li', h('span', new Date(k).toLocaleDateString('ar', { numberingSystem: 'latn' })), h('div.bar', h('i', { style: { width: (d.ok / d.n * 100) + '%' } })), h('b', num(d.ok) + ' / ' + num(d.n))))),
      h('p.small.muted', 'مجمّعة حسب اليوم من سجل أسئلة «اختبار شامل» اللي كانت على مواقف وفخاخ هالافتتاح.'))
    return sec
  }

  // --- readiness (measured) --------------------------------------------------------------------------------------------------
  function readiness () {
    const meter = (label, ok, total, hint, k) => h('div.pl-ready', { dataset: { k, ok: String(ok), total: String(total) } },
      h('div.pl-ready-h', h('b', label), h('span', total ? num(ok) + ' / ' + num(total) + ' (' + pct(ok / total) + ')' : 'ما في عناصر')),
      h('div.bar', h('i', { style: { width: (total ? ok / total * 100 : 0) + '%' } })), h('small.muted', hint))
    const mand = [...I.mandatory]; const trapsEx = I.punish; const ends = I.ends
    const recalled = mand.filter(id => (lvl.get(id) || 0) >= 3).length
    const exec = trapsEx.filter(id => (lvl.get(id) || 0) >= 5).length
    const endsDone = ends.filter(id => (lvl.get(id) || 0) >= 3).length
    return h('section.pl-card.pl-exam-ready', h('h3', icon('target'), 'جاهزيتك (مقاسة من تدريبك)'),
      meter('مواقف المنهج الإجباري', recalled, mand.length, 'مواقف بمستوى «' + mastery.LEVELS_AR[3] + '» أو أعلى', 'mandatory'),
      meter('فخاخ نفّذتها', exec, trapsEx.length, 'فخاخ بمستوى «' + mastery.LEVELS_AR[5] + '»', 'traps'),
      meter('وضعيات نهاية فهمتها', endsDone, ends.length, 'وضعيات بمستوى «' + mastery.LEVELS_AR[3] + '» أو أعلى', 'ends'),
      h('p.small.muted', 'هاي أرقام فعلية من سجلك — مو تقدير لتصنيفك.'))
  }
}

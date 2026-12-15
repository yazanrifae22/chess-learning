// #/train (hub of all training modes) and #/train/:mode (one mode, loaded from js/views/modes/<mode>.js).
// Mode module contract: see js/views/modes/_session.js.
import { h, icon, chip, num, pct, optional, clear } from '../core/ui.js'
import { traps as loadTraps } from '../core/data.js'
import { store } from '../core/store.js'
import * as mastery from '../core/mastery.js'
import { loadCss, loadScope, saveScope, pickTraps, countFor, BANDS, SIZES } from './modes/_session.js'

const SKILL_AR = Object.fromEntries(mastery.SKILLS.map((k, i) => [k, mastery.SKILLS_AR[i]]))
SKILL_AR.view = 'الفهم'; SKILL_AR.all = 'كل المهارات'

// The static table of the twelve modes (+ radar, featured). `mod` = js/views/modes/<id>.js (probed with optional()).
export const TABLE = [
  { id: 'learn', title: 'تعلّم', desc: 'اقرأ المسار نقلة نقلة مع شرح كل نقلة والفخاخ يلي فيه.', icon: 'book', skill: 'view', href: '#/openings', counts: 'lines' },
  { id: 'guided', title: 'تدريب موجّه', desc: 'العب المسار بنفسك وإلك تلميحات وتصحيح فوري.', icon: 'play', skill: 'recall', href: '#/openings', counts: 'lines' },
  { id: 'exam', title: 'اختبار حفظ', desc: 'العب المسار من الذاكرة بلا تلميحات. نقلة المنهج بالضبط.', icon: 'clipboard', skill: 'recall', href: '#/openings', counts: 'lines' },
  { id: 'hunter', title: 'صيّاد الفخاخ', desc: 'في ضربة هون ولا لأ؟ ميّز الضربة الحقيقية من الوضعية الخادعة.', icon: 'search', skill: 'recognition', mod: true },
  { id: 'punish', title: 'عاقب الغلطة', desc: 'الخصم غلط — لاقي النقلات يلي بتعاقبه وكمّل الخط.', icon: 'bolt', skill: 'execution', mod: true },
  { id: 'tactic', title: 'ضربة بنقلة', desc: 'الخصم غلط بالافتتاح — لاقي ضربة بنقلة وحدة: شوكة حصان على الملك والوزير، أو مات.', icon: 'bolt', skill: 'execution', mod: true },
  { id: 'escape', title: 'اهرب من الفخ', desc: 'دورك وفي فخ ضدك. لاقي النقلة الآمنة قبل ما تقع.', icon: 'shield', skill: 'defense', mod: true },
  { id: 'setup', title: 'انصب الفخ', desc: 'العب نقلات الإعداد من الذاكرة وشوف إذا الخصم بيقع.', icon: 'trap', skill: 'recall', mod: true },
  { id: 'opponent', title: 'خصم عشوائي', desc: 'العب ضد خصم بيردّ متل لاعبين حقيقيين بمستواك.', icon: 'shuffle', skill: 'recognition', mod: true },
  { id: 'understand', title: 'افهم الوضعية', desc: 'وضعية بعد الافتتاح: شو الخطة المناسبة؟', icon: 'bulb', skill: 'strategy', mod: true },
  { id: 'continue', title: 'كمّل اللعب ضد المحرك', desc: 'كمّل من نهاية المسار ضد المحرك وحوّل أفضليتك.', icon: 'swords', skill: 'conversion', mod: true },
  { id: 'survival', title: 'نجاة بالافتتاح', desc: 'كمّل أطول وقت ممكن بلا ما تغلط ضد خصم عشوائي.', icon: 'heart', skill: 'defense', mod: true },
  { id: 'mixed', title: 'اختبار شامل', desc: 'أسئلة مختلطة من كل الافتتاحيات والمهارات.', icon: 'medal', skill: 'all', href: '#/exam' }
]
const RADAR = { id: 'radar', title: 'رادار الفخاخ', desc: 'شوف الوضعية 10 ثواني وميّز النمط — أو قول إنها وضعية عادية. ميّز بالعين مو بالحساب.', icon: 'target', skill: 'recognition', mod: true, featured: true }
const OWN = new Set(['hunter', 'punish', 'escape', 'setup', 'radar'])
const modUrl = id => new URL('./modes/' + id + '.js', import.meta.url).href
const MODE_IDS = [...OWN, 'tactic', 'opponent', 'understand', 'continue', 'survival']

export async function mount (el, params, query) {
  await loadCss()
  const host = h('div.tn-host')
  el.append(host)
  if (params.mode) return mountMode(host, params.mode, query)
  return mountHub(host)
}

// ---- one mode -------------------------------------------------------------------------------------------------------
async function mountMode (host, id, query) {
  const mod = MODE_IDS.includes(id) ? await optional(modUrl(id)) : null
  if (!mod || typeof mod.mount !== 'function') {
    host.append(h('section.tn-wip-page',
      h('div.tn-wip-ico', icon('layers')),
      h('h1', MODE_IDS.includes(id) ? 'قيد البناء' : 'هالوضع مو موجود'),
      h('p', MODE_IDS.includes(id) ? 'هالوضع من التدريب لسا عم ينجهّز وبيوصل قريباً. بالوقت الحالي جرّب الأوضاع التانية.' : 'الرابط يلي فتحته مو لوضع تدريب معروف.'),
      h('div.tn-actions', h('a.btn.primary', { href: '#/train' }, icon('dumbbell'), 'كل أوضاع التدريب'), h('a.btn', { href: '#/openings' }, icon('book'), 'الافتتاحيات'))))
    return () => {}
  }
  const sub = h('div.tn-modehost')
  host.append(sub)
  const un = await mod.mount(sub, query || {})
  return () => { try { un?.() } catch (e) { console.error(e) } }
}

// ---- hub -----------------------------------------------------------------------------------------------------------
async function mountHub (host) {
  let alive = true
  const [set, mods] = await Promise.all([loadTraps(), Promise.all(MODE_IDS.map(id => optional(modUrl(id))))])
  const modOf = Object.fromEntries(MODE_IDS.map((id, i) => [id, mods[i]]))
  await store.ready
  const logs = await store.all('log').catch(() => [])
  let scope = await loadScope({})

  const root = h('section.tn-hub')
  host.append(root)
  const scopeBox = h('div.tn-scope')
  const featured = h('div.tn-featured')
  const grid = h('div.tn-grid')
  root.append(
    h('div.page-head', h('div', h('h1', 'التدريب'), h('p.sub', 'تمارين على الفخاخ وأخطاء الخصم — كل تمرين من تحليل المحرك وإحصائيات حقيقية، مو تخمين.'))),
    scopeBox, featured, grid)

  const accuracy = id => {
    const l = logs.filter(x => x.mode === id).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 20)
    return l.length ? { n: l.length, p: l.filter(x => x.ok).length / l.length } : null
  }

  async function counts () {
    const list = await pickTraps({ slugs: scope.slugs, set })
    const lines = scope.courses.filter(c => scope.slugs.includes(c.slug)).reduce((s, c) => s + (c.lines || 0), 0)
    const out = { _traps: list.length, _lines: lines }
    for (const t of TABLE.concat(RADAR)) {
      if (t.counts === 'lines') out[t.id] = lines
      else if (OWN.has(t.id)) out[t.id] = countFor(t.id, list)
      else if (t.mod && typeof modOf[t.id]?.available === 'function') {
        try { out[t.id] = await modOf[t.id].available(scope, set) } catch { out[t.id] = null }
      } else out[t.id] = null
    }
    return out
  }

  function card (t, c) {
    const m = modOf[t.id]
    const wip = t.mod && !(m && typeof m.mount === 'function')
    const meta = m?.meta || {}
    const title = meta.title || t.title
    const skill = SKILL_AR[meta.skill || t.skill] || ''
    const n = c[t.id]
    const acc = accuracy(t.id)
    const href = t.href || '#/train/' + t.id
    const empty = n === 0
    return h('article.tn-mc' + (t.featured ? '.feat' : '') + (wip ? '.wip' : ''), { dataset: { mode: t.id, count: n == null ? '' : String(n), wip: wip ? '1' : '0' } },
      h('div.tn-mc-ico', icon(meta.icon || t.icon)),
      h('div.tn-mc-b',
        h('h3', title),
        h('p', meta.desc || t.desc),
        h('div.tn-mc-chips',
          skill ? chip(skill, 'purple', 'layers') : null,
          wip ? chip('قيد البناء', 'warn', 'warn')
            : n == null ? null
              : chip(t.counts === 'lines' ? num(n) + ' مسار بالنطاق' : empty ? 'ما في تمارين بالنطاق' : num(n) + ' تمرين متاح', empty ? 'muted' : 'ok', empty ? 'info' : 'check'),
          acc ? chip('دقتك الأخيرة ' + pct(acc.p) + ' (آخر ' + num(acc.n) + ')', acc.p >= 0.8 ? 'ok' : acc.p >= 0.5 ? 'warn' : 'opp', 'chart') : null)),
      h('a.btn' + (wip || empty ? '' : '.primary') + '.tn-go', { href, 'aria-label': (wip ? 'قيد البناء: ' : 'ابدأ: ') + title }, icon(wip ? 'layers' : 'play'), wip ? 'قيد البناء' : t.href ? 'افتح' : 'ابدأ'))
  }

  async function render () {
    const c = await counts()
    if (!alive) return
    clear(featured); clear(grid)
    featured.append(card(RADAR, c))
    for (const t of TABLE) grid.append(card(t, c))
    renderScope(c)
  }

  function renderScope (c) {
    const seg = (name, items, cur, fn) => h('div.seg.sm', { role: 'radiogroup', 'aria-label': name }, items.map(([k, label]) =>
      h('button', { type: 'button', role: 'radio', dataset: { v: String(k) }, 'aria-checked': String(String(k) === String(cur)), onclick: () => fn(k) }, label)))
    const change = async patch => { await saveScope(patch); scope = await loadScope({}); render() }
    const custom = h('details.tn-custom', { open: scope.mode === 'custom' },
      h('summary', 'اختار الافتتاحيات'),
      h('div.tn-custom-g', scope.courses.map(co => {
        const on = scope.slugs.includes(co.slug) && scope.mode === 'custom'
        return h('button.tn-cc', { type: 'button', 'aria-pressed': String(on), dataset: { slug: co.slug }, onclick: () => {
          const cur = new Set(scope.mode === 'custom' ? scope.custom : scope.slugs)
          cur.has(co.slug) ? cur.delete(co.slug) : cur.add(co.slug)
          change({ scope: 'custom', slugs: [...cur] })
        } }, co.name)
      })))
    clear(scopeBox)
    scopeBox.append(
      h('div.tn-sc',
        h('div.fld', h('span', 'الافتتاحيات'), seg('الافتتاحيات', [['repertoire', scope.hasRepertoire ? 'مستودعي' : 'الأساسية'], ['all', 'كلها'], ['custom', 'مخصّص']], scope.mode, k => change({ scope: k, slugs: scope.mode === 'custom' ? scope.custom : scope.slugs }))),
        h('label.fld', h('span', 'مستوى الخصوم'), h('select.select', { 'aria-label': 'مستوى الخصوم', onchange: e => change({ band: +e.target.value }) }, BANDS.map(b => h('option', { value: b, selected: b === scope.band }, b + '+')))),
        h('div.fld', h('span', 'عدد التمارين'), seg('عدد التمارين', SIZES.map(n => [n, num(n)]), scope.n, k => change({ n: +k })))),
      h('p.tn-sc-sum', icon('info'), 'بالنطاق: ', h('b', num(scope.slugs.length)), ' افتتاح · ', h('b', num(c._traps)), ' فخ موثّق بالمحرك', h('small', ' — الفخاخ الضعيفة والمدحوضة ما بتظهر بالتمارين.')),
      custom)
  }

  await render()
  return () => { alive = false }
}

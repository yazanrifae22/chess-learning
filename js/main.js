// Shell + hash router. Each route lazily imports js/views/<module>.js which exports
//   mount(el, params, query) -> unmount()
// Optional: the returned unmount function may carry `.update(params, query) -> boolean`; when it returns true the
// router keeps the mounted view (same module) instead of re-mounting it (used by lesson.js for line/mode changes).
// A missing module or a module that throws falls back to the next candidate, then to views/_stub.js.
import { h, icon, sheet } from './core/ui.js'

// Route table: first path segment -> candidate modules (first that loads wins) + param names.
// Other engineers only add files in js/views/ — no router changes needed.
export const ROUTES = {
  '': { mods: ['home', 'openings'], params: [] },
  openings: { mods: ['openings'], params: ['slug'] },
  lesson: { mods: ['lesson'], params: ['slug', 'lineId'] },
  traps: { mods: ['traps'], params: ['id'] },
  train: { mods: ['train'], params: ['mode'] },
  analysis: { mods: ['analysis'], params: [] },
  exam: { mods: ['exam'], params: [] },
  review: { mods: ['review'], params: [] },
  games: { mods: ['games'], params: [] },
  progress: { mods: ['progress'], params: [] }
}

export const NAV = [
  { r: '', label: 'الرئيسية', icon: 'home', primary: true },
  { r: 'openings', label: 'الافتتاحيات', icon: 'book', primary: true },
  { r: 'traps', label: 'موسوعة الفخاخ', short: 'الفخاخ', icon: 'trap' },
  { r: 'train', label: 'التدريب', icon: 'dumbbell', primary: true },
  { r: 'analysis', label: 'التحليل', icon: 'board' },
  { r: 'exam', label: 'اختبار شامل', icon: 'medal' },
  { r: 'review', label: 'مراجعة اليوم', short: 'المراجعة', icon: 'calendar', primary: true },
  { r: 'games', label: 'مبارياتي', icon: 'trophy' },
  { r: 'progress', label: 'تقدّمي', icon: 'chart' }
]
const NAV_OF = { lesson: 'openings' }

export function parseHash (hash = location.hash) {
  const raw = hash.replace(/^#\/?/, '')
  const [path, qs = ''] = raw.split('?')
  const segs = path.split('/').filter(Boolean).map(s => { try { return decodeURIComponent(s) } catch { return s } })
  const head = segs[0] || ''
  const route = ROUTES[head] ? head : null
  const params = { _: segs.slice(1) }
  if (route != null) ROUTES[route].params.forEach((p, i) => { if (segs[i + 1] != null) params[p] = segs[i + 1] })
  const query = Object.fromEntries(new URLSearchParams(qs))
  return { route, head, params, query, path }
}

const view = document.getElementById('view')
let current = null // {mod, unmount}
let token = 0

async function load (name) {
  try {
    const m = await import('./views/' + name + '.js')
    return typeof m.mount === 'function' ? { m, name } : null
  } catch (err) {
    if (!/Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(String(err))) console.warn('[naqla] view "' + name + '" failed:', err)
    return null
  }
}

async function render () {
  const my = ++token
  view.classList.remove('busy'); view.removeAttribute('aria-busy') // a superseded navigation may have set it
  const r = parseHash()
  setActive(r.route == null ? null : (NAV_OF[r.route] ?? r.route))
  const candidates = r.route == null ? [] : ROUTES[r.route].mods

  // same module with an update hook → keep it mounted
  if (current?.unmount?.update && candidates.includes(current.name)) {
    try { if (current.unmount.update(r.params, r.query) === true) return } catch (e) { console.error(e) }
  }

  // on a slow connection the view's module can take seconds to arrive: say so instead of looking frozen
  const slow = setTimeout(() => { if (my === token) { view.classList.add('busy'); view.setAttribute('aria-busy', 'true') } }, 180)
  let found = null
  try {
    for (const name of candidates) { found = await load(name); if (found) break }
    if (my !== token) return
    if (!found) found = await load('_stub')
    if (my !== token) return
  } finally { clearTimeout(slow) }
  view.classList.remove('busy'); view.removeAttribute('aria-busy')

  try { current?.unmount?.() } catch (e) { console.error(e) }
  current = null
  view.replaceChildren()
  const host = h('div.view-host', { dataset: { view: found.name } })
  view.append(host)
  if (!r.query.keepScroll) window.scrollTo({ top: 0, behavior: 'instant' })
  view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter')
  try {
    const un = await found.m.mount(host, r.params, r.query, { route: r.route, notFound: r.route == null, path: r.path })
    if (my !== token) { try { un?.() } catch {} ; return }
    current = { name: found.name, unmount: typeof un === 'function' ? un : null }
  } catch (err) {
    console.error('[naqla] mount failed for', found.name, err)
    const stub = await load('_stub')
    if (my !== token) return
    host.replaceChildren()
    const un = stub?.m.mount(host, r.params, r.query, { route: r.route, error: err })
    current = { name: '_stub', unmount: typeof un === 'function' ? un : null }
  }
}

// ---- navigation chrome ----------------------------------------------------------------------------
const href = r => '#/' + r
function navLink (item, cls) {
  return h('a', { class: cls, href: href(item.r), dataset: { r: item.r } }, icon(item.icon), h('span', cls === 'tab' ? (item.short || item.label) : item.label))
}
function buildNav () {
  const top = document.getElementById('topnav')
  top.replaceChildren(...NAV.map(i => navLink(i, 'nav-a')))
  const bar = document.getElementById('tabbar')
  const more = h('button.tab.more', { type: 'button', 'aria-haspopup': 'dialog', onclick: openMore }, icon('more'), h('span', 'المزيد'))
  bar.replaceChildren(...NAV.filter(i => i.primary).map(i => navLink(i, 'tab')), more)
}
function openMore () {
  sheet('المزيد', body => {
    const list = h('div.more-list')
    for (const i of NAV.filter(n => !n.primary)) {
      list.append(h('a.more-item', { href: href(i.r), dataset: { r: i.r }, onclick: () => body.closest('dialog')?.close() }, icon(i.icon), h('span', i.label)))
    }
    body.append(list)
  })
}
function setActive (r) {
  document.querySelectorAll('[data-r]').forEach(a => {
    const on = r != null && a.dataset.r === r
    a.classList.toggle('active', on)
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current')
  })
  const moreOn = r != null && NAV.some(n => !n.primary && n.r === r)
  document.querySelector('.tab.more')?.classList.toggle('active', moreOn)
}

buildNav()
window.addEventListener('hashchange', render)
render()
// one-time, non-blocking start-up work (legacy progress migration, settings defaults) — optional module
import('./core/boot.js').then(m => m.boot?.()).catch(() => {})

// Tiny DOM helpers shared by every view: h(), icons, modal / bottom sheet, toast, bdi, number + eval formatting.

/** h('div.card#id', {class, style, on:{click}, onclick, dataset, html, attrs…}, ...children) */
export function h (sel, attrs, ...kids) {
  if (attrs == null || typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs)) {
    if (attrs !== undefined) kids.unshift(attrs)
    attrs = {}
  }
  const m = /^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i.exec(sel) || [null, sel, '']
  const el = (m[1] === 'svg' || m[1] === 'path') ? document.createElementNS('http://www.w3.org/2000/svg', m[1]) : document.createElement(m[1] || 'div')
  for (const part of (m[2] || '').match(/[.#][\w-]+/g) || []) {
    if (part[0] === '.') el.classList.add(part.slice(1)); else el.id = part.slice(1)
  }
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue
    if (k === 'class') String(v).split(/\s+/).filter(Boolean).forEach(c => el.classList.add(c))
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v)
    else if (k === 'dataset') Object.assign(el.dataset, v)
    else if (k === 'html') el.innerHTML = v
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn)
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v)
    else if (k in el && typeof v !== 'string' && !(el instanceof SVGElement)) el[k] = v
    else el.setAttribute(k, v === true ? '' : v)
  }
  add(el, kids)
  return el
}
function add (el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue
    if (Array.isArray(k)) add(el, k)
    else el.append(k instanceof Node ? k : document.createTextNode(String(k)))
  }
}
export const $ = (sel, root = document) => root.querySelector(sel)
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]
export const clear = el => { el.replaceChildren(); return el }

// ---- icons (24x24 stroke paths) --------------------------------------------------------------------
export const PATHS = {
  board: 'M3 3h18v18H3z M3 12h18 M12 3v18 M5 5h5v5H5z M14 14h5v5h-5z',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  chart: 'M4 20v-7m8 7V4m8 16V9',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.1',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  restart: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  right: 'M9 5l7 7-7 7', left: 'M15 5l-7 7 7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7',
  flip: 'M3 9l4-4 4 4M7 5v14m6-4 4 4 4-4M17 19V5',
  target: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 12h.2',
  medal: 'M19 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M7 14 5 22l7-3 7 3-2-8',
  bulb: 'M9 18c0-4-4-4-4-9a7 7 0 1 1 14 0c0 5-4 5-4 9zM10 22h4',
  eye: 'M2 12Q12-4 22 12 12 28 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  branch: 'M6 3v18M6 15q12 0 12-10m-4 4 4-5 4 5',
  shuffle: 'M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3',
  close: 'M5 5l14 14M5 19 19 5',
  home: 'M3 11 12 3l9 8M5 9v12h5v-6h4v6h5V9',
  trap: 'M12 2 2 21h20L12 2zM12 9v5m0 3.5h.1',
  dumbbell: 'M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12',
  search: 'M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
  clipboard: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M8 12l3 3 5-6',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2m-8 4h2',
  trophy: 'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4q0 5 4 5m8-5h4q0 5-4 5M12 14v4m-4 3h8',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.7l6.2-.9z',
  undo: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  shrink: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  play: 'M7 4v16l13-8z',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  gauge: 'M12 14l4-4M3.5 18a10 10 0 1 1 17 0z',
  check: 'M4 12l5 5L20 6',
  x: 'M6 6l12 12M6 18 18 6',
  warn: 'M12 3 2 21h20zM12 10v4m0 3h.1',
  info: 'M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20zM12 11v6m0-9.5h.1',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.1M3.5 12h.1M3.5 18h.1',
  shield: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z',
  swords: 'M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M9.5 17.5 21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14m6-12v14',
  layers: 'M12 3 2 8l10 5 10-5zM2 13l10 5 10-5',
  heart: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z'
}
/** icon('book') -> <svg class="ico"> element */
export function icon (name, cls = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', ('ico ' + cls).trim())
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.innerHTML = '<path d="' + (PATHS[name] || PATHS.info) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
  return svg
}

// ---- text helpers -----------------------------------------------------------------------------------
/** Chess notation is always LTR: bdi('Nf3') -> <bdi dir="ltr">Nf3</bdi> */
export const bdi = t => h('bdi', { dir: 'ltr', class: 'san' }, t)
export const bdiHTML = t => '<bdi dir="ltr" class="san">' + esc(t) + '</bdi>'
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

/** Render a trusted-but-sanitised rich string (coach text may contain <bdi>/<b>/<em>): returns a fragment.
 *  Only whitelisted inline tags survive; everything else becomes plain text. */
const RICH_OK = new Set(['BDI', 'B', 'STRONG', 'EM', 'I', 'BR', 'SPAN', 'SMALL'])
export function rich (str) {
  const frag = document.createDocumentFragment()
  if (str == null) return frag
  if (typeof str !== 'string') { frag.append(str instanceof Node ? str : String(str)); return frag }
  if (!str.includes('<')) { frag.append(str); return frag }
  const doc = new DOMParser().parseFromString('<body>' + str, 'text/html')
  const walk = (src, dst) => {
    for (const n of src.childNodes) {
      if (n.nodeType === 3) dst.append(n.textContent)
      else if (n.nodeType === 1) {
        if (RICH_OK.has(n.tagName)) {
          const e = document.createElement(n.tagName.toLowerCase())
          if (n.tagName === 'BDI') { e.dir = 'ltr'; e.className = 'san' } else if (n.getAttribute('dir')) e.dir = n.getAttribute('dir') === 'rtl' ? 'rtl' : 'ltr'
          walk(n, e); dst.append(e)
        } else walk(n, dst)
      }
    }
  }
  walk(doc.body, frag)
  return frag
}

const NF = new Intl.NumberFormat('ar', { numberingSystem: 'latn' })
/** Arabic-locale grouping with Western digits (as used on the old site). */
export const num = n => (n == null || Number.isNaN(n) ? '—' : NF.format(n))
export const pct = (x, digits = 0) => (x == null ? '—' : (x * 100).toFixed(digits) + '٪')
/** "1 نقلة / 2 نقلتين / 5 نقلات / 12 نقلة" */
export function plural (n, one, two, few, many) {
  if (n === 1) return one
  if (n === 2) return two
  if (n >= 3 && n <= 10) return num(n) + ' ' + few
  return num(n) + ' ' + many
}
export const movesCount = n => plural(n, 'نقلة واحدة', 'نقلتين', 'نقلات', 'نقلة')
export const linesCount = n => plural(n, 'مسار واحد', 'مساران', 'مسارات', 'مساراً')

/** fmtEval(evalFor(...)) -> "+0.4" / "+M3" / "غير معروف" (string) */
export const fmtEval = ev => (ev ? ev.text : 'غير معروف')
/** Pawn units from centipawns, signed, for loss displays: 120 -> "1.2" */
export const pawns = cp => (cp == null ? 'غير معروف' : (Math.abs(cp) / 100).toFixed(1))

// ---- toast ------------------------------------------------------------------------------------------
let toastBox
export function toast (msg, kind = 'info', ms = 2600) {
  if (!toastBox) { toastBox = h('div.toasts', { role: 'status', 'aria-live': 'polite' }); document.body.append(toastBox) }
  const t = h('div.toast.' + kind, msg)
  toastBox.append(t)
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300) }, ms)
  return t
}

// ---- modal / bottom sheet ---------------------------------------------------------------------------
/** modal(title, content, {sheet:false}) -> {el, body, close, closed:Promise} — content: Node | string | (body)=>void */
export function modal (title, content, { sheet = false, wide = false } = {}) {
  const body = h('div.dlg-body')
  const dlg = h('dialog.dlg' + (sheet ? '.sheet' : '') + (wide ? '.wide' : ''), { 'aria-label': title },
    h('div.dlg-head', h('h2', title), h('button.iconbtn', { type: 'button', 'aria-label': 'إغلاق', onclick: () => close() }, icon('close'))),
    body)
  if (typeof content === 'function') content(body, () => close())
  else if (content instanceof Node) body.append(content)
  else if (content != null) body.innerHTML = content
  document.body.append(dlg)
  let done
  const closed = new Promise(r => { done = r })
  const close = () => { if (dlg.open) dlg.close() }
  dlg.addEventListener('close', () => { dlg.remove(); done() })
  dlg.addEventListener('click', e => { if (e.target === dlg) close() })
  dlg.showModal()
  return { el: dlg, body, close, closed }
}
export const sheet = (title, content) => modal(title, content, { sheet: true })

/** Small chip <span class="chip k">text</span> */
export const chip = (text, k = '', ic = null, attrs = {}) => h('span', { ...attrs, class: ('chip ' + k).trim() }, ic && icon(ic), text)

/** Dots rating: ●●●○○ */
export function dots (n, max = 5, label = '') {
  return h('span.dots', { role: 'img', 'aria-label': label + ' ' + n + ' من ' + max },
    Array.from({ length: max }, (_, i) => h('i', { class: i < n ? 'on' : '' })))
}

/** Optional module import (feature detection): resolves null when the file is missing or fails. */
const optCache = new Map()
export function optional (path) {
  if (!optCache.has(path)) optCache.set(path, import(path).catch(() => null))
  return optCache.get(path)
}

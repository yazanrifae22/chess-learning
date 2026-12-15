// Course tab G — model games (data/games/<slug>.json) with an inline replay. Namespace: an-
import { Chess } from '../../../vendor/chess.js'
import { posId } from '../../core/ids.js'
import { LOSS_AR } from '../../core/data.js'
import { h, icon, chip, bdi, num, clear } from '../../core/ui.js'
import { loadCss, Replay, analysisHref, whiteEval } from '../analysis.js'
import { bookLength } from '../games.js'

const RESULT_AR = { '1-0': 'فاز الأبيض', '0-1': 'فاز الأسود', '1/2-1/2': 'تعادل', '*': 'غير منتهية' }
const EMPTY_AR = 'ما في مباريات نموذجية لهالافتتاح بهالنسخة'

export async function renderSection (box, course) {
  loadCss()
  box.replaceChildren(h('div.loading', 'عم نحمّل المباريات…'))
  let arr = []
  try {
    const r = await fetch(new URL('../../../data/games/' + encodeURIComponent(course.slug) + '.json', import.meta.url))
    arr = r.ok ? await r.json() : []
  } catch { arr = [] }
  arr = Array.isArray(arr) ? arr.filter(g => g && Array.isArray(g.moves) && g.moves.length) : []
  if (!arr.length) {
    box.replaceChildren(h('div.an-card.an-sec-games', { dataset: { empty: '1' } }, h('h3', icon('info'), EMPTY_AR), h('p.small.muted', 'فيك تستورد مبارياتك بنفسك من «مبارياتي».'), h('a.btn.sm', { href: '#/games' }, icon('trophy'), 'مبارياتي')))
    return
  }
  let open = null
  const list = h('ul.an-slist')
  const draw = () => {
    open?.replay?.destroy(); open = null
    clear(list)
    arr.forEach((g, i) => list.append(item(g, i)))
  }
  const item = (g, i) => {
    const li = h('li', { dataset: { game: g.id, idx: i } })
    const players = h('div.an-gname', bdi(g.white || '؟'), g.whiteElo ? h('small.muted', ' (' + num(g.whiteElo) + ')') : null, ' ضد ', bdi(g.black || '؟'), g.blackElo ? h('small.muted', ' (' + num(g.blackElo) + ')') : null)
    const year = /^\d{4}/.exec(g.date || '')?.[0]
    const toggle = h('button.btn.sm.primary', { type: 'button', 'aria-expanded': 'false', onclick: () => {
      if (open && open.id === g.id) { draw(); return }
      draw()
      const target = list.children[i]
      const sl = target.querySelector('.an-slot')
      open = { id: g.id, replay: start(sl, g, course) }
      target.querySelector('button.primary').textContent = 'سكّر المباراة'
      target.querySelector('button.primary').setAttribute('aria-expanded', 'true')
      target.querySelector('.an-sg').setAttribute('aria-current', 'true')
      target.scrollIntoView({ block: 'nearest' })
    } }, icon('play'), 'شغّل المباراة')
    li.append(h('div.an-sg', h('div.an-meta', players,
      h('small', [g.event, year, g.eco ? 'ECO ' + g.eco : null, g.source?.collection].filter(Boolean).join(' · '))),
    h('div.an-row', chip(RESULT_AR[g.result] || 'غير منتهية', 'muted'), toggle)), h('div.an-slot', { style: { marginTop: '8px' } }))
    return li
  }
  box.replaceChildren(h('section.an-sec-games',
    h('div.sec-intro', icon('trophy'), h('p', num(arr.length) + ' مباراة نموذجية لعبوها لاعبين أقوياء بهالافتتاح. اختار وحدة وتابعها نقلة نقلة — بنعلّم لك وين طلعت من النظرية.')),
    list))
  draw()
}

function start (host, g, course) {
  const ch = new Chess(); const ids = [posId(ch.fen())]
  for (const s of g.moves) { try { ch.move(s) } catch { break } ids.push(posId(ch.fen())) }
  const k = bookLength(course, ids, g.moves)
  const info = h('div')
  const rp = new Replay(host, {
    sans: g.moves, orientation: course.color || 'w', globalKeys: true,
    plyMark: i => (k > 0 && i === k - 1 ? { cls: 'mk-exit', kind: 'exit', badge: '⚑', title: 'آخر نقلة من النظرية' } : null),
    onPly: (p, ctx) => {
      const L = []
      const id = ids[p]; const pos = course.pos[id]
      if (ctx.step) {
        L.push(h('div', h('b', 'النقلة: '), bdi(ctx.step.san)))
        const m = course.pos[ids[p - 1]]?.m?.[ctx.step.san]
        if (m?.g) L.push(h('div.small', 'حكم قاعدة البيانات على هالنقلة: ' + LOSS_AR[m.g] + (m.l ? ' (خسارة ' + (m.l / 100).toFixed(1) + ' بيدق)' : '')))
      } else L.push(h('div.small.muted', 'الوضع الأول. الأسهم أو الأزرار للتنقّل، ومسافة للتشغيل.'))
      if (k > 0 && p === k) L.push(h('div.small', { style: { color: '#ffe08a' } }, '⚑ آخر نقلة من النظرية — النقلة الجاية برا خطوط الافتتاح.'))
      else if (k > 0 && p > k) L.push(h('div.small.muted', 'برا النظرية المحفوظة (طلعت المباراة بعد ' + num(k) + ' نقلة نصف).'))
      else if (k === 0) L.push(h('div.small.muted', 'هالمباراة ما بتمرّ بخطوط هالافتتاح المحفوظة من أول نقلة.'))
      if (pos?.e) { const ev = whiteEval(pos.e); L.push(h('div.small', 'حكم المحرك المخزّن: ', h('bdi', { dir: 'ltr' }, ev.text), ' — ' + ev.who + ' (من قاعدة البيانات — عمق ' + (ev.depth ?? 'غير معروف') + ')')) }
      else if (p > 0) L.push(h('div.small.muted', 'حكم المحرك لهالوضع: غير معروف (مو محفوظ).'))
      L.push(h('a.btn.sm', { href: analysisHref(g.moves.slice(0, p)) }, icon('board'), 'افتح بالتحليل'))
      clear(info); info.append(...L)
    }
  })
  rp.info.append(info)
  rp.root.dataset.book = String(k)
  return rp
}

// رادار الفخاخ — fast pattern recognition: look at a position (≤ 10 s, no moving pieces) and name the pattern, or say
// «ما في شي». After the answer the real pattern is drawn on the board. Skill: recognition.
import { Game } from '../../core/game.js'
import { h, icon, bdi, num } from '../../core/ui.js'
import { createSession, countFor, pickTraps, decoyOf, shuffle, sideToMove, arrowOf } from './_session.js'

export const meta = { id: 'radar', title: 'رادار الفخاخ', desc: 'شوف الوضعية 10 ثواني وميّز النمط — أو قول إنها وضعية عادية.', icon: 'target', skill: 'recognition', needsEngine: false }
export const SECONDS = 10
const NONE = '__none__'

export async function available (scope, set) { return countFor('radar', await pickTraps({ slugs: scope.slugs, set })) }

export function buildMix (list, n, rnd = Math.random) {
  const withDecoy = shuffle(list.filter(decoyOf), rnd)
  const want = Math.min(withDecoy.length, Math.ceil(n * 0.25))
  const decoys = withDecoy.slice(0, want)
  const used = new Set(decoys.map(t => t.id))
  const trig = shuffle(list.filter(t => !used.has(t.id)), rnd).slice(0, Math.max(0, n - decoys.length))
  const items = [...decoys.map(trap => ({ trap, kind: 'decoy' })), ...trig.map(trap => ({ trap, kind: 'trigger' }))]
  for (const trap of withDecoy.slice(want)) if (items.length < n) items.push({ trap, kind: 'decoy' })
  return shuffle(items, rnd)
}

export function mount (host, query) {
  return createSession(host, {
    meta, query, sticky: false, tagTitle: 'حسب النمط',
    emptyText: 'ما في فخاخ موثّقة بالمحرك بهالنطاق.',
    items: async S => { const p = await S.pool(null); return p.single ? [{ trap: p.list[0], kind: 'trigger' }] : buildMix(p.list, S.scope.n, S.rng) },
    play: (item, S) => play(item, S)
  })
}

function play ({ trap, kind }, S) {
  const decoy = kind === 'decoy'
  const fen = decoy ? trap.avoided.fen : trap.trigger.fen
  S.orient(sideToMove(fen))
  const game = new Game(fen)
  S.show(game, null, false)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const mechs = S.set.mechanisms || {}
  const keys = Object.keys(mechs)
  const correct = decoy ? NONE : (trap.mech.find(k => k !== 'material-win' && mechs[k]) || trap.mech.find(k => mechs[k]) || trap.mech[0])
  const others = shuffle(keys.filter(k => !trap.mech.includes(k)), S.rng)
  const lure = decoy ? trap.mech.find(k => mechs[k]) : null
  const opts = shuffle(decoy ? [lure, ...others.slice(0, 3)].filter(Boolean) : [correct, ...others.slice(0, 3)], S.rng).slice(0, 4)
  const label = k => (k === NONE ? 'ما في شي — وضعية عادية' : mechs[k] || k)
  S.prompt('شو النمط؟', reduced ? 'بلا حدّ زمني (إعداد تقليل الحركة)' : 'عندك ' + num(SECONDS) + ' ثواني تتأمّل الوضعية')

  // ---- timer ----------------------------------------------------------------------------------------------------------
  let answered = false; let paused = false; let elapsed = 0; let timedOut = false
  const bar = h('i'); const tbar = h('div.tn-timer', { role: 'progressbar', 'aria-label': 'الوقت المتبقي', 'aria-valuemin': 0, 'aria-valuemax': SECONDS, 'aria-valuenow': SECONDS }, bar)
  const pauseBtn = h('button.btn.sm.tn-pause', { type: 'button', 'aria-pressed': 'false', onclick: () => {
    paused = !paused
    pauseBtn.setAttribute('aria-pressed', String(paused))
    pauseBtn.replaceChildren(icon(paused ? 'play' : 'restart'), paused ? 'كمّل' : 'إيقاف مؤقت')
    cover(paused ? 'متوقّف مؤقتاً — كمّل لتشوف الوضعية' : null)
  } }, icon('restart'), 'إيقاف مؤقت')
  const cover = text => { S.covers.hidden = !text; S.covers.replaceChildren(text ? h('p', icon('eye'), text) : '') }
  if (!reduced) {
    S.setCtrl(h('div.tn-timerrow', tbar, pauseBtn))
    const tick = () => {
      if (answered) return
      if (!paused) {
        elapsed += 0.1
        const left = Math.max(0, SECONDS - elapsed)
        bar.style.width = (left / SECONDS * 100) + '%'
        tbar.setAttribute('aria-valuenow', left.toFixed(1))
        if (left <= 0) { timedOut = true; cover('انتهى الوقت — اختار اللي تذكّرته'); S.prompt('انتهى الوقت', 'اختار النمط'); return }
      }
      S.later(tick, 100)
    }
    S.later(tick, 100)
  } else S.bodyEl.append(h('p.tn-notimer', icon('info'), 'التايمر مطفي لأن إعداد «تقليل الحركة» شغّال.'))

  // ---- choices ----------------------------------------------------------------------------------------------------------
  const box = h('div.tn-choices', { role: 'group', 'aria-label': 'اختار النمط' })
  const btns = new Map()
  for (const k of [...opts, NONE]) {
    const b = h('button.tn-choice' + (k === NONE ? '.none' : ''), { type: 'button', dataset: { k }, onclick: () => answer(k) }, h('span.tn-ci'), h('span', label(k)))
    btns.set(k, b); box.append(b)
  }
  S.bodyEl.append(box)

  function answer (k) {
    if (answered) return
    answered = true
    cover(null)
    const ok = k === correct
    for (const [key, b] of btns) {
      b.disabled = true
      if (key === correct) { b.classList.add('right'); b.querySelector('.tn-ci').replaceChildren(icon('check')) }
      else if (key === k) { b.classList.add('wrong'); b.querySelector('.tn-ci').replaceChildren(icon('x')) }
    }
    tbar.hidden = true; pauseBtn.hidden = true
    // draw the real pattern
    const marks = []
    if (decoy) {
      const d = trap.avoided.decoy
      const a = arrowOf(fen, d.san, 'trap'); if (a) marks.push(a)
      if (d.refute?.[0]) { const g = new Game(fen); g.move(d.san); const r = arrowOf(g.fen, d.refute[0], 'threat'); if (r) marks.push(r) }
    } else {
      const g = new Game(fen); let n = 0
      trap.punish.slice(0, 6).forEach((san, i) => { const mv = g.move(san); if (mv && i % 2 === 0 && n < 3) marks.push({ t: 'arrow', from: mv.from, to: mv.to, k: 'combo', n: ++n }) })
      try { const mv = new Game(trap.before.fen).peek(trap.mistake); if (mv) marks.push({ t: 'sq', sq: mv.to, k: 'trap' }) } catch { /* no before */ }
    }
    S.board.mark('show', marks)
    const mechLabels = trap.mech.map(m => mechs[m] || m).join(' · ')
    if (ok) S.say('ok', decoy ? 'صح — وضعية عادية!' : 'صح! النمط: ' + label(correct), decoy
      ? h('p', 'شبيهة بفخ، بس الضربة المغرية ', bdi(trap.avoided.decoy.san), ' ما بتمشي هون.')
      : h('p', 'الأنماط بهالفخ: ', mechLabels, '.'))
    else S.say('bad', decoy ? 'هي وضعية عادية — ما في نمط' : 'مو هيك — النمط: ' + label(correct), decoy
      ? h('p', 'الضربة المغرية ', bdi(trap.avoided.decoy.san), ' (برتقالي) بتنردّ — الأسهم بتوضّح الرد.')
      : h('p', 'الأنماط بهالفخ: ', mechLabels, '. الغلطة (برتقالي) والخط (بنفسجي) معلّمين على الرقعة.'))
    if (!ok) S.shake()
    S.prompt(ok ? 'عين منيحة!' : 'انتبه للنمط', timedOut ? 'جاوبت بعد انتهاء الوقت' : '', 'wait')
    S.done({ ok, skill: 'recognition', tag: decoy ? 'وضعية عادية' : label(correct) })
  }
}

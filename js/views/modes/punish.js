// عاقب الغلطة — the opponent plays the trap's mistake; the student finds the punishing line (skill: execution).
import { Game } from '../../core/game.js'
import { h, bdi } from '../../core/ui.js'
import { createSession, punishLine, countFor, pickTraps, SIZE_AR, physical } from './_session.js'

export const meta = { id: 'punish', title: 'عاقب الغلطة', desc: 'الخصم غلط — لاقي النقلات يلي بتعاقبه وكمّل الخط.', icon: 'bolt', skill: 'execution', needsEngine: false }

export async function available (scope, set) { return countFor('punish', await pickTraps({ slugs: scope.slugs, set })) }

export function mount (host, query) {
  return createSession(host, {
    meta, query,
    emptyText: 'ما في فخاخ موثّقة بالمحرك بهالنطاق لهالتمرين.',
    items: async S => { const p = await S.pool(['trap', 'mistake']); return (p.single ? p.list : S.sample(p.list)).map(trap => ({ trap })) },
    play: ({ trap }, S) => play(trap, S)
  })
}

async function play (trap, S) {
  S.orient(trap.color)
  const game = new Game(trap.before.fen)
  S.show(game, null, false)
  S.prompt('استنى… الخصم عم يلعب', '', 'wait')
  await S.wait(750)
  const mv = S.playSan(game, trap.mistake)
  if (!mv) { S.say('warn', 'تعذّر تجهيز التمرين', 'جرّب التمرين التالي.'); S.setCtrl(S.nextBtn()); return }
  S.board.flash(mv.to, 'bad')
  S.say('info', 'الخصم غلط!', h('p', 'لعب ', bdi(mv.san), ' — ', physical(trap.before.fen, mv.san), '. هي الفرصة.'))
  S.setCtrl(S.hintBtn)
  const r = await punishLine(S, { trap, game, line: trap.punish, color: trap.color, maxStudent: 4, replies: trap.replies, firstPrompt: 'الخصم غلط — عاقبه' })
  if (!r) return
  S.prompt(r.ok ? 'عاقبته!' : 'هيك بتتعاقب الغلطة', '', 'wait')
  if (!r.alt) {
    const size = SIZE_AR[trap.size]
    if (r.ok) S.say('ok', r.mate ? 'كش مات — عاقبته!' : 'عاقبته صح!', size ? h('p', 'النتيجة بعد هالخط: ', h('b', size), trap.mateIn ? ' (مات بـ ' + trap.mateIn + ')' : '', ' حسب تحليل المحرك.') : '')
    else S.say('warn', 'هي كانت النقلة', h('p', 'شفت الخط كامل بالبطاقة تحت. ما انحسبت إلك كإتقان — جرّب مرة تانية بعدين.'))
  }
  S.done({ ok: r.ok, skill: 'execution', attempts: r.wrong, full: r.completed || r.alt || r.mate })
}

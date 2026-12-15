// اهرب من الفخ — the student is the potential victim: find a safe move; falling for the trap triggers a dramatic reveal (skill: defense).
import { Game } from '../../core/game.js'
import { h, bdi, rich } from '../../core/ui.js'
import { createSession, countFor, pickTraps, lossIn, lossAr, SIZE_AR, physical, arrowOf } from './_session.js'

export const meta = { id: 'escape', title: 'اهرب من الفخ', desc: 'دورك وفي فخ ضدك. لاقي النقلة الآمنة قبل ما تقع.', icon: 'shield', skill: 'defense', needsEngine: false }

export async function available (scope, set) { return countFor('escape', await pickTraps({ slugs: scope.slugs, set })) }

export function mount (host, query) {
  return createSession(host, {
    meta, query,
    emptyText: 'ما في فخاخ مضادة موثّقة بالمحرك بهالنطاق.',
    items: async S => { const p = await S.pool(['counter']); return (p.single ? p.list : S.sample(p.list)).map(trap => ({ trap })) },
    play: ({ trap }, S) => play(trap, S)
  })
}

/** Plays out what would have happened: the mistake, then the punishing line, with orange/purple overlays. */
async function demo (S, trap, game) {
  const mv = S.playSan(game, trap.mistake)
  if (mv) S.board.mark('trapsq', [{ t: 'sq', sq: mv.to, k: 'trap' }])
  await S.wait(1000)
  let n = 0
  await S.playout(game, trap.punish.slice(0, 8), {
    every: 850, layer: 'combo',
    mark: (m, i) => (i % 2 === 0 ? { t: 'arrow', from: m.from, to: m.to, k: 'combo', n: ++n } : null)
  })
}
const explain = trap => h('div',
  typeof trap.why === 'string' ? h('p', rich(trap.why)) : null,
  h('p', 'الغلطة: ', bdi(trap.mistake), ' ← الخصم بيرد ', bdi(trap.punish[0]), trap.punish.length > 1 ? [' وبعدين ', bdi(trap.punish.slice(1, 4).join(' ')), ' …'] : '',
    SIZE_AR[trap.size] ? [' — النتيجة: ', h('b', SIZE_AR[trap.size]), trap.mateIn ? ' (مات بـ ' + trap.mateIn + ')' : ''] : ''),
  h('p', 'الدفاع الصح: ', bdi(trap.defense), trap.defenses?.length > 1 ? [' (أو ', bdi(trap.defenses.slice(1, 3).map(d => d.s).join(' / ')), ')'] : ''))

async function play (trap, S) {
  S.orient(trap.color)
  const game = new Game(trap.before.fen)
  S.show(game, null, false)
  S.prompt('دورك — انتبه', 'في شي مخبّى بالوضعية. لاقي النقلة الآمنة.')
  let given = false
  const giveUp = () => { given = true; S.cancelMove() }
  S.setCtrl(S.btn('ما بعرف — فرجيني', 'eye', giveUp, 'hint'))
  let wrong = 0
  const goodMoves = new Set([trap.defense, ...(trap.defenses || []).map(d => d.s)])
  const fen0 = game.fen
  for (;;) {
    const mv = await S.nextMove(game)
    if (!mv) {
      if (given) { await reveal(false); return }
      return
    }
    const info = goodMoves.has(mv.san) ? { known: true, loss: lossIn(trap.defenses, trap.color, mv.san).loss ?? 0 } : await S.moveInfo(trap, fen0, mv.san)
    if (mv.san === trap.mistake) {
      S.shake(); S.board.flash(mv.to, 'bad')
      S.prompt('وقعت بالفخ!', '', 'alert')
      S.say('bad', 'وقعت بالفخ!', h('p', 'هي كانت الغلطة — شوف شو بيصير.'))
      S.setCtrl()
      await demo(S, trap, game)
      S.say('bad', 'هيك بتخسر', explain(trap))
      S.done({ ok: false, skill: 'defense', attempts: wrong + 1, hints: 0 })
      return
    }
    if (goodMoves.has(mv.san) || (info.known && info.loss <= 50)) {
      S.playSan(game, mv.san); S.board.flash(mv.to, 'ok')
      S.prompt('تفاديت الفخ!', '', 'wait')
      S.say('ok', 'تفاديت الفخ!', h('p', 'نقلتك ', bdi(mv.san), ' سليمة', goodMoves.has(mv.san) ? '' : ' حسب تحليل المحرك (' + lossAr(info.loss) + ')', '.'),
        h('p', 'لو لعبت ', bdi(trap.mistake), ' كان الخصم بيعاقبك بـ ', bdi(trap.punish[0]), '.'))
      S.board.mark('show', [arrowOf(fen0, trap.mistake, 'trap')].filter(Boolean).map(m => ({ ...m, k: 'threat' })))
      S.done({ ok: true, skill: 'defense', attempts: wrong, hints: 0 })
      S.setCtrl(S.nextBtn(), S.btn('شوف شو كان رح يصير', 'eye', async function () {
        this.disabled = true; S.board.mark('show', [])
        const g2 = new Game(fen0); S.show(g2, null, false)
        await demo(S, trap, g2)
        S.say('info', 'هيك كان رح يصير', explain(trap))
      }))
      return
    }
    // a legal move that is not the trap and not a verified defence
    S.board.flash(mv.to, 'bad')
    S.board.set(fen0, { animate: true })
    wrong++
    S.say('bad', 'مو الفخ… بس مو آمنة كمان', h('p', 'نقلتك ', bdi(mv.san), ' — ', info.known ? lossAr(info.loss) + ' حسب المحرك.' : 'ما عنا تحليل جاهز إلها وما هي من الدفاعات المحقّقة.'),
      wrong < 2 ? h('p.small', 'جرّب مرة تانية.') : '')
    if (wrong >= 2) { await reveal(true); return }
  }

  async function reveal (reset) {
    S.cancelMove()
    if (reset) S.board.set(fen0, { animate: true })
    S.board.mark('show', [arrowOf(fen0, trap.defense, 'move')].filter(Boolean))
    S.prompt('هاي النقلة الآمنة', '', 'wait')
    S.say('warn', 'النقلة الآمنة', h('p', bdi(trap.defense), ' — ', physical(fen0, trap.defense), '.'), explain(trap))
    S.done({ ok: false, skill: 'defense', attempts: wrong, hints: 3 })
  }
}

// صيّاد الفخاخ — «في ضربة هون؟» Real trigger positions mixed with look-alike positions where the strike does NOT work
// (traps.avoided.decoy). Skill: recognition. The trap name is never shown before the answer.
import { Game } from '../../core/game.js'
import { h, bdi } from '../../core/ui.js'
import { createSession, punishLine, soundMove, countFor, pickTraps, decoyOf, shuffle, lossAr, arrowOf, physical } from './_session.js'

export const meta = { id: 'hunter', title: 'صيّاد الفخاخ', desc: 'في ضربة هون ولا لأ؟ ميّز الضربة الحقيقية من الوضعية الخادعة.', icon: 'search', skill: 'recognition', needsEngine: false }

export async function available (scope, set) { return countFor('hunter', await pickTraps({ slugs: scope.slugs, set })) }

/** >= 30 % decoys when available; shuffled; one exercise per trap. */
export function buildMix (list, n, rnd = Math.random) {
  const withDecoy = shuffle(list.filter(decoyOf), rnd)
  const want = Math.min(withDecoy.length, Math.ceil(n * 0.3))
  const decoys = withDecoy.slice(0, want)
  const used = new Set(decoys.map(t => t.id))
  const trig = shuffle(list.filter(t => !used.has(t.id)), rnd).slice(0, Math.max(0, n - decoys.length))
  const items = [...decoys.map(trap => ({ trap, kind: 'decoy' })), ...trig.map(trap => ({ trap, kind: 'trigger' }))]
  for (const trap of withDecoy.slice(want)) if (items.length < n) items.push({ trap, kind: 'decoy' })
  return shuffle(items, rnd)
}

export function mount (host, query) {
  return createSession(host, {
    meta, query, tagTitle: 'حسب نوع الوضعية',
    emptyText: 'ما في فخاخ موثّقة بالمحرك بهالنطاق.',
    items: async S => { const p = await S.pool(['trap', 'mistake']); return p.single ? [{ trap: p.list[0], kind: 'trigger' }] : buildMix(p.list, S.scope.n, S.rng) },
    play: (item, S) => play(item, S)
  })
}

async function play ({ trap, kind }, S) {
  const decoy = kind === 'decoy'
  const fen = decoy ? trap.avoided.fen : trap.trigger.fen
  const color = trap.color
  S.orient(color)
  const game = new Game(fen)
  S.show(game, null, false)
  S.prompt('في ضربة هون؟', 'قرّر: في ضربة رابحة ولا لأ؟ (' + (color === 'w' ? 'دورك بالأبيض' : 'دورك بالأسود') + ')')
  const tag = decoy ? 'وضعية خادعة' : 'ضربة حقيقية'
  let answered = false
  const answer = async yes => {
    if (answered) return
    answered = true
    S.setCtrl(); S.board.allow(null)
    const right = yes === !decoy
    if (!decoy && !yes) {
      S.shake()
      S.board.mark('show', [arrowOf(fen, trap.punish[0], 'move')].filter(Boolean))
      S.prompt('في ضربة!', '', 'alert')
      S.say('bad', 'في ضربة هون!', h('p', 'الضربة: ', bdi(trap.punish[0]), ' — ', physical(fen, trap.punish[0]), '.'), h('p', 'الخط: ', bdi(trap.punish.slice(0, 5).join(' '))))
      return S.done({ ok: false, skill: 'recognition', tag })
    }
    if (!decoy && yes) {
      S.say('info', 'صح — في ضربة!', h('p', 'هلق العبها على الرقعة.'))
      S.setCtrl(S.hintBtn)
      const r = await punishLine(S, { trap, game, line: trap.punish, color, maxStudent: 1, replies: trap.replies, firstPrompt: 'العب الضربة' })
      if (!r) return
      S.prompt(r.ok ? 'عرفتها ولاقيتها' : 'عرفت إنو في ضربة بس ما لاقيتها', '', 'wait')
      if (!r.alt) S.say(r.ok ? 'ok' : 'warn', r.ok ? 'ممتاز — عرفتها ولاقيتها!' : 'عرفت إنو في ضربة بس ما لاقيتها', h('p', 'الضربة كانت ', bdi(trap.punish[0]), '.'))
      return S.done({ ok: r.ok, skill: 'recognition', tag, attempts: r.wrong })
    }
    const d = trap.avoided.decoy
    if (decoy && !yes) {
      S.prompt('صح — ما في ضربة', '', 'wait')
      S.board.mark('show', [arrowOf(fen, d.san, 'trap')].filter(Boolean))
      S.say('ok', 'صح! وضعية شبيهة بس الضربة ما بتمشي', h('p', 'الضربة المغرية ', bdi(d.san), ' ', lossAr(d.loss), ' — الخصم بيردّ بـ ', bdi((d.refute || []).slice(0, 4).join(' ')), '.'),
        h('p', 'هلق العب نقلة سليمة.'))
      S.setCtrl(S.hintBtn)
      S.prompt('العب نقلة سليمة', 'ما في ضربة — اختار النقلة المنطقية')
      const r = await soundMove(S, { trap, game, list: trap.avoided.best, color, decoy: d })
      if (!r) return
      if (r.ok) S.say('ok', 'كمان نقلتك سليمة!', h('p', 'نقلتك ', bdi(r.san), ' منيحة.'))
      return S.done({ ok: true, skill: 'recognition', tag, attempts: r.wrong })
    }
    // decoy answered «yes»: play it and see
    S.say('bad', 'ما في ضربة هون!', h('p', 'هي وضعية خادعة. جرّب تلعب الضربة يلي شايفها وبتشوف شو بيصير.'))
    S.prompt('العب الضربة يلي شايفها', '', 'alert')
    const r = await soundMove(S, { trap, game, list: trap.avoided.best, color, decoy: d, single: true })
    if (!r) return
    if (!r.decoyPlayed) S.say('info', 'نقلة منيحة، بس ما كان في ضربة', h('p', 'نقلتك ', bdi(r.san), ' سليمة، لكن الضربة المغرية ', bdi(d.san), ' ', lossAr(d.loss), '.'))
    return S.done({ ok: false, skill: 'recognition', tag })
  }
  S.setCtrl(
    S.btn('نعم', 'check', () => answer(true), 'yes big'),
    S.btn('لأ', 'x', () => answer(false), 'no big'))
}

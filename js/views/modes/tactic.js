// ضربة بنقلة — one-move tactics from opening positions (royal knight forks and mate in one).
// Data: data/tactics.json (built and re-verified by tools/build-tactics.mjs). The opponent plays a mistake; the student finds a move.
// Any accepted answer counts. One try: a wrong move shows the right move with the same explanation. Skill: execution.
// Learning records use the item id `tac:<id>`: they never touch trap mastery or course line progress.
import { Game } from '../../core/game.js'
import { h, bdi } from '../../core/ui.js'
import { PIECE_AR_DEF } from '../../core/pieces.js'
import { createSession, physical } from './_session.js'

export const meta = { id: 'tactic', title: 'ضربة بنقلة', desc: 'الخصم غلط بالافتتاح — لاقي ضربة بنقلة وحدة: شوكة حصان على الملك والوزير، أو مات.', icon: 'bolt', skill: 'execution', needsEngine: false }

export const LABEL = 'أمثلة تكتيكية من مواقف الافتتاح — مو نظرية، وما في إحصائية تكرار إلها'
const KIND_AR = { fork: 'شوكة حصان', mate: 'مات بنقلة' }
const dataUrl = new URL('../../../data/tactics.json', import.meta.url)
let loading = null
/** data/tactics.json (lazy, cached); an empty set while the file is missing. */
export function tactics () {
  loading ||= fetch(dataUrl).then(r => (r.ok ? r.json() : null)).catch(() => null).then(t => (t && Array.isArray(t.cards) ? t : { cards: [] }))
  return loading
}
const kindOf = q => (q?.kind === 'fork' || q?.kind === 'mate' ? q.kind : null)

export async function available (scope, set, query) {
  const kind = kindOf(query)
  return (await tactics()).cards.filter(c => scope.slugs.includes(c.slug) && (!kind || c.kind === kind)).length
}

export function mount (host, query) {
  return createSession(host, {
    meta, query, tagTitle: 'حسب النوع',
    emptyText: 'ما في أمثلة تكتيكية بهالنطاق.',
    items: async S => {
      const kind = kindOf(S.query)
      const all = (await tactics()).cards
      const one = /^[\w-]+$/.test(S.query.id || '') ? all.find(c => c.id === S.query.id) : null   // ?id=<card> deep link (tests, shared links)
      const list = one ? [one] : all.filter(c => S.scope.slugs.includes(c.slug) && (!kind || c.kind === kind))
      return S.sample(list).map(card => ({ card, itemId: 'tac:' + card.id, label: (S.courseName(card.slug) || card.slug) + ' · ' + KIND_AR[card.kind] }))
    },
    play: ({ card }, S) => play(card, S)
  })
}

/** The one-sentence explanation of an accepted answer, built from the verified squares only. */
export function explain (card, i) {
  const s = card.sq[i]
  if (card.kind === 'fork') {
    return h('p', 'الحصان على ', bdi(s.t), ': كش للملك على ', bdi(s.k), '، وعينه على الوزير على ', bdi(s.q), '. بأي ردّ بياخد الحصان الوزير، والصافي المحسوب ', String(s.g), ' نقاط عالأقل.')
  }
  return h('p', s.d ? 'مات بكش مزدوج: ' : 'مات: ', PIECE_AR_DEF[s.p], ' على ', bdi(s.t), ' — الملك على ', bdi(s.k), ' ما إله مهرب.')
}

function marks (card, i) {
  const s = card.sq[i]
  const out = [{ t: 'arrow', from: s.f, to: s.t, k: 'move' }, { t: 'arrow', from: s.t, to: s.k, k: 'threat' }, { t: 'sq', sq: s.k, k: 'key' }]
  if (card.kind === 'fork') out.push({ t: 'arrow', from: s.t, to: s.q, k: 'trap' }, { t: 'sq', sq: s.q, k: 'key' })
  return out
}

async function play (card, S) {
  S.orient(card.color)
  const game = new Game(card.fenBefore)
  S.show(game, null, false)
  S.note(LABEL)
  S.prompt('استنى… الخصم عم يلعب', '', 'wait')
  await S.wait(750)
  const mv = S.playSan(game, card.mistake)
  if (!mv) { S.say('warn', 'تعذّر تجهيز التمرين', 'جرّب التمرين التالي.'); S.setCtrl(S.nextBtn()); return }
  S.board.flash(mv.to, 'bad')
  S.say('info', 'الخصم غلط!', h('p', 'لعب ', bdi(mv.san), ' — ', physical(card.fenBefore, mv.san), '. فيه ضربة بنقلة وحدة.'))
  S.prompt('دورك — لاقي الضربة', 'اسحب القطعة أو اضغط عليها وبعدين على المربع')
  S.setHintSource(() => ({ fen: game.fen, san: card.answers[0] }))
  S.setCtrl(S.hintBtn)
  const fenBefore = game.fen
  const move = await S.nextMove(game)
  if (!move) return
  const hit = card.answers.indexOf(move.san)
  const ok = hit >= 0
  const show = ok ? hit : 0
  if (ok) S.playSan(game, move.san)
  else {
    S.board.flash(move.to, 'bad'); S.shake()
    S.board.set(fenBefore, { last: [mv.from, mv.to], animate: false })
    await S.wait(450)
    S.playSan(game, card.answers[0])
  }
  S.setHintSource(null)
  S.board.mark('combo', marks(card, show))
  S.prompt(ok ? 'صح!' : 'هي كانت الضربة', '', 'wait')
  if (ok) {
    S.board.flash(move.to, 'ok')
    S.say('ok', card.kind === 'mate' ? 'كش مات!' : 'ضربة حصان رابحة!', explain(card, show),
      hit > 0 ? h('p.small', 'في نقلة تانية بنفس الفكرة: ', bdi(card.answers[0]), '. نقلتك ', bdi(move.san), ' مقبولة كمان.') : null)
  } else {
    S.say('warn', 'هي النقلة الصح', h('p', 'النقلة: ', bdi(card.answers[0]), '.'), explain(card, 0), h('p.small', 'نقلتك ', bdi(move.san), ' ما بتعطي هالضربة.'))
  }
  S.done({ ok, skill: 'execution', tag: KIND_AR[card.kind], attempts: ok ? 0 : 1, full: true, card: false })
}

// انصب الفخ — the student plays their own setup moves from memory (the opponent's are automatic). At the critical moment the
// opponent's move is SAMPLED from the measured frequency at the student's band. Skills: recall (setup) + execution (punishment).
import { Game } from '../../core/game.js'
import { h, bdi, num, pct } from '../../core/ui.js'
import { createSession, punishLine, soundMove, countFor, pickTraps, freqAt, lossAr, arrowOf, physical } from './_session.js'

export const meta = { id: 'setup', title: 'انصب الفخ', desc: 'العب نقلات الإعداد من الذاكرة وشوف إذا الخصم بيقع.', icon: 'trap', skill: 'recall', needsEngine: false }
const LONG = 10 // setups longer than this start 6 plies before the critical position

export async function available (scope, set) { return countFor('setup', await pickTraps({ slugs: scope.slugs, set })) }

export function mount (host, query) {
  return createSession(host, {
    meta, query,
    emptyText: 'ما في فخاخ موثّقة بالمحرك بهالنطاق.',
    items: async S => { const p = await S.pool(['trap', 'mistake']); return (p.single ? p.list : S.sample(p.list.filter(t => t.setup?.length))).map(trap => ({ trap })) },
    play: ({ trap }, S) => play(trap, S)
  })
}

async function play (trap, S) {
  const color = trap.color; const full = trap.setup
  const long = full.length > LONG
  const startIdx = long ? full.length - 6 : 0
  const game = Game.fromMoves(full.slice(0, startIdx))
  S.orient(color)
  S.show(game, null, false)
  const f = freqAt(trap, S.scope.band)
  const p = f ? f.p : 0.5
  S.prompt('جاهز تنصب الفخ؟', 'العب نقلاتك من الذاكرة — نقلات الخصم بتنلعب لحالها.')
  S.bodyEl.append(h('div.tn-intro',
    h('p', 'بتلعب ', h('b', color === 'w' ? 'الأبيض' : 'الأسود'), '. الهدف توصل لوضعية الفخ وتشوف إذا الخصم بيغلط.'),
    long ? h('p.tn-warnline', 'الإعداد طويل (', num(full.length), ' نقلة) — بنبلّش من 6 نقلات قبل الفخ والنقلات الأولى انلعبت عنك.') : null,
    h('p.tn-chance', f
      ? ['بهالمستوى (', h('b', String(S.scope.band)), ')، ', h('b', num(f.k)), ' من ', h('b', num(f.n)), ' لعبوا الغلطة (', pct(f.p, 1), ').']
      : [h('b', 'التكرار غير معروف'), ' بهالمستوى (عيّنة أقل من 30 مباراة) — رح نعتبرها 50/50.'])))
  await new Promise(res => S.setCtrl(S.btn('ابدأ', 'play', () => res(), 'primary start')))
  S.bodyEl.replaceChildren()
  S.t0 = Date.now()
  S.setCtrl(S.hintBtn)

  let misses = 0; let revealed = false; let wrongTotal = 0
  for (let i = startIdx; i < full.length; i++) {
    const mine = (i % 2 === 0) === (color === 'w')
    const expected = full[i]
    if (!mine) {
      S.prompt('الخصم عم يلعب…', '', 'wait')
      await S.wait(600)
      S.playSan(game, expected)
      continue
    }
    S.setHintSource(() => ({ fen: game.fen, san: expected }))
    S.prompt('نقلة الإعداد رقم ' + num(Math.floor(i / 2) + 1), 'من الذاكرة — لازم نقلة الخطة بالضبط')
    let tries = 0; let missedThis = false; let forced = false
    for (;;) {
      const fenBefore = game.fen; const last = game.history().at(-1)
      const mv = await S.nextMove(game)
      if (!mv) return
      if (mv.san === expected) { S.playSan(game, mv.san); S.board.flash(mv.to, 'ok'); break }
      const info = await S.moveInfo(trap, fenBefore, mv.san)
      S.board.flash(mv.to, 'bad')
      S.board.set(fenBefore, { last: last ? [last.from, last.to] : null, animate: true })
      tries++; wrongTotal++
      if (!missedThis) { missedThis = true; misses++ }
      if (forced) { S.say('warn', 'العب النقلة المعلّمة', 'لازم نكمّل بخطة الفخ.'); continue }
      const sound = info.known && info.loss <= 50
      if (tries >= 2) {
        revealed = true; forced = true
        S.board.mark('hint', [arrowOf(fenBefore, expected, 'move')].filter(Boolean))
        S.say('warn', 'نقلة الخطة', h('p', bdi(expected), ' — ', physical(fenBefore, expected), '. العبها لنكمّل.'))
      } else {
        S.say('bad', sound ? 'سليمة شطرنجياً — بس مو نقلة هالفخ' : 'مو نقلة الخطة', h('p', 'نقلتك ', bdi(mv.san), info.known ? ' (' + lossAr(info.loss) + ')' : ' (ما عنا تحليل إلها)', '. هون المطلوب نقلة خطة الفخ بالضبط — هاد تمرين حفظ.'), h('p.small', 'جرّب مرة تانية.'))
      }
    }
    S.board.mark('hint', [])
  }
  S.setHintSource(null)
  const recallOk = !revealed
  // ---- the critical moment: the opponent's move is sampled from the measured frequency ------------------------------
  S.prompt('الخصم عم يفكّر…', f ? 'احتمال الغلطة بمستواه ' + pct(f.p, 1) : 'التكرار غير معروف — 50/50', 'wait')
  S.board.allow(null)
  await S.wait(1100)
  const falls = S.rng() < p
  if (falls) {
    const mv = S.playSan(game, trap.mistake)
    S.board.flash(mv.to, 'bad')
    S.say('info', 'الخصم وقع بالفخ!', h('p', 'لعب ', bdi(trap.mistake), '. هلق عاقبه.'))
    S.setCtrl(S.hintBtn)
    const r = await punishLine(S, { trap, game, line: trap.punish, color, maxStudent: 4, replies: trap.replies, firstPrompt: 'الخصم غلط — عاقبه' })
    if (!r) return
    S.prompt(r.ok ? 'عاقبته!' : 'هيك بتتعاقب الغلطة', '', 'wait')
    S.done({ ok: recallOk && r.ok, skill: 'recall', attempts: wrongTotal + r.wrong, full: r.completed || r.alt || r.mate, events: [{ skill: 'recall', ok: recallOk }, { skill: 'execution', ok: r.ok, attempts: r.wrong }] })
    return
  }
  // the opponent avoids the trap
  const def = trap.defense
  const mv = S.playSan(game, def)
  if (!mv) { S.say('warn', 'الخصم لعب دفاع سليم', 'ما قدرنا نكمّل.'); return S.done({ ok: recallOk, skill: 'recall', events: [{ skill: 'recall', ok: recallOk }] }) }
  const best = trap.avoided?.best
  S.say('info', 'الخصم ما وقع — لعب ' + def, h('p', 'هالمرة دافع صح. هيك بيصير أحياناً: الفخ بينجح بنسبة، مو دايماً.'),
    typeof trap.recover === 'string' ? h('p', trap.recover) : '',
    best?.length ? h('p', 'أفضل نقلاتك هلق حسب المحرك: ', bdi(best.map(b => b.s).join(' / ')), '.') : h('p', 'أفضل نقلاتك هلق: غير معروف.'))
  S.prompt('العب نقلة سليمة', 'الخطة ما نجحت — كمّل بنقلة منطقية')
  S.setCtrl(S.hintBtn)
  let r = { ok: true, wrong: 0 }
  if (best?.length) {
    r = await soundMove(S, { trap, game, list: best, color })
    if (!r) return
    if (r.ok) S.say('ok', 'نقلة سليمة', h('p', 'نقلتك ', bdi(r.san), ' منيحة — هيك بتتصرّف لما الفخ ما ينجح.'))
  }
  S.done({ ok: recallOk, skill: 'recall', attempts: wrongTotal, events: [{ skill: 'recall', ok: recallOk }] })
}

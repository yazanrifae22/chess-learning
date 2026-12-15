// نجاة بالافتتاح — streak game on top of the random-opponent engine (opponent.js): three lives, no retries, the opponent gets
// tougher every completed line (club → trap-aware → advanced), counter-trap positions are steered into when the path allows.
// Score = student decisions answered correctly in a row; the best score is kept in store (meta / survival-best).
import { PlayApp, available as availableOf, ring, kpi, lineThrough, moveNo } from './opponent.js'
import { h, icon, bdi, num, pct } from '../../core/ui.js'
import { store } from '../../core/store.js'
import { PROFILES } from '../../core/opponent.js'
import { lossAr } from './_session.js'

export const meta = { id: 'survival', title: 'نجاة بالافتتاح', desc: 'كمّل أطول وقت ممكن بلا ما تغلط ضد خصم عشوائي.', icon: 'heart', skill: 'defense', needsEngine: false }
export const available = availableOf

export const LADDER = ['club', 'trapaware', 'advanced']
export const BEST_KEY = 'survival-best'
const pick = a => a[Math.floor(Math.random() * a.length)]

class SurvivalApp extends PlayApp {
  /** A random verified line of a random course in scope (the exercise "start"). */
  async pickLine () {
    for (let i = 0; i < 6; i++) {
      const slug = pick(this.courses).slug
      const { course, stats } = await this.courseData(slug)
      const lines = (course?.lines || []).filter(l => l.status === 'verified')
      if (lines.length) return { slug, course, stats, line: pick(lines) }
    }
    return null
  }

  steerFn (line) {
    return (R, node) => {
      const cands = Object.entries(node.m || {}).filter(([san, m]) => m.r === 'o' && m.t && R.game.peek(san) &&
        (R.course.pos[m.t]?.tb || []).some(id => { const t = this.trapMap.get(id); return t && t.kind === 'counter' && t.status === 'verified' && t.color === R.color }))
      if (cands.length && Math.random() < 0.7) { R.steered = (R.steered || 0) + 1; return pick(cands)[0] }
      const ply = R.game.history().length
      if (line && line.keys[ply] === R.game.id && line.moves[ply] && Math.random() < 0.5) return line.moves[ply]
      return null
    }
  }

  async survivalLoop () {
    const sh = this.sh
    this.lives = 3; this.run = 0; this.bestRun = 0; this.completed = 0; this.over = false; this.rounds = []; this.missed = []
    this.record = false
    while (this.alive && this.lives > 0) {
      const pk = await this.pickLine()
      if (!pk || !this.alive) break
      const profile = LADDER[Math.min(this.completed, LADDER.length - 1)]
      this.profile = profile
      const R = await this.playRound({
        slug: pk.slug, course: pk.course, stats: pk.stats, profile, retry: 0, line: pk.line, steer: this.steerFn(pk.line),
        onOk: () => { this.run++; this.bestRun = Math.max(this.bestRun, this.run); this.popRun = true; this.renderStat() },
        onMiss: d => {
          if (this.lives <= 0) return
          this.lives--; this.run = 0; this.lostIdx = this.lives
          this.missed.push({ slug: pk.slug, pid: d.pid, san: d.san, expected: d.expected, kind: d.kind, loss: d.loss, trapId: d.trapId || null, ply: d.ply })
          this.renderStat(); sh.root.classList.add('pl-hit'); sh.later(() => sh.root.classList.remove('pl-hit'), 700)
          if (this.lives <= 0) this.stopNow()
        }
      })
      if (!R) return
      this.rounds.push(R)
      if (R.end?.reason === 'stopped' || this.lives <= 0) break
      this.completed++
      await this.interlude(R)
    }
    this.over = true
    await Promise.all(this.pending.splice(0))
    await this.finish()
  }

  interlude (R) {
    const sh = this.sh
    const next = LADDER[Math.min(this.completed, LADDER.length - 1)]
    const harder = this.completed < LADDER.length
    sh.board.allow(null)
    sh.prompt('خلصت الخط!', 'الأرواح: ' + this.lives + ' من 3 — السلسلة: ' + this.run, 'wait')
    sh.say('ok', 'كملت الخط بسلام', h('p', R.end?.reason === 'left' ? 'الخصم طلع عن التحضير بالنقلة ' + num(R.end.n) + '.' : 'وصلنا لنهاية التحضير.'),
      h('p', icon('bolt'), ' الخط الجاي: ', h('b', PROFILES[next].ar), harder ? ' — أصعب من اللي قبله.' : '.'))
    return new Promise(res => sh.setCtrl(sh.btn('الخط التالي', 'left', () => res(), 'primary next pl-next')))
  }

  async finish () {
    const sh = this.sh
    const prev = (await store.get('meta', BEST_KEY).catch(() => null))?.best || 0
    this.record = this.bestRun > prev
    if (this.record) await store.put('meta', BEST_KEY, { best: this.bestRun, at: new Date().toISOString() })
    const best = Math.max(prev, this.bestRun)
    const dec = this.rounds.flatMap(r => r.decisions)
    const okN = dec.filter(d => d.ok).length + this.rounds.reduce((s, r) => s + r.traps.filter(t => t.ok).length, 0)
    const total = dec.length + this.rounds.reduce((s, r) => s + r.traps.length, 0)
    const stopped = this.rounds.at(-1)?.end?.reason === 'stopped' && this.lives > 0
    const row = x => h('li', { dataset: { pos: x.pid } },
      h('span.pl-rv', h('b', 'النقلة ' + num(moveNo(x.ply || 1))), x.trapId ? [' — فاتتك ضربة ', h('a', { href: '#/traps/' + x.trapId }, 'فخ الخصم')] : [' — لعبت ', bdi(x.san), ' والتحضير ', bdi(x.expected), x.kind === 'weak' && x.loss != null ? h('small', ' (' + lossAr(x.loss) + ')') : null]),
      h('a.sm', { href: '#/lesson/' + x.slug + (lineOf(this, x) ? '/' + lineOf(this, x).id : '') + '?mode=guided' }, icon('book'), 'ادرسها'))
    const sum = h('div.tn-sum.pl-sum.pl-surv-sum', { dataset: { score: String(this.bestRun), best: String(best), record: String(this.record), lives: String(this.lives), lines: String(this.completed) } },
      h('div.tn-sum-h', ring(okN, total, 'قرارات صح ' + okN + ' من ' + total),
        h('div', h('h2', icon(stopped ? 'check' : 'heart'), stopped ? 'وقّفت الجلسة' : 'خلصت الأرواح'),
          h('p.muted', this.record ? 'رقم قياسي جديد عندك!' : 'أحسن نتيجة عندك: ' + num(best)))),
      h('div.pl-score', h('b', num(this.bestRun)), h('small', 'أطول سلسلة قرارات صح ورا بعض')),
      h('div.kpis', kpi(num(this.completed), 'خطوط كملتها'), kpi(total ? pct(okN / total) : '—', 'دقتك'), kpi(num(best), 'أحسن نتيجة', this.record ? 'ok' : ''), kpi(PROFILES[this.profile].ar.replace('خصم ', ''), 'آخر مستوى')),
      this.missed.length ? h('div.tn-missed.pl-review', h('h3.mini', 'مواقف تدرّب عليها (' + num(this.missed.length) + ')'), h('ul', this.missed.map(row))) : h('p.tn-clean', icon('check'), 'ما غلطت ولا مرة.'),
      h('div.tn-actions',
        h('button.btn.primary.pl-again', { type: 'button', onclick: () => { sum.remove(); sh.main.hidden = false; this.setup() } }, icon('restart'), 'جرّب مرة تانية'),
        h('a.btn', { href: '#/train/opponent' }, icon('shuffle'), 'تدرّب ضد خصم عشوائي'),
        h('a.btn', { href: '#/train' }, icon('dumbbell'), 'رجوع للتدريب')))
    sh.cancelMove(); sh.main.hidden = true
    sh.root.append(sum)
    window.scrollTo({ top: 0, behavior: 'instant' })
    const h2 = sum.querySelector('h2'); h2.tabIndex = -1; h2.focus({ preventScroll: true })
  }
}

const lineOf = (app, x) => { const r = app.rounds.find(r => r.slug === x.slug); return r ? lineThrough(r.course, x.pid) : null }

export function mount (host, query) {
  const app = new SurvivalApp(host, query, { meta, kind: 'survival', retry: 0, mode: 'survival' })
  const un = () => app.destroy()
  un.app = app
  return un
}

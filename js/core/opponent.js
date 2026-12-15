// Adaptive opponent (ARCHITECTURE §5). Pure logic; the engine is injected, so this runs in Node and in the browser.
import { Chess } from '../../vendor/chess.js'
import { posId as posIdOf } from './ids.js'

export const PROFILES = {
  beginner:  { ar: 'خصم مبتدئ',       bands: [1000],       note: 'يقلّد أخطاء شائعة عند تصنيف 1000–1200 تقريباً' },
  club:      { ar: 'خصم نادي',         bands: [1200, 1400], note: 'ردود عملية شائعة عند 1200–1500 تقريباً' },
  advanced:  { ar: 'خصم متقدّم',       bands: [1800, 2000], note: 'ردود نظرية أقوى وأخطاء أقل' },
  trapaware: { ar: 'خصم بيعرف الفخاخ', bands: [1600, 1800], note: 'بيتجنّب الفخاخ المعروفة كل ما قدر' },
  engine:    { ar: 'المحرك',           bands: [],           note: 'Stockfish بقوة قابلة للتعديل' },
}
export const DISCLAIMER_AR = 'هاي ملفات تدريب تقريبية مبنية على إحصائيات مباريات حقيقية، مو ضمان لتصنيف (Elo) معيّن.'

const SKILL = { beginner: 3, club: 8, advanced: 15, trapaware: 15 }
export const MIN_GAMES = 30

const BAD = g => g === 'mistake' || g === 'blunder'

/** Pool the profile's bands -> {games, moves: Map<san, games>} or null. Bands with < 20 games are absent in the data. */
function pool(stats, posId, bands) {
  const e = stats && stats[posId]
  if (!e) return null
  let games = 0
  const moves = new Map()
  for (const b of bands) {
    const r = e[String(b)]
    if (!r) continue
    games += r[0]
    for (const m of r[1]) moves.set(m[0], (moves.get(m[0]) || 0) + m[1])
  }
  return games ? { games, moves } : null
}

/** Apply profile filters to a Map/array of [san, weight, grade]. */
function filterWeights(profile, items) {
  const out = []
  for (const [san, w, g] of items) {
    if (profile === 'trapaware' && BAD(g)) continue
    if (profile === 'advanced') {
      if (g === 'blunder') continue
      if (g === 'mistake') { out.push([san, w / 2, g]); continue }
    }
    out.push([san, w, g])
  }
  return out
}

function pickWeighted(items, rng) {
  const total = items.reduce((s, x) => s + x[1], 0)
  if (!(total > 0)) return null
  let r = rng() * total
  for (const x of items) { r -= x[1]; if (r < 0) return x }
  return items[items.length - 1]
}

/** Legal-move check; returns {san, uci, fen} or null. */
function legal(fen, san) {
  try {
    const c = new Chess(fen)
    const m = c.move(san)
    return { san: m.san, uci: m.from + m.to + (m.promotion || ''), after: c.fen() }
  } catch { return null }
}

function finish(fen, course, mv, source, info) {
  const known = !!(course && course.pos && course.pos[posIdOf(mv.after)])
  return { san: mv.san, uci: mv.uci, source, known, info }
}

const NONE = { san: null, uci: null, source: null, known: false, info: null }

export async function chooseReply({ fen, posId, course, stats, profile = 'club', rng = Math.random, engine, skill }) {
  const prof = PROFILES[profile] || PROFILES.club
  const pid = posId || posIdOf(fen)
  const node = course?.pos?.[pid]
  const grade = san => node?.m?.[san]?.g ?? null
  const info = { profile }

  // 1. real-game statistics for the profile's bands
  if (profile !== 'engine' && prof.bands.length) {
    const p = pool(stats, pid, prof.bands)
    if (p && p.games >= MIN_GAMES) {
      let items = filterWeights(profile, [...p.moves].map(([san, w]) => [san, w, grade(san)]))
        .map(x => [x[0], x[1], x[2]])
      items = items.filter(x => legal(fen, x[0]))
      if (profile === 'trapaware' && node && rng() < 0.6) {
        const best = items.filter(x => x[2] === 'best')
        if (best.length) items = best
      }
      const pick = pickWeighted(items, rng)
      if (pick) {
        const mv = legal(fen, pick[0])
        const moveGames = p.moves.get(pick[0])
        return finish(fen, course, mv, 'stats', { ...info, bands: prof.bands, games: p.games, moveGames, share: moveGames / p.games, grade: pick[2] })
      }
    }
  }

  // 2. stored opponent moves of the course
  if (profile !== 'engine' && node?.m) {
    let items = Object.entries(node.m).filter(([, v]) => v.r === 'o').map(([san, v]) => [san, v.n || 1, v.g ?? null])
    items = filterWeights(profile, items).filter(x => legal(fen, x[0]))
    if (profile === 'trapaware' && rng() < 0.6) {
      const best = items.filter(x => x[2] === 'best')
      if (best.length) items = best
    }
    const pick = pickWeighted(items, rng)
    if (pick) return finish(fen, course, legal(fen, pick[0]), 'book', { ...info, grade: pick[2] })
  }

  // 3. engine
  if (engine) {
    const sk = profile === 'engine' ? (skill ?? 20) : (SKILL[profile] ?? skill ?? 10)
    try {
      await engine.load?.()
      const r = engine.available === false ? null : await engine.play(fen, { skill: sk })
      const mv = r && legal(fen, r.san)
      if (mv) return finish(fen, course, mv, 'engine', { ...info, skill: sk })
    } catch { /* fall through */ }
  }
  return { ...NONE, info }
}

// ---------------------------------------------------------------- Arabic text
const AR = n => String(n) // Western digits everywhere, like the rest of the interface
const bandLabel = bands => !bands?.length ? '' : bands.length === 1 ? String(bands[0]) : `${bands[0]}–${bands[bands.length - 1]}`

export function describeChoice(result, profileKey = 'club') {
  if (!result || !result.san) return 'ما في رد متاح لهالوضع.'
  const i = result.info || {}
  if (result.source === 'stats') {
    return `هاي النقلة بيلعبها ${AR(Math.round(i.share * 100))}٪ من لاعبي ${bandLabel(i.bands)} بهالوضع (عيّنة ${AR(i.games)} مباراة)`
  }
  if (result.source === 'book') return 'هاي من ردود الخصم المخزّنة بالدورة (مو من إحصائيات لاعبين)'
  if (result.source === 'engine') return `النقلة من المحرك بمستوى قوة ${AR(i.skill)} من 20 (${PROFILES[profileKey]?.ar || ''})`
  return ''
}

// ---------------------------------------------------------------- repertoire coverage
/**
 * Estimate how much of the real opponent behaviour the course covers.
 * Method: breadth-first walk of the course graph from the start position, carrying "probability mass"
 * (1.0 at the root). Positions are merged by id per ply, so transpositions add up.
 *  - Student to move (turn === course.color): mass is split equally over the student's repertoire moves
 *    (r==='s', not off-book). No repertoire move -> the course line ended there -> mass counts as covered.
 *  - Opponent to move with >= 30 pooled games in the band: mass is split by observed move frequency.
 *    Moves that are course moves (m[san] exists and not x) carry on; all others are "uncovered" at that
 *    position (listed with share = mass * localShare). Moves outside the stored top-8 are summed as `rare`
 *    (also uncovered, not listed individually).
 *  - Opponent to move with < 30 games (or none): if the course has no continuation here the line ended
 *    (covered); otherwise we do not follow it and the mass is `unknown` — never silently counted as covered.
 * `inBook[k]` = share of games that are still inside the repertoire after k half-moves (the practical number:
 * "how often do I get my opening, and for how long").
 * covered + uncovered + unknown = 1. This is an ESTIMATE from a sample of real games (Lichess), not a guarantee.
 */
export function coverage(course, stats, band) {
  const bands = (Array.isArray(band) ? band : [band]).filter(Boolean)
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'
  let level = new Map([[posIdOf(startFen), 1]])
  let covered = 0, unknown = 0, rare = 0, measuredDepth = 0
  const unc = new Map()
  const inBook = [] // inBook[k] = share of games still inside the repertoire after k half-moves
  for (let ply = 0; ply < 80 && level.size; ply++) {
    const next = new Map()
    const add = (id, m) => next.set(id, (next.get(id) || 0) + m)
    for (const [id, mass] of level) {
      const node = course.pos[id]
      if (!node) { unknown += mass; continue }
      const turn = node.f.split(' ')[1]
      const ms = node.m || {}
      if (turn === course.color) {
        const mine = Object.values(ms).filter(v => v.r === 's' && !v.x)
        if (!mine.length) { covered += mass; continue }
        for (const v of mine) v.t ? add(v.t, mass / mine.length) : (covered += mass / mine.length)
        continue
      }
      const p = pool(stats, id, bands)
      if (!p || p.games < MIN_GAMES) {
        if (Object.values(ms).some(v => v.r === 'o' && !v.x)) unknown += mass
        else covered += mass
        continue
      }
      measuredDepth = Math.max(measuredDepth, ply + 1)
      let listed = 0
      for (const [san, g] of p.moves) {
        listed += g
        const local = g / p.games, share = mass * local, v = ms[san]
        if (v && !v.x) { v.t ? add(v.t, share) : (covered += share) }
        else unc.set(id + ' ' + san, { posId: id, fen: node.f, san, share, localShare: local, games: g, tag: v?.g ?? null, stored: !!v?.t })
      }
      if (p.games > listed) rare += mass * (p.games - listed) / p.games
    }
    level = next
    let still = covered + unknown
    for (const m of next.values()) still += m
    inBook[ply + 1] = still
  }
  if (level.size) for (const m of level.values()) unknown += m
  const uncovered = [...unc.values()].sort((a, b) => b.share - a.share)
  const uncTotal = uncovered.reduce((s, x) => s + x.share, 0) + rare
  return {
    covered, unknown, uncoveredTotal: uncTotal, rare, uncovered, measuredDepth, inBook,
    note: 'تقدير من عيّنة مباريات حقيقية (ليشيس)، مو ضمان. الجزء "غير معروف" = فروع عيّنتها أقل من 30 مباراة.',
  }
}

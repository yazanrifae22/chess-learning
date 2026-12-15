// Walk the compact Lichess sample through the repertoire graph and count what players of each
// rating band actually play. Moves that leave the graph ("departures") are promoted to new
// nodes when frequent enough, so that the reply to a common mistake is measured too.
// Usage: node tools/lichess-stats.mjs [sample.txt.gz]
// Output: build-claude/stats-raw.json (+ data-src/stats-meta.json)
import fs from 'node:fs'
import zlib from 'node:zlib'
import path from 'node:path'
import readline from 'node:readline'
import { Chess, readJson, writeJson, fenKey, SRC, HEAVY, START_KEY } from './lib/common.mjs'

const sample = process.argv[2] || path.join(HEAVY, 'lichess-2026-11.txt.gz')
const BUCKETS = [0, 1000, 1200, 1400, 1600, 1800, 2000, 2200]
const bucket = r => { let b = 0; for (const x of BUCKETS) if (r >= x) b = x; return b }
const MIN_DEP = 40, MIN_SHARE = 0.02, LEVELS = 2

// ---- node table: fen -> { moves: Map(san -> fen), level }
const nodes = new Map()
const add = (fen, level) => nodes.get(fen) || nodes.set(fen, { moves: new Map(), level, c: new Map() }).get(fen)
const graph = readJson(path.join(SRC, 'graph.json'))
for (const [fen, p] of Object.entries(graph.positions)) {
  const n = add(fen, 0)
  for (const [san, e] of Object.entries(p.moves)) { n.moves.set(san, e.to); add(e.to, 0) }
}
// extra sequences (documented traps etc.): data-src/extra-lines.json = [[san,...],...]
// plus every researched trap sequence in data-src/traps-research/*.json (setup + mistake + punishment, and setup + best defence)
const extraFile = path.join(SRC, 'extra-lines.json')
const extraSeqs = fs.existsSync(extraFile) ? readJson(extraFile) : []
{ const dir = path.join(SRC, 'traps-research')
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) for (const t of readJson(path.join(dir, f))) {
    extraSeqs.push([...t.setup, t.mistake, ...t.punishment]); if (t.best_defense) extraSeqs.push([...t.setup, t.best_defense]) } }
for (const seq of extraSeqs) {
  const ch = new Chess(); let fen = START_KEY; add(fen, 0)
  for (const san of seq) { const m = ch.move(san, { strict: true }); const to = fenKey(ch); add(fen, 0).moves.set(m.san, to); add(to, 0); fen = to }
}
const baseCount = nodes.size

async function pass() {
  for (const n of nodes.values()) n.c = new Map()
  const dep = new Map()
  let games = 0
  // a still-growing or truncated .gz is tolerated: everything before the cut is used
  const gun = zlib.createGunzip({ finishFlush: zlib.constants.Z_SYNC_FLUSH })
  gun.on('error', () => gun.push(null))
  const rl = readline.createInterface({ input: fs.createReadStream(sample).pipe(gun) })
  for await (const line of rl) {
    const parts = line.split('|')
    if (parts.length !== 5) continue
    games++
    const [speed, w, b, res, mt] = parts
    const bw = bucket(+w), bb = bucket(+b)
    const sans = mt.split(' ')
    let fen = START_KEY
    for (let i = 0; i < sans.length; i++) {
      const n = nodes.get(fen), san = sans[i]
      const k = speed + (i % 2 ? bb : bw) + '|' + san
      let row = n.c.get(k); if (!row) n.c.set(k, row = [0, 0, 0, 0])
      row[0]++; row[res === 'w' ? 1 : res === 'd' ? 2 : 3]++
      const to = n.moves.get(san)
      if (!to) { const dk = fen + '|' + san; dep.set(dk, (dep.get(dk) || 0) + 1); break }
      fen = to
    }
  }
  return { dep, games }
}
const total = n => { let t = 0; for (const r of n.c.values()) t += r[0]; return t }
let games = 0, promoted = 0
for (let level = 1; level <= LEVELS + 1; level++) {
  const r = await pass(); games = r.games
  console.log('pass', level, 'games', games, 'nodes', nodes.size, 'departures', r.dep.size)
  if (level > LEVELS) break
  for (const [dk, cnt] of r.dep) {
    if (cnt < MIN_DEP) continue
    const i = dk.lastIndexOf('|'), fen = dk.slice(0, i), san = dk.slice(i + 1), n = nodes.get(fen)
    if (cnt / total(n) < MIN_SHARE) continue
    const ch = new Chess(fen + ' 0 1')
    let m; try { m = ch.move(san, { strict: true }) } catch { continue }
    const to = fenKey(ch)
    n.moves.set(san, to)
    if (!nodes.has(to)) { add(to, level); promoted++ }
  }
}
// ---- serialise
const out = {}
for (const [fen, n] of nodes) {
  if (!n.c.size) continue
  const g = {}
  for (const [k, row] of n.c) {
    const [sb, san] = k.split('|'), speed = sb[0], b = sb.slice(1)
    const grp = (g[speed] ??= {})[b] ??= { n: 0, moves: {} }
    grp.n += row[0]; grp.moves[san] = row
  }
  out[fen] = { level: n.level, total: total(n), g, edges: Object.fromEntries(n.moves) }
}
const metaFile = sample.replace(/\.txt\.gz$/, '.meta.json')
const meta = { ...(fs.existsSync(metaFile) ? readJson(metaFile) : { url: 'https://database.lichess.org/standard/lichess_db_standard_rated_2026-11.pgn.zst', month: '2026-11', why: 'partial snapshot of a running download', retrieved: new Date().toISOString() }), gamesWalked: games, buckets: BUCKETS, speeds: { b: 'blitz', r: 'rapid', c: 'classical' },
  bucketing: "mover's own rating at game start; lower bound of band", baseNodes: baseCount, promotedNodes: promoted, minDeparture: MIN_DEP, minShare: MIN_SHARE,
  positionsWithData: Object.keys(out).length }
writeJson(path.join(HEAVY, 'stats-raw.json'), { meta, nodes: out })
writeJson(path.join(SRC, 'stats-meta.json'), meta, true)
console.log(JSON.stringify(meta))

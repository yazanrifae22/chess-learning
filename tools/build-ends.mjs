// Post-opening analysis for the final position of every course line: measurable features only
// (material, development, king safety, pawn structure, files, space) + engine candidates,
// conditional replies taken from the MultiPV lines, and the opponent's threat (free-move search).
// Arabic plan text is generated at runtime from these features (js/core/coach.js planFromFeatures).
// Usage: node tools/build-ends.mjs [--threats]   (--threats runs the free-move searches: needs Stockfish)
import path from 'node:path'
import { Chess, loadLegacyCourses, readJson, writeJson, fenKey, posId, SLUGS, SRC, HEAVY } from './lib/common.mjs'
import { Cache, runPool } from './lib/engine.mjs'

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, FILES = 'abcdefgh'
const cache = new Cache(path.join(HEAVY, 'engine-cache.jsonl'))
const courses = loadLegacyCourses()
const sanLine = (fen, ucis, n = 6) => { const ch = new Chess(fen + ' 0 1'), out = []; for (const u of ucis.slice(0, n)) { try { out.push(ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san) } catch { break } } return out }
// position with the move handed to the other side (only meaningful when nobody is in check)
export const passFen = fen => { const [b, t, c] = fen.split(' '); return `${b} ${t === 'w' ? 'b' : 'w'} ${c} -` }

export function features(fen) {
  const ch = new Chess(fen + ' 0 1'), board = ch.board()
  const pieces = { w: [], b: [] }, pawns = { w: [], b: [] }
  for (const row of board) for (const p of row) if (p) { pieces[p.color].push(p); if (p.type === 'p') pawns[p.color].push(p.square) }
  const side = c => {
    const mat = pieces[c].reduce((a, p) => a + VAL[p.type], 0)
    const home = c === 'w' ? '1' : '8', k = pieces[c].find(p => p.type === 'k').square
    const minorsHome = pieces[c].filter(p => (p.type === 'n' || p.type === 'b') && p.square[1] === home && ((p.type === 'n' && 'bg'.includes(p.square[0])) || (p.type === 'b' && 'cf'.includes(p.square[0])))).length
    const rights = fen.split(' ')[2], canK = rights.includes(c === 'w' ? 'K' : 'k'), canQ = rights.includes(c === 'w' ? 'Q' : 'q')
    const castled = !canK && !canQ && k[1] === home ? ('gh'.includes(k[0]) ? 'k' : 'abc'.includes(k[0]) ? 'q' : null) : null
    const myFiles = pawns[c].map(s => s[0]), opp = c === 'w' ? 'b' : 'w'
    const isolated = pawns[c].filter(s => { const f = FILES.indexOf(s[0]); return !myFiles.includes(FILES[f - 1]) && !myFiles.includes(FILES[f + 1]) })
    const doubled = [...new Set(myFiles.filter((f, i) => myFiles.indexOf(f) !== i))]
    const passed = pawns[c].filter(s => { const f = FILES.indexOf(s[0]), r = +s[1]; return !pawns[opp].some(o => Math.abs(FILES.indexOf(o[0]) - f) <= 1 && (c === 'w' ? +o[1] > r : +o[1] < r)) })
    // pawn shield: own pawns on the three files around the king, one or two ranks in front
    const kf = FILES.indexOf(k[0]), kr = +k[1], dir = c === 'w' ? 1 : -1
    const shield = pawns[c].filter(s => Math.abs(FILES.indexOf(s[0]) - kf) <= 1 && [1, 2].includes((+s[1] - kr) * dir)).length
    // space: squares in the opponent's half attacked by own pawns
    const space = new Set()
    for (const s of pawns[c]) { const f = FILES.indexOf(s[0]), r = +s[1] + dir; for (const df of [-1, 1]) { const ff = f + df; if (ff >= 0 && ff < 8 && (c === 'w' ? r >= 5 : r <= 4) && r >= 1 && r <= 8) space.add(FILES[ff] + r) } }
    return { material: mat, developed: 4 - minorsHome, castled, canCastle: canK || canQ, king: k, kingCentral: 'def'.includes(k[0]) && k[1] === home, shield, isolated, doubled, passed, space: space.size, bishopPair: pieces[c].filter(p => p.type === 'b').length >= 2 }
  }
  const w = side('w'), b = side('b')
  const open = [], semi = { w: [], b: [] }
  for (const f of FILES) { const hw = pawns.w.some(s => s[0] === f), hb = pawns.b.some(s => s[0] === f); if (!hw && !hb) open.push(f); else if (!hw) semi.w.push(f); else if (!hb) semi.b.push(f) }
  return { turn: ch.turn(), check: ch.isCheck(), w, b, diff: w.material - b.material, openFiles: open, semiOpen: semi, queens: pieces.w.some(p => p.type === 'q') && pieces.b.some(p => p.type === 'q'), pieceCount: pieces.w.length + pieces.b.length }
}

const ends = new Map() // fen -> Set(slug)
courses.forEach((c, ci) => c.lines.forEach(l => { const ch = new Chess(); l.moves.forEach(m => ch.move(m)); const fen = fenKey(ch); if (!ch.isGameOver()) (ends.get(fen) || ends.set(fen, new Set()).get(fen)).add(SLUGS[ci]) }))
if (process.argv.includes('--threats')) {
  const jobs = [...ends.keys()].filter(f => !new Chess(f + ' 0 1').isCheck()).map(f => ({ fen: passFen(f), moves: [] })).filter(j => { try { return !new Chess(j.fen + ' 0 1').isCheck() || true } catch { return false } })
  await runPool(jobs, { depth: +(process.argv[process.argv.indexOf('--depth') + 1] || 16), multipv: 2, workers: 8, cache, label: 'threats' })
}
const perCourse = {}
let withEngine = 0, withThreat = 0
for (const [fen, slugs] of ends) {
  const ft = features(fen), r = cache.get(fen)
  // shape documented in DATA_SCHEMA.md §4 (`ends`): engine block + material + features (read by js/core/coach.js planFromFeatures)
  const o = { e: null, turn: ft.turn, check: ft.check, material: { w: ft.w.material, b: ft.b.material, diff: ft.diff }, pieceCount: ft.pieceCount,
    features: { w: ft.w, b: ft.b, openFiles: ft.openFiles, semiOpen: ft.semiOpen, queens: ft.queens }, cands: [], replies: [], threats: null }
  if (r && !r.terminal) {
    withEngine++
    o.e = [r.lines[0].cpW, r.lines[0].mateW, r.depth]
    o.cands = r.lines.slice(0, 4).map(l => ({ s: l.san, c: l.cpW, q: l.mateW, pv: sanLine(fen, l.pv, 6) }))
    // "if the side to move plays X, the best answer is Y" — straight from each MultiPV line
    o.replies = o.cands.filter(c => c.pv.length >= 2).map(c => ({ move: c.s, answer: c.pv[1], c: c.c, q: c.q }))
  }
  if (!ft.check) { const t = cache.get(passFen(fen)); if (t && !t.terminal) { withThreat++; o.threats = t.lines.slice(0, 2).map(l => ({ s: l.san, c: l.cpW, q: l.mateW, pv: sanLine(passFen(fen), l.pv, 3) })) } }
  for (const s of slugs) (perCourse[s] ??= {})[posId(fen)] = o
}
for (const [slug, v] of Object.entries(perCourse)) writeJson(path.join(SRC, 'ends', slug + '.json'), v)
console.log('end positions', ends.size, 'with engine', withEngine, 'with threat search', withThreat)

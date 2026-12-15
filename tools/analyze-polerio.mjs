// Deep re-analysis of the Polerio / Bd7 line (legacy path 0-17) and its alternatives (brief §16).
// Usage: node tools/analyze-polerio.mjs [--depth 26] [--workers 3]
import path from 'node:path'
import { Chess, fenKey, HEAVY, SRC, writeJson } from './lib/common.mjs'
import { Cache, runPool } from './lib/engine.mjs'
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
const depth = +arg('depth', 26), workers = +arg('workers', 3)
const BASE = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5'
export const NODES = [
  ['P6 after 5...Na5 (White to move)', BASE, ['Bb5+', 'd3', 'Be2']],
  ['P7 after 6.Bb5+ Bd7', BASE + ' Bb5+ Bd7', ['Qe2', 'Be2', 'Bxd7+']],
  ['P8 after 7.Qe2 Be7', BASE + ' Bb5+ Bd7 Qe2 Be7', ['Nf3', 'Nc3', 'O-O', 'Bxd7+']],
  ['P9 after 8.Nf3 Nxd5', BASE + ' Bb5+ Bd7 Qe2 Be7 Nf3 Nxd5', ['Bxd7+', 'Nxe5', 'O-O', 'Qxe5']],
  ['P10 after 9.Bxd7+ Qxd7', BASE + ' Bb5+ Bd7 Qe2 Be7 Nf3 Nxd5 Bxd7+ Qxd7', ['Nxe5', 'O-O', 'd3', 'Qxe5']],
  ['P11 after 10.Nxe5 Qe6 (the Nd3 decision)', BASE + ' Bb5+ Bd7 Qe2 Be7 Nf3 Nxd5 Bxd7+ Qxd7 Nxe5 Qe6', ['Nd3', 'Nf3', 'O-O', 'd4', 'f4', 'Qb5+']],
  ['P12a after 11.Nd3 (Black to move)', BASE + ' Bb5+ Bd7 Qe2 Be7 Nf3 Nxd5 Bxd7+ Qxd7 Nxe5 Qe6 Nd3', ['Qxe2+', 'O-O', 'Nc6', 'Qd7', 'O-O-O']],
  ['P12b after 11.Nd3 Qxe2+ 12.Kxe2 (queenless)', BASE + ' Bb5+ Bd7 Qe2 Be7 Nf3 Nxd5 Bxd7+ Qxd7 Nxe5 Qe6 Nd3 Qxe2+ Kxe2', ['O-O-O', 'Nc6', 'O-O', 'Nb4']],
  ['P12c after 11.O-O (Black to move)', BASE + ' Bb5+ Bd7 Qe2 Be7 Nf3 Nxd5 Bxd7+ Qxd7 Nxe5 Qe6 O-O', ['O-O', 'O-O-O', 'Nc6', 'f6', 'Nb4', 'Qxe5']],
  ['P12d after 11.Nf3 (Black to move)', BASE + ' Bb5+ Bd7 Qe2 Be7 Nf3 Nxd5 Bxd7+ Qxd7 Nxe5 Qe6 Nf3', ['Qxe2+', 'O-O', 'Nc6', 'Nb4']],
  ['P12e after 11.Nf3 Qxe2+ 12.Kxe2 (queenless)', BASE + ' Bb5+ Bd7 Qe2 Be7 Nf3 Nxd5 Bxd7+ Qxd7 Nxe5 Qe6 Nf3 Qxe2+ Kxe2', ['O-O-O', 'Nc6', 'Nb4', 'O-O']],
  ['P13 after 11.Nd3 O-O', BASE + ' Bb5+ Bd7 Qe2 Be7 Nf3 Nxd5 Bxd7+ Qxd7 Nxe5 Qe6 Nd3 O-O', ['O-O', 'Qxe6', 'Nc3']],
  ['P9b after 9.Nxe5 (alternative order, Black to move)', BASE + ' Bb5+ Bd7 Qe2 Be7 Nf3 Nxd5 Nxe5', ['c6', 'Bxb5', 'O-O', 'Nf4']],
]
if (process.argv[1].endsWith('analyze-polerio.mjs')) {
  const cache = new Cache(path.join(HEAVY, 'engine-cache.jsonl'))
  const jobs = NODES.map(([label, seq, cand]) => {
    const ch = new Chess(); seq.split(' ').forEach(s => ch.move(s)); const fen = fenKey(ch)
    const moves = []; for (const s of cand) { try { const m = new Chess(fen + ' 0 1').move(s); moves.push(m.from + m.to + (m.promotion || '')) } catch { console.log('illegal candidate', label, s) } }
    return { fen, moves, label }
  })
  await runPool(jobs, { depth, multipv: 5, workers, cache, label: 'polerio' })
  writeJson(path.join(SRC, 'polerio-nodes.json'), jobs.map(j => ({ label: j.label, fen: j.fen, record: cache.get(j.fen) })), true)
}

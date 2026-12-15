// Stockfish analysis of every graph position (+ every stored move, even outside MultiPV).
// Usage: node tools/analyze-graph.mjs [--depth 20] [--multipv 4] [--workers 8] [--courses 0,16] [--limit N]
import path from 'node:path'
import { readJson, SRC, HEAVY } from './lib/common.mjs'
import { Cache, runPool } from './lib/engine.mjs'

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
const depth = +arg('depth', 20), multipv = +arg('multipv', 4), workers = +arg('workers', 8)
const only = arg('courses', '') ? arg('courses').split(',').map(Number) : null
const graph = readJson(path.join(SRC, 'graph.json'))
let jobs = Object.entries(graph.positions)
  .filter(([, p]) => !only || p.courses.some(c => only.includes(c)))
  .sort((a, b) => a[1].ply - b[1].ply)
  .map(([fen, p]) => ({ fen, moves: Object.values(p.moves).map(m => m.uci) }))
if (arg('limit')) jobs = jobs.slice(0, +arg('limit'))
const cache = new Cache(path.join(HEAVY, 'engine-cache.jsonl'))
await runPool(jobs, { depth, multipv, workers, cache, label: 'graph' })

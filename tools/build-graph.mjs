// Legacy lessons -> position graph (data-src/graph.json). One node per legal position
// (placement + side + castling + legal en-passant), one edge per legal move. Transpositions merge.
import path from 'node:path'
import { Chess, loadLegacyCourses, fenKey, posId, lineId, SYLLABUS, SLUGS, SRC, writeJson } from './lib/common.mjs'

const courses = loadLegacyCourses()
const positions = {}, lines = []
const node = (key, ply) => positions[key] ??= { id: posId(key), ply, moves: {}, courses: [], student: [] }
courses.forEach((c, ci) => c.lines.forEach((l, li) => {
  const chess = new Chess(), keys = []
  l.moves.forEach((san, p) => {
    const key = fenKey(chess), n = node(key, p)
    n.ply = Math.min(n.ply, p); keys.push(n.id)
    if (!n.courses.includes(ci)) n.courses.push(ci)
    const studentToMove = (p % 2 === 1) === !!c.black
    if (studentToMove && !n.student.includes(ci)) n.student.push(ci)
    const mv = chess.move(san, { strict: true })
    const e = n.moves[mv.san] ??= { uci: mv.from + mv.to + (mv.promotion || ''), to: null, courses: [], lines: 0, student: [] }
    e.to = fenKey(chess); e.lines++
    if (!e.courses.includes(ci)) e.courses.push(ci)
    if (studentToMove && !e.student.includes(ci)) e.student.push(ci)
  })
  const endKey = fenKey(chess), end = node(endKey, l.moves.length)
  if (!end.courses.includes(ci)) end.courses.push(ci)
  ;(end.endOf ??= []).push(lineId(l.moves))
  keys.push(end.id)
  lines.push({ id: lineId(l.moves), legacy: ci + '-' + li, course: SLUGS[ci], ci, li, core: SYLLABUS.includes(ci), black: !!c.black,
    name: l.name, group: l.group || null, moves: l.moves, end: endKey, terminal: chess.isCheckmate() ? 'mate' : chess.isGameOver() ? 'over' : null })
}))
const ids = new Set(Object.values(positions).map(p => p.id))
if (ids.size !== Object.keys(positions).length) throw new Error('position id collision')
if (new Set(lines.map(l => l.id)).size !== lines.length) throw new Error('line id collision')
writeJson(path.join(SRC, 'graph.json'), { version: 1, built: new Date().toISOString().slice(0, 10), positions, lines })
console.log('positions', Object.keys(positions).length, 'edges', Object.values(positions).reduce((a, p) => a + Object.keys(p.moves).length, 0), 'lines', lines.length)

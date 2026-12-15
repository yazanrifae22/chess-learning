// Recomputes every number of the legacy audit from the baseline lessons.js (commit 05301ef)
// and writes data-src/audit-legacy.json. Read-only with respect to the legacy data.
import path from 'node:path'
import { Chess, loadLegacyCourses, fenKey, SYLLABUS, EXTRAS, SRC, writeJson } from './lib/common.mjs'

const courses = loadLegacyCourses()
const sqIdx = s => (8 - +s[1]) * 8 + 'abcdefgh'.indexOf(s[0])
const snapshot = chess => chess.board().flat().map(p => !p ? '.' : p.color === 'w' ? p.type.toUpperCase() : p.type).join('')
const R = { courses: courses.length, lines: 0, plies: 0, illegal: [], sanMismatch: [], boardMismatch: [], coordMismatch: [],
  core: 0, extra: 0, pgnMentor: 0, lichessRef: 0, noSource: 0, withReasons: 0, genericReasons: 0, duplicateSequences: [],
  prefixLines: [], lengths: {}, endsInMate: 0, endsInCheck: 0, perCourse: [] }
const seq = new Map(), nodes = new Map() // key -> {moves:Map(san->Set(course)), student:Map(course->Set(san)), prefixes:Set}
const allLines = []
courses.forEach((c, ci) => {
  const pc = { i: ci, name: c.en, black: !!c.black, lines: c.lines.length, plies: 0, withReasons: 0, endings: new Set(), positions: new Set(), repeatedReasonTexts: 0 }
  const reasonCount = new Map()
  c.lines.forEach((l, li) => {
    R.lines++; R.plies += l.moves.length; pc.plies += l.moves.length
    SYLLABUS.includes(ci) ? R.core++ : R.extra++
    if (l.sample) R.pgnMentor++; else if (l.source) R.lichessRef++; else R.noSource++
    if (l.reasons?.length) { R.withReasons++; pc.withReasons++; l.reasons.forEach(t => reasonCount.set(t, (reasonCount.get(t) || 0) + 1)) } else R.genericReasons++
    R.lengths[l.moves.length] = (R.lengths[l.moves.length] || 0) + 1
    const k = l.moves.join(' ')
    if (seq.has(k)) R.duplicateSequences.push([seq.get(k), ci + '-' + li]); else seq.set(k, ci + '-' + li)
    allLines.push({ ci, li, k })
    const chess = new Chess()
    if (l.boards.length !== l.moves.length + 1 || l.coords.length !== l.moves.length) R.boardMismatch.push([ci, li, 'length'])
    for (let p = 0; p < l.moves.length; p++) {
      const key = fenKey(chess)
      const n = nodes.get(key) || nodes.set(key, { moves: new Map(), student: new Map(), prefixes: new Set() }).get(key)
      n.prefixes.add(l.moves.slice(0, p).join(' '))
      pc.positions.add(key)
      if (snapshot(chess) !== l.boards[p]) R.boardMismatch.push([ci, li, p])
      let mv
      try { mv = chess.move(l.moves[p], { strict: true }) } catch { R.illegal.push([ci, li, p, l.moves[p]]); break }
      if (mv.san !== l.moves[p]) R.sanMismatch.push([ci, li, p, l.moves[p], mv.san])
      const [a, b] = l.coords[p]
      if (sqIdx(mv.from) !== a || sqIdx(mv.to) !== b) R.coordMismatch.push([ci, li, p])
      if (!n.moves.has(mv.san)) n.moves.set(mv.san, new Set())
      n.moves.get(mv.san).add(ci)
      if ((p % 2 === 1) === !!c.black) { // student to move
        if (!n.student.has(ci)) n.student.set(ci, new Set())
        n.student.get(ci).add(mv.san)
      }
    }
    if (snapshot(chess) !== l.boards[l.moves.length]) R.boardMismatch.push([ci, li, 'end'])
    const endKey = fenKey(chess)
    pc.endings.add(endKey); pc.positions.add(endKey)
    if (!nodes.has(endKey)) nodes.set(endKey, { moves: new Map(), student: new Map(), prefixes: new Set() })
    nodes.get(endKey).prefixes.add(k)
    if (chess.isCheckmate()) R.endsInMate++; else if (chess.isCheck()) R.endsInCheck++
  })
  pc.repeatedReasonTexts = [...reasonCount.values()].filter(v => v > 1).length
  pc.studentForks = 0
  R.perCourse.push(pc)
})
// prefix relationships (a path that is a strict prefix of another path)
const sorted = allLines.map(x => x.k).sort()
for (let i = 0; i + 1 < sorted.length; i++) if (sorted[i + 1].startsWith(sorted[i] + ' ')) R.prefixLines.push(sorted[i])
let multiStudentPairs = 0, studentPairs = 0, multiStudentPositions = 0, studentPositions = 0
for (const [, n] of nodes) {
  if (!n.student.size) continue
  studentPositions++
  const union = new Set()
  for (const [ci, set] of n.student) {
    studentPairs++
    if (set.size > 1) { multiStudentPairs++; R.perCourse[ci].studentForks++ }
    set.forEach(s => union.add(s))
  }
  if (union.size > 1) multiStudentPositions++
}
Object.assign(R, {
  uniquePositions: nodes.size,
  uniqueEdges: [...nodes.values()].reduce((a, n) => a + n.moves.size, 0),
  transpositionNodes: [...nodes.values()].filter(n => n.prefixes.size > 1).length,
  branchingNodes: [...nodes.values()].filter(n => n.moves.size > 1).length,
  studentCoursePositionPairs: studentPairs, multiStudentPairs, studentPositions, multiStudentPositions,
  prefixLines: R.prefixLines.length,
})
R.perCourse = R.perCourse.map(p => ({ ...p, endings: p.endings.size, positions: p.positions.size }))
writeJson(path.join(SRC, 'audit-legacy.json'), R, true)
const { perCourse, lengths, ...top } = R
console.log(JSON.stringify(top, null, 1))
console.log('lengths', JSON.stringify(lengths))
console.table(perCourse)

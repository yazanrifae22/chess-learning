// Shared helpers for the offline pipeline. chess.js is the single source of rules truth.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const SRC = path.join(ROOT, 'data-src')      // pipeline inputs/intermediates kept in the repo
export const OUT = path.join(ROOT, 'data')          // generated datasets served to the browser
export const HEAVY = path.resolve(ROOT, '../build-claude') // large local-only artifacts (never deployed)

export const SYLLABUS = [0, 11, 12, 13, 14, 7, 15, 16, 17, 18] // legacy course indexes, main curriculum order
export const EXTRAS = [1, 2, 3, 4, 5, 6, 8, 9, 10]
export const SLUGS = ['fried-liver', 'italian', 'ruy-lopez', 'queens-gambit', 'london', 'english', 'sicilian',
  'caro-kann', 'french', 'kings-indian', 'nimzo-indian', 'vienna-gambit', 'alapin', 'french-advance',
  'caro-advance', 'slav', 'polerio', 'anti-london', 'budapest']

export function loadLegacyCourses(file = path.join(SRC, 'legacy/lessons.js')) {
  const text = fs.readFileSync(file, 'utf8')
  return new Function(text + '\nreturn courses')()
}
export const sha = s => crypto.createHash('sha1').update(s).digest('hex')
// Position identity: piece placement, side to move, castling rights, en-passant square only when a capture is legal.
export const fenKey = chess => chess.fen().split(' ').slice(0, 4).join(' ')
export { posId, lineId } from '../../js/core/ids.js'
export const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'))
export const writeJson = (f, v, pretty) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, pretty ? JSON.stringify(v, null, 1) : JSON.stringify(v)) }
export const START_KEY = fenKey(new Chess())
export { Chess }

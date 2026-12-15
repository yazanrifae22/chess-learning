// Shared helpers for the independent data QA tests. Deliberately does NOT import anything from tools/lib.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'

export { Chess }
export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const DATA = process.env.NAQLA_DATA || path.join(ROOT, 'data')
export const OUT = path.join(ROOT, 'tools', 'tests', 'out')
export const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'))

export function loadAll() {
  const manifest = readJson(path.join(DATA, 'manifest.json'))
  const courses = {}, stats = {}
  for (const f of fs.readdirSync(path.join(DATA, 'course'))) if (f.endsWith('.json')) courses[f.slice(0, -5)] = readJson(path.join(DATA, 'course', f))
  for (const f of fs.readdirSync(path.join(DATA, 'stats'))) if (f.endsWith('.json')) stats[f.slice(0, -5)] = readJson(path.join(DATA, 'stats', f))
  const tp = path.join(DATA, 'traps.json')
  const traps = fs.existsSync(tp) ? readJson(tp) : null
  return { manifest, courses, stats, traps }
}

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export const fen4 = fen => fen.split(' ').slice(0, 4).join(' ')
export const full = f => f.split(' ').length >= 6 ? f : f + ' 0 1'
export const loadFen = f => { try { return new Chess(full(f)) } catch { return null } }
export const uciOf = m => m.from + m.to + (m.promotion || '')

// seeded PRNG
export function rng(seed) {
  let a = seed >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export function shuffle(arr, rand) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a }

// "mover's own score" helpers. e = [cpW, mateW, depth]
export const sgn = c => (c === 'w' ? 1 : -1)
export function pseudo(cp, mate) { return mate != null ? Math.sign(mate) * 10000 : cp }
export const num = x => typeof x === 'number' && Number.isFinite(x)

export class Reporter {
  constructor(name) { this.name = name; this.groups = new Map(); this.warnings = []; this.notes = []; this.info = {}; this.maxEx = 8 }
  g(name) { let g = this.groups.get(name); if (!g) { g = { name, pass: 0, fail: 0, examples: [] }; this.groups.set(name, g) } return g }
  check(group, ok, msg) { const g = this.g(group); if (ok) g.pass++; else { g.fail++; if (g.examples.length < this.maxEx) g.examples.push(typeof msg === 'function' ? msg() : msg) } return ok }
  warn(kind, msg) { this.warnings.push({ kind, msg }) }
  note(msg) { this.notes.push(msg) }
  get failed() { return [...this.groups.values()].some(g => g.fail > 0) }
  print() {
    console.log(`\n=== ${this.name} ===`)
    for (const g of this.groups.values()) {
      console.log(`${g.fail ? 'FAIL' : 'PASS'}  ${g.name.padEnd(46)} checks=${g.pass + g.fail} failed=${g.fail}`)
      for (const e of g.examples) console.log('        - ' + e)
    }
    const byKind = {}
    for (const w of this.warnings) (byKind[w.kind] ||= []).push(w.msg)
    console.log('\n--- warnings ---')
    for (const [k, v] of Object.entries(byKind)) { console.log(`WARN ${k}: ${v.length}`); for (const m of v.slice(0, 5)) console.log('        - ' + m) }
    if (!this.warnings.length) console.log('none')
    console.log('\n--- notes / summary ---')
    for (const n of this.notes) console.log(n)
    console.log(this.failed ? '\nRESULT: FAIL' : '\nRESULT: PASS')
  }
  write(file, extra = {}) {
    fs.mkdirSync(OUT, { recursive: true })
    const byKind = {}
    for (const w of this.warnings) (byKind[w.kind] ||= []).push(w.msg)
    const obj = {
      test: this.name, when: new Date().toISOString(), result: this.failed ? 'FAIL' : 'PASS',
      groups: [...this.groups.values()].map(g => ({ name: g.name, status: g.fail ? 'FAIL' : 'PASS', checks: g.pass + g.fail, failed: g.fail, examples: g.examples })),
      warnings: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, { count: v.length, examples: v.slice(0, 20) }])),
      notes: this.notes, info: this.info, ...extra
    }
    fs.writeFileSync(path.join(OUT, file), JSON.stringify(obj, null, 1))
  }
}

// Iterate all lines' positions of a course: returns Set of pos ids used by lines
export function lineKeySet(course) { const s = new Set(); for (const l of course.lines) for (const k of l.keys || []) s.add(k); return s }

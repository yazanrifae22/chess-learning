// Model games: real master games (PGN Mentor opening collections) that follow a course line deepest.
// Only facts recorded in the PGN are kept (players, event, date, result, ratings as recorded).
// Usage: node tools/build-games.mjs [dir-with-pgnmentor-zips]   -> data/games/<slug>.json
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { Chess, readJson, writeJson, fenKey, posId, sha, OUT } from './lib/common.mjs'

const dir = process.argv[2] || path.resolve(OUT, '../../build')
const MAP = {
  'fried-liver': ['TwoKnights'], polerio: ['TwoKnights'], italian: ['GiuocoPiano'], 'vienna-gambit': ['Vienna'],
  alapin: ['SicilianAlapin2d5', 'SicilianAlapin2Nf6', 'SicilianAlapinOther2'], 'french-advance': ['FrenchAdvance'], 'caro-advance': ['Caro-KannAdv'],
  'caro-kann': ['Caro-KannClassic', 'Caro-Kann4Nd7', 'Caro-Kann4Nf6', 'Caro-KannEx', 'Caro-KannPan-Bot', 'Caro-Kann2Knight', 'Caro-Kann2c4', 'Caro-KannAdv'],
  slav: ['SlavMain', 'Slav4a6', 'SlavExchange', 'SlavOther34', 'SlavOther5'], 'anti-london': ['London2e6', 'London2g6'], budapest: ['BudapestGambit'],
  'ruy-lopez': ['RuyLopezBerlin'], 'queens-gambit': ['QGDExchange'], london: ['London2e6', 'London2g6'], english: ['EnglishSymFourKnights'],
  sicilian: ['SicilianNajdorf6Bg5'], french: ['FrenchAdvance'], 'kings-indian': ['KIDClassical'], 'nimzo-indian': ['NimzoClOther'],
}
const PER_COURSE = 5
const pgnCache = new Map()
function games(zip) {
  if (pgnCache.has(zip)) return pgnCache.get(zip)
  const file = path.join(dir, zip + '.zip'); if (!fs.existsSync(file)) { pgnCache.set(zip, []); return [] }
  const text = execFileSync('unzip', ['-p', file], { maxBuffer: 1 << 30 }).toString('latin1')
  const out = [], parts = text.split(/\r?\n\r?\n(?=\[Event )/)
  parts.forEach((g, idx) => {
    const h = {}; for (const m of g.matchAll(/^\[(\w+) "(.*)"\]/gm)) h[m[1]] = m[2]
    const body = g.replace(/^\[.*\]\s*$/gm, '').replace(/\{[^}]*\}/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/\$\d+/g, ' ')
    const sans = body.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/).filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t))
    if (sans.length >= 30) out.push({ h, sans, zip, idx: idx + 1 })
  })
  pgnCache.set(zip, out); return out
}
fs.mkdirSync(path.join(OUT, 'games'), { recursive: true })
const summary = []
for (const [slug, zips] of Object.entries(MAP)) {
  const course = readJson(path.join(OUT, 'course', slug + '.json')), student = course.color
  const start = course.lines[0].keys[0], cands = []
  for (const zip of zips) for (const g of games(zip)) {
    let id = start, depth = 0
    for (const san of g.sans) { const e = course.pos[id]?.m[san]; if (!e || e.x || !e.t || !e.n) break; id = e.t; depth++ }
    if (depth < 12) continue
    const res = g.h.Result, studentWon = (res === '1-0' && student === 'w') || (res === '0-1' && student === 'b'), draw = res === '1/2-1/2'
    if (!studentWon && !draw) continue                      // a model game should not show the student's side losing
    const moves = Math.ceil(g.sans.length / 2)
    const elo = Math.min(+g.h.WhiteElo || 0, +g.h.BlackElo || 0)
    const score = depth + (studentWon ? 8 : 0) + (elo >= 2400 ? 3 : elo >= 2200 ? 1 : 0) + (moves <= 45 ? 3 : moves <= 60 ? 1 : -2)
    cands.push({ g, depth, endId: id, score, studentWon })
  }
  cands.sort((a, b) => b.score - a.score)
  const picked = [], seenBranch = new Set(), seenGame = new Set()
  for (const c of cands) {
    if (picked.length >= PER_COURSE) break
    const branch = c.g.sans.slice(0, 14).join(' '), gid = c.g.h.White + c.g.h.Black + c.g.h.Date
    if (seenBranch.has(branch) || seenGame.has(gid)) continue
    const ch = new Chess(); let ok = true, sans = []
    for (const s of c.g.sans) { try { sans.push(ch.move(s, { strict: false }).san) } catch { ok = false; break } }
    if (!ok) continue                                        // only fully replayable games are published
    seenBranch.add(branch); seenGame.add(gid)
    const line = course.lines.filter(l => l.moves.slice(0, c.depth).join(' ') === sans.slice(0, c.depth).join(' ')).sort((a, b) => b.moves.length - a.moves.length)[0]
    picked.push({ id: 'g' + sha(sans.join(' ')).slice(0, 10), white: c.g.h.White, black: c.g.h.Black, whiteElo: +c.g.h.WhiteElo || null, blackElo: +c.g.h.BlackElo || null,
      event: c.g.h.Event || null, site: c.g.h.Site || null, date: c.g.h.Date || null, result: c.g.h.Result, eco: c.g.h.ECO || null,
      moves: sans, followed: c.depth, line: line?.id || null, end: ch.isCheckmate() ? 'checkmate' : null,
      source: { collection: 'PGN Mentor · ' + c.g.zip, url: 'https://www.pgnmentor.com/files.html', index: c.g.idx } })
  }
  writeJson(path.join(OUT, 'games', slug + '.json'), picked)
  summary.push({ slug, candidates: cands.length, picked: picked.length, deepest: picked[0]?.followed || 0 })
}
console.table(summary)

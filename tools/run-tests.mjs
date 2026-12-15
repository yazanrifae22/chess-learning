// Full test run: every suite in tools/tests, one after another (UI suites start their own static server and headless Chrome).
// Usage: node tools/run-tests.mjs [--only unit|data|ui] [--report]     --report rewrites the results table inside TEST_REPORT.md
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(ROOT, 'tools', 'tests')
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null
const WHAT = {
  'unit-learning': 'scheduler (FSRS-5), mastery ladder, stable ids, legacy migration',
  'unit-opponent': 'adaptive opponent sampling, rating bands, coverage',
  'unit-coach': 'Arabic move descriptions, tactical geometry, the 5.exd5 diagonal regression',
  'data-chess': 'independent replay of every line, position, trap and statistic with chess.js',
  'data-engine': 'engine metadata, depth, thresholds, perspective, Stockfish spot re-analysis',
  'data-text': 'curated Arabic texts cross-checked against the data they describe',
  'ui-core': 'shell, library, lesson (learn / guided / exam), board input, layout at 3 viewports',
  'ui-engine': 'Stockfish WASM worker in real Chrome',
  'ui-traps': 'trap encyclopedia, trap lesson, course trap sections',
  'data-tactics': 'independent re-check of data/tactics.json: replay, mate/fork proof per answer, engine fields',
  'ui-train': 'training hub, trap modes (hunter, punish, escape, setup, radar) and one-move tactics',
  'ui-home': 'dashboard, review queue, mixed exam, progress, migration',
  'ui-analysis': 'analysis board, play modes, endings, PGN import',
}
const files = fs.readdirSync(dir).filter(f => /^(unit|data|ui)-.*\.mjs$/.test(f)).sort((a, b) => {
  const o = x => (x.startsWith('unit') ? 0 : x.startsWith('data') ? 1 : 2); return o(a) - o(b) || a.localeCompare(b)
}).filter(f => !only || f.startsWith(only))

const rows = []
let failed = 0
for (const f of files) {
  const t0 = Date.now()
  process.stdout.write(`▶ ${f} … `)
  const r = spawnSync(process.execPath, [path.join(dir, f)], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 30 * 60 * 1000 })
  const out = (r.stdout || '') + (r.stderr || ''), secs = Math.round((Date.now() - t0) / 1000)
  const ok = r.status === 0
  if (!ok) failed++
  // last line that looks like a summary
  const lines = out.trim().split(/\r?\n/).filter(Boolean)
  const summary = [...lines].reverse().find(l => /pass|fail|ok|✓|✔|checks?/i.test(l)) || lines.at(-1) || ''
  console.log((ok ? 'PASS' : 'FAIL') + ` (${secs}s)  ${summary.trim().slice(0, 140)}`)
  if (!ok) console.log(lines.slice(-25).map(l => '    ' + l).join('\n'))
  fs.mkdirSync(path.join(dir, 'out'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'out', f.replace(/\.mjs$/, '.log')), out)
  rows.push({ f, ok, secs, summary: summary.trim().replace(/\|/g, '/').slice(0, 160) })
}
console.log(`\n${rows.length - failed}/${rows.length} suites passed`)

if (process.argv.includes('--report')) {
  const file = path.join(ROOT, 'TEST_REPORT.md')
  const table = `<!-- RESULTS:START -->\nRun: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · Node ${process.version} · ${rows.length - failed}/${rows.length} suites passed\n\n| Suite | Covers | Result | Time | Last summary line |\n|---|---|---|---:|---|\n` +
    rows.map(r => `| \`${r.f}\` | ${WHAT[r.f.replace(/\.mjs$/, '')] || ''} | ${r.ok ? '**PASS**' : '**FAIL**'} | ${r.secs}s | ${r.summary} |`).join('\n') + '\n<!-- RESULTS:END -->'
  let text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '# Test report\n\n<!-- RESULTS:START -->\n<!-- RESULTS:END -->\n'
  text = /<!-- RESULTS:START -->[\s\S]*<!-- RESULTS:END -->/.test(text) ? text.replace(/<!-- RESULTS:START -->[\s\S]*<!-- RESULTS:END -->/, table) : text + '\n' + table + '\n'
  fs.writeFileSync(file, text)
  console.log('updated TEST_REPORT.md')
}
process.exit(failed ? 1 : 0)

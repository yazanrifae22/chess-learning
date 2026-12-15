// Stream the first N bytes of a Lichess monthly dump (CC0) and keep a compact
// per-game record: speed | whiteElo | blackElo | result | first PLIES SAN moves.
// Usage: node tools/sample-lichess.mjs <YYYY-MM> <bytes> <out.txt.gz>
// Nothing is stored except the compact sample; the dump itself is never saved.
import zlib from 'node:zlib'
import fs from 'node:fs'
import { Readable } from 'node:stream'

const [month = '2026-11', bytesArg = '1500000000', out = '../build-claude/lichess-sample.txt.gz'] = process.argv.slice(2)
const BYTES = Number(bytesArg)
const PLIES = 32
const url = `https://database.lichess.org/standard/lichess_db_standard_rated_${month}.pgn.zst`
const SPEED = { Bullet: 'u', UltraBullet: 'u', Blitz: 'b', Rapid: 'r', Classical: 'c', Correspondence: 'x' }

const res = await fetch(url, { headers: { Range: `bytes=0-${BYTES - 1}` } })
if (!res.ok) throw new Error('HTTP ' + res.status)
const gz = zlib.createGzip({ level: 6 })
gz.pipe(fs.createWriteStream(out))
import { StringDecoder } from 'node:string_decoder'
const utf8 = new StringDecoder('utf8')

let tail = '', game = {}, kept = 0, seen = 0, skipped = { speed: 0, elo: 0, short: 0 }, got = 0
const started = Date.now()
function flush(movetext) {
  seen++
  const ev = game.Event || ''
  const sp = Object.keys(SPEED).find(k => ev.includes(k))
  const s = sp ? SPEED[sp] : '?'
  if (s === 'u' || s === 'x' || s === '?') { skipped.speed++; return }
  const w = +game.WhiteElo, b = +game.BlackElo
  if (!w || !b) { skipped.elo++; return }
  const r = game.Result === '1-0' ? 'w' : game.Result === '0-1' ? 'l' : game.Result === '1/2-1/2' ? 'd' : null
  if (!r) return
  const sans = movetext
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ')
    .replace(/[?!]+/g, '')
    .trim().split(/\s+/)
  sans.pop() // result token
  if (sans.length < 4) { skipped.short++; return }
  gz.write(`${s}|${w}|${b}|${r}|${sans.slice(0, PLIES).join(' ')}\n`)
  kept++
}
function onText(text) {
  const lines = (tail + text).split('\n')
  tail = lines.pop()
  for (const line of lines) {
    if (line[0] === '[') {
      const m = /^\[(\w+) "(.*)"\]/.exec(line)
      if (m) game[m[1]] = m[2]
    } else if (line.length > 1 && /^1\./.test(line)) {
      flush(line); game = {}
    }
  }
}
const finish = why => {
  gz.end(() => {})
  const meta = { url, month, compressedBytesRead: got, why, gamesSeen: seen, gamesKept: kept, skipped, plies: PLIES,
    retrieved: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000) }
  fs.writeFileSync(out.replace(/\.txt\.gz$/, '.meta.json'), JSON.stringify(meta, null, 1))
  console.log(JSON.stringify(meta))
}
// pzstd layout: [skippable frame: magic 0x184D2A50, len 4, payload = size of next frame][zstd frame]...
// Node's streaming decoder stops at the first frame end, so frames are split here and decoded one by one.
let buf = Buffer.alloc(0), ended = false
function pump(last) {
  for (;;) {
    if (buf.length < 12) break
    if (buf.readUInt32LE(0) !== 0x184D2A50 || buf.readUInt32LE(4) !== 4) { finish('unexpected frame layout'); ended = true; return }
    const size = buf.readUInt32LE(8)
    if (buf.length < 12 + size) break
    const frame = buf.subarray(12, 12 + size)
    buf = buf.subarray(12 + size)
    onText(utf8.write(zlib.zstdDecompressSync(frame, { params: { [zlib.constants.ZSTD_d_windowLogMax]: 31 } })))
  }
  if (last && !ended) { ended = true; finish('range fully read; trailing partial frame of ' + buf.length + ' bytes discarded') }
}
const body = Readable.fromWeb(res.body)
let lastLog = 0
body.on('data', c => {
  got += c.length; buf = buf.length ? Buffer.concat([buf, c]) : c
  if (buf.length > 12 && buf.length >= 12 + buf.readUInt32LE(8)) pump(false)
  if (got - lastLog > 1e8) { lastLog = got; console.log((got / 1e6 | 0) + ' MB, kept ' + kept) }
})
body.on('end', () => pump(true))
body.on('error', e => { console.log('network: ' + e.message); pump(true) })

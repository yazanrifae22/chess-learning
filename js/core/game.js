// Game: thin controller over chess.js (the only source of legality). See ARCHITECTURE.md §3.
import { Chess } from '../../vendor/chess.js'
import { fenKeyOf, posId } from './ids.js'

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// 4-field FEN keys from data/ ("… w KQkq -") are accepted: chess.js needs the clocks.
const full = fen => {
  if (!fen) return START_FEN
  const f = fen.trim().split(/\s+/)
  while (f.length < 6) f.push(f.length === 4 ? '0' : '1')
  return f.join(' ')
}

export class Game {
  constructor (fen) { this.reset(fen) }

  static fromMoves (sans, fen) {
    const g = new Game(fen)
    for (const s of sans) {
      if (!g.move(s)) throw new Error('Illegal SAN "' + s + '" after ' + g.fen)
    }
    return g
  }

  /** m = SAN string | {from,to,promotion}; returns the chess.js move or null when illegal. */
  move (m) {
    const r = this._apply(m)
    if (r) this._future = []
    return r
  }

  _apply (m) {
    try { return this.raw.move(m) } catch { return null }
  }

  undo () {
    const m = this.raw.undo()
    if (m) this._future.push(m.san)
    return m
  }

  redo () {
    const san = this._future.pop()
    return san ? this._apply(san) : null
  }

  reset (fen) {
    this.startFen = full(fen)
    this.raw = new Chess(this.startFen)
    this._future = []
  }

  get fen () { return this.raw.fen() }
  get key () { return fenKeyOf(this.raw.fen()) }
  get id () { return posId(this.raw.fen()) }
  get turn () { return this.raw.turn() }
  get canRedo () { return this._future.length > 0 }

  /** Map<from, Array<{to, san, promotion?}>> of every legal move. */
  legal () {
    const map = new Map()
    for (const m of this.raw.moves({ verbose: true })) {
      if (!map.has(m.from)) map.set(m.from, [])
      const e = { to: m.to, san: m.san }
      if (m.promotion) e.promotion = m.promotion
      map.get(m.from).push(e)
    }
    return map
  }

  history () { return this.raw.history({ verbose: true }) }

  status () {
    const r = this.raw
    const checkmate = r.isCheckmate()
    const stalemate = r.isStalemate()
    const draw = r.isDraw()
    let reason = null
    if (checkmate) reason = 'checkmate'
    else if (stalemate) reason = 'stalemate'
    else if (r.isInsufficientMaterial()) reason = 'insufficient'
    else if (r.isThreefoldRepetition()) reason = 'repetition'
    else if (draw) reason = 'fifty-moves'
    return { over: r.isGameOver(), checkmate, stalemate, draw, check: r.inCheck(), reason }
  }

  pgn (headers = {}) {
    for (const [k, v] of Object.entries(headers)) this.raw.setHeader(k, String(v))
    return this.raw.pgn()
  }

  /** Verbose description of a SAN in the current position without playing it (null if illegal). */
  peek (san) {
    const c = new Chess(this.raw.fen())
    try { return c.move(san) } catch { return null }
  }
}

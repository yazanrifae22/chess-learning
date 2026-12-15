// FSRS-5 scheduler (pure functions, no I/O). Follows the open-spaced-repetition "Algorithm" wiki page for FSRS-5
// (github.com/open-spaced-repetition/fsrs4anki/wiki/The-Algorithm) and the reference ports (py-fsrs v5, ts-fsrs v5).
// Dates are ISO strings so cards are JSON-safe.

export const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
  1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621]
export const DECAY = -0.5
export const FACTOR = 19 / 81
export const DAY = 86400000
export const MAX_INTERVAL = 365
// card.state: 0 new, 1 learning (first review was Again/Hard), 2 review, 3 relearning (after a lapse)

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const clampD = d => clamp(d, 1, 10)

export function newCard() {
  return { s: 0, d: 0, reps: 0, lapses: 0, last: null, due: null, state: 0 }
}

// R(t,S) = (1 + FACTOR * t / S) ^ DECAY ; t in days
export const forgettingCurve = (t, s) => Math.pow(1 + FACTOR * t / s, DECAY)

export function retrievability(card, now = new Date()) {
  if (!card || !card.last || !(card.s > 0)) return 0
  const t = Math.max(0, (new Date(now) - new Date(card.last)) / DAY)
  return forgettingCurve(t, card.s)
}

// Interval (days) at which retrievability falls to `retention`: I = S/FACTOR * (r^(1/DECAY) - 1), rounded, clamped [1,365].
export function nextInterval(s, retention = 0.9) {
  const i = s / FACTOR * (Math.pow(retention, 1 / DECAY) - 1)
  return clamp(Math.round(i), 1, MAX_INTERVAL)
}

export const initStability = g => Math.max(W[g - 1], 0.1)
export const initDifficulty = g => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1)

// D' = w7 * D0(4) + (1 - w7) * (D + dD * (10 - D) / 9), dD = -w6 * (G - 3)   (linear damping + mean reversion to D0(4))
export function nextDifficulty(d, g) {
  const delta = -W[6] * (g - 3)
  const damped = d + delta * (10 - d) / 9
  return clampD(W[7] * initDifficulty(4) + (1 - W[7]) * damped)
}

// successful recall: S' = S * (1 + e^w8 * (11-D) * S^-w9 * (e^(w10*(1-R)) - 1) * hardPenalty(w15) * easyBonus(w16))
export function stabilityAfterRecall(s, d, r, g) {
  const hard = g === 2 ? W[15] : 1
  const easy = g === 4 ? W[16] : 1
  return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy)
}

// lapse: S' = w11 * D^-w12 * ((S+1)^w13 - 1) * e^(w14*(1-R)), never above the old S
export function stabilityAfterLapse(s, d, r) {
  const n = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r))
  return Math.max(0.1, Math.min(n, s))
}

// same-day review: S' = S * e^(w17 * (G - 3 + w18))
export const stabilityShortTerm = (s, g) => Math.max(0.1, s * Math.exp(W[17] * (g - 3 + W[18])))

const iso = ms => new Date(ms).toISOString()

// Pure: returns a NEW card. grade 1 again, 2 hard, 3 good, 4 easy.
export function review(card, grade, now = new Date()) {
  const g = clamp(Math.round(grade), 1, 4)
  const nowMs = +new Date(now)
  const first = !card || card.state === 0 || !(card.s > 0) || !card.last
  let s, d, state, lapses = card?.lapses || 0
  if (first) {
    s = initStability(g); d = initDifficulty(g)
    state = g >= 3 ? 2 : 1
  } else {
    const t = Math.max(0, (nowMs - +new Date(card.last)) / DAY)
    const r = forgettingCurve(t, card.s)
    d = nextDifficulty(card.d, g)
    if (t < 1) s = stabilityShortTerm(card.s, g)
    else if (g === 1) s = stabilityAfterLapse(card.s, card.d, r)
    else s = stabilityAfterRecall(card.s, card.d, r, g)
    if (g === 1) { lapses++; state = 3 } else state = 2
  }
  const sameDayAgain = g === 1
  const due = sameDayAgain ? iso(nowMs + 10 * 60000) : iso(nowMs + nextInterval(s) * DAY)
  return { s, d, reps: (card?.reps || 0) + 1, lapses, last: iso(nowMs), due, state }
}

/* gradeFrom mapping (answer -> FSRS grade):
 *   wrong                                              -> 1 Again
 *   right, hint level 3 (move was revealed)            -> 1 Again
 *   right, hint level 2                                -> 2 Hard
 *   right, hint level 1, or after a wrong attempt
 *         (attempts >= 1), or slower than 20 s         -> 2 Hard
 *   right, no hint, first try, < 20 s                  -> 3 Good
 *   right, no hint, first try, < 4 s, not the first
 *         exposure (first !== true)                    -> 4 Easy
 * `attempts` = wrong tries made before this answer in the same exposure. `first` = this is the first exposure
 * of the item (optional; default false). */
export function gradeFrom({ ok, hints = 0, ms = 0, attempts = 0, first = false } = {}) {
  if (!ok) return 1
  if (hints >= 3) return 1
  if (hints === 2) return 2
  if (hints === 1 || attempts >= 1 || ms >= 20000) return 2
  if (ms < 4000 && !first) return 4
  return 3
}

# Stockfish.js (vendored)

- Build: `stockfish-18-lite-single.js` + `stockfish-18-lite-single.wasm` (about 7 MB wasm), Stockfish.js 18 by nmrugg / Chess.com.
- Single-threaded "lite" build (no SharedArrayBuffer, so it works on GitHub Pages without special headers). Net: nn-9067e33176e.
- Source: https://github.com/nmrugg/stockfish.js (npm package `stockfish@18.0.0`; files copied from the package's `bin/` folder unchanged).
- Licence: GPLv3 (see `Copying.txt`). Based on Stockfish (https://github.com/official-stockfish/Stockfish), also GPLv3. The licence applies to these two files; the site must keep this notice and offer the source link above.
- Usage: `new Worker('vendor/stockfish/stockfish-18-lite-single.js')`, speak UCI through `postMessage` / `onmessage`. The worker finds its wasm by replacing `.js` with `.wasm` in its own URL, so both files must stay side by side with the same base name. Wrapper: `js/core/engine.js`.
- Supports `Skill Level` (0-20) and `UCI_LimitStrength` / `UCI_Elo` (1320-3190).

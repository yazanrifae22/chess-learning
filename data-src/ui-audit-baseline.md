# UI audit - baseline (build-claude/baseline), Chrome headless, Playwright
Screenshots: `../build-claude/baseline-shots/` (local only, not in the repository: base-WxH-top/full.png, flow-01..08, base-320-library-modal.png).
Default (fresh) state: learn mode, line 0-0, **p=10** (board opens mid-line at move 10 of 25, arrow g5->f7).

## 1. Horizontal overflow
- OK at all 6 viewports: scrollWidth == innerWidth (320/360/390/430/768/1440), no element past the edges; library dialog at 320 = 282px wide, no overflow (base-320-library-modal.png). No issue.

## 2. Board / fold / scroll distances (learn tab, fresh state)
| vp | board px (cell) | board bottom | Next bottom | coach text top (below board) | path select top (below board) | scroll to reach select |
|---|---|---|---|---|---|---|
| 320x568 | 298 (37.3) | 532 | **587 > 568** | 658 (+126) | 933 (+401) | **415px** |
| 360x800 | 335 (41.9) | 569 | 624 | 695 (+126) | 950 (+381) | 200px |
| 390x844 | 363 (45.4) | 602 | 657 | 728 (+126) | 957 (+355) | 163px |
| 430x932 | 400 (50) | 640 | 695 | 766 (+126) | 995 (+355) | 113px |
| 768x1024 | 590 (73.8) | 830 | 885 | 956 | 1134 (+304) | 160px |
| 1440x900 | 582 (72.8) | 800 | 868 | 512 (side column) | 335 (side column) | 0 |
- HIGH (320x568): Next button (`#next`, bottom 587) is cut by the fold by 19px; real iPhone SE Safari chrome removes ~80-100px more, so board + main action don't fit together. Coach text needs 193px scroll, path select 415px.
- MEDIUM (all phones): board is square and fully visible everywhere (w==h). Mobile order is tabs > board > controls > coach > memory > ... > `#line` select (path selector sits ~1000px down, docH 1451-1507px, i.e. 1.7-2 screens). Coach explanation is 126px below the board: visible on 390+ without scroll, not on 320.
- LOW: 16 edge pieces (rank 1 / rank 8, e.g. a8,c8,d8,e8) have their SVG (107% of cell) 1-2px outside `.boardbox` (overflow:hidden) -> trimmed by ~1px; visually invisible in screenshots (pieces have padding). No real clipping seen.
- MEDIUM: coordinate labels render (ranks 8-1 left, files a-h bottom, LTR) but are tiny: font `2.15cqw` = **6.4px @320, 7.8px @390, 8.6px @430**, 12.5px @1440. Below any legible minimum on phones; file letters sit in the bottom-right corner of the cell, overlapping the piece sprite.
- LOW: last-move highlight is a translucent yellow box-shadow on purple -> muddy brownish square (base-320x568-top.png, f6) - weak contrast.

## 3. Touch targets (<44x44 CSS px), non-board interactive elements
- 320: 42 elements / 390: 45 / 360,430,768: 45 / 1440: 42 (of 112 interactive). Plus board squares: **64 squares under 44px at 320 (37px) and 360 (42px)**; at 390+ squares are 45+ (OK).
- Worst offenders @390: `#browse` 102x30 (HIGH), `summary` 317x24, `#today` 92x38, `#review` 95x38, `#drill` 166x38, `#info` 113x38, 25x `#moves button` 38x38..47x38 (move list chips, HIGH: dense row of 38px chips), `#help` **32x42**, nav `#stats` 43x42, `#home` 48x42, `#quiz` 50x42, 3x `.tabs button` 118x42, `#restart`/`#flip` 42x45, `#guide`, `#branch`, `#random` x42 high. Nav buttons are 43-72px wide with 1-4px gaps (mis-tap risk).
- Rule of thumb: 42px is the CSS min-height default (`button{min-height:42px}`), so almost every control misses 44.

## 4. Header / nav (320 and 360)
- No wrap, truncation or overlap at 320/360 (bar fixed 60px; brand icon hidden <=390; nav items 43-72px wide, no overlaps measured). h1 is one line at 320/360 ("هجوم الكبد المقلي" 20px); longer course names not tested (the select has ellipsis). PASS.
- LOW: nav has no `aria-current` on the active tab; the logo-less "المدرّب" button only scrolls to top (does nothing when already at top).

## 5. RTL / LTR
- PASS: `<html lang=ar dir=rtl>`; Arabic text right-aligned (`text-align:start` in rtl); `#board`, `#moves`, `#san`, `#english` are `dir=ltr`; notation (e4, Nf3) and square names wrapped in `<bdi dir=ltr>`. Flipped board labels verified correct (see 7).
- LOW: `.eyebrow` (English course name) is `text-align:right` inside RTL heading - fine, but it is 10px at <=860px.

## 6. Safe areas (static)
- HIGH-ish for iPhone: viewport meta is `width=device-width,initial-scale=1` - **no `viewport-fit=cover`, no `env(safe-area-inset-*)` anywhere in style.css**. Works only because content stays in the letterboxed safe area; when going to cover/PWA it will hit notch/home indicator. Also `body{min-height:100vh}` (not `dvh`; only the dialog uses `dvh`). `theme-color` present. No PWA manifest.

## 7. Flow test @390x844 (fresh localStorage)
- Practice tab: starts at p=0, "العب نقلة الأبيض" + "اختر القطعة ثم اضغط على المربع المقصود. سيلعب الخصم تلقائيًا." (flow-01). Tap from-square (52) -> class `selected` (orange fill only, no legal-move dots) -> tap 36: line advanced p=0 -> **p=2**, opponent auto-replied (e5). PASS (flow-03).
- Wrong but legal move (a2-a3, 48->40): feedback "هذه النقلة خارج المسار. حاول من جديد." errors=1, `results["0-0"].wrong`=1 (flow-04).
- ILLEGAL move (rook a1 -> a5 through pawn, 56->24): **identical message "هذه النقلة خارج المسار..."**, errors=2. **HIGH**: no distinction between illegal and "legal but not in the line"; every illegal tap is also scored as a mistake. No legal-move validation, no hint of why (flow-05). (Only alternate-line moves get a special message.)
- MEDIUM: "wrong" feedback is a text line in the coach card only; board gives no visual shake/red flag; scroll position could hide it on 320.
- Finishing the line in practice (12 more correct pairs): end text "أكملت المسار، جرّبه دون مساعدة" + error count; Next label becomes "المسار التالي" (flow-06).
- Black course `start(7,0,0)` (Caro-Kann): `flip=true`, board shown from Black's side: top-left = h1, bottom-left = h8; rank labels top->bottom `12345678`, file labels left->right `hgfedcba`. **Correct.** Practice for Black (`start(7,0,1)`): auto-plays White's first move, p=1, "العب نقلة الأسود" (flow-08). PASS. No console/page errors.
- Note: tab switch to Learn->Practice restarts line (start()) and loses position; "tabs" are not a tablist (no role=tab).

## 8. Performance (cold, no cache, local server, no compression)
- Transfer on first load: **~1.54 MB** (index 3.9K, style 9.6K, pieces.js 23.7K, coach 3.0K, review 13.8K, app 10.3K, fonts 3x ~9.4K=28K, **lessons.js 1,523,633 B = 99% of bytes**). gzip would be 100,831 B, brotli 65,652 B - server compression is mandatory (static host must enable it; http-server did not).
- DOMContentLoaded 145ms, load 147ms, first paint/FCP 96ms (localhost, desktop CPU; scripts are synchronous/parser-blocking, no `defer`; lessons.js must be fully downloaded before app boots - on 3G ~1.5MB uncompressed = many seconds of blank/unrendered body since script sits before app).
- JS heap after load 7.5 MB used (9.0 MB total); lessons.js compile+eval 12 ms desktop (expect 5-10x on low-end phones); DOM nodes 446. Data: 19 courses, 627 lines parsed up front.
- LOW: fonts load late (start ~53ms after scripts; `@font-face` without `font-display`) -> flash of Arial fallback / invisible text risk.

## 9. Persistence
- localStorage keys: `naqla.v1` only (295 B after one finished line; legacy `fried46-v1` read once for migration). Contents: days, goal, session, partial, c, l, p, mode, flip, guide, errors, helped, results.
- **Progress keyed by array index**: `results["0-0"]`, `days[date].ids:["0-0"]` = `courseIndex-lineIndex`. MEDIUM-HIGH: reordering/inserting/removing a course or line in lessons.js silently remaps or loses all user progress (and migration check is only `courses[c].lines[l].moves.length>=p`). Needs stable ids.
- Per result: `{clean,wrong,due,stage,miss,finished}`; whole state rewritten on every `render()` (every tap), synchronous, no versioning beyond key name, no quota growth concern at ~300 B/line (627 lines ~ <60 KB worst case).
- LOW: state also persists transient UI (`p`, `errors`, `flip`) so a first-time user re-opens mid-line (fresh default `p:10`).

## 10. Accessibility quick pass
- PASS: all icon-only buttons have aria-label (#help, #restart, #flip, #close); all 64 board squares have aria-label ("e4 البيدق الأبيض"); tabs expose `aria-pressed`; `.coach` is `aria-live=polite`; `:focus-visible` outline 3px orange on button/select; html lang=ar.
- HIGH: board is rebuilt via `innerHTML` on every selection (`draw()`); verified keyboard focus on a square then Enter -> `document.activeElement` becomes BODY (focus lost after each select). Keyboard/switch users cannot complete a move. 64 board buttons are all tab stops (no roving tabindex, no arrow-key nav); `#board` has no role/aria-label; `#arrow` svg not aria-hidden.
- MEDIUM: colour-only signalling: selected square (orange), last move (yellow tint), hint arrow (amber), side-to-move dot (`#turn` white/black circle, no text besides "دور X" - OK there). Move feedback is text (good) but not colour-distinct (no error colour).
- MEDIUM: `<dialog>` has no accessible name (no aria-labelledby); `#progress` has no label; no skip link; no `prefers-reduced-motion` handling (smooth-scroll `behavior:'smooth'`). Tabs lack role=tablist/tab.
- LOW: muted text `#b3b2ca` on `#1b1b29` is ok contrast; 6-10px coordinate/eyebrow text is not.

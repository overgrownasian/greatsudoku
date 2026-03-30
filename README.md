# Great Sudoku

`Great Sudoku` is a browser-based Sudoku game inspired by the feel of Good Sudoku, built with plain HTML, CSS, and JavaScript.

It is designed to work well on both desktop and mobile, supports installable PWA behavior, and keeps progress in `localStorage` so an in-progress puzzle survives refreshes and relaunches.

## Features

- Responsive desktop and mobile layouts
- PWA-friendly install metadata and offline cache
- Prebuilt puzzle banks with 50 puzzles each for `easy`, `medium`, and `hard`
- Automatic candidate notes based on Sudoku constraints
- Candidate cleanup after placements
- Manual note highlighting and cross-out annotations
- Local-box auto-fill for single-candidate cells
- Score tracking
- Undo support
- Persistent saved game state via `localStorage`

## Tech Stack

- `index.html` for the app shell
- `styles.css` for layout, theming, and responsive behavior
- `app.js` for game state, rendering, persistence, and interaction logic
- `manifest.webmanifest` and `sw.js` for PWA support
- `vendor/sudoku.js` and `scripts/generate-puzzle-bank.js` for building puzzle banks

## Project Structure

```text
.
├── app.js
├── data/
│   ├── easy.json
│   ├── medium.json
│   └── hard.json
├── icon.svg
├── index.html
├── manifest.webmanifest
├── README.md
├── scripts/
│   └── generate-puzzle-bank.js
├── styles.css
├── sw.js
└── vendor/
    └── sudoku.js
```

## Running Locally

Serve the folder over HTTP so the puzzle bank, manifest, and service worker all load correctly.

```bash
python3 -m http.server 8000
```

Then open:

```text
http://127.0.0.1:8000/index.html
```

## Puzzle Banks

The app now loads from pre-generated puzzle banks:

- [data/easy.json](/Users/brandenushio/GreatSudoku/data/easy.json)
- [data/medium.json](/Users/brandenushio/GreatSudoku/data/medium.json)
- [data/hard.json](/Users/brandenushio/GreatSudoku/data/hard.json)

Each file contains 50 puzzles.

To regenerate the banks:

```bash
node scripts/generate-puzzle-bank.js
```

The generator uses the vendored `sudoku.js` library to create solved boards and then carves them down to the target clue counts used by this project.

## Interaction Notes

### Desktop

- Single click selects a cell
- Double click applies the active tool to the selected cell
- Clicking a keypad number again deselects it

### Mobile

- Single tap applies the active tool
- Extra controls live in the hamburger menu

## Persistence

The current puzzle state is saved in `localStorage` under:

```text
good-sudoku-state-v1
```

If a saved game exists, it is restored on load. Otherwise a new puzzle is picked from the active difficulty bank.

## PWA Notes

This project includes:

- standalone display metadata in the manifest
- iPhone home-screen meta tags
- a basic service worker cache for the app shell and puzzle bank files

If you change cached assets and do not see updates immediately, refresh once or reinstall the home-screen app so the newer cache version is used.

## Known Limitations

- Puzzle selection is random from the bank rather than tracked to avoid repeats
- Saved state is local to the browser/device
- The prebuilt banks are generated for speed, not human-rated uniqueness guarantees

## Credits

- Puzzle generation support is based on `robatron/sudoku.js`

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const VENDOR_PATH = path.join(ROOT, "vendor", "sudoku.js");
const OUTPUT_DIR = path.join(ROOT, "data");

const CONFIG = {
  easy: { givens: 31, count: 50 },
  medium: { givens: 26, count: 50 },
  hard: { givens: 23, count: 50 },
};

function loadSudoku() {
  const source = fs.readFileSync(VENDOR_PATH, "utf8");
  const context = { console, Math };
  context.global = context;
  context.window = context;
  context.self = context;
  vm.createContext(context);
  vm.runInContext(source, context, { filename: "vendor/sudoku.js" });
  return context.sudoku;
}

function toAppBoardString(board) {
  return board.replaceAll(".", "0");
}

function shuffle(array) {
  const copy = [...array];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

function carvePuzzle(solution, givens) {
  const cells = solution.split("");
  const indexes = shuffle([...Array(81).keys()]);
  const blanksNeeded = 81 - givens;

  for (let index = 0; index < blanksNeeded; index += 1) {
    cells[indexes[index]] = "0";
  }

  return cells.join("");
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function buildBank(sudoku, difficulty, givens, count) {
  const seen = new Set();
  const puzzles = [];

  while (puzzles.length < count) {
    const solution = sudoku.generate(81, false);
    const puzzle = carvePuzzle(solution, givens);

    if (!solution || seen.has(puzzle)) {
      continue;
    }

    seen.add(puzzle);
    puzzles.push({
      id: `${difficulty}-${String(puzzles.length + 1).padStart(2, "0")}`,
      title: `${difficulty[0].toUpperCase()}${difficulty.slice(1)} ${String(puzzles.length + 1).padStart(2, "0")}`,
      difficulty,
      puzzle,
      solution,
    });
  }

  return { puzzles };
}

function main() {
  const sudoku = loadSudoku();
  ensureDir(OUTPUT_DIR);
  const requestedDifficulty = process.argv[2];

  for (const [difficulty, { givens, count }] of Object.entries(CONFIG)) {
    if (requestedDifficulty && requestedDifficulty !== difficulty) {
      continue;
    }
    const bank = buildBank(sudoku, difficulty, givens, count);
    const outputPath = path.join(OUTPUT_DIR, `${difficulty}.json`);
    fs.writeFileSync(outputPath, `${JSON.stringify(bank, null, 2)}\n`, "utf8");
    console.log(`Wrote ${bank.puzzles.length} ${difficulty} puzzles to ${outputPath}`);
  }
}

main();

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const DIFFICULTY_META = {
  easy: { label: "Easy", perCell: 10, completionBonus: 250 },
  medium: { label: "Medium", perCell: 18, completionBonus: 500 },
  hard: { label: "Hard", perCell: 28, completionBonus: 900 },
};
const AUTO_FILL_DELAY_MS = 220;
const STORAGE_KEY = "good-sudoku-state-v1";
const PUZZLE_BANK_FILES = {
  easy: "./data/easy.json",
  medium: "./data/medium.json",
  hard: "./data/hard.json",
};

const state = {
  values: Array(81).fill(0),
  fixed: Array(81).fill(false),
  solution: Array(81).fill(0),
  initialPuzzle: "",
  difficulty: "easy",
  selectedCell: 0,
  selectedDigit: 0,
  mode: "fill",
  manualNotes: Array.from({ length: 81 }, () => new Set()),
  manualCrossouts: Array.from({ length: 81 }, () => new Set()),
  history: [],
  currentPuzzleId: null,
  puzzleBanks: {
    easy: [],
    medium: [],
    hard: [],
  },
  message: "Loading puzzle bank...",
  isAnimating: false,
};

const boardEl = document.querySelector("#sudoku-board");
const keypadEl = document.querySelector("#keypad");
const scoreReadoutEl = document.querySelector("#score-readout");
const messageBannerEl = document.querySelector("#message-banner");
const celebrationOverlayEl = document.querySelector("#celebration-overlay");
const generateBtn = document.querySelector("#generate-btn");
const mobileMenuBtn = document.querySelector("#mobile-menu-btn");
const mobileDrawerEl = document.querySelector("#mobile-drawer");
const mobileCloseBtn = document.querySelector("#mobile-close-btn");
const undoBtn = document.querySelector("#undo-btn");
const modeButtons = Array.from(document.querySelectorAll(".mode-btn"));
const difficultyButtons = Array.from(document.querySelectorAll(".difficulty-btn"));
const mobileDifficultyButtons = Array.from(document.querySelectorAll(".mobile-difficulty-btn"));
const mobileGenerateBtn = document.querySelector("#mobile-generate-btn");
const mobileResetBtn = document.querySelector("#mobile-reset-btn");
const mobileScoreReadoutEl = document.querySelector("#mobile-score-readout");
const mobileHeaderScoreReadoutEl = document.querySelector("#mobile-header-score-readout");

let celebrationTimeoutId = null;
let generatedPuzzleCount = 0;
let lastTouchEndAt = 0;

function isMobileLayout() {
  return window.matchMedia("(max-width: 640px)").matches;
}

function setMobileDrawerOpen(open) {
  if (!mobileDrawerEl || !mobileMenuBtn) {
    return;
  }

  mobileDrawerEl.classList.toggle("open", open);
  mobileDrawerEl.setAttribute("aria-hidden", String(!open));
  mobileMenuBtn.setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("drawer-open", open);
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Standalone/PWA support is best-effort; the game still works without it.
    });
  });
}

function preventDoubleTapZoom() {
  document.addEventListener(
    "touchend",
    (event) => {
      const now = Date.now();
      if (now - lastTouchEndAt < 300) {
        event.preventDefault();
      }
      lastTouchEndAt = now;
    },
    { passive: false }
  );
}

function delay(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function getRow(index) {
  return Math.floor(index / 9);
}

function getCol(index) {
  return index % 9;
}

function getBox(index) {
  return Math.floor(getRow(index) / 3) * 3 + Math.floor(getCol(index) / 3);
}

function arePeers(a, b) {
  return getRow(a) === getRow(b) || getCol(a) === getCol(b) || getBox(a) === getBox(b);
}

function cloneSetArray(setArray) {
  return setArray.map((set) => new Set(set));
}

function snapshotState() {
  return {
    values: [...state.values],
    manualNotes: cloneSetArray(state.manualNotes),
    manualCrossouts: cloneSetArray(state.manualCrossouts),
    selectedCell: state.selectedCell,
    selectedDigit: state.selectedDigit,
    mode: state.mode,
    message: state.message,
  };
}

function restoreState(snapshot) {
  state.values = [...snapshot.values];
  state.manualNotes = cloneSetArray(snapshot.manualNotes);
  state.manualCrossouts = cloneSetArray(snapshot.manualCrossouts);
  state.selectedCell = snapshot.selectedCell;
  state.selectedDigit = snapshot.selectedDigit;
  state.mode = snapshot.mode;
  state.message = snapshot.message;
  render();
}

function pushHistory() {
  state.history.push(snapshotState());
}

function setMessage(message) {
  state.message = message;
}

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function serializeSetArray(setArray) {
  return setArray.map((set) => [...set].sort((a, b) => a - b));
}

function deserializeSetArray(serialized) {
  if (!Array.isArray(serialized) || serialized.length !== 81) {
    return Array.from({ length: 81 }, () => new Set());
  }

  return serialized.map((entry) => new Set(Array.isArray(entry) ? entry : []));
}

function saveStateToStorage() {
  if (!canUseStorage() || state.isAnimating) {
    return;
  }

  if (!state.initialPuzzle || !state.solution.some((value) => value !== 0) || !state.fixed.some((value) => value)) {
    return;
  }

  const payload = {
    values: state.values,
    fixed: state.fixed,
    solution: state.solution,
    initialPuzzle: state.initialPuzzle,
    difficulty: state.difficulty,
    selectedCell: state.selectedCell,
    selectedDigit: state.selectedDigit,
    mode: state.mode,
    manualNotes: serializeSetArray(state.manualNotes),
    manualCrossouts: serializeSetArray(state.manualCrossouts),
    currentPuzzleId: state.currentPuzzleId,
  };

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function loadStateFromStorage() {
  if (!canUseStorage()) {
    return false;
  }

  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return false;
  }

  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data.values) || data.values.length !== 81) {
      return false;
    }
    if (
      !Array.isArray(data.solution) ||
      data.solution.length !== 81 ||
      !data.solution.some((value) => Number(value) !== 0) ||
      !Array.isArray(data.fixed) ||
      data.fixed.length !== 81 ||
      !data.fixed.some(Boolean) ||
      typeof data.initialPuzzle !== "string" ||
      !/[1-9]/.test(data.initialPuzzle)
    ) {
      window.localStorage.removeItem(STORAGE_KEY);
      return false;
    }

    state.values = data.values.map(Number);
    state.fixed = Array.isArray(data.fixed) && data.fixed.length === 81 ? data.fixed.map(Boolean) : state.values.map((value) => value !== 0);
    state.solution = Array.isArray(data.solution) && data.solution.length === 81 ? data.solution.map(Number) : Array(81).fill(0);
    state.initialPuzzle = typeof data.initialPuzzle === "string" ? data.initialPuzzle : state.values.join("");
    state.difficulty = typeof data.difficulty === "string" ? data.difficulty : "easy";
    state.selectedCell = Number.isInteger(data.selectedCell) ? data.selectedCell : 0;
    state.selectedDigit = Number.isInteger(data.selectedDigit) ? data.selectedDigit : 0;
    state.mode = typeof data.mode === "string" ? data.mode : "fill";
    state.manualNotes = deserializeSetArray(data.manualNotes);
    state.manualCrossouts = deserializeSetArray(data.manualCrossouts);
    state.currentPuzzleId = typeof data.currentPuzzleId === "string" ? data.currentPuzzleId : "saved-game";
    state.history = [];
    reconcileAnnotations();
    setMessage("Restored your in-progress puzzle.");
    return true;
  } catch {
    return false;
  }
}

function pickRandomPuzzle(difficulty) {
  const bank = state.puzzleBanks[difficulty] || [];
  if (!bank.length) {
    return null;
  }

  const choice = bank[Math.floor(Math.random() * bank.length)];
  generatedPuzzleCount += 1;
  return {
    ...choice,
    id: `${choice.id}-${generatedPuzzleCount}`,
  };
}

async function loadPuzzleBanks() {
  const entries = await Promise.all(
    Object.entries(PUZZLE_BANK_FILES).map(async ([difficulty, file]) => {
      const response = await fetch(file);
      if (!response.ok) {
        throw new Error(`Failed to load ${difficulty} bank`);
      }

      const data = await response.json();
      return [difficulty, Array.isArray(data.puzzles) ? data.puzzles : []];
    })
  );

  state.puzzleBanks = Object.fromEntries(entries);
}

function triggerCelebration() {
  if (!celebrationOverlayEl) {
    return;
  }

  celebrationOverlayEl.innerHTML = "";
  celebrationOverlayEl.classList.add("active");
  const colors = ["#ff9d2f", "#ef6b6b", "#2e3440", "#f7bf14", "#ffffff"];

  for (let index = 0; index < 48; index += 1) {
    const piece = document.createElement("div");
    piece.className = "confetti-piece";
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[index % colors.length];
    piece.style.animationDuration = `${2000 + Math.random() * 1400}ms`;
    piece.style.animationDelay = `${Math.random() * 250}ms`;
    piece.style.setProperty("--drift", `${Math.round((Math.random() - 0.5) * 180)}px`);
    piece.style.setProperty("--spin", `${Math.round((Math.random() - 0.5) * 1200)}deg`);
    celebrationOverlayEl.appendChild(piece);
  }

  window.clearTimeout(celebrationTimeoutId);
  celebrationTimeoutId = window.setTimeout(() => {
    celebrationOverlayEl.classList.remove("active");
    celebrationOverlayEl.innerHTML = "";
  }, 2600);
}

function getCandidates(index, values = state.values) {
  if (values[index] !== 0) {
    return [];
  }

  const disallowed = new Set();
  const row = getRow(index);
  const col = getCol(index);
  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;

  for (let c = 0; c < 9; c += 1) {
    disallowed.add(values[row * 9 + c]);
  }

  for (let r = 0; r < 9; r += 1) {
    disallowed.add(values[r * 9 + col]);
  }

  for (let r = boxRow; r < boxRow + 3; r += 1) {
    for (let c = boxCol; c < boxCol + 3; c += 1) {
      disallowed.add(values[r * 9 + c]);
    }
  }

  return DIGITS.filter((digit) => !disallowed.has(digit));
}

function reconcileAnnotations() {
  state.manualNotes.forEach((noteSet, index) => {
    const allowed = new Set(getCandidates(index));
    for (const digit of [...noteSet]) {
      if (!allowed.has(digit)) {
        noteSet.delete(digit);
      }
    }
  });

  state.manualCrossouts.forEach((crossoutSet, index) => {
    const allowed = new Set(getCandidates(index));
    for (const digit of [...crossoutSet]) {
      if (!allowed.has(digit)) {
        crossoutSet.delete(digit);
      }
    }
  });
}

async function autoFillSingles(originIndex) {
  let placements = 0;
  let changed = true;
  const relevantCells = new Set();
  const originBox = getBox(originIndex);

  relevantCells.add(originIndex);
  for (let index = 0; index < 81; index += 1) {
    if (getBox(index) === originBox) {
      relevantCells.add(index);
    }
  }

  while (changed) {
    changed = false;

    for (const index of relevantCells) {
      if (state.values[index] !== 0) {
        continue;
      }

      const candidates = getCandidates(index);
      if (candidates.length === 1) {
        await delay(AUTO_FILL_DELAY_MS);
        state.values[index] = candidates[0];
        state.manualNotes[index].clear();
        state.manualCrossouts[index].clear();
        placements += 1;
        changed = true;
        render();
      }
    }

    if (changed) {
      reconcileAnnotations();
    }
  }

  return placements;
}

function isSolved() {
  return state.values.every((value, index) => value === state.solution[index]);
}

function getScore() {
  const filledEditable = state.values.reduce((total, value, index) => {
    if (!state.fixed[index] && value !== 0) {
      return total + 1;
    }
    return total;
  }, 0);
  const meta = DIFFICULTY_META[state.difficulty];
  let score = filledEditable * meta.perCell;

  if (isSolved()) {
    score += meta.completionBonus;
  }

  return score;
}

function getPlacedCount(digit) {
  return state.values.reduce((total, value) => total + (value === digit ? 1 : 0), 0);
}

function beginNewPuzzle(puzzle) {
  state.currentPuzzleId = puzzle.id;
  state.initialPuzzle = puzzle.puzzle;
  state.values = puzzle.puzzle.split("").map(Number);
  state.fixed = puzzle.puzzle.split("").map((value) => value !== "0");
  state.solution = puzzle.solution.split("").map(Number);
  state.selectedCell = state.values.findIndex((value) => value === 0);
  if (state.selectedCell < 0) {
    state.selectedCell = 0;
  }
  state.selectedDigit = 0;
  state.mode = "fill";
  state.manualNotes = Array.from({ length: 81 }, () => new Set());
  state.manualCrossouts = Array.from({ length: 81 }, () => new Set());
  state.history = [];
  setMessage(`${puzzle.title} loaded.`);
  reconcileAnnotations();
  render();
}

async function addGeneratedPuzzle(difficulty) {
  if (state.isAnimating) {
    return;
  }

  state.isAnimating = true;
  setMessage(`Generating a ${DIFFICULTY_META[difficulty].label.toLowerCase()} puzzle...`);
  renderControls();

  let puzzle = null;
  try {
    puzzle = pickRandomPuzzle(difficulty);
  } catch (error) {
    puzzle = null;
  }

  state.isAnimating = false;

  if (!puzzle) {
    setMessage("No prebuilt puzzles are available for that difficulty.");
    render();
    return;
  }
  beginNewPuzzle(puzzle);
}

function setDifficulty(difficulty) {
  state.difficulty = difficulty;
  if (state.isAnimating) {
    renderControls();
    return;
  }

  addGeneratedPuzzle(difficulty);
}

function setMode(mode) {
  state.mode = mode;
  render();
}

function setSelectedDigit(digit) {
  state.selectedDigit = state.selectedDigit === digit ? 0 : digit;
  render();
}

async function handleKeypadDigit(digit) {
  if (!isMobileLayout()) {
    setSelectedDigit(digit);
    return;
  }

  if (state.selectedDigit === digit) {
    state.selectedDigit = 0;
    render();
    return;
  }

  state.selectedDigit = digit;
  render();

  if (state.selectedCell !== null) {
    await handleCellActionAsync(state.selectedCell);
  }
}

function selectCell(index) {
  state.selectedCell = index;
  render();
}

async function placeDigit(index, digit) {
  if (state.isAnimating) {
    return false;
  }

  if (state.fixed[index]) {
    return false;
  }

  if (state.values[index] === digit) {
    state.values[index] = 0;
    state.manualNotes[index].clear();
    state.manualCrossouts[index].clear();
    reconcileAnnotations();
    setMessage("Cell cleared.");
    return true;
  }

  const candidates = getCandidates(index);
  if (!candidates.includes(digit)) {
    setMessage(`That ${digit} is not one of the valid notes for this cell.`);
    return false;
  }

  state.values[index] = digit;
  state.manualNotes[index].clear();
  state.manualCrossouts[index].clear();
  reconcileAnnotations();
  state.isAnimating = true;
  render();
  const autoFilled = await autoFillSingles(index);
  state.isAnimating = false;

  if (isSolved()) {
    triggerCelebration();
    setMessage(`Solved ${DIFFICULTY_META[state.difficulty].label} puzzle.`);
  } else if (autoFilled > 0) {
    setMessage(`Placed ${digit} and auto-filled ${autoFilled} single-note ${autoFilled === 1 ? "cell" : "cells"}. Score: ${getScore()}`);
  } else {
    setMessage(`Placed ${digit}. Score: ${getScore()}`);
  }

  return true;
}

function clearCell(index) {
  if (state.fixed[index]) {
    return false;
  }

  state.values[index] = 0;
  state.manualNotes[index].clear();
  state.manualCrossouts[index].clear();
  reconcileAnnotations();
  setMessage("Cell cleared.");
  return true;
}

function toggleAnnotation(index, digit, type) {
  if (state.fixed[index] || state.values[index] !== 0) {
    return false;
  }

  const candidates = new Set(getCandidates(index));
  if (!candidates.has(digit)) {
    setMessage(`That ${digit} is already eliminated for this cell.`);
    return false;
  }

  const targetSet = type === "note" ? state.manualNotes[index] : state.manualCrossouts[index];
  if (targetSet.has(digit)) {
    targetSet.delete(digit);
    setMessage(`${type === "note" ? "Highlight" : "Cross-out"} removed for ${digit}.`);
  } else {
    targetSet.add(digit);
    setMessage(`${digit} ${type === "note" ? "highlighted" : "crossed out"} in this cell.`);
  }

  if (type === "note") {
    state.manualCrossouts[index].delete(digit);
  } else {
    state.manualNotes[index].delete(digit);
  }

  return true;
}

function handleCellAction(index) {
  handleCellActionAsync(index);
}

async function handleCellActionAsync(index) {
  if (state.isAnimating) {
    return;
  }

  selectCell(index);

  if (!state.selectedDigit) {
    return;
  }

  let changed = false;

  if (state.mode === "fill") {
    if (state.fixed[index]) {
      setMessage("That clue is locked.");
      renderControls();
      return;
    }
    pushHistory();
    changed = await placeDigit(index, state.selectedDigit);
  } else {
    pushHistory();
    changed = toggleAnnotation(index, state.selectedDigit, state.mode);
  }

  if (!changed) {
    state.history.pop();
  }

  render();
}

function handleUndo() {
  const snapshot = state.history.pop();
  if (snapshot) {
    restoreState(snapshot);
  }
}

function renderBoard() {
  boardEl.innerHTML = "";

  for (let index = 0; index < 81; index += 1) {
    const value = state.values[index];
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "cell";

    if ((index + 1) % 3 === 0 && (index + 1) % 9 !== 0) {
      cell.classList.add("subgrid-right");
    }
    if (Math.floor(index / 9) % 3 === 2 && Math.floor(index / 9) !== 8) {
      cell.classList.add("subgrid-bottom");
    }
    if (state.fixed[index]) {
      cell.classList.add("fixed");
    }
    if (index === state.selectedCell) {
      cell.classList.add("selected");
    }
    if (arePeers(index, state.selectedCell) && index !== state.selectedCell) {
      cell.classList.add("related");
    }
    if (state.selectedDigit) {
      if (value === state.selectedDigit) {
        cell.classList.add("same-value");
      } else if (
        value === 0 &&
        getCandidates(index).includes(state.selectedDigit) &&
        !state.manualCrossouts[index].has(state.selectedDigit)
      ) {
        cell.classList.add("target");
      } else {
        cell.classList.add("non-target");
      }
    }

    cell.addEventListener("click", () => {
      if (isMobileLayout()) {
        selectCell(index);
      } else {
        selectCell(index);
      }
    });
    cell.addEventListener("dblclick", () => {
      if (!isMobileLayout()) {
        handleCellAction(index);
      }
    });

    const content = document.createElement("div");
    content.className = "cell-content";

    if (value) {
      const cellValue = document.createElement("div");
      cellValue.className = `cell-value ${state.fixed[index] ? "given" : "entered"}`;
      cellValue.textContent = value;
      content.appendChild(cellValue);
    } else {
      const candidateGrid = document.createElement("div");
      candidateGrid.className = "candidates";
      const candidates = getCandidates(index);

      DIGITS.forEach((digit) => {
        const candidate = document.createElement("div");
        candidate.className = `candidate pos-${digit}`;
        if (candidates.includes(digit)) {
          candidate.textContent = String(digit);
          if (state.selectedDigit === digit) {
            candidate.classList.add("selected-digit");
          }
          if (state.manualNotes[index].has(digit)) {
            candidate.classList.add("manual-note");
          }
          if (state.manualCrossouts[index].has(digit)) {
            candidate.classList.add("crossed");
          }
        }
        candidateGrid.appendChild(candidate);
      });

      content.appendChild(candidateGrid);
    }

    cell.appendChild(content);
    boardEl.appendChild(cell);
  }
}

function renderKeypad() {
  keypadEl.innerHTML = "";

  DIGITS.forEach((digit) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "key-btn";
    const placedCount = getPlacedCount(digit);
    if (state.selectedDigit === digit) {
      button.classList.add("active");
    }
    if (placedCount === 9) {
      button.disabled = true;
      button.classList.add("completed");
    }
    button.textContent = String(digit);
    button.setAttribute("aria-label", `${digit}, placed ${placedCount} of 9`);
    button.addEventListener("click", async () => {
      if (placedCount < 9) {
        await handleKeypadDigit(digit);
      }
    });
    keypadEl.appendChild(button);
  });
}

function renderControls() {
  scoreReadoutEl.textContent = String(getScore());
  mobileScoreReadoutEl.textContent = scoreReadoutEl.textContent;
  mobileHeaderScoreReadoutEl.textContent = scoreReadoutEl.textContent;
  messageBannerEl.textContent = state.message;

  modeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === state.mode);
    button.disabled = state.isAnimating;
  });

  difficultyButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.difficulty === state.difficulty);
  });

  mobileDifficultyButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.difficulty === state.difficulty);
    button.disabled = state.isAnimating;
  });

  undoBtn.disabled = state.history.length === 0;
  generateBtn.disabled = state.isAnimating || !(state.puzzleBanks[state.difficulty] || []).length;
  mobileGenerateBtn.disabled = generateBtn.disabled;
  mobileResetBtn.disabled = state.isAnimating;

  keypadEl.querySelectorAll(".key-btn").forEach((button) => {
    if (!button.classList.contains("completed")) {
      button.disabled = state.isAnimating;
    }
  });

  difficultyButtons.forEach((button) => {
    button.disabled = state.isAnimating;
  });
}

function render() {
  renderBoard();
  renderKeypad();
  renderControls();
  saveStateToStorage();
}

async function loadPuzzleLibrary() {
  try {
    await loadPuzzleBanks();
  } catch (error) {
    setMessage("Unable to load the puzzle bank.");
    render();
    return;
  }

  const restored = loadStateFromStorage();
  if (restored) {
    render();
    return;
  }

  addGeneratedPuzzle(state.difficulty);
}

modeButtons.forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});

difficultyButtons.forEach((button) => {
  button.addEventListener("click", () => setDifficulty(button.dataset.difficulty));
});

mobileDifficultyButtons.forEach((button) => {
  button.addEventListener("click", () => setDifficulty(button.dataset.difficulty));
});

generateBtn.addEventListener("click", () => {
  addGeneratedPuzzle(state.difficulty);
});

mobileGenerateBtn.addEventListener("click", () => {
  addGeneratedPuzzle(state.difficulty);
});

mobileResetBtn.addEventListener("click", () => {
  if (state.initialPuzzle && state.solution.length === 81) {
    beginNewPuzzle({
      id: state.currentPuzzleId || "reset-game",
      title: "Reset Puzzle",
      difficulty: state.difficulty,
      puzzle: state.initialPuzzle,
      solution: state.solution.join(""),
    });
  }
});

undoBtn.addEventListener("click", handleUndo);

mobileMenuBtn.addEventListener("click", () => {
  setMobileDrawerOpen(true);
});

mobileCloseBtn.addEventListener("click", () => {
  setMobileDrawerOpen(false);
});

mobileDrawerEl.addEventListener("click", (event) => {
  if (event.target === mobileDrawerEl) {
    setMobileDrawerOpen(false);
  }
});

document.addEventListener("keydown", async (event) => {
  if (event.target.tagName === "SELECT") {
    return;
  }

  if (state.isAnimating) {
    return;
  }

  if (event.key >= "1" && event.key <= "9") {
    const digit = Number(event.key);
    state.selectedDigit = digit;
    if (state.selectedCell !== null) {
      if (state.mode === "fill") {
        if (!state.fixed[state.selectedCell]) {
          pushHistory();
          const changed = await placeDigit(state.selectedCell, digit);
          if (!changed) {
            state.history.pop();
          }
        }
      } else {
        pushHistory();
        const changed = toggleAnnotation(state.selectedCell, digit, state.mode);
        if (!changed) {
          state.history.pop();
        }
      }
    }
    render();
  }

  if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") {
    if (state.selectedCell !== null && !state.fixed[state.selectedCell]) {
      pushHistory();
      const changed = clearCell(state.selectedCell);
      if (!changed) {
        state.history.pop();
      }
      render();
    }
  }

  if (event.key.toLowerCase() === "z" && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    handleUndo();
  }

  if (event.key.toLowerCase() === "n") {
    setMode("note");
  }

  if (event.key.toLowerCase() === "x") {
    setMode("cross");
  }

  if (event.key.toLowerCase() === "f") {
    setMode("fill");
  }

  if (event.key === "Escape") {
    setMobileDrawerOpen(false);
    state.selectedDigit = 0;
    render();
  }

  const row = getRow(state.selectedCell);
  const col = getCol(state.selectedCell);

  if (event.key === "ArrowUp" && row > 0) {
    state.selectedCell -= 9;
    render();
  }

  if (event.key === "ArrowDown" && row < 8) {
    state.selectedCell += 9;
    render();
  }

  if (event.key === "ArrowLeft" && col > 0) {
    state.selectedCell -= 1;
    render();
  }

  if (event.key === "ArrowRight" && col < 8) {
    state.selectedCell += 1;
    render();
  }
});

render();
preventDoubleTapZoom();
registerServiceWorker();
loadPuzzleLibrary();

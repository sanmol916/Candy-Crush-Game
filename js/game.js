/* =====================================================================
   Candy Smash 🍬 — a free, browser-based match-3 puzzle game.
   Vanilla JS, no dependencies. Author: built with Kiro.
   ===================================================================== */
(function () {
  "use strict";

  /* ---------- Configuration ---------- */
  const SIZE = 8; // board is SIZE x SIZE

  // Candy types: emoji + chip color (the circle behind the emoji).
  const CANDIES = [
    { glyph: "🍓", color: "#ff5d73" },
    { glyph: "🍋", color: "#ffd93d" },
    { glyph: "🫐", color: "#5b8cff" },
    { glyph: "🍏", color: "#7ed957" },
    { glyph: "🍇", color: "#b06bff" },
    { glyph: "🍊", color: "#ff9f43" },
  ];

  const POINTS_PER_CANDY = 10; // base points for each candy cleared

  /* ---------- State ---------- */
  const state = {
    grid: [],          // 2D array of candy-type indices (0..CANDIES.length-1)
    score: 0,
    level: 1,
    target: 500,
    moves: 20,
    best: 0,
    selected: null,    // { r, c } of the currently selected cell
    busy: false,       // true while animating (blocks input)
    muted: false,
    started: false,
  };

  /* ---------- DOM refs ---------- */
  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const els = {
    score: $("scoreVal"),
    level: $("levelVal"),
    target: $("targetVal"),
    moves: $("movesVal"),
    best: $("bestVal"),
    progress: $("progressBar"),
    overlay: $("overlay"),
    overlayTitle: $("overlayTitle"),
    overlayText: $("overlayText"),
    overlayStats: $("overlayStats"),
    overlayBtn: $("overlayBtn"),
    restart: $("restartBtn"),
    mute: $("muteBtn"),
  };

  /* =====================================================================
     SOUND (Web Audio API — no external files needed)
     ===================================================================== */
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  }
  function beep(freq, dur, type, vol) {
    if (state.muted || !audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type || "sine";
    osc.frequency.value = freq;
    gain.gain.value = vol == null ? 0.08 : vol;
    osc.connect(gain).connect(audioCtx.destination);
    const now = audioCtx.currentTime;
    osc.start(now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.stop(now + dur);
  }
  const sfx = {
    swap: () => beep(440, 0.12, "triangle", 0.06),
    match: (combo) => beep(520 + combo * 90, 0.16, "square", 0.07),
    invalid: () => beep(160, 0.2, "sawtooth", 0.05),
    win: () => { beep(523, 0.15, "sine"); setTimeout(() => beep(659, 0.15, "sine"), 130); setTimeout(() => beep(784, 0.25, "sine"), 260); },
    lose: () => { beep(330, 0.2, "sawtooth", 0.06); setTimeout(() => beep(220, 0.3, "sawtooth", 0.06), 180); },
  };

  /* =====================================================================
     PERSISTENCE
     ===================================================================== */
  function loadBest() {
    try {
      state.best = parseInt(localStorage.getItem("candySmashBest") || "0", 10) || 0;
      state.muted = localStorage.getItem("candySmashMuted") === "1";
    } catch (e) { /* storage unavailable */ }
  }
  function saveBest() {
    try { localStorage.setItem("candySmashBest", String(state.best)); } catch (e) {}
  }
  function saveMuted() {
    try { localStorage.setItem("candySmashMuted", state.muted ? "1" : "0"); } catch (e) {}
  }

  /* =====================================================================
     GRID HELPERS
     ===================================================================== */
  const randType = () => Math.floor(Math.random() * CANDIES.length);
  const inBounds = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

  // Create a starting grid with NO pre-existing matches and at least one move.
  function createGrid() {
    let g;
    do {
      g = [];
      for (let r = 0; r < SIZE; r++) {
        g[r] = [];
        for (let c = 0; c < SIZE; c++) {
          let t;
          do {
            t = randType();
          } while (
            (c >= 2 && g[r][c - 1] === t && g[r][c - 2] === t) ||
            (r >= 2 && g[r - 1][c] === t && g[r - 2][c] === t)
          );
          g[r][c] = t;
        }
      }
    } while (!hasPossibleMove(g));
    return g;
  }

  // Find all matched cells (runs of 3+ horizontally or vertically).
  function findMatches(g) {
    const matched = new Set();
    // horizontal
    for (let r = 0; r < SIZE; r++) {
      let run = 1;
      for (let c = 1; c <= SIZE; c++) {
        if (c < SIZE && g[r][c] === g[r][c - 1] && g[r][c] !== -1) {
          run++;
        } else {
          if (run >= 3) for (let k = c - run; k < c; k++) matched.add(r + "," + k);
          run = 1;
        }
      }
    }
    // vertical
    for (let c = 0; c < SIZE; c++) {
      let run = 1;
      for (let r = 1; r <= SIZE; r++) {
        if (r < SIZE && g[r][c] === g[r - 1][c] && g[r][c] !== -1) {
          run++;
        } else {
          if (run >= 3) for (let k = r - run; k < r; k++) matched.add(k + "," + c);
          run = 1;
        }
      }
    }
    return matched;
  }

  // Does swapping (r1,c1)<->(r2,c2) create a match?
  function swapCreatesMatch(g, r1, c1, r2, c2) {
    const tmp = g[r1][c1];
    g[r1][c1] = g[r2][c2];
    g[r2][c2] = tmp;
    const has = findMatches(g).size > 0;
    g[r2][c2] = g[r1][c1];
    g[r1][c1] = tmp;
    return has;
  }

  // Is there at least one valid move available?
  function hasPossibleMove(g) {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (c + 1 < SIZE && swapCreatesMatch(g, r, c, r, c + 1)) return true;
        if (r + 1 < SIZE && swapCreatesMatch(g, r, c, r + 1, c)) return true;
      }
    }
    return false;
  }

  /* =====================================================================
     RENDERING
     ===================================================================== */
  function buildBoard() {
    boardEl.style.gridTemplateColumns = `repeat(${SIZE}, 1fr)`;
    boardEl.innerHTML = "";
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const cell = document.createElement("div");
        cell.className = "cell";
        cell.dataset.r = r;
        cell.dataset.c = c;
        cell.setAttribute("role", "gridcell");
        const chip = document.createElement("span");
        chip.className = "chip";
        const glyph = document.createElement("span");
        glyph.className = "glyph";
        cell.appendChild(chip);
        cell.appendChild(glyph);
        paintCell(cell, state.grid[r][c]);
        boardEl.appendChild(cell);
      }
    }
  }

  function cellAt(r, c) {
    return boardEl.children[r * SIZE + c];
  }

  function paintCell(cell, type) {
    const chip = cell.querySelector(".chip");
    const glyph = cell.querySelector(".glyph");
    if (type === -1 || type == null) {
      chip.style.background = "transparent";
      glyph.textContent = "";
      return;
    }
    chip.style.background = CANDIES[type].color;
    glyph.textContent = CANDIES[type].glyph;
  }

  function renderAll() {
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++)
        paintCell(cellAt(r, c), state.grid[r][c]);
  }

  /* ---------- HUD ---------- */
  function pulse(el) {
    el.classList.remove("pop");
    void el.offsetWidth; // reflow to restart animation
    el.classList.add("pop");
  }
  function updateHUD() {
    els.score.textContent = state.score;
    els.level.textContent = state.level;
    els.target.textContent = state.target;
    els.moves.textContent = state.moves;
    els.best.textContent = state.best;
    const pct = Math.min(100, (state.score / state.target) * 100);
    els.progress.style.width = pct + "%";
  }

  function floatScore(r, c, amount) {
    const cell = cellAt(r, c);
    const rect = cell.getBoundingClientRect();
    const wrapRect = boardEl.getBoundingClientRect();
    const el = document.createElement("div");
    el.className = "score-float";
    el.textContent = "+" + amount;
    el.style.left = rect.left - wrapRect.left + rect.width / 2 - 12 + "px";
    el.style.top = rect.top - wrapRect.top + "px";
    boardEl.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  /* =====================================================================
     GAME FLOW
     ===================================================================== */
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

  async function attemptSwap(r1, c1, r2, c2) {
    if (state.busy) return;
    state.busy = true;
    sfx.swap();

    // visually swap first
    swapData(r1, c1, r2, c2);
    renderAll();
    await sleep(180);

    if (findMatches(state.grid).size === 0) {
      // invalid: swap back and shake
      swapData(r1, c1, r2, c2);
      renderAll();
      cellAt(r1, c1).classList.add("shake");
      cellAt(r2, c2).classList.add("shake");
      sfx.invalid();
      await sleep(300);
      cellAt(r1, c1).classList.remove("shake");
      cellAt(r2, c2).classList.remove("shake");
      state.busy = false;
      return;
    }

    // valid move
    state.moves--;
    updateHUD();
    await resolveCascades();
    state.busy = false;
    checkEndConditions();
  }

  function swapData(r1, c1, r2, c2) {
    const tmp = state.grid[r1][c1];
    state.grid[r1][c1] = state.grid[r2][c2];
    state.grid[r2][c2] = tmp;
  }

  // Clear matches, drop, refill — repeat while matches keep appearing.
  async function resolveCascades() {
    let combo = 0;
    while (true) {
      const matches = findMatches(state.grid);
      if (matches.size === 0) break;
      combo++;

      // score with a combo multiplier for chain reactions
      const gained = matches.size * POINTS_PER_CANDY * combo;
      state.score += gained;
      if (state.score > state.best) { state.best = state.score; saveBest(); }
      sfx.match(combo);
      pulse(els.score);

      // animate clear + show floating score on first matched cell
      let first = true;
      matches.forEach((key) => {
        const [r, c] = key.split(",").map(Number);
        cellAt(r, c).classList.add("clear");
        if (first) { floatScore(r, c, gained); first = false; }
      });
      updateHUD();
      await sleep(300);

      // remove matched (mark as -1)
      matches.forEach((key) => {
        const [r, c] = key.split(",").map(Number);
        state.grid[r][c] = -1;
        cellAt(r, c).classList.remove("clear");
      });

      applyGravity();
      renderAll();
      markSpawned();
      await sleep(320);
    }
  }

  // Drop candies down to fill empty (-1) slots; refill top with new candies.
  function applyGravity() {
    for (let c = 0; c < SIZE; c++) {
      let write = SIZE - 1;
      for (let r = SIZE - 1; r >= 0; r--) {
        if (state.grid[r][c] !== -1) {
          state.grid[write][c] = state.grid[r][c];
          if (write !== r) state.grid[r][c] = -1;
          write--;
        }
      }
      // fill remaining top cells with new candies
      for (let r = write; r >= 0; r--) {
        state.grid[r][c] = randType();
        cellAt(r, c)._spawn = true;
      }
    }
  }

  function markSpawned() {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const cell = cellAt(r, c);
        if (cell._spawn) {
          cell.classList.remove("spawn");
          void cell.offsetWidth;
          cell.classList.add("spawn");
          cell._spawn = false;
          setTimeout(() => cell.classList.remove("spawn"), 340);
        }
      }
    }
  }

  function checkEndConditions() {
    if (state.score >= state.target) {
      winLevel();
    } else if (state.moves <= 0) {
      gameOver();
    } else if (!hasPossibleMove(state.grid)) {
      // No moves left on the board — reshuffle automatically.
      reshuffle();
    }
  }

  async function reshuffle() {
    state.busy = true;
    await sleep(200);
    state.grid = createGrid();
    renderAll();
    state.busy = false;
  }

  /* =====================================================================
     LEVELS / WIN / LOSE
     ===================================================================== */
  function winLevel() {
    sfx.win();
    showOverlay(
      "Level " + state.level + " Cleared! 🎉",
      "Sweet! You smashed your way to the target.",
      "Next Level →",
      () => { nextLevel(); },
      true
    );
  }

  function nextLevel() {
    state.level++;
    state.target = Math.round(state.target * 1.5);
    state.moves = 20 + Math.floor(state.level * 1.5);
    state.score = 0;
    state.selected = null;
    state.grid = createGrid();
    buildBoard();
    updateHUD();
    hideOverlay();
  }

  function gameOver() {
    sfx.lose();
    showOverlay(
      "Out of Moves 😅",
      "You ran out of moves. Want to try this level again?",
      "Try Again",
      () => { restartLevel(); },
      true
    );
  }

  function restartLevel() {
    state.score = 0;
    state.moves = 20 + Math.floor(state.level * 1.5);
    state.selected = null;
    state.grid = createGrid();
    buildBoard();
    updateHUD();
    hideOverlay();
  }

  function newGame() {
    state.level = 1;
    state.target = 500;
    state.moves = 20;
    state.score = 0;
    state.selected = null;
    state.grid = createGrid();
    buildBoard();
    updateHUD();
    hideOverlay();
  }

  /* =====================================================================
     OVERLAY
     ===================================================================== */
  function showOverlay(title, text, btnLabel, onClick, showStats) {
    els.overlayTitle.textContent = title;
    els.overlayText.textContent = text;
    els.overlayBtn.textContent = btnLabel;
    if (showStats) {
      els.overlayStats.classList.remove("hidden");
      els.overlayStats.innerHTML =
        `<div class="stat"><b>${state.score}</b><span>Score</span></div>` +
        `<div class="stat"><b>${state.level}</b><span>Level</span></div>` +
        `<div class="stat"><b>${state.best}</b><span>Best</span></div>`;
    } else {
      els.overlayStats.classList.add("hidden");
    }
    els.overlay.classList.remove("hidden");
    els.overlayBtn.onclick = () => { ensureAudio(); onClick(); };
  }
  function hideOverlay() { els.overlay.classList.add("hidden"); }

  /* =====================================================================
     INPUT — supports click-to-select and swipe/drag (mouse + touch)
     ===================================================================== */
  function getCellFromEvent(e) {
    const point = e.touches ? e.touches[0] : e.changedTouches ? e.changedTouches[0] : e;
    const target = document.elementFromPoint(point.clientX, point.clientY);
    const cell = target && target.closest(".cell");
    if (!cell) return null;
    return { r: +cell.dataset.r, c: +cell.dataset.c };
  }

  function selectCell(r, c) {
    if (state.selected) {
      const s = state.selected;
      const adjacent = Math.abs(s.r - r) + Math.abs(s.c - c) === 1;
      cellAt(s.r, s.c).classList.remove("selected");
      if (s.r === r && s.c === c) {
        state.selected = null; // tapped same cell -> deselect
        return;
      }
      if (adjacent) {
        state.selected = null;
        attemptSwap(s.r, s.c, r, c);
        return;
      }
      // not adjacent -> select the new one instead
      state.selected = { r, c };
      cellAt(r, c).classList.add("selected");
    } else {
      state.selected = { r, c };
      cellAt(r, c).classList.add("selected");
    }
  }

  // Drag/swipe handling
  let dragStart = null;
  function onPointerDown(e) {
    ensureAudio();
    if (state.busy) return;
    const cell = getCellFromEvent(e);
    if (!cell) return;
    dragStart = cell;
    selectCell(cell.r, cell.c);
  }
  function onPointerUp(e) {
    if (state.busy || !dragStart) { dragStart = null; return; }
    const end = getCellFromEvent(e);
    if (end && (end.r !== dragStart.r || end.c !== dragStart.c)) {
      const adjacent = Math.abs(end.r - dragStart.r) + Math.abs(end.c - dragStart.c) === 1;
      if (adjacent) {
        const s = state.selected;
        if (s) cellAt(s.r, s.c).classList.remove("selected");
        state.selected = null;
        attemptSwap(dragStart.r, dragStart.c, end.r, end.c);
      }
    }
    dragStart = null;
  }

  function bindInput() {
    boardEl.addEventListener("mousedown", onPointerDown);
    document.addEventListener("mouseup", onPointerUp);
    boardEl.addEventListener("touchstart", (e) => { e.preventDefault(); onPointerDown(e); }, { passive: false });
    boardEl.addEventListener("touchend", (e) => { e.preventDefault(); onPointerUp(e); }, { passive: false });

    els.restart.addEventListener("click", () => {
      ensureAudio();
      if (state.busy) return;
      restartLevel();
    });

    els.mute.addEventListener("click", () => {
      state.muted = !state.muted;
      els.mute.textContent = state.muted ? "🔇" : "🔊";
      saveMuted();
      if (!state.muted) ensureAudio();
    });
  }

  /* =====================================================================
     BOOT
     ===================================================================== */
  function init() {
    loadBest();
    els.mute.textContent = state.muted ? "🔇" : "🔊";
    state.grid = createGrid();
    buildBoard();
    updateHUD();
    bindInput();

    // Start screen
    showOverlay(
      "Candy Smash 🍬",
      "Swap adjacent candies to line up 3 or more of a kind. Reach the target score before you run out of moves. Good luck!",
      "Play ▶",
      () => { state.started = true; hideOverlay(); },
      false
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

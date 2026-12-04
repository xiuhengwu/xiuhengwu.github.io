/**
 * Word Puzzle Solver - Standalone Minimalist Vanilla JS
 */

// --- Single Example Dataset ---
const EXAMPLE = {
  name: "Tauf- & Bibelbegriffe (16x16)",
  grid: `K E R Z E S T I R N V D S K G U
U E B E R G I E ß T A R U I E C
L I C H T C H R I S T I E R W H
R E I N I G E N D E E D N C A K
O L I V E N O E L I R E D H N E
T A U F B A L S A M E W E E D L
E L I E B E G O T T E S R D E C
N B A W I R E M P F A N G E N H
G E B W P S A N Z U E N D E N S
S L W E F A O A H E L L E T K P
Y E A I A L T M E S G E U L R R
M B S S R B G E S A L B T E A I
B E C S R T I N T A U F E E F C
O N H B E T E L E B E N T K T H
L D E I R N T A E U F L I N G T
E E N S O H N D E W A N G E N R`,
  words: "KERZE, ANZUENDEN, DEUTET, WANGEN, STIRN, SALBT, SOHN, WEISS, VATER, NAMEN, SPRICHT, TAEUFLING, UEBERGIEßT, PFARRER, BALSAM, LEBEN, LICHTCHRISTI, EMPFANGEN, GESALBTE, SUENDE, ABWASCHEN, KRAFT, BELEBENDE, REINIGENDE, LIEBEGOTTES, SYMBOLE, OLIVENOEL, HELL, TAUFE, KIRCHE, KELCH, GEWAND",
  diagonal: false
};

// --- Helper: Normalization ---
function normalizeGerman(text) {
  return text
    .toUpperCase()
    .replace(/Ä/g, 'AE')
    .replace(/Ö/g, 'OE')
    .replace(/Ü/g, 'UE')
    .replace(/ß/g, 'SS')
    .replace(/\s+/g, '');
}

// --- Solver Algorithm ---
function solveWordPuzzle(matrix, rawWords, includeDiagonal = false) {
  const normalizedMatrix = matrix.map(row => 
    row.map(cell => normalizeGerman(cell))
  );

  const wordMap = new Map();
  const normalizedWords = [];

  for (const raw of rawWords) {
    const norm = normalizeGerman(raw);
    if (!norm) continue;
    if (!wordMap.has(norm)) {
      wordMap.set(norm, []);
      normalizedWords.push(norm);
    }
    wordMap.get(norm).push(raw);
  }

  const wordSet = new Set(normalizedWords);
  const prefixSet = new Set();

  for (const word of normalizedWords) {
    for (let i = 1; i <= word.length; i++) {
      prefixSet.add(word.substring(0, i));
    }
  }

  const results = [];
  const rows = matrix.length;
  const cols = rows > 0 ? matrix[0].length : 0;

  // Directions
  const directions = [
    [-1, 0],  // up
    [1, 0],   // down
    [0, -1],  // left
    [0, 1],   // right
    [-1, -1], // up-left
    [-1, 1],  // up-right
    [1, -1],  // down-left
    [1, 1]    // down-right
  ];

  const searchDirections = includeDiagonal ? directions : directions.slice(0, 4);

  // Search each cell
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      for (const [dr, dc] of searchDirections) {
        let currentStr = "";
        let x = r;
        let y = c;
        const pathCoords = [];

        while (x >= 0 && x < rows && y >= 0 && y < cols) {
          currentStr += normalizedMatrix[x][y];
          pathCoords.push([x, y]);

          if (!prefixSet.has(currentStr)) {
            break;
          }

          if (wordSet.has(currentStr)) {
            const originalWords = wordMap.get(currentStr);
            for (const orig of originalWords) {
              results.push({
                word: orig,
                normalized: currentStr,
                start: [r, c],
                end: [x, y],
                cells: [...pathCoords]
              });
            }
          }

          x += dr;
          y += dc;
        }
      }
    }
  }

  return results;
}

// --- DOM Elements ---
const gridInput = document.getElementById("gridInput");
const wordsInput = document.getElementById("wordsInput");
const includeDiagonal = document.getElementById("includeDiagonal");
const errorBanner = document.getElementById("errorBanner");
const btnSolve = document.getElementById("btnSolve");
const btnClear = document.getElementById("btnClear");

const gridContainer = document.getElementById("gridContainer");
const gridDimensions = document.getElementById("gridDimensions");
const foundWordsContainer = document.getElementById("foundWordsContainer");
const foundCountBadge = document.getElementById("foundCountBadge");
const notFoundCard = document.getElementById("notFoundCard");
const notFoundWordsContainer = document.getElementById("notFoundWordsContainer");
const notFoundCountBadge = document.getElementById("notFoundCountBadge");

// --- Parsers ---
function parseGridInput(text) {
  const lines = text.trim().split("\n");
  const grid = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    
    let cells = [];
    if (trimmed.includes(" ")) {
      cells = trimmed.split(/\s+/).filter(c => c !== "");
    } else {
      cells = trimmed.split("");
    }

    if (cells.length > 0) {
      grid.push(cells);
    }
  }

  return grid;
}

function parseWordsInput(text) {
  return text
    .trim()
    .split(/[,;\n]+/)
    .map(w => w.trim())
    .filter(w => w.length > 0);
}

// --- UI Actions ---
function showError(msg) {
  errorBanner.textContent = msg;
  errorBanner.classList.remove("hidden");
}

function clearError() {
  errorBanner.textContent = "";
  errorBanner.classList.add("hidden");
}

function handleSolve() {
  clearError();

  const rawGridText = gridInput.value;
  const rawWordsText = wordsInput.value;

  if (!rawGridText.trim() || !rawWordsText.trim()) {
    showError("Bitte geben Sie sowohl das Buchstabenraster als auch die zu suchenden Wörter ein.");
    return;
  }

  const grid = parseGridInput(rawGridText);
  const words = parseWordsInput(rawWordsText);

  if (grid.length === 0 || words.length === 0) {
    showError("Die Eingaben konnten nicht verarbeitet werden. Bitte überprüfen Sie das Format.");
    return;
  }

  // Check rectangular dimensions
  const expectedCols = grid[0].length;
  for (let i = 1; i < grid.length; i++) {
    if (grid[i].length !== expectedCols) {
      showError(`Das Buchstabenraster ist ungleichmäßig: Zeile ${i + 1} hat ${grid[i].length} Buchstaben, erwartet werden ${expectedCols}.`);
      return;
    }
  }

  // Execute solver with timing
  const startTime = performance.now();
  const foundResults = solveWordPuzzle(grid, words, includeDiagonal.checked);
  const timeTaken = performance.now() - startTime;

  // Identify not-found words
  const foundNormalizedSet = new Set(foundResults.map(r => r.normalized));
  const notFoundList = [];
  const checkedNorms = new Set();

  for (const w of words) {
    const norm = normalizeGerman(w);
    if (!foundNormalizedSet.has(norm) && !checkedNorms.has(norm)) {
      notFoundList.push(w);
      checkedNorms.add(norm);
    }
  }

  renderResults(grid, foundResults, notFoundList, timeTaken);
}

// --- Interactive Selection State ---
let selectedWordIndex = null;
let currentGridEl = null;

function applyHighlight(res, wordItem) {
  if (!currentGridEl) return;
  currentGridEl.classList.add("grid-active");

  document.querySelectorAll(".letter-cell.cell-highlighted").forEach(el => {
    el.classList.remove("cell-highlighted");
  });

  res.cells.forEach(([r, c]) => {
    const el = document.getElementById(`cell-${r}-${c}`);
    if (el) el.classList.add("cell-highlighted");
  });
}

function removeHighlight() {
  if (!currentGridEl) return;
  currentGridEl.classList.remove("grid-active");
  document.querySelectorAll(".letter-cell.cell-highlighted").forEach(el => {
    el.classList.remove("cell-highlighted");
  });
}

function clearSelection() {
  selectedWordIndex = null;
  document.querySelectorAll(".word-item.word-item-selected").forEach(el => {
    el.classList.remove("word-item-selected");
  });
  removeHighlight();
}

function renderResults(grid, results, notFoundList, timeTaken) {
  clearSelection();
  const rows = grid.length;
  const cols = grid[0].length;

  // 1. Grid Dimensions Badge
  gridDimensions.textContent = `${rows} × ${cols}`;
  gridDimensions.classList.remove("hidden");

  // 2. Cell to Color Mapping
  const cellColorMap = new Map();

  results.forEach((res, index) => {
    const colorIdx = index % 10;
    for (const [r, c] of res.cells) {
      const key = `${r},${c}`;
      if (!cellColorMap.has(key)) {
        cellColorMap.set(key, colorIdx);
      }
    }
  });

  // 3. Render Letter Grid
  gridContainer.innerHTML = "";
  const gridEl = document.createElement("div");
  gridEl.className = "letter-grid";
  gridEl.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  currentGridEl = gridEl;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cellDiv = document.createElement("div");
      cellDiv.className = "letter-cell";
      cellDiv.id = `cell-${r}-${c}`;
      cellDiv.textContent = grid[r][c];

      const key = `${r},${c}`;
      if (cellColorMap.has(key)) {
        cellDiv.classList.add(`color-${cellColorMap.get(key)}`);
      }

      gridEl.appendChild(cellDiv);
    }
  }
  gridContainer.appendChild(gridEl);

  // 4. Render Found Words List
  foundCountBadge.textContent = results.length;
  foundCountBadge.classList.remove("hidden");

  if (results.length === 0) {
    foundWordsContainer.innerHTML = `
      <p class="empty-state">Keines der angegebenen Wörter wurde im Raster gefunden.</p>
    `;
  } else {
    let listHtml = `<div class="words-list">`;

    results.forEach((res, idx) => {
      const colorIdx = idx % 10;
      listHtml += `
        <div class="word-item" data-word-idx="${idx}">
          <div class="word-item-left">
            <span class="color-dot color-${colorIdx}"></span>
            <span class="word-text">${escapeHtml(res.word)}</span>
          </div>
          <span class="word-coords">(${res.start[0]}, ${res.start[1]}) → (${res.end[0]}, ${res.end[1]})</span>
        </div>
      `;
    });
    listHtml += `</div>`;

    const timeFormatted = timeTaken < 1 
      ? `≤ ${(timeTaken * 1000).toFixed(0)} µs`
      : `${timeTaken.toFixed(2)} ms`;

    listHtml += `
      <div class="search-meta">
        <span>Gefunden: <strong>${results.length}</strong> Treffer</span>
        <span>Suchzeit: <strong>${timeFormatted}</strong></span>
      </div>
    `;

    foundWordsContainer.innerHTML = listHtml;

    // Attach click and hover events to word items for interactive grid highlighting
    const wordItems = foundWordsContainer.querySelectorAll(".word-item");
    wordItems.forEach(item => {
      const idx = parseInt(item.getAttribute("data-word-idx"), 10);
      const res = results[idx];

      // Click: Pin or unpin highlight
      item.addEventListener("click", (e) => {
        e.stopPropagation();
        if (selectedWordIndex === idx) {
          clearSelection();
        } else {
          clearSelection();
          selectedWordIndex = idx;
          item.classList.add("word-item-selected");
          applyHighlight(res, item);
        }
      });

      // Hover preview when no word is pinned
      item.addEventListener("mouseenter", () => {
        if (selectedWordIndex === null) {
          applyHighlight(res, item);
        }
      });

      item.addEventListener("mouseleave", () => {
        if (selectedWordIndex === null) {
          removeHighlight();
        } else if (selectedWordIndex !== idx) {
          const selectedRes = results[selectedWordIndex];
          const selectedItem = document.querySelector(`.word-item[data-word-idx="${selectedWordIndex}"]`);
          if (selectedRes && selectedItem) {
            applyHighlight(selectedRes, selectedItem);
          }
        }
      });
    });
  }

  // 5. Render Not Found Words
  if (notFoundList.length > 0) {
    notFoundCard.classList.remove("hidden");
    notFoundCountBadge.textContent = notFoundList.length;

    let chipsHtml = `<div class="not-found-list">`;
    notFoundList.forEach(w => {
      chipsHtml += `<span class="not-found-chip">${escapeHtml(w)}</span>`;
    });
    chipsHtml += `</div>`;
    notFoundWordsContainer.innerHTML = chipsHtml;
  } else {
    notFoundCard.classList.add("hidden");
  }
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function handleClear() {
  clearSelection();
  gridInput.value = "";
  wordsInput.value = "";
  clearError();
  gridDimensions.classList.add("hidden");
  foundCountBadge.classList.add("hidden");
  notFoundCard.classList.add("hidden");
  gridContainer.innerHTML = `<div class="empty-state">Das Ergebnisraster wird hier angezeigt, sobald Sie die Suche starten.</div>`;
  foundWordsContainer.innerHTML = `<div class="empty-state">Die Treffer werden hier aufgelistet.</div>`;
}

function handleLoadExample() {
  clearSelection();
  gridInput.value = EXAMPLE.grid;
  wordsInput.value = EXAMPLE.words;
  includeDiagonal.checked = EXAMPLE.diagonal;
  clearError();
}

// --- Copy Prompt Helper ---
function initCopyButtons() {
  document.querySelectorAll(".btn-copy").forEach(btn => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-copy-target");
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        navigator.clipboard.writeText(targetEl.textContent).then(() => {
          const originalText = btn.textContent;
          btn.textContent = "✓ Kopiert!";
          btn.classList.add("copied");
          setTimeout(() => {
            btn.textContent = originalText;
            btn.classList.remove("copied");
          }, 1800);
        });
      }
    });
  });
}

// --- Event Listeners Initialization ---
document.addEventListener("DOMContentLoaded", () => {
  initCopyButtons();

  // Automatically pre-fill the example on page load
  handleLoadExample();

  btnSolve.addEventListener("click", handleSolve);
  btnClear.addEventListener("click", handleClear);

  // Clear pinned selection when clicking anywhere outside word items
  document.addEventListener("click", (e) => {
    if (selectedWordIndex !== null) {
      if (!e.target.closest(".word-item")) {
        clearSelection();
      }
    }
  });
});

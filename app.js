"use strict";

const EXAMPLE_STATES = ["A", "B", "C"];
const EXAMPLE_INPUTS = ["0", "1"];
const MAX_RANDOM_EXAMPLE_ATTEMPTS = 80;
const initialExampleRows = createRandomExampleRows("mealy");

const state = {
  rows: cloneRows(initialExampleRows),
  zoom: 1,
  focus: "equations",
  includeUnusedDontCares: true,
  highlightPath: true,
  latestResult: null,
  exampleHistory: {
    mealy: new Set([tableSignature(initialExampleRows)]),
    moore: new Set(),
  },
};

const els = {
  addRowButton: document.querySelector("#addRowButton"),
  clearTableButton: document.querySelector("#clearTableButton"),
  loadExampleButton: document.querySelector("#loadExampleButton"),
  generateButton: document.querySelector("#generateButton"),
  exportReportButton: document.querySelector("#exportReportButton"),
  copyReportButton: document.querySelector("#copyReportButton"),
  downloadSvgButton: document.querySelector("#downloadSvgButton"),
  inputVars: document.querySelector("#inputVars"),
  outputVars: document.querySelector("#outputVars"),
  inputColumnHead: document.querySelector("#inputColumnHead"),
  outputColumnHead: document.querySelector("#outputColumnHead"),
  tableBody: document.querySelector("#stateTableBody"),
  equationTableBody: document.querySelector("#equationTableBody"),
  stateVariableLine: document.querySelector("#stateVariableLine"),
  stateEncodingLine: document.querySelector("#stateEncodingLine"),
  errorBanner: document.querySelector("#errorBanner"),
  modelPill: document.querySelector("#modelPill"),
  footerStatus: document.querySelector("#footerStatus"),
  kmapTitle: document.querySelector("#kmapTitle"),
  kmapSelect: document.querySelector("#kmapSelect"),
  kmapBody: document.querySelector("#kmapBody"),
  simplifiedLine: document.querySelector("#simplifiedLine"),
  tabButtons: Array.from(document.querySelectorAll(".tab-button")),
  circuitSvg: document.querySelector("#circuitSvg"),
  settingsButton: document.querySelector("#settingsButton"),
  aboutButton: document.querySelector("#aboutButton"),
  settingsDialog: document.querySelector("#settingsDialog"),
  aboutDialog: document.querySelector("#aboutDialog"),
  unusedDontCareToggle: document.querySelector("#unusedDontCareToggle"),
  highlightToggle: document.querySelector("#highlightToggle"),
  zoomOutButton: document.querySelector("#zoomOutButton"),
  zoomInButton: document.querySelector("#zoomInButton"),
  resetZoomButton: document.querySelector("#resetZoomButton"),
  fitButton: document.querySelector("#fitButton"),
};

function cloneRows(rows) {
  return rows.map((row) => ({ ...row }));
}

function randomInt(max) {
  return Math.floor(Math.random() * max);
}

function randomItem(items) {
  return items[randomInt(items.length)];
}

function randomBit() {
  return Math.random() < 0.5 ? "0" : "1";
}

function tableSignature(rows) {
  return rows.map((row) => `${row.present},${row.input},${row.next},${row.output}`).join("|");
}

function createRandomStateOutputMap() {
  const outputMap = new Map();
  EXAMPLE_STATES.forEach((stateName) => {
    outputMap.set(stateName, randomBit());
  });

  const values = new Set(outputMap.values());
  if (values.size === 1) {
    const stateToFlip = randomItem(EXAMPLE_STATES);
    outputMap.set(stateToFlip, outputMap.get(stateToFlip) === "1" ? "0" : "1");
  }

  return outputMap;
}

function createRandomExampleRows(modelType) {
  const rows = [];
  const stateOutputMap = modelType === "moore" ? createRandomStateOutputMap() : null;

  EXAMPLE_STATES.forEach((present) => {
    EXAMPLE_INPUTS.forEach((input) => {
      rows.push({
        present,
        input,
        next: randomItem(EXAMPLE_STATES),
        output: modelType === "moore" ? stateOutputMap.get(present) : randomBit(),
      });
    });
  });

  if (modelType === "mealy") {
    ensureVisibleMealyOutputDifference(rows);
  }

  return rows;
}

function ensureVisibleMealyOutputDifference(rows) {
  const hasDifferentOutput = EXAMPLE_STATES.some((stateName) => {
    const stateRows = rows.filter((row) => row.present === stateName);
    return stateRows.length === 2 && stateRows[0].output !== stateRows[1].output;
  });

  if (hasDifferentOutput) return;

  const stateName = randomItem(EXAMPLE_STATES);
  const zeroRow = rows.find((row) => row.present === stateName && row.input === "0");
  const oneRow = rows.find((row) => row.present === stateName && row.input === "1");
  const firstOutput = randomBit();
  zeroRow.output = firstOutput;
  oneRow.output = firstOutput === "1" ? "0" : "1";
}

function normalizeRawRowsForValidation(rows) {
  return rows.map((row, index) => {
    const present = normalizeStateName(row.present);
    const next = normalizeStateName(row.next);
    const input = normalizeBit(row.input);
    const output = normalizeBit(row.output);
    const hasAnyValue = Boolean(
      String(row.present || "").trim() ||
        String(row.next || "").trim() ||
        String(row.input || "").trim() ||
        String(row.output || "").trim()
    );

    return {
      rowNumber: index + 1,
      present,
      input,
      next,
      output,
      rawInput: String(row.input || "").trim(),
      rawOutput: String(row.output || "").trim(),
      isBlank: !hasAnyValue,
    };
  });
}

function validateStateTable(modelType = getSelectedRadio("modelType"), rows = state.rows) {
  const inputName = getVariableName(els?.inputVars?.value, "X");
  const outputName = getVariableName(els?.outputVars?.value, "Z");
  return validateRows(normalizeRawRowsForValidation(rows), modelType, inputName, outputName);
}

function isMooreOutputConflictError(error) {
  return error.startsWith("Moore model error:");
}

function createValidatedExampleRows(modelType) {
  const history = state.exampleHistory[modelType];

  for (let attempt = 0; attempt < MAX_RANDOM_EXAMPLE_ATTEMPTS; attempt += 1) {
    const rows = createRandomExampleRows(modelType);
    const signature = tableSignature(rows);
    const validation = validateStateTable(modelType, rows);

    if (!history.has(signature) && validation.errors.length === 0) {
      history.add(signature);
      return rows;
    }
  }

  const fallbackRows = createRandomExampleRows(modelType);
  history.add(tableSignature(fallbackRows));
  return fallbackRows;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getSelectedRadio(name) {
  return document.querySelector(`input[name="${name}"]:checked`)?.value;
}

function getVariableName(rawValue, fallback) {
  const first = String(rawValue || "")
    .split(/[,\s]+/)
    .map((item) => item.trim())
    .filter(Boolean)[0];
  return first ? first.replace(/[^\w]/g, "").toUpperCase() || fallback : fallback;
}

function normalizeStateName(value) {
  return String(value || "").trim().toUpperCase();
}

function normalizeBit(value) {
  const trimmed = String(value || "").trim();
  if (trimmed === "0") return "0";
  if (trimmed === "1") return "1";
  return null;
}

function setStatus(message) {
  els.footerStatus.textContent = message;
}

function markPending(reason) {
  setStatus(`${reason}; press Generate to update outputs`);
}

function showErrors(errors) {
  if (!errors.length) {
    els.errorBanner.classList.add("hidden");
    els.errorBanner.innerHTML = "";
    return;
  }

  els.errorBanner.innerHTML = errors.map((error) => escapeHtml(error)).join("<br>");
  els.errorBanner.classList.remove("hidden");
}

function renderStateTable() {
  els.tableBody.innerHTML = state.rows
    .map(
      (row, index) => `
        <tr>
          <td><input aria-label="Present state row ${index + 1}" data-index="${index}" data-field="present" value="${escapeHtml(row.present)}"></td>
          <td><input aria-label="Input row ${index + 1}" data-index="${index}" data-field="input" value="${escapeHtml(row.input)}" inputmode="numeric"></td>
          <td><input aria-label="Next state row ${index + 1}" data-index="${index}" data-field="next" value="${escapeHtml(row.next)}"></td>
          <td><input aria-label="Output row ${index + 1}" data-index="${index}" data-field="output" value="${escapeHtml(row.output)}" inputmode="numeric"></td>
        </tr>
      `
    )
    .join("");
}

function updateColumnHeaders() {
  const inputName = getVariableName(els.inputVars.value, "X");
  const outputName = getVariableName(els.outputVars.value, "Z");
  els.inputColumnHead.textContent = inputName;
  els.outputColumnHead.textContent = outputName;
}

function addRow() {
  state.rows.push({ present: "", input: "", next: "", output: "" });
  renderStateTable();
  markPending("Blank row added");
}

function clearTable() {
  state.rows = Array.from({ length: 6 }, () => ({ present: "", input: "", next: "", output: "" }));
  renderStateTable();
  state.latestResult = null;
  showErrors([]);
  setStatus("Table cleared");
}

function loadExample() {
  const modelType = getSelectedRadio("modelType");
  const rows = createValidatedExampleRows(modelType);
  const validation = validateStateTable(modelType, rows);
  state.rows = cloneRows(rows);
  els.inputVars.value = "X";
  els.outputVars.value = "Z";
  updateColumnHeaders();
  renderStateTable();
  showErrors(validation.errors);
  if (validation.errors.length) {
    setStatus("Generated example failed validation");
    return;
  }
  markPending(`New ${modelType === "moore" ? "Moore" : "Mealy"} example loaded`);
}

function readTableRows() {
  return normalizeRawRowsForValidation(state.rows);
}

function validateRows(tableRows, modelType, inputName, outputName) {
  const errors = [];
  const rows = [];
  const transitionMap = new Map();
  const mooreOutputMap = new Map();

  tableRows.forEach((row) => {
    if (row.isBlank) return;

    if (!row.present) errors.push(`Row ${row.rowNumber}: Present State is required.`);
    if (!row.next) errors.push(`Row ${row.rowNumber}: Next State is required.`);
    if (row.input === null) errors.push(`Row ${row.rowNumber}: ${inputName} must be 0 or 1.`);
    if (row.output === null) errors.push(`Row ${row.rowNumber}: ${outputName} must be 0 or 1.`);

    if (!row.present || !row.next || row.input === null || row.output === null) return;

    const key = `${row.present}|${row.input}`;
    const existing = transitionMap.get(key);
    if (existing && (existing.next !== row.next || existing.output !== row.output)) {
      errors.push(
        `Rows ${existing.rowNumber} and ${row.rowNumber}: duplicate ${row.present}, ${inputName}=${row.input} has conflicting next state or output.`
      );
      return;
    }

    transitionMap.set(key, row);
    rows.push(row);

    const existingMooreOutput = mooreOutputMap.get(row.present);
    if (modelType === "moore" && existingMooreOutput !== undefined && existingMooreOutput !== row.output) {
      errors.push(
        `Moore model error: each Present State can only have one output value. State ${row.present} has both ${outputName}=${existingMooreOutput} and ${outputName}=${row.output}.`
      );
    }
    mooreOutputMap.set(row.present, row.output);
  });

  if (!rows.length && !errors.length) {
    errors.push("Add at least one valid state-table row before generating.");
  }

  return { rows, errors };
}

function stateNameCompare(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function getStateEncoding(rows) {
  const names = [];
  const addName = (name) => {
    if (name && !names.includes(name)) names.push(name);
  };

  rows.forEach((row) => {
    addName(row.present);
    addName(row.next);
  });

  names.sort(stateNameCompare);
  const bitCount = Math.max(1, Math.ceil(Math.log2(Math.max(names.length, 2))));
  const labels = Array.from({ length: bitCount }, (_, index) => `Q${bitCount - index - 1}`);
  const map = new Map();

  names.forEach((name, index) => {
    map.set(name, index.toString(2).padStart(bitCount, "0"));
  });

  return { names, bitCount, labels, map };
}

function buildTransitions(rows, encoding) {
  return rows.map((row) => {
    const currentBits = encoding.map.get(row.present);
    const nextBits = encoding.map.get(row.next);
    const comboBits = `${currentBits}${row.input}`;

    return {
      ...row,
      currentBits,
      nextBits,
      combo: parseInt(comboBits, 2),
      stateCode: parseInt(currentBits, 2),
    };
  });
}

function toBitString(number, width) {
  return number.toString(2).padStart(width, "0");
}

function countOnes(bits) {
  return bits.split("").filter((bit) => bit === "1").length;
}

function combineBits(a, b) {
  let diff = 0;
  let combined = "";

  for (let index = 0; index < a.length; index += 1) {
    if (a[index] === b[index]) {
      combined += a[index];
      continue;
    }
    if (a[index] === "-" || b[index] === "-") return null;
    diff += 1;
    combined += "-";
    if (diff > 1) return null;
  }

  return diff === 1 ? combined : null;
}

function implicantCovers(bits, minterm) {
  const target = toBitString(minterm, bits.length);
  return bits.split("").every((bit, index) => bit === "-" || bit === target[index]);
}

function uniqueNumbers(values) {
  return [...new Set(values)].sort((a, b) => a - b);
}

function allMinterms(width) {
  return Array.from({ length: 2 ** width }, (_, index) => index);
}

function minimizeSop(onesInput, dcInput, variableNames) {
  const width = variableNames.length;
  const totalCount = 2 ** width;
  const ones = uniqueNumbers(onesInput).filter((value) => value >= 0 && value < totalCount);
  const dcs = uniqueNumbers(dcInput).filter((value) => value >= 0 && value < totalCount && !ones.includes(value));

  if (!ones.length) {
    return { text: "0", implicants: [], ones, dcs, variables: variableNames };
  }

  let terms = uniqueNumbers([...ones, ...dcs]).map((value) => ({
    bits: toBitString(value, width),
    covers: new Set([value]),
    used: false,
  }));
  const primeMap = new Map();

  while (terms.length) {
    const nextMap = new Map();
    terms.forEach((term) => {
      term.used = false;
    });

    for (let leftIndex = 0; leftIndex < terms.length; leftIndex += 1) {
      for (let rightIndex = leftIndex + 1; rightIndex < terms.length; rightIndex += 1) {
        const combinedBits = combineBits(terms[leftIndex].bits, terms[rightIndex].bits);
        if (!combinedBits) continue;

        terms[leftIndex].used = true;
        terms[rightIndex].used = true;
        const covers = new Set([...terms[leftIndex].covers, ...terms[rightIndex].covers]);
        nextMap.set(combinedBits, { bits: combinedBits, covers, used: false });
      }
    }

    terms
      .filter((term) => !term.used)
      .forEach((term) => {
        primeMap.set(term.bits, term);
      });

    terms = [...nextMap.values()].sort((a, b) => countOnes(a.bits) - countOnes(b.bits));
  }

  const primes = [...primeMap.values()].filter((term) => ones.some((minterm) => implicantCovers(term.bits, minterm)));
  const selected = new Set();
  const uncovered = new Set(ones);

  let changed = true;
  while (changed) {
    changed = false;
    [...uncovered].forEach((minterm) => {
      const covering = primes
        .map((prime, index) => ({ prime, index }))
        .filter(({ prime }) => implicantCovers(prime.bits, minterm));
      if (covering.length === 1 && !selected.has(covering[0].index)) {
        selected.add(covering[0].index);
        changed = true;
      }
    });

    selected.forEach((index) => {
      [...uncovered].forEach((minterm) => {
        if (implicantCovers(primes[index].bits, minterm)) uncovered.delete(minterm);
      });
    });
  }

  while (uncovered.size) {
    let bestIndex = -1;
    let bestScore = -1;
    let bestLiteralCount = Infinity;

    primes.forEach((prime, index) => {
      if (selected.has(index)) return;
      const score = [...uncovered].filter((minterm) => implicantCovers(prime.bits, minterm)).length;
      const literalCount = prime.bits.replaceAll("-", "").length;
      if (score > bestScore || (score === bestScore && literalCount < bestLiteralCount)) {
        bestScore = score;
        bestLiteralCount = literalCount;
        bestIndex = index;
      }
    });

    if (bestIndex === -1) break;
    selected.add(bestIndex);
    [...uncovered].forEach((minterm) => {
      if (implicantCovers(primes[bestIndex].bits, minterm)) uncovered.delete(minterm);
    });
  }

  const implicants = [...selected]
    .map((index) => primes[index].bits)
    .sort((a, b) => a.replaceAll("-", "").length - b.replaceAll("-", "").length || a.localeCompare(b));

  return {
    text: implicants.map((bits) => implicantToText(bits, variableNames)).join(" + "),
    implicants,
    ones,
    dcs,
    variables: variableNames,
  };
}

function implicantToText(bits, variableNames) {
  const parts = bits
    .split("")
    .map((bit, index) => {
      if (bit === "-") return null;
      return bit === "1" ? variableNames[index] : `${variableNames[index]}'`;
    })
    .filter(Boolean);
  return parts.length ? parts.join(" . ") : "1";
}

function implicantToLiterals(bits, variableNames) {
  return bits
    .split("")
    .map((bit, index) => {
      if (bit === "-") return null;
      return bit === "1" ? variableNames[index] : `${variableNames[index]}'`;
    })
    .filter(Boolean);
}

function expressionToHtml(expression) {
  if (!expression || expression === "0" || expression === "1") {
    return `<span class="expr">${escapeHtml(expression || "0")}</span>`;
  }

  const terms = expression.split(" + ").map((term) =>
    term
      .split(" . ")
      .map((literal) => `<span class="literal">${escapeHtml(literal)}</span>`)
      .join('<span class="dot">.</span>')
  );

  return `<span class="expr">${terms.join('<span class="plus">+</span>')}</span>`;
}

function buildUnusedDontCares(width, observed) {
  if (!state.includeUnusedDontCares) return [];
  return allMinterms(width).filter((minterm) => !observed.has(minterm));
}

function jkExcitation(inputLabel, q, qNext) {
  if (inputLabel.startsWith("J")) {
    if (q === "0" && qNext === "0") return "0";
    if (q === "0" && qNext === "1") return "1";
    return "X";
  }

  if (q === "1" && qNext === "0") return "1";
  if (q === "1" && qNext === "1") return "0";
  return "X";
}

function makeEquation({ kind, group, stateLabel, bitIndex, inputLabel, minimized }) {
  return {
    kind,
    group,
    stateLabel,
    bitIndex,
    inputLabel,
    expression: minimized.text,
    implicants: minimized.implicants,
    ones: minimized.ones,
    dcs: minimized.dcs,
    variables: minimized.variables,
  };
}

function buildFlipFlopEquations(transitions, encoding, inputName) {
  const flipFlopType = getSelectedRadio("flipFlopType");
  const variableNames = [...encoding.labels, inputName];
  const observed = new Set(transitions.map((transition) => transition.combo));
  const unusedDcs = buildUnusedDontCares(variableNames.length, observed);
  const equations = [];

  encoding.labels.forEach((label, bitIndex) => {
    const suffix = label.replace("Q", "");
    const inputLabels = flipFlopType === "jk" ? [`J${suffix}`, `K${suffix}`] : [`T${suffix}`];

    inputLabels.forEach((inputLabel) => {
      const ones = [];
      const dcs = [...unusedDcs];

      transitions.forEach((transition) => {
        const q = transition.currentBits[bitIndex];
        const qNext = transition.nextBits[bitIndex];
        const value =
          flipFlopType === "t" ? (q === qNext ? "0" : "1") : jkExcitation(inputLabel, q, qNext);

        if (value === "1") ones.push(transition.combo);
        if (value === "X") dcs.push(transition.combo);
      });

      const minimized = minimizeSop(ones, dcs, variableNames);
      equations.push(
        makeEquation({
          kind: "flipflop",
          group: `FF for ${label}`,
          stateLabel: label,
          bitIndex,
          inputLabel,
          minimized,
        })
      );
    });
  });

  return equations;
}

function buildOutputEquation(transitions, encoding, inputName, outputName, modelType) {
  if (modelType === "mealy") {
    const variableNames = [...encoding.labels, inputName];
    const observed = new Set(transitions.map((transition) => transition.combo));
    const ones = transitions.filter((transition) => transition.output === "1").map((transition) => transition.combo);
    const dcs = buildUnusedDontCares(variableNames.length, observed);
    const minimized = minimizeSop(ones, dcs, variableNames);

    return makeEquation({
      kind: "output",
      group: "Output Logic",
      stateLabel: outputName,
      bitIndex: null,
      inputLabel: outputName,
      minimized,
    });
  }

  const variableNames = [...encoding.labels];
  const outputByState = new Map();
  transitions.forEach((transition) => {
    outputByState.set(transition.present, transition.output);
  });

  const observed = new Set([...outputByState.keys()].map((name) => parseInt(encoding.map.get(name), 2)));
  const ones = [...outputByState.entries()]
    .filter(([, output]) => output === "1")
    .map(([name]) => parseInt(encoding.map.get(name), 2));
  const dcs = buildUnusedDontCares(variableNames.length, observed);
  const minimized = minimizeSop(ones, dcs, variableNames);

  return makeEquation({
    kind: "output",
    group: "Output Logic",
    stateLabel: outputName,
    bitIndex: null,
    inputLabel: outputName,
    minimized,
  });
}

function renderEquationTable(result) {
  const equations = result.allEquations;
  if (!equations.length) {
    els.equationTableBody.innerHTML = `<tr><td colspan="3">No equations generated</td></tr>`;
    return;
  }

  const groupedRows = [];
  let lastGroup = null;

  equations.forEach((equation) => {
    const sameGroup = equation.group === lastGroup;
    const groupSize = equations.filter((item) => item.group === equation.group).length;
    groupedRows.push(`
      <tr>
        ${sameGroup ? "" : `<td rowspan="${groupSize}">${escapeHtml(equation.group)}</td>`}
        <td>${escapeHtml(equation.inputLabel)}</td>
        <td>${escapeHtml(equation.inputLabel)} = ${expressionToHtml(equation.expression)}</td>
      </tr>
    `);
    lastGroup = equation.group;
  });

  els.equationTableBody.innerHTML = groupedRows.join("");
}

function grayCodes(width) {
  if (width <= 0) return [""];
  return Array.from({ length: 2 ** width }, (_, index) => index ^ (index >> 1)).map((value) => toBitString(value, width));
}

function renderKmap(equation) {
  if (!equation) {
    els.kmapTitle.textContent = "K-Map";
    els.kmapBody.innerHTML = "";
    els.simplifiedLine.textContent = "";
    return;
  }

  const variables = equation.variables;
  const rowCount = variables.length === 1 ? 1 : Math.max(1, Math.floor(variables.length / 2));
  const rowVars = variables.slice(0, rowCount);
  const colVars = variables.slice(rowCount);
  const rowCodes = grayCodes(rowVars.length);
  const colCodes = grayCodes(colVars.length);
  const ones = new Set(equation.ones);
  const dcs = new Set(equation.dcs);
  const corner = `${rowVars.join("") || "1"} \\ ${colVars.join("") || "0"}`;

  const header = `
    <tr>
      <th class="kmap-corner">${escapeHtml(corner)}</th>
      ${colCodes.map((code) => `<th>${escapeHtml(code || "0")}</th>`).join("")}
    </tr>
  `;

  const rows = rowCodes
    .map((rowCode) => {
      const cells = colCodes
        .map((colCode) => {
          const number = parseInt(`${rowCode}${colCode}` || "0", 2);
          const value = ones.has(number) ? "1" : dcs.has(number) ? "X" : "0";
          const className = value === "1" ? "is-one" : value === "X" ? "is-dc" : "";
          return `<td class="${className}">${value}</td>`;
        })
        .join("");
      return `<tr><th>${escapeHtml(rowCode || "0")}</th>${cells}</tr>`;
    })
    .join("");

  els.kmapTitle.textContent = `K-Map (${equation.inputLabel})`;
  els.kmapBody.innerHTML = `<table class="kmap">${header}${rows}</table>`;
  els.simplifiedLine.innerHTML = `(Simplified) ${escapeHtml(equation.inputLabel)} = ${expressionToHtml(equation.expression)}`;
}

function populateKmapSelect(result) {
  els.kmapSelect.innerHTML = result.allEquations
    .map((equation, index) => `<option value="${index}">${escapeHtml(equation.inputLabel)}</option>`)
    .join("");
  renderKmap(result.allEquations[Number(els.kmapSelect.value) || 0]);
}

function truncateText(value, maxLength) {
  return value.length > maxLength ? `${value.slice(0, maxLength - 3)}...` : value;
}

function svgLine(x1, y1, x2, y2, className = "logic-wire", marker = "") {
  return `<path class="${className}" d="M${x1} ${y1}H${x2}V${y2}" fill="none" stroke="#0a0f15"${marker}></path>`;
}

function svgHorizontal(x1, y, x2, className = "logic-wire", marker = "") {
  return `<path class="${className}" d="M${x1} ${y}H${x2}" fill="none" stroke="#0a0f15"${marker}></path>`;
}

function drawAndGate(x, y, width = 48, height = 36) {
  const half = height / 2;
  return `<path class="gate-fill" d="M${x} ${y - half}H${x + width - half}C${x + width + half} ${y - half} ${x + width + half} ${y + half} ${x + width - half} ${y + half}H${x}Z" fill="#fff" stroke="#0a0f15"></path>`;
}

function drawOrGate(x, y, width = 52, height = 44) {
  const half = height / 2;
  return `<path class="gate-fill" d="M${x} ${y - half}C${x + 19} ${y - 11} ${x + 19} ${y + 11} ${x} ${y + half}C${x + 24} ${y + half} ${x + 43} ${y + 13} ${x + width} ${y}C${x + 43} ${y - 13} ${x + 24} ${y - half} ${x} ${y - half}Z" fill="#fff" stroke="#0a0f15"></path>`;
}

function drawNotGate(x, y) {
  return `
    <path class="gate-fill" d="M${x} ${y - 10}L${x} ${y + 10}L${x + 20} ${y}Z" fill="#fff" stroke="#0a0f15"></path>
    <circle class="not-bubble" cx="${x + 25}" cy="${y}" r="3" fill="#0a0f15"></circle>
  `;
}

function getEquationTerms(equation) {
  if (equation.expression === "0") return [];
  if (equation.expression === "1") return [[]];
  return equation.implicants.map((bits) => implicantToLiterals(bits, equation.variables));
}

function renderConstantSource(value, x, y, attrs = "") {
  return `
    <g class="const-source" data-constant="${escapeHtml(value)}"${attrs}>
    <circle class="const-node" cx="${x}" cy="${y}" r="13" fill="#f7fbff" stroke="#8fc1ee"></circle>
    <text x="${x}" y="${y + 5}" text-anchor="middle" class="small-label">${value}</text>
    </g>
  `;
}

function pathFromPoints(points) {
  if (!points.length) return "";
  let path = `M${points[0].x} ${points[0].y}`;

  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const point = points[index];
    if (point.x === previous.x) {
      path += `V${point.y}`;
    } else if (point.y === previous.y) {
      path += `H${point.x}`;
    } else {
      path += `L${point.x} ${point.y}`;
    }
  }

  return path;
}

function renderWire(points, className = "logic-wire", attrs = "") {
  const d = pathFromPoints(points);
  return `<path class="${className}" d="${d}" fill="none" stroke="#0a0f15" stroke-width="1.6" stroke-linecap="butt" stroke-linejoin="miter" vector-effect="non-scaling-stroke"${attrs}></path>`;
}

let activeJunctions = null;

function renderJunctionCircle(x, y) {
  return `<circle class="wire-node" cx="${x}" cy="${y}" r="4" fill="#0a0f15"></circle>`;
}

function renderJunction(x, y) {
  if (activeJunctions) {
    activeJunctions.push({ x, y });
    return "";
  }
  return renderJunctionCircle(x, y);
}

function renderCollectedJunctions() {
  if (!activeJunctions) return "";

  const unique = new Map();
  activeJunctions.forEach(({ x, y }) => {
    unique.set(`${x},${y}`, { x, y });
  });

  return `<g class="junction-layer">${[...unique.values()]
    .map(({ x, y }) => renderJunctionCircle(x, y))
    .join("")}</g>`;
}

function clampNumber(value, min, max) {
  return Math.max(min, Math.min(value, max));
}

function reserveSourceTap(source, endX, preferredTapX) {
  if (!source.tapReservations) source.tapReservations = new Map();

  const base = Math.round(preferredTapX ?? (source.branchX ?? source.x + 48));
  const count = source.tapReservations.get(base) || 0;
  source.tapReservations.set(base, count + 1);

  const minX = source.minTapX ?? Math.min(source.x + 16, endX - 28);
  const maxByTarget = endX >= source.x ? endX - 28 : source.x - 16;
  const maxX = Math.min(source.maxTapX ?? maxByTarget, maxByTarget);
  const staggered = base + count * (source.tapStep ?? 18);

  if (maxX < minX) return maxX;
  return clampNumber(staggered, minX, maxX);
}

function reserveDiagramTapColumn(sourceMap, literal, preferredTapX, minX, maxX) {
  if (!sourceMap.tapColumns) sourceMap.tapColumns = [];

  const min = Math.min(minX, maxX);
  const max = Math.max(minX, maxX);
  const preferred = clampNumber(preferredTapX, min, max);
  const step = 22;
  const candidates = [preferred];

  for (let offset = 1; offset <= 10; offset += 1) {
    candidates.push(clampNumber(preferred + offset * step, min, max));
    candidates.push(clampNumber(preferred - offset * step, min, max));
  }

  const avoidsFlipFlopBodies = (x) =>
    ![
      { min: 884, max: 1066 },
      { min: 1304, max: 1486 },
    ].some((range) => x > range.min && x < range.max);

  const candidate =
    candidates.find(
      (x) =>
        avoidsFlipFlopBodies(x) &&
        !sourceMap.tapColumns.some((reserved) => reserved.literal !== literal && Math.abs(reserved.x - x) < 14)
    ) ?? preferred;
  sourceMap.tapColumns.push({ literal, x: candidate });
  return candidate;
}

function routeSignalToPoint(literal, sourceMap, endX, endY, equationLabel, options = {}) {
  const source = sourceMap.get(literal);
  if (!source) return "";

  const attrs = [
    `data-equation="${escapeHtml(equationLabel)}"`,
    `data-literal="${escapeHtml(literal)}"`,
    options.termIndex !== undefined ? `data-term-index="${options.termIndex}"` : "",
    options.pinRole ? `data-pin-role="${escapeHtml(options.pinRole)}"` : "",
    source.kind === "feedback" ? `data-feedback-source="${escapeHtml(literal)}"` : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (source.kind === "feedback") {
    if (endX > source.x + 8) {
      const directOutX = source.exitX + (source.directUseCount || 0) * (source.directStep ?? 12);
      source.directUseCount = (source.directUseCount || 0) + 1;
      return `
        ${renderWire(
          [
            { x: source.x, y: source.y },
            { x: directOutX, y: source.y },
            { x: directOutX, y: endY },
            { x: endX, y: endY },
          ],
          "logic-wire feedback-wire",
          ` ${attrs}`
        )}
        ${renderJunction(source.x, source.y)}
      `;
    }

    const laneY = source.allocateLane ? source.allocateLane(endY) : endY + 44;
    const rawTapX = options.tapX ?? endX - 42;
    const tapX = reserveDiagramTapColumn(sourceMap, literal, rawTapX, 130, Math.min(endX - 18, source.x - 24));
    return `
      ${renderWire(
        [
          { x: source.x, y: source.y },
          { x: source.exitX, y: source.y },
          { x: source.exitX, y: laneY },
          { x: tapX, y: laneY },
          { x: tapX, y: endY },
          { x: endX, y: endY },
        ],
        "logic-wire feedback-wire",
        ` ${attrs}`
      )}
      ${renderJunction(source.x, source.y)}
    `;
  }

  const rawTapX = reserveSourceTap(source, endX, options.tapX);
  const tapX = reserveDiagramTapColumn(
    sourceMap,
    literal,
    rawTapX,
    source.minTapX ?? Math.min(source.x + 16, endX - 28),
    endX - 18
  );
  return `
    ${renderWire(
      [
        { x: source.x, y: source.y },
        { x: tapX, y: source.y },
        { x: tapX, y: endY },
        { x: endX, y: endY },
      ],
      "logic-wire",
      ` ${attrs}`
    )}
    ${renderJunction(tapX, source.y)}
  `;
}

function routeGateToTarget(startX, startY, target) {
  const attrs = ` data-target="${escapeHtml(target.name)}"`;

  if (target.kind === "output") {
    return renderWire(
      [
        { x: startX, y: startY },
        { x: target.x, y: startY },
        { x: target.x, y: target.y },
        { x: target.arrowX, y: target.y },
      ],
      "logic-wire target-wire",
      `${attrs} marker-end="url(#arrow)"`
    );
  }

  const routeX = target.routeX ?? target.x - 38;
  const points = [
    { x: startX, y: startY },
    { x: routeX, y: startY },
  ];
  if (startY !== target.y) points.push({ x: routeX, y: target.y });
  points.push({ x: target.x, y: target.y });
  return renderWire(points, "logic-wire target-wire", attrs);
}

function renderEquationTerm(term, sourceMap, x, y, equationLabel, termIndex, options = {}) {
  const termAttrs = ` data-equation="${escapeHtml(equationLabel)}" data-term-index="${termIndex}"`;

  if (!term.length) {
    return {
      x: x + 16,
      y,
      svg: `<g class="term-network"${termAttrs}>${renderConstantSource("1", x, y, ` data-term-index="${termIndex}"`)}</g>`,
    };
  }

  if (term.length === 1) {
    return {
      x,
      y,
      svg: `<g class="term-network"${termAttrs}>${routeSignalToPoint(term[0], sourceMap, x, y, equationLabel, {
        termIndex,
        tapX: options.tapBaseX ?? x - 54,
        pinRole: "direct-input",
      })}</g>`,
    };
  }

  const gateWidth = 54;
  const gateHeight = Math.max(46, term.length * 28);
  const offsets = term.length === 2 ? [-14, 14] : term.map((_, index) => (index - (term.length - 1) / 2) * 26);
  const wires = term
    .map((literal, index) =>
      routeSignalToPoint(literal, sourceMap, x, y + offsets[index], equationLabel, {
        termIndex,
        tapX: (options.tapBaseX ?? x - 86) + index * 34,
        pinRole: "gate-input",
      })
    )
    .join("");

  return {
    x: x + gateWidth + gateHeight / 2,
    y,
    svg: `<g class="term-network"${termAttrs}>${wires}${drawAndGate(x, y, gateWidth, gateHeight)}</g>`,
  };
}

function renderEquationNetwork(equation, sourceMap, target) {
  const terms = getEquationTerms(equation);
  const rowY = target.rowY;
  const directX = target.directX;
  const andX = target.andX;
  const orX = target.orX;
  let svg = `<g class="equation-network" data-equation="${escapeHtml(equation.inputLabel)}">`;

  if (!terms.length) {
    svg += renderConstantSource("0", directX, rowY, ` data-equation="${escapeHtml(equation.inputLabel)}"`);
    svg += routeGateToTarget(directX + 13, rowY, target);
    return `${svg}</g>`;
  }

  if (terms.length === 1) {
    const term = renderEquationTerm(terms[0], sourceMap, directX, rowY, equation.inputLabel, 0, {
      tapBaseX: target.directTapX,
    });
    svg += term.svg;
    svg += routeGateToTarget(term.x, term.y, target);
    return `${svg}</g>`;
  }

  const termGap = 64;
  const firstY = rowY - ((terms.length - 1) * termGap) / 2;
  const orWidth = 60;
  const orHeight = Math.max(58, (terms.length - 1) * termGap + 52);

  terms.forEach((term, index) => {
    const termY = firstY + index * termGap;
    const renderedTerm = renderEquationTerm(term, sourceMap, andX, termY, equation.inputLabel, index, {
      tapBaseX: target.andTapX,
    });
    svg += renderedTerm.svg;
    svg += renderWire(
      [
        { x: renderedTerm.x, y: renderedTerm.y },
        { x: orX + 18, y: renderedTerm.y },
      ],
      "logic-wire",
      ` data-equation="${escapeHtml(equation.inputLabel)}"`
    );
  });

  svg += drawOrGate(orX, rowY, orWidth, orHeight);
  svg += routeGateToTarget(orX + orWidth, rowY, target);
  return `${svg}</g>`;
}

function routeFeedbackWireOutsideFlipFlop(port, layout) {
  const rightLaneX = port.rightLaneX ?? port.jogX;
  return renderWire(
    [
      { x: port.x, y: port.y },
      { x: port.jogX, y: port.y },
      { x: port.jogX, y: port.laneY },
      { x: rightLaneX, y: port.laneY },
      { x: layout.feedbackStartX, y: port.laneY },
    ],
    "feedback-wire",
    ` data-feedback-source="${escapeHtml(port.literal)}"`
  );
}

function renderCircuitSvg(result) {
  if (result.errors?.length) {
    renderErrorDiagram(result.errors);
    return;
  }

  activeJunctions = [];
  const ffType = getSelectedRadio("flipFlopType");
  const q1 = result.encoding.labels[0] || "Q1";
  const q0 = result.encoding.labels[1] || "Q0";
  const layout = {
    ffY: 160,
    ffWidth: 150,
    ffHeight: 250,
    q1X: 900,
    q0X: 1320,
    xY: 70,
    xNotY: 130,
    xRailEnd: 1660,
    feedbackStartX: 260,
    feedbackEndX: 1600,
    clockY: 910,
  };
  const sourceMap = new Map([
    [
      result.inputName,
      { x: 92, y: layout.xY, branchX: 170, minTapX: 150, maxTapX: layout.xRailEnd - 24, tapStep: 28 },
    ],
    [
      `${result.inputName}'`,
      { x: 146, y: layout.xNotY, branchX: 205, minTapX: 190, maxTapX: layout.xRailEnd - 24, tapStep: 28 },
    ],
  ]);
  const targetMap = new Map();
  const usedLiterals = new Set(result.allEquations.flatMap((equation) => getEquationTerms(equation).flat()));
  let svg = `
    <title id="diagramTitle">Sequential circuit diagram</title>
    <desc id="diagramDesc">Obstacle-aware schematic generated from minimized flip-flop and output equations.</desc>
    <defs>
      <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0 0 10 5 0 10z"></path>
      </marker>
    </defs>
  `;
  let componentSvg = "";
  let labelSvg = `
    <text x="24" y="${layout.xY + 5}" class="small-label">${escapeHtml(result.inputName)}</text>
    <text x="24" y="${layout.xNotY + 5}" class="small-label">${escapeHtml(`${result.inputName}'`)}</text>
  `;

  svg += `
    ${renderWire([{ x: 58, y: layout.xY }, { x: layout.xRailEnd, y: layout.xY }], "feedback-wire")}
    ${renderJunction(92, layout.xY)}
    ${renderWire([{ x: 92, y: layout.xY }, { x: 92, y: layout.xNotY }, { x: 100, y: layout.xNotY }], "feedback-wire")}
    ${drawNotGate(100, layout.xNotY)}
    ${renderWire([{ x: 128, y: layout.xNotY }, { x: layout.xRailEnd, y: layout.xNotY }], "feedback-wire")}
  `;

  function reservePinEntryLane(x, index) {
    return x - 58 - index * 34;
  }

  function renderFlipFlop(label, bitIndex, x) {
    const suffix = label.replace("Q", "");
    const inputLabels = ffType === "jk" ? [`J${suffix}`, `K${suffix}`] : [`T${suffix}`];
    const inputYs = ffType === "jk" ? [layout.ffY + 70, layout.ffY + 175] : [layout.ffY + 123];
    const outputPorts = {
      q: { x: x + layout.ffWidth, y: layout.ffY + 70 },
      qNot: { x: x + layout.ffWidth, y: layout.ffY + 175 },
    };

    inputLabels.forEach((inputLabel, index) => {
      const rowY = inputYs[index];
      const isLeftFlipFlop = bitIndex === 0;
      targetMap.set(inputLabel, {
        name: inputLabel,
        x,
        y: rowY,
        rowY,
        kind: "ff",
        routeX: reservePinEntryLane(x, index),
        directX: isLeftFlipFlop ? x - 260 : x - 155,
        directTapX: isLeftFlipFlop ? x - 330 : x - 200,
        andX: isLeftFlipFlop ? x - 360 : x - 150,
        andTapX: isLeftFlipFlop ? x - 455 : x - 252,
        orX: isLeftFlipFlop ? x - 160 : x - 76,
      });
    });

    const component = `
      <g class="flipflop" data-component="${escapeHtml(label)}">
        <rect x="${x}" y="${layout.ffY}" width="${layout.ffWidth}" height="${layout.ffHeight}" rx="2" fill="#fff" stroke="#0a0f15"></rect>
        <path d="M${x + layout.ffWidth / 2 - 7} ${layout.ffY + layout.ffHeight}l7 -11 7 11z"></path>
      </g>
    `;
    const labels = `
      <g class="flipflop-labels">
        <text x="${x + layout.ffWidth / 2}" y="${layout.ffY - 12}" text-anchor="middle" class="state-label">${escapeHtml(label)}</text>
        <text x="${x + 18}" y="${inputYs[0] + 5}">${escapeHtml(inputLabels[0])}</text>
        ${ffType === "jk" ? `<text x="${x + 18}" y="${inputYs[1] + 5}">${escapeHtml(inputLabels[1])}</text>` : ""}
        <text x="${x + layout.ffWidth / 2}" y="${layout.ffY + layout.ffHeight / 2 - 3}" text-anchor="middle" class="ff-type-label">${ffType.toUpperCase()}</text>
        <text x="${x + layout.ffWidth / 2}" y="${layout.ffY + layout.ffHeight / 2 + 18}" text-anchor="middle" class="ff-type-label">Flip-Flop</text>
        <text x="${x + layout.ffWidth - 18}" y="${outputPorts.q.y + 5}" text-anchor="end">${escapeHtml(label)}</text>
        <text x="${x + layout.ffWidth - 18}" y="${outputPorts.qNot.y + 5}" text-anchor="end">${escapeHtml(`${label}'`)}</text>
      </g>
    `;
    return { component, labels };
  }

  const q1FlipFlop = renderFlipFlop(q1, 0, layout.q1X);
  const q0FlipFlop = renderFlipFlop(q0, 1, layout.q0X);
  componentSvg += q1FlipFlop.component + q0FlipFlop.component;
  labelSvg += q1FlipFlop.labels + q0FlipFlop.labels;

  const feedbackLanePool = [462, 500, 538, 576, 614, 652, 690, 728, 766, 804, 842];
  let feedbackLaneIndex = 0;
  function allocateFeedbackLane(endY) {
    for (let offset = 0; offset < feedbackLanePool.length; offset += 1) {
      const index = (feedbackLaneIndex + offset) % feedbackLanePool.length;
      const laneY = feedbackLanePool[index];
      if (Math.abs(laneY - endY) >= 24) {
        feedbackLaneIndex = index + 1;
        return laneY;
      }
    }
    const laneY = 462 + feedbackLaneIndex * 38;
    feedbackLaneIndex += 1;
    return laneY;
  }

  const q1Right = layout.q1X + layout.ffWidth;
  const q0Right = layout.q0X + layout.ffWidth;
  const feedbackPorts = new Map([
    [
      q1,
      {
        literal: q1,
        x: q1Right,
        y: layout.ffY + 70,
        exitX: q1Right + 34,
        directStep: 12,
      },
    ],
    [
      `${q1}'`,
      {
        literal: `${q1}'`,
        x: q1Right,
        y: layout.ffY + 175,
        exitX: q1Right + 50,
        directStep: 12,
      },
    ],
    [
      q0,
      {
        literal: q0,
        x: q0Right,
        y: layout.ffY + 70,
        exitX: q0Right + 38,
        directStep: 12,
      },
    ],
    [
      `${q0}'`,
      {
        literal: `${q0}'`,
        x: q0Right,
        y: layout.ffY + 175,
        exitX: q0Right + 54,
        directStep: 12,
      },
    ],
  ]);

  feedbackPorts.forEach((port, literal) => {
    if (!usedLiterals.has(literal)) return;
    sourceMap.set(literal, {
      kind: "feedback",
      x: port.x,
      y: port.y,
      exitX: port.exitX,
      allocateLane: allocateFeedbackLane,
    });
  });

  targetMap.set(result.outputName, {
    name: result.outputName,
    kind: "output",
    x: 1785,
    arrowX: 1870,
    y: 740,
    rowY: 740,
    directX: 1600,
    directTapX: 1530,
    andX: 1620,
    andTapX: 1515,
    orX: 1740,
  });

  result.allEquations.forEach((equation) => {
    const target = targetMap.get(equation.inputLabel);
    if (!target) return;
    svg += renderEquationNetwork(equation, sourceMap, target);
  });

  const q1ClockX = layout.q1X + layout.ffWidth / 2;
  const q0ClockX = layout.q0X + layout.ffWidth / 2;
  svg += `
    ${renderWire(
      [
        { x: 760, y: layout.clockY },
        { x: q0ClockX, y: layout.clockY },
      ],
      "clock-wire"
    )}
    ${renderJunction(q1ClockX, layout.clockY)}
    ${renderJunction(q0ClockX, layout.clockY)}
    ${renderWire([{ x: q1ClockX, y: layout.clockY }, { x: q1ClockX, y: layout.ffY + layout.ffHeight }], "clock-wire")}
    ${renderWire([{ x: q0ClockX, y: layout.clockY }, { x: q0ClockX, y: layout.ffY + layout.ffHeight }], "clock-wire")}
  `;
  labelSvg += `
    <text x="715" y="${layout.clockY + 6}" class="small-label">CLK</text>
    <text x="${targetMap.get(result.outputName).arrowX + 12}" y="${targetMap.get(result.outputName).y + 5}" class="target-label">${escapeHtml(result.outputName)}</text>
  `;

  svg += componentSvg;
  svg += renderCollectedJunctions();
  svg += labelSvg;
  activeJunctions = null;

  els.circuitSvg.setAttribute("viewBox", "0 0 1930 960");
  els.circuitSvg.innerHTML = svg;
}

function renderErrorDiagram(errors) {
  els.circuitSvg.setAttribute("viewBox", "0 0 900 520");
  els.circuitSvg.innerHTML = `
    <title id="diagramTitle">Sequential circuit diagram error</title>
    <desc id="diagramDesc">Generation stopped because the state table has validation errors.</desc>
    <rect x="80" y="160" width="740" height="150" rx="8" fill="#fff1f0" stroke="#f0b4ad"></rect>
    <text x="120" y="210" fill="#b42318" font-size="22" font-weight="700">Cannot generate circuit</text>
    <text x="120" y="246" fill="#b42318" font-size="16">${escapeHtml(errors[0] || "Fix the state table and generate again.")}</text>
  `;
}

function updateSummaryLines(result) {
  const encodingText = result.encoding.names.map((name) => `${name}=${result.encoding.map.get(name)}`).join(", ");
  els.stateVariableLine.textContent = `State Variables: ${result.encoding.labels.join("  ")}`;
  els.stateEncodingLine.textContent = `Encoding: ${encodingText || "No states"}`;
  els.modelPill.textContent = result.modelType === "mealy" ? "Mealy" : "Moore";
}

function applyZoom() {
  els.circuitSvg.style.setProperty("--diagram-width", `${Math.round(state.zoom * 100)}%`);
}

function fitDiagram() {
  state.zoom = 1;
  els.circuitSvg.style.setProperty("--diagram-width", "100%");
  setStatus("Diagram fit to panel");
}

function renderValidationFailure(result) {
  showErrors(result.errors);
  updateSummaryLines(result);
  els.equationTableBody.innerHTML = `<tr><td colspan="3">Fix the state table errors, then generate again.</td></tr>`;
  els.kmapSelect.innerHTML = "";
  renderKmap(null);
  renderCircuitSvg(result);
  setStatus("Generation stopped: state table has errors");
}

function generate() {
  updateColumnHeaders();
  const inputName = getVariableName(els.inputVars.value, "X");
  const outputName = getVariableName(els.outputVars.value, "Z");
  const modelType = getSelectedRadio("modelType");
  const tableRows = readTableRows();
  const validation = validateRows(tableRows, modelType, inputName, outputName);
  const encoding = getStateEncoding(validation.rows);
  const baseResult = {
    rows: validation.rows,
    transitions: [],
    encoding,
    equations: [],
    outputEquation: null,
    allEquations: [],
    inputName,
    outputName,
    modelType,
    errors: validation.errors,
  };

  if (validation.errors.length) {
    state.latestResult = baseResult;
    renderValidationFailure(baseResult);
    return;
  }

  const transitions = buildTransitions(validation.rows, encoding);
  const equations = buildFlipFlopEquations(transitions, encoding, inputName);
  const outputEquation = buildOutputEquation(transitions, encoding, inputName, outputName, modelType);
  const result = {
    ...baseResult,
    transitions,
    equations,
    outputEquation,
    allEquations: [...equations, outputEquation],
    errors: [],
  };
  state.latestResult = result;

  showErrors([]);
  updateSummaryLines(result);
  renderEquationTable(result);
  populateKmapSelect(result);
  renderCircuitSvg(result);
  applyZoom();
  setStatus(`Generated ${result.allEquations.length} equation${result.allEquations.length === 1 ? "" : "s"} from ${transitions.length} row${transitions.length === 1 ? "" : "s"}`);
}

function buildReport() {
  const result = state.latestResult;
  if (!result) return "No generated result.";
  if (result.errors?.length) return `Generation errors:\n${result.errors.join("\n")}`;

  const lines = [
    "Sequential Circuit Design Automation System",
    "",
    `Model Type: ${result.modelType === "mealy" ? "Mealy" : "Moore"}`,
    `Flip-Flop Type: ${getSelectedRadio("flipFlopType").toUpperCase()}`,
    `Input Variable: ${result.inputName}`,
    `Output Variable: ${result.outputName}`,
    `State Variables: ${result.encoding.labels.join(", ")}`,
    "",
    "State Encoding:",
    ...result.encoding.names.map((name) => `  ${name} = ${result.encoding.map.get(name)}`),
    "",
    "State Table:",
    ...result.rows.map((row) => `  ${row.present}, ${result.inputName}=${row.input} -> ${row.next}, ${result.outputName}=${row.output}`),
    "",
    "Flip-Flop Input Equations:",
    ...result.equations.map((equation) => `  ${equation.inputLabel} = ${equation.expression}`),
    "",
    `${result.modelType === "mealy" ? "Mealy" : "Moore"} Output Equation:`,
    `  ${result.outputEquation.inputLabel} = ${result.outputEquation.expression}`,
  ];

  return lines.join("\n");
}

function downloadTextFile(filename, content, type = "text/plain") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function exportReport() {
  if (!state.latestResult) generate();
  downloadTextFile("sequential-circuit-report.txt", buildReport());
  setStatus("Report exported");
}

async function copyReport() {
  if (!state.latestResult) generate();
  const report = buildReport();
  try {
    await navigator.clipboard.writeText(report);
    setStatus("Report copied");
  } catch (error) {
    downloadTextFile("sequential-circuit-report.txt", report);
    setStatus("Report downloaded");
  }
}

function downloadDiagram() {
  if (!state.latestResult) generate();
  const svg = els.circuitSvg.cloneNode(true);
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.removeAttribute("style");
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = `
    .logic-wire,.feedback-wire,.clock-wire{fill:none;stroke:#0a0f15;stroke-width:1.8;stroke-linecap:butt;stroke-linejoin:miter}
    .gate-fill,.flipflop rect{fill:#fff;stroke:#0a0f15;stroke-width:1.8}
    .flipflop path{fill:none;stroke:#0a0f15;stroke-width:1.8}
    .not-bubble,.wire-node{fill:#0a0f15;stroke:none}
    .const-node{fill:#f7fbff;stroke:#8fc1ee;stroke-width:1.6}
    text{font-family:Segoe UI,Arial,Helvetica,sans-serif;font-size:18px;fill:#0a0f15}
    .state-label{font-weight:750}.ff-type-label{font-size:20px;font-weight:700}.small-label{font-size:16px}.target-label{fill:#0753a2;font-size:15px;font-weight:750}
    marker path{fill:#0a0f15}
  `;
  svg.insertBefore(style, svg.firstChild);
  const content = new XMLSerializer().serializeToString(svg);
  downloadTextFile("sequential-circuit-diagram.svg", content, "image/svg+xml");
  setStatus("Diagram downloaded");
}

function focusPane(target) {
  state.focus = target;
  els.tabButtons.forEach((button) => {
    const isActive = button.dataset.target === target;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });

  const pane = document.querySelector(`[data-pane="${target}"]`);
  pane?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
}

function openDialog(dialog) {
  if (typeof dialog.showModal === "function") {
    dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
  }
}

function handleModelTypeChange() {
  const modelType = getSelectedRadio("modelType");

  if (modelType === "moore") {
    const validation = validateStateTable("moore", state.rows);
    const mooreConflicts = validation.errors.filter(isMooreOutputConflictError);

    if (mooreConflicts.length) {
      state.rows = cloneRows(createValidatedExampleRows("moore"));
      renderStateTable();
      showErrors([]);
      markPending("Current table was not valid Moore, so a new Moore example was loaded");
      return;
    }
  }

  showErrors([]);
  markPending("Mode changed");
}

function handleFlipFlopTypeChange() {
  markPending("Flip-flop type changed");
}

function serializeEquation(equation) {
  if (!equation) return null;
  return {
    kind: equation.kind,
    group: equation.group,
    stateLabel: equation.stateLabel,
    inputLabel: equation.inputLabel,
    expression: equation.expression,
    implicants: [...equation.implicants],
    ones: [...equation.ones],
    dcs: [...equation.dcs],
    variables: [...equation.variables],
  };
}

function serializeResult(result) {
  if (!result) return null;
  return {
    rows: result.rows.map((row) => ({ ...row })),
    encoding: {
      names: [...result.encoding.names],
      labels: [...result.encoding.labels],
      map: Object.fromEntries(result.encoding.map.entries()),
    },
    equations: result.equations.map(serializeEquation),
    outputEquation: serializeEquation(result.outputEquation),
    allEquations: result.allEquations.map(serializeEquation),
    inputName: result.inputName,
    outputName: result.outputName,
    modelType: result.modelType,
    errors: [...(result.errors || [])],
  };
}

window.__getSequentialCircuitResult = () => serializeResult(state.latestResult);
window.__getSequentialCircuitRows = () => cloneRows(state.rows);

els.addRowButton.addEventListener("click", addRow);
els.clearTableButton.addEventListener("click", clearTable);
els.loadExampleButton.addEventListener("click", loadExample);
els.generateButton.addEventListener("click", generate);
els.exportReportButton.addEventListener("click", exportReport);
els.copyReportButton?.addEventListener("click", copyReport);
els.downloadSvgButton.addEventListener("click", downloadDiagram);
els.settingsButton?.addEventListener("click", () => openDialog(els.settingsDialog));
els.aboutButton.addEventListener("click", () => openDialog(els.aboutDialog));

els.tableBody.addEventListener("input", (event) => {
  const input = event.target.closest("input[data-index]");
  if (!input) return;
  state.rows[Number(input.dataset.index)][input.dataset.field] = input.value;
  markPending("Table edited");
});

[els.inputVars, els.outputVars].forEach((input) => {
  input.addEventListener("input", () => {
    updateColumnHeaders();
    markPending("Variables edited");
  });
});

document.querySelectorAll('input[name="modelType"]').forEach((radio) => {
  radio.addEventListener("change", handleModelTypeChange);
});

document.querySelectorAll('input[name="flipFlopType"]').forEach((radio) => {
  radio.addEventListener("change", handleFlipFlopTypeChange);
});

els.kmapSelect.addEventListener("change", () => {
  renderKmap(state.latestResult?.allEquations[Number(els.kmapSelect.value)]);
});

els.unusedDontCareToggle.addEventListener("change", () => {
  state.includeUnusedDontCares = els.unusedDontCareToggle.checked;
  markPending("Settings changed");
});

els.highlightToggle.addEventListener("change", () => {
  state.highlightPath = els.highlightToggle.checked;
  if (state.latestResult) renderCircuitSvg(state.latestResult);
});

els.zoomOutButton.addEventListener("click", () => {
  state.zoom = Math.max(.7, Math.round((state.zoom - .1) * 10) / 10);
  applyZoom();
  setStatus(`Zoom ${Math.round(state.zoom * 100)}%`);
});

els.zoomInButton.addEventListener("click", () => {
  state.zoom = Math.min(1.8, Math.round((state.zoom + .1) * 10) / 10);
  applyZoom();
  setStatus(`Zoom ${Math.round(state.zoom * 100)}%`);
});

els.resetZoomButton?.addEventListener("click", () => {
  state.zoom = 1;
  applyZoom();
  setStatus("Zoom reset");
});

els.fitButton?.addEventListener("click", fitDiagram);

els.tabButtons.forEach((button) => {
  button.setAttribute("aria-disabled", "true");
  button.setAttribute("tabindex", "-1");
});

renderStateTable();
updateColumnHeaders();
generate();

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
const ROWS = 9;
const DEFAULT_COL_WIDTH = 80;
const MIN_COL_WIDTH = 40;
const DEFAULT_ROW_HEIGHT = 28;
const MIN_ROW_HEIGHT = 20;
const STORAGE_KEY = 'spreadsheetData';

const cellDisplay = document.getElementById('cell-display');
const exportBtn = document.getElementById('export-btn');
const spreadsheet = document.getElementById('spreadsheet');
const dataCells = spreadsheet.querySelectorAll('td[contenteditable]');

let selectedCell = null;

const CELL_REF_PATTERN = /^[A-I][1-9]$/;
const OPERATORS = '+-*/';

function getCellRawText(cell) {
  return cell.innerText.replace(/\r\n/g, '\n').trim();
}

function tokenize(expr) {
  const cleaned = expr.replace(/\s/g, '');
  const tokens = cleaned.match(/[A-I][1-9]|\d+(?:\.\d+)?|[+\-*/]/g);

  if (!tokens || tokens.join('') !== cleaned) {
    throw new Error('Invalid formula');
  }

  return tokens;
}

function getCellNumericValue(row, col) {
  const cell = getCellAt(row, col);
  const text = getCellRawText(cell);

  if (text.startsWith('=')) {
    return evaluateFormula(text.slice(1).trim()).result;
  }

  if (text === '') {
    throw new Error('Empty cell');
  }

  const num = Number(text);
  if (isNaN(num)) {
    throw new Error('Not a number');
  }

  return num;
}

function resolveToken(token) {
  if (CELL_REF_PATTERN.test(token)) {
    const col = token[0];
    const row = token.slice(1);
    return getCellNumericValue(row, col);
  }

  const num = Number(token);
  if (isNaN(num)) {
    throw new Error('Invalid token');
  }

  return num;
}

function precedence(op) {
  return op === '*' || op === '/' ? 2 : 1;
}

function applyOp(values, op) {
  const b = values.pop();
  const a = values.pop();

  if (a === undefined || b === undefined) {
    throw new Error('Invalid expression');
  }

  switch (op) {
    case '+':
      values.push(a + b);
      break;
    case '-':
      values.push(a - b);
      break;
    case '*':
      values.push(a * b);
      break;
    case '/':
      if (b === 0) {
        throw new Error('Divide by zero');
      }
      values.push(a / b);
      break;
    default:
      throw new Error('Unknown operator');
  }
}

function evaluateTokens(tokens) {
  const values = [];
  const ops = [];
  let expectOperand = true;

  for (const token of tokens) {
    if (OPERATORS.includes(token)) {
      if (expectOperand) {
        throw new Error('Invalid expression');
      }

      while (ops.length && precedence(ops[ops.length - 1]) >= precedence(token)) {
        applyOp(values, ops.pop());
      }

      ops.push(token);
      expectOperand = true;
    } else {
      if (!expectOperand) {
        throw new Error('Invalid expression');
      }

      values.push(resolveToken(token));
      expectOperand = false;
    }
  }

  if (expectOperand) {
    throw new Error('Invalid expression');
  }

  while (ops.length) {
    applyOp(values, ops.pop());
  }

  if (values.length !== 1) {
    throw new Error('Invalid expression');
  }

  return values[0];
}

function evaluateFormula(expr) {
  if (!expr) {
    throw new Error('Empty formula');
  }

  const tokens = tokenize(expr);

  return {
    result: evaluateTokens(tokens),
    hasDivision: tokens.includes('/'),
  };
}

function formatNumber(num, hasDivision) {
  if (!Number.isFinite(num)) {
    throw new Error('Invalid result');
  }

  if (Number.isInteger(num)) {
    return String(num);
  }

  if (hasDivision) {
    return String(parseFloat(num.toFixed(2)));
  }

  return String(num);
}

function evaluateCell(cell) {
  const text = getCellRawText(cell);

  if (!text.startsWith('=')) {
    return;
  }

  try {
    const { result, hasDivision } = evaluateFormula(text.slice(1).trim());
    cell.textContent = formatNumber(result, hasDivision);
  } catch {
    cell.textContent = '#ERROR';
  }

  saveSpreadsheetData();
}

function createEmptyData() {
  return Array.from({ length: ROWS }, () => COLS.map(() => ''));
}

function isValidSpreadsheetData(data) {
  return (
    Array.isArray(data) &&
    data.length === ROWS &&
    data.every((row) => Array.isArray(row) && row.length === COLS.length)
  );
}

function saveSpreadsheetData() {
  const data = createEmptyData();

  for (let row = 1; row <= ROWS; row++) {
    for (let colIndex = 0; colIndex < COLS.length; colIndex++) {
      const cell = getCellAt(row, COLS[colIndex]);
      data[row - 1][colIndex] = getCellRawText(cell);
    }
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function loadSpreadsheetData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    return;
  }

  try {
    const data = JSON.parse(saved);
    if (!isValidSpreadsheetData(data)) {
      return;
    }

    for (let row = 1; row <= ROWS; row++) {
      for (let colIndex = 0; colIndex < COLS.length; colIndex++) {
        const cell = getCellAt(row, COLS[colIndex]);
        const value = data[row - 1][colIndex];
        cell.textContent = typeof value === 'string' ? value : String(value ?? '');
      }
    }
  } catch {
    // ignore invalid saved data
  }
}

function clearSelection() {
  document.querySelectorAll('.selected').forEach((el) => {
    el.classList.remove('selected');
  });
  document.querySelectorAll('.selected-header-col').forEach((el) => {
    el.classList.remove('selected-header-col');
  });
  document.querySelectorAll('.selected-header-row').forEach((el) => {
    el.classList.remove('selected-header-row');
  });
}

function selectCell(cell) {
  if (selectedCell && selectedCell !== cell) {
    evaluateCell(selectedCell);
  }

  clearSelection();

  selectedCell = cell;
  const col = cell.dataset.col;
  const row = cell.dataset.row;

  cell.classList.add('selected');
  spreadsheet.querySelector(`thead th[data-col="${col}"]`).classList.add('selected-header-col');
  spreadsheet.querySelector(`tbody th[data-row="${row}"]`).classList.add('selected-header-row');

  cellDisplay.textContent = `Cell: ${col}${row}`;
  cell.focus();
}

function getCellAt(row, col) {
  return spreadsheet.querySelector(`td[data-row="${row}"][data-col="${col}"]`);
}

function moveFromCell(cell, rowDelta, colDelta) {
  evaluateCell(cell);

  const currentRow = parseInt(cell.dataset.row, 10);
  const currentColIndex = COLS.indexOf(cell.dataset.col);
  const newRow = currentRow + rowDelta;
  const newColIndex = currentColIndex + colDelta;

  if (newRow < 1 || newRow > ROWS) return;
  if (newColIndex < 0 || newColIndex >= COLS.length) return;

  selectCell(getCellAt(newRow, COLS[newColIndex]));
}

function handleCellKeydown(event) {
  const cell = event.currentTarget;

  switch (event.key) {
    case 'Enter':
      if (event.ctrlKey) {
        event.preventDefault();
        document.execCommand('insertLineBreak');
      } else {
        event.preventDefault();
        moveFromCell(cell, 1, 0);
      }
      break;
    case 'ArrowUp':
      event.preventDefault();
      moveFromCell(cell, -1, 0);
      break;
    case 'ArrowDown':
      event.preventDefault();
      moveFromCell(cell, 1, 0);
      break;
    case 'ArrowLeft':
      event.preventDefault();
      moveFromCell(cell, 0, -1);
      break;
    case 'ArrowRight':
      event.preventDefault();
      moveFromCell(cell, 0, 1);
      break;
    default:
      break;
  }
}

function escapeCsvField(value) {
  if (value.includes(',') || value.includes('"') || value.includes('\n') || value.includes('\r')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function getCellValue(row, col) {
  const cell = spreadsheet.querySelector(`td[data-row="${row}"][data-col="${col}"]`);
  return cell.innerText.replace(/\r\n/g, '\n').trim();
}

function exportSpreadsheet() {
  dataCells.forEach((cell) => evaluateCell(cell));

  const lines = [];

  for (let row = 1; row <= ROWS; row++) {
    const fields = COLS.map((col) => escapeCsvField(getCellValue(row, col)));
    lines.push(fields.join(','));
  }

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = 'spreadsheet.csv';
  link.click();

  URL.revokeObjectURL(url);

  saveSpreadsheetData();
}

dataCells.forEach((cell) => {
  cell.addEventListener('click', () => {
    selectCell(cell);
  });
  cell.addEventListener('input', saveSpreadsheetData);
  cell.addEventListener('blur', () => {
    evaluateCell(cell);
    saveSpreadsheetData();
  });
  cell.addEventListener('keydown', handleCellKeydown);
});

function setColumnWidth(col, width) {
  const colElement = spreadsheet.querySelector(`colgroup col[data-col="${col}"]`);
  colElement.style.width = `${width}px`;
}

function getColumnWidth(col) {
  const colElement = spreadsheet.querySelector(`colgroup col[data-col="${col}"]`);
  if (colElement.style.width) {
    return parseInt(colElement.style.width, 10);
  }
  const header = spreadsheet.querySelector(`thead th[data-col="${col}"]`);
  return header.getBoundingClientRect().width || DEFAULT_COL_WIDTH;
}

function initColumnResize() {
  COLS.forEach((col) => {
    setColumnWidth(col, DEFAULT_COL_WIDTH);

    const header = spreadsheet.querySelector(`thead th[data-col="${col}"]`);
    const handle = document.createElement('span');
    handle.className = 'col-resize-handle';
    handle.setAttribute('aria-hidden', 'true');
    header.appendChild(handle);

    handle.addEventListener('mousedown', (event) => {
      event.preventDefault();
      event.stopPropagation();

      const startX = event.clientX;
      const startWidth = getColumnWidth(col);

      function onMouseMove(moveEvent) {
        const newWidth = Math.max(MIN_COL_WIDTH, startWidth + (moveEvent.clientX - startX));
        setColumnWidth(col, newWidth);
      }

      function onMouseUp() {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }

      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });
  });
}

function getRowElement(row) {
  return spreadsheet.querySelector(`tbody th[data-row="${row}"]`).parentElement;
}

function setRowHeight(row, height) {
  const tr = getRowElement(row);
  tr.style.height = `${height}px`;
  tr.querySelectorAll('th, td').forEach((cell) => {
    cell.style.height = `${height}px`;
  });
}

function getRowHeight(row) {
  const rowHeader = spreadsheet.querySelector(`tbody th[data-row="${row}"]`);
  if (rowHeader.style.height) {
    return parseInt(rowHeader.style.height, 10);
  }
  return rowHeader.getBoundingClientRect().height || DEFAULT_ROW_HEIGHT;
}

function initRowResize() {
  for (let row = 1; row <= ROWS; row++) {
    setRowHeight(row, DEFAULT_ROW_HEIGHT);

    const rowHeader = spreadsheet.querySelector(`tbody th[data-row="${row}"]`);
    const handle = document.createElement('span');
    handle.className = 'row-resize-handle';
    handle.setAttribute('aria-hidden', 'true');
    rowHeader.appendChild(handle);

    handle.addEventListener('mousedown', (event) => {
      event.preventDefault();
      event.stopPropagation();

      const startY = event.clientY;
      const startHeight = getRowHeight(row);

      function onMouseMove(moveEvent) {
        const newHeight = Math.max(MIN_ROW_HEIGHT, startHeight + (moveEvent.clientY - startY));
        setRowHeight(row, newHeight);
      }

      function onMouseUp() {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }

      document.body.style.cursor = 'row-resize';
      document.body.style.userSelect = 'none';
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });
  }
}

exportBtn.addEventListener('click', exportSpreadsheet);

loadSpreadsheetData();
initColumnResize();
initRowResize();

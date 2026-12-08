(function (root) {
'use strict';

const WORDS = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
const SCALES = [
  [1_000_000_000_000, 'triliun'],
  [1_000_000_000, 'miliar'],
  [1_000_000, 'juta'],
  [1_000, 'ribu']
];

function stripToDigits(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/^0+(?=\d)/, '');
}

/**
 * Format angka/string menjadi ribuan Indonesia dengan pemisah titik (mis. 5.000.000).
 */
function formatDigitsID(value) {
  const clean = typeof value === 'number'
    ? (Number.isFinite(value) ? String(Math.max(0, Math.round(value))) : '')
    : stripToDigits(value);
  if (!clean) return '';
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Ubah input berformat titik ribuan atau angka menjadi integer Rupiah non-negatif.
 */
function parseMoney(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  }
  const clean = stripToDigits(value);
  return clean ? Number(clean) : 0;
}

function spellUnderThousand(n) {
  if (n === 0) return '';
  if (n < 12) return WORDS[n];
  if (n < 20) return `${WORDS[n - 10]} belas`;
  if (n < 100) {
    const tens = `${WORDS[Math.floor(n / 10)]} puluh`;
    const rest = n % 10;
    return rest ? `${tens} ${WORDS[rest]}` : tens;
  }
  const head = n < 200 ? 'seratus' : `${WORDS[Math.floor(n / 100)]} ratus`;
  const rest = n % 100;
  return rest ? `${head} ${spellUnderThousand(rest)}` : head;
}

function spellInteger(n) {
  if (n === 0) return 'nol';
  if (n < 1000) return spellUnderThousand(n);
  if (n < 2000) {
    const rest = n % 1000;
    return rest ? `seribu ${spellUnderThousand(rest)}` : 'seribu';
  }
  for (const [unit, name] of SCALES) {
    if (n >= unit) {
      const high = Math.floor(n / unit);
      const rest = n % unit;
      const head = unit === 1_000 && high === 1 ? 'seribu' : `${spellInteger(high)} ${name}`;
      return rest ? `${head} ${spellInteger(rest)}` : head;
    }
  }
  return '';
}

/**
 * Konversi nominal ke teks terbilang lengkap bahasa Indonesia (mis. "Lima juta rupiah").
 */
function toTerbilangIDR(value) {
  if (typeof value !== 'number' && stripToDigits(value) === '') {
    return 'Masukkan nominal dalam rupiah';
  }
  const num = parseMoney(value);
  if (num >= 1_000_000_000_000_000) {
    return `Rp ${formatDigitsID(num)}`;
  }
  const raw = spellInteger(num);
  return `${raw.charAt(0).toUpperCase()}${raw.slice(1)} rupiah`;
}

function findCaretAfterDigitCount(formatted, targetDigits) {
  if (targetDigits <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i += 1) {
    if (/\d/.test(formatted[i])) {
      seen += 1;
      if (seen === targetDigits) return i + 1;
    }
  }
  return formatted.length;
}

function syncTerbilang(inputEl, helpEl) {
  if (!inputEl || !helpEl) return;
  helpEl.textContent = toTerbilangIDR(inputEl.value);
}

function setMoneyInputValue(inputEl, helpEl, amount) {
  if (!inputEl) return;
  inputEl.value = formatDigitsID(amount);
  syncTerbilang(inputEl, helpEl);
}

/**
 * Pasang auto-format titik ribuan dan teks terbilang live pada elemen input.
 */
function bindMoneyInput(inputEl, helpEl, onChange) {
  if (!inputEl) return;
  if (inputEl.value) {
    inputEl.value = formatDigitsID(inputEl.value);
  }
  syncTerbilang(inputEl, helpEl);

  inputEl.addEventListener('input', () => {
    const raw = String(inputEl.value ?? '');
    const sel = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : raw.length;
    const digitsBefore = (raw.slice(0, sel).match(/\d/g) || []).length;
    const formatted = formatDigitsID(raw);
    inputEl.value = formatted;

    if (
      typeof inputEl.setSelectionRange === 'function'
      && typeof document !== 'undefined'
      && document.activeElement === inputEl
    ) {
      const nextPos = findCaretAfterDigitCount(formatted, digitsBefore);
      inputEl.setSelectionRange(nextPos, nextPos);
    }

    syncTerbilang(inputEl, helpEl);
    if (typeof onChange === 'function') {
      onChange(parseMoney(formatted));
    }
  });
}

const api = {
  formatDigitsID,
  parseMoney,
  toTerbilangIDR,
  setMoneyInputValue,
  bindMoneyInput
};

root.BrismaMoney = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

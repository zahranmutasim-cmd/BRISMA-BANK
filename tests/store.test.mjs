import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ICONS, renderIcon } = require('../js/icons.js');
const { formatDigitsID, parseMoney, toTerbilangIDR, bindMoneyInput, setMoneyInputValue } = require('../js/money.js');

const REQUIRED_ICONS = [
  'smartphone', 'dashboard', 'wallet', 'deposit', 'transfer',
  'receipt', 'history', 'globe', 'logout', 'calendar', 'reset',
  'search', 'plus', 'eye', 'eyeOff', 'card', 'qr', 'bank',
  'pln', 'wifi', 'pdam', 'phone', 'topup', 'education', 'tv', 'check', 'clock', 'alert',
  'chevronLeft', 'chevronRight', 'menu', 'x'
];

test('icons registry contains every required Lucide-style SVG icon with consistent stroke', () => {
  for (const name of REQUIRED_ICONS) {
    assert.ok(ICONS[name], `Missing icon: ${name}`);
    const svg = renderIcon(name, 20);
    assert.match(svg, /^<svg\b/);
    assert.match(svg, /viewBox="0 0 24 24"/);
    assert.match(svg, /stroke-width="1\.75"/);
    assert.match(svg, /aria-hidden="true"/);
    assert.match(svg, /width="20" height="20"/);
  }
});

const {
  createStore,
  getBriskoRate,
  BRISKO_MIN_HOLD,
  BRISKO_ADMIN_FEE,
  BRISKO_CLOSE_FEE,
  BRISTO_STAMP_FEE,
  BRISGO_CONFIG,
  BRISGO_CLOSE_FEE,
  BRISTO_RATES,
  BRISKET_APPRAISAL_FEE,
  BRISKET_CONFIG,
  BRISKET_MONTHLY_RATE,
  TRANSFER_CHANNELS
} = require('../js/store.js');

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

test('store recovers gracefully from corrupted localStorage JSON', () => {
  const storage = createMemoryStorage({ brisma_bank_app_v1: '{not valid json' });
  const store = createStore(storage);
  assert.equal(store.getState().authenticated, false);
  store.loginDemo();
  const st = store.getState();
  assert.equal(st.authenticated, true);
  assert.ok(st.accounts.length >= 3);
  assert.ok(st.transactions.length >= 4);
});

test('BRISKO rate boundary and daily compounding threshold crossing', () => {
  assert.equal(getBriskoRate(149999999), 0.025);
  assert.equal(getBriskoRate(150000000), 0.035);

  const storage = createMemoryStorage();
  const store = createStore(storage);
  store.registerCustomer({
    fullName: 'Siti Aminah',
    aliasName: 'Siti',
    nik: '3174096504920001',
    gender: 'Perempuan',
    birthPlace: 'Palembang',
    birthDate: '1992-04-25',
    maritalStatus: 'Kawin',
    religion: 'Islam',
    citizenship: 'WNI',
    education: 'S1',
    motherName: 'Aminah Putri',
    address: 'Jl. Merdeka No. 12, Palembang',
    email: 'siti@example.com',
    phone: '08123456789',
    occupation: 'Wiraswasta',
    npwp: '',
    initialProduct: 'BRISKO',
    initialDeposit: 140000000
  });

  const acc = store.getState().accounts.find((a) => a.product === 'BRISKO');
  store.simulateDays(1);
  const afterDay1 = store.getState().accounts.find((a) => a.id === acc.id).balance;
  assert.ok(Math.abs(afterDay1 - (140000000 + 140000000 * (0.025 / 365) * 0.8)) < 0.01);

  store.deposit({
    accountId: acc.id,
    amount: 20000000,
    method: 'QRIS',
    channelDetail: 'QRIS Instan'
  });
  const beforeHighRate = store.getState().accounts.find((a) => a.id === acc.id).balance;
  assert.ok(beforeHighRate >= 150000000);

  store.simulateDays(1);
  const afterHighDay = store.getState().accounts.find((a) => a.id === acc.id).balance;
  assert.ok(Math.abs(afterHighDay - (beforeHighRate + beforeHighRate * (0.035 / 365) * 0.8)) < 0.01);
});

test('BRISTO opening, maturity tax > 7.5jt, and early break 0.5% penalty', () => {
  assert.equal(BRISTO_RATES[3], 0.055);
  assert.equal(BRISTO_RATES[12], 0.07);

  const store = createStore(createMemoryStorage());
  store.loginDemo();
  const brisko = store.getState().accounts.find((a) => a.product === 'BRISKO');
  const startBal = brisko.balance;

  const dep1 = store.openAccount({
    product: 'BRISTO',
    initialAmount: 10000000,
    tenorMonths: 12,
    sourceAccountId: brisko.id
  });
  assert.equal(store.getState().accounts.find((a) => a.id === brisko.id).balance, startBal - 10000000 - BRISTO_STAMP_FEE);

  store.settleDeposit({ depositAccountId: dep1.id, targetAccountId: brisko.id, mode: 'mature' });
  const expectedNet = 10000000 + (10000000 * 0.07) * 0.8;
  assert.ok(Math.abs(store.getState().accounts.find((a) => a.id === brisko.id).balance - (startBal - 10000000 - BRISTO_STAMP_FEE + expectedNet)) < 1);

  const dep2 = store.openAccount({
    product: 'BRISTO',
    initialAmount: 2000000,
    tenorMonths: 6,
    sourceAccountId: brisko.id
  });
  const balBeforeBreak = store.getState().accounts.find((a) => a.id === brisko.id).balance;
  store.settleDeposit({ depositAccountId: dep2.id, targetAccountId: brisko.id, mode: 'break' });
  const balAfterBreak = store.getState().accounts.find((a) => a.id === brisko.id).balance;
  assert.equal(Math.round(balAfterBreak - balBeforeBreak), 2000000 - 10000);
});

test('BRISGO minimums, BRISKET produktif/konsumtif net disbursement, and bill payment', () => {
  assert.equal(BRISKET_CONFIG.produktif.monthlyRate, 0.0075);
  assert.equal(BRISKET_MONTHLY_RATE, 0.0095);
  const store = createStore(createMemoryStorage());
  store.loginDemo();
  const brisko = store.getState().accounts.find((a) => a.product === 'BRISKO');

  assert.throws(() => store.openAccount({
    product: 'BRISGO',
    giroType: 'usaha',
    initialAmount: 500000,
    sourceAccountId: brisko.id
  }), /minimal/i);

  const loanProd = store.openAccount({
    product: 'BRISKET',
    creditType: 'produktif',
    initialAmount: 20000000,
    tenorMonths: 24,
    sourceAccountId: brisko.id
  });
  assert.equal(loanProd.creditType, 'produktif');
  assert.equal(loanProd.netDisbursement, 20000000 - Math.round(20000000 * 0.0075) - 150000);

  const loan = store.openAccount({
    product: 'BRISKET',
    creditType: 'konsumtif',
    initialAmount: 10000000,
    tenorMonths: 12,
    sourceAccountId: brisko.id
  });
  assert.equal(loan.remainingInstallments, 12);
  const expectedInstallment = Math.round(10000000 / 12 + 10000000 * 0.0095);
  assert.equal(loan.monthlyInstallment, expectedInstallment);

  const balBeforePay = store.getState().accounts.find((a) => a.id === brisko.id).balance;
  store.payBill({
    fromAccountId: brisko.id,
    category: 'BRISKET',
    customerRef: loan.accountNumber,
    amount: expectedInstallment,
    brisketAccountId: loan.id
  });
  const balAfterPay = store.getState().accounts.find((a) => a.id === brisko.id).balance;
  assert.equal(Math.round(balBeforePay - balAfterPay), expectedInstallment);
  assert.equal(store.getState().accounts.find((a) => a.id === loan.id).remainingInstallments, 11);
});

test('rejects insufficient balance and invalid amounts without mutating state', () => {
  const store = createStore(createMemoryStorage());
  store.loginDemo();
  const brisko = store.getState().accounts.find((a) => a.product === 'BRISKO');
  const beforeBal = brisko.balance;
  const beforeCount = store.getState().transactions.length;

  assert.throws(() => store.transfer({
    fromAccountId: brisko.id,
    toType: 'external',
    targetBank: 'BCA',
    targetAccountNumber: '1234567890',
    targetName: 'Andi',
    amount: beforeBal + 1000000,
    note: 'Tes'
  }), /tidak mencukupi/i);

  assert.throws(() => store.deposit({
    accountId: brisko.id,
    amount: -5000,
    method: 'QRIS'
  }), /lebih dari/i);

  assert.equal(store.getState().accounts.find((a) => a.id === brisko.id).balance, beforeBal);
  assert.equal(store.getState().transactions.length, beforeCount);
});

const { renderPortfolioBar, renderCashflowChart } = require('../js/charts.js');

test('renderPortfolioBar outputs stacked horizontal bar SVG without pie or donut arcs', () => {
  const html = renderPortfolioBar([
    { product: 'BRISKO', balance: 150000000, status: 'Aktif' },
    { product: 'BRISTO', balance: 30000000, status: 'Aktif' },
    { product: 'BRISGO', balance: 20000000, status: 'Aktif' }
  ]);
  assert.match(html, /<svg\b/);
  assert.doesNotMatch(html, /<circle\b/);
  assert.match(html, /BRISKO/);
  assert.match(html, /BRISTO/);
  assert.match(html, /BRISGO/);

  const emptyHtml = renderPortfolioBar([]);
  assert.match(emptyHtml, /Belum ada simpanan aktif/);
});

test('renderCashflowChart outputs zero-baseline grouped bar SVG and handles empty list', () => {
  const html = renderCashflowChart([
    { date: '2026-11-25', type: 'credit', amount: 10000000 },
    { date: '2026-11-25', type: 'debit', amount: 2500000 },
    { date: '2026-11-28', type: 'credit', amount: 15000 }
  ]);
  assert.match(html, /<svg\b/);
  assert.match(html, /aria-label=/);
  assert.match(html, /<rect\b/);

  const emptyHtml = renderCashflowChart([]);
  assert.match(emptyHtml, /Belum ada transaksi/);
});

test('BRISKET payBill rejects underpayment and store recovers when authenticated lacks customer', () => {
  const broken = createMemoryStorage({
    brisma_bank_app_v1: JSON.stringify({ version: 1, authenticated: true, accounts: [], transactions: [] })
  });
  const recovered = createStore(broken);
  assert.equal(recovered.getState().authenticated, false);

  const store = createStore(createMemoryStorage());
  store.loginDemo();
  const brisko = store.getState().accounts.find((a) => a.product === 'BRISKO');
  const loan = store.openAccount({
    product: 'BRISKET',
    creditType: 'konsumtif',
    initialAmount: 12000000,
    tenorMonths: 12,
    sourceAccountId: brisko.id
  });

  assert.throws(() => store.payBill({
    fromAccountId: brisko.id,
    category: 'BRISKET',
    customerRef: loan.accountNumber,
    amount: 1000,
    brisketAccountId: loan.id
  }), /angsuran/i);

  assert.equal(store.getState().accounts.find((a) => a.id === loan.id).remainingInstallments, 12);
});

test('renderPortfolioBar uses full bar height without gold data fill', () => {
  const html = renderPortfolioBar([
    { product: 'BRISKO', balance: 100000000, status: 'Aktif' },
    { product: 'BRISTO', balance: 50000000, status: 'Aktif' }
  ]);
  assert.match(html, /height="22"/);
  assert.doesNotMatch(html, /var\(--color-gold\)/);
});

import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('app.js boots cleanly via classic script globals and completes opening + payment toast without demo login button', () => {
  const appSrc = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const rootEl = { innerHTML: '' };
  const dummyEl = {
    innerHTML: '',
    textContent: '',
    value: '',
    hidden: false,
    classList: { add() {}, remove() {} },
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => dummyEl,
    querySelectorAll: () => [],
    setAttribute() {},
    removeAttribute() {},
    hasAttribute: () => false,
    focus() {}
  };
  const handlers = {};
  const regForm = {
    ...dummyEl,
    id: 'register-form',
    addEventListener: (ev, fn) => { if (ev === 'submit') handlers.regSubmit = fn; }
  };
  const btnTellerConfirm = {
    ...dummyEl,
    addEventListener: (ev, fn) => { if (ev === 'click') handlers.tellerConfirm = fn; }
  };
  const btnNavRek = { ...dummyEl, dataset: { nav: 'rekening' }, addEventListener: (ev, fn) => { handlers.navRek = fn; } };
  const btnNavBill = { ...dummyEl, dataset: { nav: 'tagihan' }, addEventListener: (ev, fn) => { handlers.navBill = fn; } };
  const billForm = {
    ...dummyEl,
    id: 'bill-form',
    addEventListener: (ev, fn) => { if (ev === 'submit') handlers.billSubmit = fn; }
  };
  const fakeDoc = {
    getElementById: (id) => (
      id === 'app-root' ? rootEl
        : id === 'register-form' ? regForm
          : id === 'btn-teller-confirm' ? btnTellerConfirm
            : id === 'bill-form' ? billForm
              : dummyEl
    ),
    querySelectorAll: (sel) => (sel === '[data-nav]' ? [btnNavRek, btnNavBill] : []),
    querySelector: () => dummyEl
  };
  const mem = createMemoryStorage();
  const ctx = vm.createContext({
    BrismaIcons: require('../js/icons.js'),
    BrismaMoney: require('../js/money.js'),
    BrismaStore: require('../js/store.js'),
    BrismaCharts: require('../js/charts.js'),
    window: { localStorage: mem },
    location: { search: '', href: 'file:///C:/WEBSITE/brisma-bank/app.html' },
    history: { replaceState() {} },
    document: fakeDoc,
    URL,
    URLSearchParams,
    FormData: class {
      constructor(form) {
        if (form && form.id === 'register-form') {
          this.map = {
            fullName: 'Rina Kusuma',
            aliasName: 'Rina',
            nik: '3174095208950004',
            gender: 'Perempuan',
            birthPlace: 'Palembang',
            birthDate: '1995-08-12',
            maritalStatus: 'Belum Kawin',
            religion: 'Islam',
            citizenship: 'WNI',
            education: 'S1',
            motherName: 'Siti Hartati',
            address: 'Jl. Jenderal Sudirman No. 45, Palembang',
            phone: '0812-3456-7890',
            email: 'rina.kusuma@example.com',
            occupation: 'Karyawan Swasta',
            npwp: '',
            initialProduct: 'BRISKO',
            initialDeposit: '5000000'
          };
        } else {
          const fromMatch = rootEl.innerHTML.match(/<select id="bill-from"[\s\S]*?<option value="([^"]+)"/);
          this.map = {
            fromAccountId: fromMatch ? fromMatch[1] : '',
            category: 'PLN',
            customerRef: '538190024112',
            amount: '350000'
          };
        }
      }
      get(k) { return this.map[k] ?? null; }
    },
    setTimeout: () => 0,
    structuredClone
  });
  ctx.globalThis = ctx;
  vm.runInContext(appSrc, ctx);
  assert.match(rootEl.innerHTML, /Formulir Pembukaan Rekening Bank/);
  assert.doesNotMatch(rootEl.innerHTML, /value="Rina Kusuma"/);
  assert.doesNotMatch(rootEl.innerHTML, /value="3174095208950004"/);
  assert.doesNotMatch(rootEl.innerHTML, /value="5\.000\.000"/);
  assert.match(rootEl.innerHTML, /<option value="" selected>Pilih produk pembuka<\/option>/);
  assert.match(rootEl.innerHTML, /<legend>4\. Produk Pembuka &amp; Setoran Awal<\/legend>/);
  assert.doesNotMatch(rootEl.innerHTML, /\(via Teller Cabang\)/i);
  assert.doesNotMatch(rootEl.innerHTML, /btn-demo-login/);
  assert.doesNotMatch(rootEl.innerHTML, /reg-branch/);
  assert.doesNotMatch(rootEl.innerHTML, /Cabang Teller penyetoran/);
  const prodSelectMatch = rootEl.innerHTML.match(/<select id="reg-prod"[\s\S]*?<\/select>/);
  assert.ok(prodSelectMatch, 'reg-prod select rendered');
  assert.match(prodSelectMatch[0], /value="BRISKO"/);
  assert.match(prodSelectMatch[0], /value="BRISGO"/);
  assert.doesNotMatch(prodSelectMatch[0], /value="BRISTO"/);
  for (const field of [
    'fullName', 'aliasName', 'nik', 'gender', 'birthPlace', 'birthDate',
    'maritalStatus', 'religion', 'citizenship', 'education', 'motherName',
    'address', 'phone', 'email', 'occupation', 'npwp'
  ]) {
    assert.ok(rootEl.innerHTML.includes(`name="${field}"`), `Missing gate input ${field}`);
  }
  assert.ok(handlers.regSubmit, 'register form submit handler attached');
  handlers.regSubmit({ preventDefault() {} });
  assert.match(rootEl.innerHTML, /Slip Setoran Awal Teller Cabang/);
  assert.ok(handlers.tellerConfirm, 'teller confirm handler attached');
  handlers.tellerConfirm();
  assert.match(rootEl.innerHTML, /Total Saldo Simpanan/);
  assert.match(rootEl.innerHTML, /class="brisma-card"/);
  assert.match(rootEl.innerHTML, /class="brisma-card__number">4829 7700 4410 2026</);
  assert.match(rootEl.innerHTML, /RINA KUSUMA/);
  assert.match(rootEl.innerHTML, /11\/30/);
  assert.match(rootEl.innerHTML, /id="app-toast"/);
  assert.match(rootEl.innerHTML, /Rekening Berhasil Dibuka/);

  assert.ok(handlers.navRek, 'rekening nav button handler attached');
  handlers.navRek();
  assert.match(rootEl.innerHTML, /Data Profil Nasabah/);
  assert.match(rootEl.innerHTML, /Siti Hartati/);
  assert.match(rootEl.innerHTML, /Karyawan Swasta/);

  assert.ok(handlers.navBill, 'tagihan nav button handler attached');
  handlers.navBill();
  assert.ok(handlers.billSubmit, 'bill form submit handler attached');
  handlers.billSubmit({ preventDefault() {} });
  assert.match(rootEl.innerHTML, /id="app-toast"/);
  assert.match(rootEl.innerHTML, /Pembayaran Berhasil/);
  assert.match(rootEl.innerHTML, /toast-check/);
  assert.match(rootEl.innerHTML, /Rp 350\.000/);
});

test('registerCustomer validates KYC fields (16-digit NIK, mandatory fields, optional NPWP)', () => {
  const basePayload = {
    fullName: 'Rina Kusuma',
    aliasName: 'Rina',
    nik: '3174095208950004',
    gender: 'Perempuan',
    birthPlace: 'Palembang',
    birthDate: '1995-08-12',
    maritalStatus: 'Belum Kawin',
    religion: 'Islam',
    citizenship: 'WNI',
    education: 'S1',
    motherName: 'Siti Hartati',
    address: 'Jl. Jenderal Sudirman No. 45, Palembang',
    phone: '081234567890',
    email: 'rina@example.com',
    occupation: 'Karyawan Swasta',
    npwp: '',
    initialProduct: 'BRISKO',
    initialDeposit: 1000000
  };

  const store = createStore(createMemoryStorage());
  assert.throws(() => store.registerCustomer({ ...basePayload, nik: '12345' }), /16 digit/i);
  assert.throws(() => store.registerCustomer({ ...basePayload, motherName: '' }), /ibu kandung/i);
  assert.throws(() => store.registerCustomer({ ...basePayload, npwp: '123' }), /NPWP/i);

  const st = store.registerCustomer(basePayload);
  assert.equal(st.customer.nik, '3174095208950004');
  assert.equal(st.customer.motherName, 'Siti Hartati');
  assert.equal(st.customer.npwp, '');
});

test('opening restricts initialProduct to BRISKO/BRISGO and activates automatically after Teller confirmation', () => {
  const payload = {
    fullName: 'Rina Kusuma',
    aliasName: 'Rina',
    nik: '3174095208950004',
    gender: 'Perempuan',
    birthPlace: 'Palembang',
    birthDate: '1995-08-12',
    maritalStatus: 'Belum Kawin',
    religion: 'Islam',
    citizenship: 'WNI',
    education: 'S1',
    motherName: 'Siti Hartati',
    address: 'Jl. Jenderal Sudirman No. 45, Palembang',
    phone: '081234567890',
    email: 'rina@example.com',
    occupation: 'Karyawan Swasta',
    npwp: '',
    initialProduct: 'BRISGO',
    giroType: 'perorangan',
    initialDeposit: 750000
  };

  const store = createStore(createMemoryStorage());
  assert.throws(() => store.submitOpeningApplication({ ...payload, initialProduct: 'BRISTO', initialDeposit: 5000000 }), /BRISKO atau Giro BRISGO/i);

  const pendingState = store.submitOpeningApplication(payload);
  assert.equal(pendingState.authenticated, false);
  assert.ok(pendingState.pendingOpening);
  assert.match(pendingState.pendingOpening.refCode, /^TLR-\d{6}$/);
  assert.equal(pendingState.pendingOpening.status, 'Menunggu Setoran Awal di Teller Cabang');
  assert.equal(pendingState.accounts.length, 0);

  const activeState = store.confirmTellerDeposit();
  assert.equal(activeState.authenticated, true);
  assert.equal(activeState.pendingOpening, null);
  assert.equal(activeState.accounts.length, 1);
  assert.equal(activeState.accounts[0].product, 'BRISGO');
  assert.equal(activeState.accounts[0].balance, 750000);
  assert.match(activeState.transactions[0].method, /Setoran Awal Tunai via Teller Cabang/);
});

test('transfer supports Sesama BRISMA (gratis) and antarbank BI-FAST, SKN (100-500jt, 20rb), RTGS (500jt-1M, 30rb)', () => {
  assert.equal(TRANSFER_CHANNELS.SKN.min, 100_000_000);
  assert.equal(TRANSFER_CHANNELS.SKN.max, 500_000_000);
  assert.equal(TRANSFER_CHANNELS.SKN.fee, 20_000);
  assert.equal(TRANSFER_CHANNELS.RTGS.min, 500_000_000);
  assert.equal(TRANSFER_CHANNELS.RTGS.max, 1_000_000_000);
  assert.equal(TRANSFER_CHANNELS.RTGS.fee, 30_000);

  const store = createStore(createMemoryStorage());
  store.loginDemo();
  const brisko = store.getState().accounts.find((a) => a.product === 'BRISKO');

  // Top up enough for SKN & RTGS boundary tests
  store.deposit({ accountId: brisko.id, amount: 1_100_000_000, method: 'Setoran Tunai Cabang' });

  // 1. BI-FAST rejects >= 100jt, charges 2.500 when valid
  assert.throws(() => store.transfer({
    fromAccountId: brisko.id,
    toType: 'external',
    channel: 'BIFAST',
    targetBank: 'BCA',
    targetAccountNumber: '123456',
    targetName: 'Andi',
    amount: 100_000_000
  }), /Maksimal transfer layanan BI-FAST/i);

  const balBeforeBifast = store.getState().accounts.find((a) => a.id === brisko.id).balance;
  const r1 = store.transfer({
    fromAccountId: brisko.id,
    toType: 'external',
    channel: 'BIFAST',
    targetBank: 'BCA',
    targetAccountNumber: '123456',
    targetName: 'Andi',
    amount: 1_000_000
  });
  assert.equal(r1.receipt.adminFee, 2500);
  assert.equal(balBeforeBifast - r1.accounts.find((a) => a.id === brisko.id).balance, 1_002_500);

  // 2. SKN enforces 100jt - 500jt and charges 20.000
  assert.throws(() => store.transfer({
    fromAccountId: brisko.id,
    toType: 'external',
    channel: 'SKN',
    targetBank: 'BNI',
    targetAccountNumber: '555666',
    targetName: 'Budi',
    amount: 90_000_000
  }), /Minimal transfer layanan SKN/i);

  assert.throws(() => store.transfer({
    fromAccountId: brisko.id,
    toType: 'external',
    channel: 'SKN',
    targetBank: 'BNI',
    targetAccountNumber: '555666',
    targetName: 'Budi',
    amount: 550_000_000
  }), /Maksimal transfer layanan SKN/i);

  const balBeforeSkn = store.getState().accounts.find((a) => a.id === brisko.id).balance;
  const r2 = store.transfer({
    fromAccountId: brisko.id,
    toType: 'external',
    channel: 'SKN',
    targetBank: 'BNI',
    targetAccountNumber: '555666',
    targetName: 'Budi',
    amount: 150_000_000
  });
  assert.equal(r2.receipt.adminFee, 20_000);
  assert.equal(balBeforeSkn - r2.accounts.find((a) => a.id === brisko.id).balance, 150_020_000);

  // 3. RTGS enforces 500jt - 1M and charges 30.000
  assert.throws(() => store.transfer({
    fromAccountId: brisko.id,
    toType: 'external',
    channel: 'RTGS',
    targetBank: 'BRI',
    targetAccountNumber: '777888',
    targetName: 'Citra',
    amount: 400_000_000
  }), /Minimal transfer layanan RTGS/i);

  const balBeforeRtgs = store.getState().accounts.find((a) => a.id === brisko.id).balance;
  const r3 = store.transfer({
    fromAccountId: brisko.id,
    toType: 'external',
    channel: 'RTGS',
    targetBank: 'BRI',
    targetAccountNumber: '777888',
    targetName: 'Citra',
    amount: 600_000_000
  });
  assert.equal(r3.receipt.adminFee, 30_000);
  assert.equal(balBeforeRtgs - r3.accounts.find((a) => a.id === brisko.id).balance, 600_030_000);

  // 4. Sesama BRISMA (other account) is free
  const balBeforeBrisma = store.getState().accounts.find((a) => a.id === brisko.id).balance;
  const r4 = store.transfer({
    fromAccountId: brisko.id,
    toType: 'internal',
    internalMode: 'other',
    targetAccountNumber: '110-999000-11',
    targetName: 'Dewi Lestari',
    amount: 250_000
  });
  assert.equal(r4.receipt.adminFee, 0);
  assert.equal(balBeforeBrisma - r4.accounts.find((a) => a.id === brisko.id).balance, 250_000);
});

test('transfer UI renders Cara Transfer guide, SKN/RTGS channels, and centered Transfer Online Berhasil popup', () => {
  const appSrc = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const rootEl = { innerHTML: '' };
  const dummyEl = {
    innerHTML: '',
    textContent: '',
    value: '',
    hidden: false,
    classList: { add() {}, remove() {} },
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => dummyEl,
    querySelectorAll: () => [],
    setAttribute() {},
    removeAttribute() {},
    hasAttribute: () => false,
    focus() {}
  };
  const handlers = {};
  const tfForm = {
    ...dummyEl,
    id: 'transfer-form',
    querySelector: (sel) => (sel.includes('channel') ? { value: 'SKN' } : dummyEl),
    addEventListener: (ev, fn) => { if (ev === 'submit') handlers.tfSubmit = fn; }
  };
  const closeModalBtn = {
    ...dummyEl,
    addEventListener: (ev, fn) => { if (ev === 'click') handlers.closeModal = fn; }
  };
  const fakeDoc = {
    getElementById: (id) => (
      id === 'app-root' ? rootEl
        : id === 'transfer-form' ? tfForm
          : id === 'btn-close-tx-modal' ? closeModalBtn
            : dummyEl
    ),
    querySelectorAll: () => [],
    querySelector: () => dummyEl
  };
  const mem = createMemoryStorage();
  const storeForSeed = createStore(mem);
  storeForSeed.loginDemo();

  const ctx = vm.createContext({
    BrismaIcons: require('../js/icons.js'),
    BrismaMoney: require('../js/money.js'),
    BrismaStore: require('../js/store.js'),
    BrismaCharts: require('../js/charts.js'),
    window: { localStorage: mem },
    location: { search: '?view=transfer', href: 'file:///C:/WEBSITE/brisma-bank/app.html?view=transfer' },
    history: { replaceState() {} },
    document: fakeDoc,
    URL,
    URLSearchParams,
    FormData: class {
      constructor() {
        const srcAcc = rootEl.innerHTML.match(/<select id="tf-from"[\s\S]*?<option value="([^"]+)"/);
        this.map = {
          fromAccountId: srcAcc ? srcAcc[1] : 'acc-brisko-1',
          toType: 'external',
          channel: 'SKN',
          targetBank: 'Bank Mandiri',
          targetAccountNumber: '133009812345',
          targetName: 'CV Mitra Sejahtera',
          amount: '120000000',
          note: 'Pembayaran proyek'
        };
      }
      get(k) { return this.map[k] ?? null; }
    },
    setTimeout: () => 0,
    structuredClone
  });
  ctx.globalThis = ctx;
  // Seed memory storage inside a store matching ctx
  const storeInCtx = vm.runInContext(readFileSync(new URL('../js/store.js', import.meta.url), 'utf8') + '; BrismaStore.createStore(window.localStorage).loginDemo();', ctx);
  assert.ok(storeInCtx);
  vm.runInContext(appSrc, ctx);

  assert.match(rootEl.innerHTML, /Cara Transfer &amp; Ketentuan/);
  assert.match(rootEl.innerHTML, /100 jt – 500 jt/);
  assert.match(rootEl.innerHTML, /Admin Rp 20 rb/);
  assert.match(rootEl.innerHTML, /500 jt – 1 M/);
  assert.match(rootEl.innerHTML, /Admin Rp 30 rb/);
  assert.doesNotMatch(rootEl.innerHTML, /Cabang Teller/i);
  assert.doesNotMatch(rootEl.innerHTML, /id="tf-limit-help"/);
  assert.doesNotMatch(rootEl.innerHTML, /Berita acara/);

  assert.ok(handlers.tfSubmit, 'transfer submit handler attached');
  handlers.tfSubmit({ preventDefault() {} });

  assert.match(rootEl.innerHTML, /id="transfer-popup"/);
  assert.match(rootEl.innerHTML, /Transfer Online Berhasil/);
  assert.match(rootEl.innerHTML, /SKN Online/);
  assert.match(rootEl.innerHTML, /Rp 20\.000/);
  assert.match(rootEl.innerHTML, /Rp 120\.020\.000/);

  assert.ok(handlers.closeModal, 'close modal button handler attached');
  handlers.closeModal();
  assert.doesNotMatch(rootEl.innerHTML, /id="transfer-popup"/);
});

test('payBill supports Pendidikan and topUp supports ShopeePay/DANA, Pulsa, and Netflix/Disney+ streaming', () => {
  const store = createStore(createMemoryStorage());
  store.loginDemo();
  const brisko = store.getState().accounts.find((a) => a.product === 'BRISKO');

  // Pendidikan requires eduInstitution
  assert.throws(() => store.payBill({
    fromAccountId: brisko.id,
    category: 'Pendidikan',
    customerRef: '09021182429001',
    eduInstitution: '',
    amount: 2_500_000
  }), /sekolah \/ kampus/i);

  const balBeforeEdu = store.getState().accounts.find((a) => a.id === brisko.id).balance;
  store.payBill({
    fromAccountId: brisko.id,
    category: 'Pendidikan',
    customerRef: '09021182429001',
    eduInstitution: 'Universitas Sriwijaya',
    amount: 2_500_000
  });
  const afterEduState = store.getState();
  assert.equal(balBeforeEdu - afterEduState.accounts.find((a) => a.id === brisko.id).balance, 2_500_000);
  assert.match(afterEduState.transactions[0].title, /Tagihan Pendidikan - Universitas Sriwijaya/);

  // E-Wallet ShopeePay & DANA (+ Rp 1.000 admin)
  const balBeforeEw = afterEduState.accounts.find((a) => a.id === brisko.id).balance;
  const ewRes = store.topUp({
    fromAccountId: brisko.id,
    category: 'ewallet',
    provider: 'DANA',
    targetNumber: '081234567890',
    amount: 100_000
  });
  assert.equal(ewRes.receipt.adminFee, 1000);
  assert.equal(balBeforeEw - ewRes.accounts.find((a) => a.id === brisko.id).balance, 101_000);

  // Pulsa (+ Rp 1.500 admin)
  const balBeforePulsa = ewRes.accounts.find((a) => a.id === brisko.id).balance;
  const pulsaRes = store.topUp({
    fromAccountId: brisko.id,
    category: 'pulsa',
    provider: 'Telkomsel',
    targetNumber: '081234567890',
    packageId: 'pulsa-50'
  });
  assert.equal(pulsaRes.receipt.amount, 50_000);
  assert.equal(pulsaRes.receipt.adminFee, 1500);
  assert.equal(balBeforePulsa - pulsaRes.accounts.find((a) => a.id === brisko.id).balance, 51_500);

  // Streaming Netflix & Disney+ (Gratis admin + Voucher code)
  const balBeforeStr = pulsaRes.accounts.find((a) => a.id === brisko.id).balance;
  const strRes = store.topUp({
    fromAccountId: brisko.id,
    category: 'streaming',
    provider: 'Disney+',
    targetNumber: 'rina@example.com',
    packageId: 'dp-prem-m'
  });
  assert.equal(strRes.receipt.amount, 119_000);
  assert.equal(strRes.receipt.adminFee, 0);
  assert.match(strRes.receipt.voucherCode, /^VCH-/);
  assert.equal(balBeforeStr - strRes.accounts.find((a) => a.id === brisko.id).balance, 119_000);
});

test('Top Up sidebar view & Tagihan Pendidikan render and process via UI', () => {
  const appSrc = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const rootEl = { innerHTML: '' };
  const dummyEl = {
    innerHTML: '',
    textContent: '',
    value: '',
    hidden: false,
    classList: { add() {}, remove() {} },
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => dummyEl,
    querySelectorAll: () => [],
    setAttribute() {},
    removeAttribute() {},
    hasAttribute: () => false,
    focus() {}
  };
  const handlers = {};
  const topForm = {
    ...dummyEl,
    id: 'topup-form',
    querySelector: (sel) => (sel.includes('category') ? { value: 'streaming' } : dummyEl),
    addEventListener: (ev, fn) => { if (ev === 'submit') handlers.topSubmit = fn; }
  };
  const btnNavBill = { ...dummyEl, dataset: { nav: 'tagihan' }, addEventListener: (ev, fn) => { handlers.navBill = fn; } };
  const fakeDoc = {
    getElementById: (id) => (id === 'app-root' ? rootEl : id === 'topup-form' ? topForm : dummyEl),
    querySelectorAll: (sel) => (sel === '[data-nav]' ? [btnNavBill] : []),
    querySelector: () => dummyEl
  };
  const mem = createMemoryStorage();
  const ctx = vm.createContext({
    BrismaIcons: require('../js/icons.js'),
    BrismaMoney: require('../js/money.js'),
    BrismaStore: require('../js/store.js'),
    BrismaCharts: require('../js/charts.js'),
    window: { localStorage: mem },
    location: { search: '?view=topup', href: 'file:///C:/WEBSITE/brisma-bank/app.html?view=topup' },
    history: { replaceState() {} },
    document: fakeDoc,
    URL,
    URLSearchParams,
    FormData: class {
      constructor() {
        const srcAcc = rootEl.innerHTML.match(/<select id="top-from"[\s\S]*?<option value="([^"]+)"/);
        this.map = {
          fromAccountId: srcAcc ? srcAcc[1] : 'acc-brisko-1',
          category: 'streaming',
          provider: 'Netflix',
          targetNumber: 'rina@example.com',
          packageId: 'nf-std'
        };
      }
      get(k) { return this.map[k] ?? null; }
    },
    setTimeout: () => 0,
    structuredClone
  });
  ctx.globalThis = ctx;
  vm.runInContext(readFileSync(new URL('../js/store.js', import.meta.url), 'utf8') + '; BrismaStore.createStore(window.localStorage).loginDemo();', ctx);
  vm.runInContext(appSrc, ctx);

  assert.match(rootEl.innerHTML, /<span>Top Up<\/span>/);
  assert.match(rootEl.innerHTML, /Top Up &amp; Pembelian Digital/);
  assert.doesNotMatch(rootEl.innerHTML, /Telkomsel, Indosat, XL, Tri/);
  assert.doesNotMatch(rootEl.innerHTML, /<span class="method-sub">ShopeePay, DANA<\/span>/);
  assert.doesNotMatch(rootEl.innerHTML, /<span class="method-sub">Netflix, Disney\+ Hotstar<\/span>/);
  assert.match(rootEl.innerHTML, /id="top-cat-ewallet"/);
  assert.match(rootEl.innerHTML, /id="top-cat-pulsa"/);
  assert.match(rootEl.innerHTML, /id="top-cat-streaming"/);

  assert.ok(handlers.topSubmit, 'topup submit handler attached');
  handlers.topSubmit({ preventDefault() {} });
  assert.match(rootEl.innerHTML, /Pembelian Streaming Berhasil/);
  assert.match(rootEl.innerHTML, /VCH-/);

  assert.ok(handlers.navBill, 'tagihan nav attached');
  handlers.navBill();
  assert.match(rootEl.innerHTML, /value="Pendidikan"/);
  assert.match(rootEl.innerHTML, /bill-edu-inst/);
});

test('simulateDays applies 30-day Giro BRISGO cycle (jasa giro w/ PPh, Rp 25.000/35.000 admin, min-balance penalty)', () => {
  assert.equal(BRISGO_CONFIG.perorangan.adminFee, 25_000);
  assert.equal(BRISGO_CONFIG.perorangan.minBalance, 500_000);
  assert.equal(BRISGO_CONFIG.perorangan.penaltyFee, 25_000);
  assert.equal(BRISGO_CONFIG.usaha.adminFee, 35_000);
  assert.equal(BRISGO_CONFIG.usaha.minBalance, 1_500_000);
  assert.equal(BRISGO_CONFIG.usaha.penaltyFee, 25_000);

  // 1. Seed Giro Perorangan Rp 18.400.000 (> 7.5M => gets 0.75% p.a net 20% PPh, minus 25.000 admin, 0 penalty)
  const store = createStore(createMemoryStorage());
  store.loginDemo();

  const mid = store.simulateDays(15);
  const giroMid = mid.accounts.find((a) => a.product === 'BRISGO');
  assert.equal(giroMid.balance, 18_400_000);
  assert.equal(giroMid.cycleDays, 15);

  const after30 = store.simulateDays(15);
  const giroEnd = after30.accounts.find((a) => a.product === 'BRISGO');
  const expectedNetJasa = 18_400_000 * (0.0075 / 12) * 0.8;
  assert.ok(Math.abs(giroEnd.balance - (18_400_000 + expectedNetJasa - 25_000)) < 0.01);
  assert.equal(giroEnd.cycleDays, 0);
  assert.equal(giroEnd.cycleBalanceSum, 0);

  const giroTx = after30.transactions.filter((t) => t.accountId === giroEnd.id);
  assert.ok(giroTx.some((t) => t.title === 'Jasa Giro Bulanan BRISGO'));
  assert.ok(giroTx.some((t) => t.title === 'Biaya Administrasi Bulanan BRISGO' && t.amount === 25_000));
  assert.ok(!giroTx.some((t) => t.title === 'Penalti Saldo Di Bawah Minimum BRISGO'));

  // 2. Giro Usaha with 6.000.000 (>= 5M and <= 7.5M => jasa giro WITHOUT PPh tax, minus 35.000 admin)
  const usahaAcc = store.openAccount({
    product: 'BRISGO',
    giroType: 'usaha',
    initialAmount: 6_000_000,
    sourceAccountId: 'acc-brisko-1'
  });
  const endUsahaState = store.simulateDays(30);
  const endUsahaAcc = endUsahaState.accounts.find((a) => a.id === usahaAcc.id);
  const expectedUsahaJasa = 6_000_000 * (0.0125 / 12);
  assert.ok(Math.abs(endUsahaAcc.balance - (6_000_000 + expectedUsahaJasa - 35_000)) < 0.01);

  // 3. Giro Perorangan below Rp 500.000 minimum balance => admin 25.000 + penalty 25.000, no jasa giro
  const storeLow = createStore(createMemoryStorage());
  storeLow.loginDemo();
  const giroLow = storeLow.getState().accounts.find((a) => a.product === 'BRISGO');
  storeLow.transfer({
    fromAccountId: giroLow.id,
    toType: 'internal',
    toAccountId: 'acc-brisko-1',
    amount: 18_100_000 // leaves Rp 300.000 (< Rp 500.000 minBalance)
  });
  const afterLow = storeLow.simulateDays(30);
  const lowEnd = afterLow.accounts.find((a) => a.id === giroLow.id);
  assert.equal(lowEnd.balance, 250_000);
  const lowTx = afterLow.transactions.filter((t) => t.accountId === giroLow.id);
  assert.ok(!lowTx.some((t) => t.title === 'Jasa Giro Bulanan BRISGO'));
  assert.ok(lowTx.some((t) => t.title === 'Biaya Administrasi Bulanan BRISGO' && t.amount === 25_000));
  assert.ok(lowTx.some((t) => t.title === 'Penalti Saldo Di Bawah Minimum BRISGO' && t.amount === 25_000));
});

test('Topbar +30 Hari button and Rekening view render Giro BRISGO simulation controls', () => {
  const appSrc = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const rootEl = { innerHTML: '' };
  const dummyEl = {
    innerHTML: '',
    textContent: '',
    value: '',
    hidden: false,
    classList: { add() {}, remove() {} },
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => dummyEl,
    querySelectorAll: () => [],
    setAttribute() {},
    removeAttribute() {},
    hasAttribute: () => false,
    focus() {}
  };
  const handlers = {};
  const sim30Btn = {
    ...dummyEl,
    id: 'btn-sim-30',
    addEventListener: (ev, fn) => { if (ev === 'click') handlers.sim30 = fn; }
  };
  const fakeDoc = {
    getElementById: (id) => (id === 'app-root' ? rootEl : id === 'btn-sim-30' ? sim30Btn : dummyEl),
    querySelectorAll: () => [],
    querySelector: () => dummyEl
  };
  const mem = createMemoryStorage();
  const ctx = vm.createContext({
    BrismaIcons: require('../js/icons.js'),
    BrismaMoney: require('../js/money.js'),
    BrismaStore: require('../js/store.js'),
    BrismaCharts: require('../js/charts.js'),
    window: { localStorage: mem },
    location: { search: '?view=rekening', href: 'file:///C:/WEBSITE/brisma-bank/app.html?view=rekening' },
    history: { replaceState() {} },
    document: fakeDoc,
    URL,
    URLSearchParams,
    setTimeout: (fn) => { fn(); return 0; },
    structuredClone
  });
  ctx.globalThis = ctx;
  vm.runInContext(readFileSync(new URL('../js/store.js', import.meta.url), 'utf8') + '; BrismaStore.createStore(window.localStorage).loginDemo();', ctx);
  vm.runInContext(appSrc, ctx);

  assert.match(rootEl.innerHTML, /id="btn-sim-30"/);
  assert.match(rootEl.innerHTML, /Jasa giro 0\.75% p\.a/);
  assert.match(rootEl.innerHTML, /Admin Rp 25\.000\/bln/);
  assert.match(rootEl.innerHTML, /Siklus 0\/30 hari/);

  assert.ok(handlers.sim30, '+30 Hari click handler attached');
  handlers.sim30();
  assert.match(rootEl.innerHTML, /Simulasi maju 30 hari selesai/);
});

test('BRISKO enforces PPh 20%, 30-day admin (Rp 10.000 if avg < 5jt), Rp 50.000 min hold, and closeAccount (Rp 25.000 / Rp 50.000)', () => {
  const store = createStore(createMemoryStorage());
  store.registerCustomer({
    fullName: 'Rina Kusuma',
    aliasName: 'Rina',
    nik: '3174095208950004',
    gender: 'Perempuan',
    birthPlace: 'Palembang',
    birthDate: '1995-08-12',
    maritalStatus: 'Belum Kawin',
    religion: 'Islam',
    citizenship: 'WNI',
    education: 'S1',
    motherName: 'Siti Hartati',
    address: 'Jl. Jenderal Sudirman No. 45, Palembang',
    phone: '081234567890',
    email: 'rina@example.com',
    occupation: 'Karyawan Swasta',
    npwp: '',
    initialProduct: 'BRISKO',
    initialDeposit: 2_000_000
  });
  const brisko = store.getState().accounts[0];

  // Saldo mengendap minimal Rp 50.000 blocks leaving < 50.000
  assert.throws(() => store.transfer({
    fromAccountId: brisko.id,
    toType: 'external',
    channel: 'BIFAST',
    targetBank: 'BCA',
    targetAccountNumber: '123456',
    targetName: 'Andi',
    amount: 1_960_000
  }), /saldo mengendap minimal Rp 50\.000/i);

  // <= 7.5jt gets gross daily interest (no PPh) and after 30 days (< 5jt avg) gets Rp 10.000 admin
  let expectedBal = 2_000_000;
  for (let i = 0; i < 30; i++) {
    expectedBal += expectedBal * (0.025 / 365);
  }
  expectedBal -= BRISKO_ADMIN_FEE;
  const after30 = store.simulateDays(30);
  const briskoAfter = after30.accounts.find((a) => a.id === brisko.id);
  assert.ok(Math.abs(briskoAfter.balance - expectedBal) < 0.01);
  assert.ok(after30.transactions.some((t) => t.category === 'biaya' && t.title === 'Biaya Administrasi Bulanan BRISKO' && t.amount === BRISKO_ADMIN_FEE));

  // >= 5jt avg waives Rp 10.000 monthly admin
  store.deposit({ accountId: brisko.id, amount: 4_000_000, method: 'QRIS' });
  const after60 = store.simulateDays(30);
  const adminTxCount = after60.transactions.filter((t) => t.title === 'Biaya Administrasi Bulanan BRISKO').length;
  assert.equal(adminTxCount, 1);

  // Open BRISGO and close BRISKO (transfers remainder minus Rp 25.000 to BRISGO), then close last liquid BRISGO (cash payout minus Rp 50.000)
  const giro = store.openAccount({ product: 'BRISGO', giroType: 'perorangan', initialAmount: 1_000_000, sourceAccountId: brisko.id });
  const closeBriskoRes = store.closeAccount({ accountId: brisko.id, targetAccountId: giro.id });
  assert.equal(closeBriskoRes.closeFee, BRISKO_CLOSE_FEE);
  assert.equal(closeBriskoRes.payoutMode, 'transfer');
  assert.equal(closeBriskoRes.accounts.find((a) => a.id === brisko.id).status, 'Ditutup');

  const closeGiroRes = store.closeAccount({ accountId: giro.id });
  assert.equal(closeGiroRes.closeFee, BRISGO_CLOSE_FEE);
  assert.equal(closeGiroRes.payoutMode, 'cash');
  assert.equal(closeGiroRes.accounts.find((a) => a.id === giro.id).status, 'Ditutup');
});

test('BRISTO ARO modes (non-aro, aro-pokok, aro-pokok-bunga) settle automatically on maturity date', () => {
  const store = createStore(createMemoryStorage());
  store.loginDemo();
  const brisko = store.getState().accounts.find((a) => a.product === 'BRISKO');

  const depNonAro = store.openAccount({
    product: 'BRISTO',
    initialAmount: 10_000_000,
    tenorMonths: 3,
    aroMode: 'non-aro',
    sourceAccountId: brisko.id
  });
  const depAroPokok = store.openAccount({
    product: 'BRISTO',
    initialAmount: 10_000_000,
    tenorMonths: 3,
    aroMode: 'aro-pokok',
    sourceAccountId: brisko.id
  });
  const depAroFull = store.openAccount({
    product: 'BRISTO',
    initialAmount: 10_000_000,
    tenorMonths: 3,
    aroMode: 'aro-pokok-bunga',
    sourceAccountId: brisko.id
  });

  const after90 = store.simulateDays(90);
  const net3M = Math.round(10_000_000 * 0.055 * (3 / 12) * 0.8);

  const nonAroEnd = after90.accounts.find((a) => a.id === depNonAro.id);
  assert.equal(nonAroEnd.status, 'Jatuh Tempo');
  assert.equal(nonAroEnd.balance, 0);

  const aroPokokEnd = after90.accounts.find((a) => a.id === depAroPokok.id);
  assert.equal(aroPokokEnd.status, 'Aktif');
  assert.equal(aroPokokEnd.balance, 10_000_000);
  assert.ok(after90.transactions.some((t) => t.title.includes('Bunga ARO Pokok Deposito BRISTO')));

  const aroFullEnd = after90.accounts.find((a) => a.id === depAroFull.id);
  assert.equal(aroFullEnd.status, 'Aktif');
  assert.equal(aroFullEnd.balance, 10_000_000 + net3M);
});

test('BRISKET enforces > 50jt NPWP, > 100jt collateral + Rp 500rb appraisal, 0.1%/day late fee, and earlySettleLoan', () => {
  const store = createStore(createMemoryStorage());
  store.registerCustomer({
    fullName: 'Rina Kusuma',
    aliasName: 'Rina',
    nik: '3174095208950004',
    gender: 'Perempuan',
    birthPlace: 'Palembang',
    birthDate: '1995-08-12',
    maritalStatus: 'Belum Kawin',
    religion: 'Islam',
    citizenship: 'WNI',
    education: 'S1',
    motherName: 'Siti Hartati',
    address: 'Jl. Jenderal Sudirman No. 45, Palembang',
    phone: '081234567890',
    email: 'rina@example.com',
    occupation: 'Karyawan Swasta',
    npwp: '',
    initialProduct: 'BRISKO',
    initialDeposit: 5_000_000
  });
  const brisko = store.getState().accounts[0];

  // Konsumtif > 50jt requires NPWP
  assert.throws(() => store.openAccount({
    product: 'BRISKET',
    creditType: 'konsumtif',
    initialAmount: 60_000_000,
    tenorMonths: 12,
    sourceAccountId: brisko.id
  }), /NPWP/i);

  // Produktif > 100jt requires collateral and deducts Rp 500.000 appraisal fee
  assert.throws(() => store.openAccount({
    product: 'BRISKET',
    creditType: 'produktif',
    initialAmount: 150_000_000,
    tenorMonths: 24,
    sourceAccountId: brisko.id
  }), /agunan/i);

  const loanProd = store.openAccount({
    product: 'BRISKET',
    creditType: 'produktif',
    initialAmount: 150_000_000,
    tenorMonths: 24,
    collateralType: 'SHM / SHGB',
    collateralRef: 'SHM No. 04512',
    sourceAccountId: brisko.id
  });
  assert.equal(loanProd.appraisalFee, BRISKET_APPRAISAL_FEE);
  assert.equal(
    loanProd.netDisbursement,
    150_000_000 - Math.round(150_000_000 * 0.0075) - BRISKET_CONFIG.produktif.adminFee - BRISKET_APPRAISAL_FEE
  );

  // Simulate 35 days (5 days late past 30) => 0.1%/day late fee
  const lateState = store.simulateDays(35);
  const lateLoan = lateState.accounts.find((a) => a.id === loanProd.id);
  const expectedLateFee = 5 * Math.round(loanProd.monthlyInstallment * 0.001);
  assert.equal(lateLoan.lateDays, 5);
  assert.equal(lateLoan.lateFeeAccrued, expectedLateFee);

  // payBill rejects installment without late fee, succeeds with monthlyInstallment + lateFee
  assert.throws(() => store.payBill({
    fromAccountId: brisko.id,
    category: 'BRISKET',
    customerRef: loanProd.accountNumber,
    amount: loanProd.monthlyInstallment,
    brisketAccountId: loanProd.id
  }), /denda telat/i);

  store.payBill({
    fromAccountId: brisko.id,
    category: 'BRISKET',
    customerRef: loanProd.accountNumber,
    amount: loanProd.monthlyInstallment + expectedLateFee,
    brisketAccountId: loanProd.id
  });
  const afterPayLoan = store.getState().accounts.find((a) => a.id === loanProd.id);
  assert.equal(afterPayLoan.lateFeeAccrued, 0);
  assert.equal(afterPayLoan.remainingInstallments, 23);

  // Early settlement (1.5% penalty for Produktif)
  const settleRes = store.earlySettleLoan({ loanAccountId: loanProd.id, fromAccountId: brisko.id });
  assert.equal(settleRes.settlement.penaltyRate, 0.015);
  assert.equal(settleRes.accounts.find((a) => a.id === loanProd.id).status, 'Lunas');
});

test('UI renders Riwayat Transaksi, Biaya filter, Tutup Rekening, ARO, and BRISKET early settle', () => {
  const appSrc = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const rootEl = { innerHTML: '' };
  const dummyEl = {
    innerHTML: '',
    textContent: '',
    value: '',
    hidden: false,
    disabled: false,
    classList: { add() {}, remove() {} },
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => dummyEl,
    querySelectorAll: () => [],
    setAttribute() {},
    removeAttribute() {},
    hasAttribute: () => false,
    focus() {}
  };
  const handlers = {};
  const fakeDoc = {
    getElementById: (id) => (id === 'app-root' ? rootEl : dummyEl),
    querySelectorAll: (sel) => (sel === '[data-nav]' ? [{ ...dummyEl, dataset: { nav: 'mutasi' }, addEventListener: (ev, fn) => { handlers.navMutasi = fn; } }] : []),
    querySelector: () => dummyEl
  };
  const mem = createMemoryStorage();
  const ctx = vm.createContext({
    BrismaIcons: require('../js/icons.js'),
    BrismaMoney: require('../js/money.js'),
    BrismaStore: require('../js/store.js'),
    BrismaCharts: require('../js/charts.js'),
    window: { localStorage: mem },
    location: { search: '?view=rekening', href: 'file:///C:/WEBSITE/brisma-bank/app.html?view=rekening' },
    history: { replaceState() {} },
    document: fakeDoc,
    URL,
    URLSearchParams,
    setTimeout: () => 0,
    structuredClone
  });
  ctx.globalThis = ctx;
  const seeded = vm.runInContext(readFileSync(new URL('../js/store.js', import.meta.url), 'utf8') + '; BrismaStore.createStore(window.localStorage);', ctx);
  seeded.loginDemo();
  seeded.openAccount({ product: 'BRISKET', creditType: 'konsumtif', initialAmount: 10_000_000, tenorMonths: 12, sourceAccountId: 'acc-brisko-1' });
  vm.runInContext(appSrc, ctx);

  assert.match(rootEl.innerHTML, /<span>Riwayat Transaksi<\/span>/);
  assert.doesNotMatch(rootEl.innerHTML, /Riwayat Mutasi/);
  assert.doesNotMatch(rootEl.innerHTML, />Aktif<\/span>/);
  assert.match(rootEl.innerHTML, /Tutup Rekening \(Biaya Rp 25 rb\)/);
  assert.match(rootEl.innerHTML, /Tutup Rekening \(Biaya Rp 50 rb\)/);
  assert.match(rootEl.innerHTML, /Lunasi Dipercepat \(Penalti 2,0%\)/);
  assert.match(rootEl.innerHTML, /id="open-aro"/);
  assert.match(rootEl.innerHTML, /id="open-npwp"/);
  assert.match(rootEl.innerHTML, /id="open-col-ref"/);

  handlers.navMutasi();
  assert.match(rootEl.innerHTML, /Riwayat Transaksi Lengkap/);
  assert.match(rootEl.innerHTML, /<option value="biaya"/);
});

test('BrismaMoney formats Indonesian thousand separators, parses values, and renders terbilang across Portal & Produk', () => {
  assert.equal(formatDigitsID('35000'), '35.000');
  assert.equal(formatDigitsID(5_000_000), '5.000.000');
  assert.equal(formatDigitsID('005000000'), '5.000.000');
  assert.equal(formatDigitsID(''), '');

  assert.equal(parseMoney('5.000.000'), 5_000_000);
  assert.equal(parseMoney('35.000'), 35_000);
  assert.equal(parseMoney(''), 0);

  assert.equal(toTerbilangIDR(0), 'Nol rupiah');
  assert.equal(toTerbilangIDR(''), 'Masukkan nominal dalam rupiah');
  assert.equal(toTerbilangIDR(1_000), 'Seribu rupiah');
  assert.equal(toTerbilangIDR('35.000'), 'Tiga puluh lima ribu rupiah');
  assert.equal(toTerbilangIDR('5.000.000'), 'Lima juta rupiah');
  assert.equal(toTerbilangIDR('12.500.000'), 'Dua belas juta lima ratus ribu rupiah');
  assert.equal(toTerbilangIDR('1.000.000.000'), 'Satu miliar rupiah');

  // bindMoneyInput formats on input event and updates helper text live
  let onInput;
  const inputEl = {
    value: '1000000',
    selectionStart: 7,
    addEventListener: (ev, fn) => { if (ev === 'input') onInput = fn; }
  };
  const helpEl = { textContent: '' };
  let lastParsed = null;
  bindMoneyInput(inputEl, helpEl, (v) => { lastParsed = v; });
  assert.equal(inputEl.value, '1.000.000');
  assert.equal(helpEl.textContent, 'Satu juta rupiah');

  inputEl.value = '5000000';
  inputEl.selectionStart = 7;
  onInput();
  assert.equal(inputEl.value, '5.000.000');
  assert.equal(helpEl.textContent, 'Lima juta rupiah');
  assert.equal(lastParsed, 5_000_000);

  setMoneyInputValue(inputEl, helpEl, 35_000);
  assert.equal(inputEl.value, '35.000');
  assert.equal(helpEl.textContent, 'Tiga puluh lima ribu rupiah');

  // Store accepts formatted thousand-separated string too and rejects negatives
  const store = createStore(createMemoryStorage());
  store.loginDemo();
  const brisko = store.getState().accounts.find((a) => a.product === 'BRISKO');
  const before = brisko.balance;
  store.deposit({ accountId: brisko.id, amount: '5.000.000', method: 'Setoran Tunai Cabang' });
  assert.equal(store.getState().accounts.find((a) => a.id === brisko.id).balance, before + 5_000_000);
  assert.throws(() => store.deposit({ accountId: brisko.id, amount: '-5000', method: 'Setoran Tunai Cabang' }), /lebih dari Rp 0/i);

  // Check Portal & Produk HTML/JS wire money inputs without type="number" on nominal fields
  const appHtml = readFileSync(new URL('../app.html', import.meta.url), 'utf8');
  const appJs = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const produkHtml = readFileSync(new URL('../produk.html', import.meta.url), 'utf8');
  assert.match(appHtml, /\.\/js\/money\.js/);
  assert.match(produkHtml, /\.\/js\/money\.js/);
  assert.doesNotMatch(appJs, /id="(?:reg|open|dep|tf|top|bill)-amt"[^>]*type="number"/);
  assert.doesNotMatch(produkHtml, /id="in-(?:bal|dep|giro|loan)"[^>]*type="number"/);
  for (const id of ['reg-amt-help', 'open-amt-help', 'dep-amt-help', 'tf-amt-help', 'top-amt-help', 'bill-amt-help']) {
    assert.ok(appJs.includes(id), `Missing terbilang helper ${id} in app.js`);
  }
  for (const id of ['in-bal-help', 'in-dep-help', 'in-giro-help', 'in-loan-help']) {
    assert.ok(produkHtml.includes(id), `Missing terbilang helper ${id} in produk.html`);
  }
  for (const id of ['in-bal', 'in-days', 'in-dep', 'in-giro', 'in-loan']) {
    assert.match(produkHtml, new RegExp(`id="${id}"[^>]*value=""`), `Calculator input ${id} should start empty`);
  }
});

test('mobile responsiveness hides gate marketing panel below 48rem and wires slide-over drawer navigation', () => {
  const appCss = readFileSync(new URL('../app.css', import.meta.url), 'utf8');
  const stylesCss = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const appSrc = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

  assert.match(appCss, /@media \(max-width: 56rem\)/);
  assert.match(appCss, /\.gate-brand h1,\s*\.gate-brand p,\s*\.gate-points\s*\{\s*display: none;/);
  assert.match(stylesCss, /@media \(max-width: 44rem\)/);
  assert.match(stylesCss, /\.nav-bar nav\s*\{[\s\S]*order: 3;[\s\S]*width: 100%;/);
  assert.match(stylesCss, /@media \(max-width: 40rem\)[\s\S]*\.rate-strip\s*\{[\s\S]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[\s\S]*gap: var\(--space-sm\);/);

  const rootEl = { innerHTML: '' };
  const makeCls = () => {
    const set = new Set();
    return {
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      has: (c) => set.has(c)
    };
  };
  const baseEl = () => ({
    innerHTML: '',
    textContent: '',
    value: '',
    hidden: false,
    disabled: false,
    classList: makeCls(),
    attrs: {},
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => baseEl(),
    querySelectorAll: () => [],
    setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; },
    hasAttribute(k) { return k in this.attrs; },
    focus() {}
  });
  const handlers = {};
  const toggleBtn = { ...baseEl(), id: 'btn-nav-toggle', addEventListener: (ev, fn) => { if (ev === 'click') handlers.toggle = fn; } };
  const closeBtn = { ...baseEl(), id: 'btn-nav-close', addEventListener: (ev, fn) => { if (ev === 'click') handlers.close = fn; } };
  const sidebarEl = { ...baseEl(), id: 'app-sidebar' };
  const backdropEl = { ...baseEl(), id: 'mobile-nav-backdrop', addEventListener: (ev, fn) => { if (ev === 'click') handlers.backdrop = fn; } };
  const navSetorBtn = { ...baseEl(), dataset: { nav: 'setor' }, addEventListener: (ev, fn) => { if (ev === 'click') handlers.navSetor = fn; } };
  const dummyEl = baseEl();

  const fakeDoc = {
    getElementById: (id) => (
      id === 'app-root' ? rootEl
        : id === 'btn-nav-toggle' ? toggleBtn
          : id === 'btn-nav-close' ? closeBtn
            : id === 'app-sidebar' ? sidebarEl
              : id === 'mobile-nav-backdrop' ? backdropEl
                : dummyEl
    ),
    querySelectorAll: (sel) => (sel === '[data-nav]' ? [navSetorBtn] : []),
    querySelector: () => dummyEl
  };

  const mem = createMemoryStorage();
  const ctx = vm.createContext({
    BrismaIcons: require('../js/icons.js'),
    BrismaMoney: require('../js/money.js'),
    BrismaStore: require('../js/store.js'),
    BrismaCharts: require('../js/charts.js'),
    window: { localStorage: mem },
    location: { search: '?view=ringkasan', href: 'file:///C:/WEBSITE/brisma-bank/app.html?view=ringkasan' },
    history: { replaceState() {} },
    document: fakeDoc,
    URL,
    URLSearchParams,
    setTimeout: () => 0,
    structuredClone
  });
  ctx.globalThis = ctx;
  vm.runInContext(readFileSync(new URL('../js/store.js', import.meta.url), 'utf8') + '; BrismaStore.createStore(window.localStorage).loginDemo();', ctx);
  vm.runInContext(appSrc, ctx);

  assert.match(rootEl.innerHTML, /id="btn-nav-toggle"/);
  assert.match(rootEl.innerHTML, /id="btn-nav-close"/);
  assert.match(rootEl.innerHTML, /id="mobile-nav-backdrop"/);

  handlers.toggle();
  assert.equal(sidebarEl.classList.has('is-open'), true);
  assert.equal(backdropEl.classList.has('is-open'), true);
  assert.equal(toggleBtn.attrs['aria-expanded'], 'true');

  handlers.backdrop();
  assert.equal(sidebarEl.classList.has('is-open'), false);
  assert.equal(backdropEl.classList.has('is-open'), false);
  assert.equal(toggleBtn.attrs['aria-expanded'], 'false');

  handlers.toggle();
  handlers.navSetor();
  assert.match(rootEl.innerHTML, /Setor Dana \/ Menabung/);
  assert.doesNotMatch(rootEl.innerHTML, /id="app-sidebar" class="app-sidebar is-open"/);
});

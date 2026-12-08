import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ICONS, renderIcon } = require('../js/icons.js');

const REQUIRED_ICONS = [
  'smartphone', 'dashboard', 'wallet', 'deposit', 'transfer',
  'receipt', 'history', 'globe', 'logout', 'calendar', 'reset',
  'search', 'plus', 'eye', 'eyeOff', 'card', 'qr', 'bank',
  'pln', 'wifi', 'pdam', 'phone', 'check', 'clock', 'alert',
  'chevronLeft', 'chevronRight', 'x'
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

const { createStore, getBriskoRate, BRISTO_RATES, BRISKET_CONFIG, BRISKET_MONTHLY_RATE } = require('../js/store.js');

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
  assert.ok(Math.abs(afterDay1 - (140000000 + 140000000 * (0.025 / 365))) < 0.01);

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
  assert.ok(Math.abs(afterHighDay - (beforeHighRate + beforeHighRate * (0.035 / 365))) < 0.01);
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
  assert.equal(store.getState().accounts.find((a) => a.id === brisko.id).balance, startBal - 10000000);

  store.settleDeposit({ depositAccountId: dep1.id, targetAccountId: brisko.id, mode: 'mature' });
  const expectedNet = 10000000 + (10000000 * 0.07) * 0.8;
  assert.ok(Math.abs(store.getState().accounts.find((a) => a.id === brisko.id).balance - (startBal - 10000000 + expectedNet)) < 1);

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

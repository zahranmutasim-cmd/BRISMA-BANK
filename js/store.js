(function (root) {
/**
 * Client-side banking simulation store backed by localStorage for BRISMA Bank.
 * Implements daily compounding (BRISKO), term deposits (BRISTO), giro (BRISGO),
 * digital loans (BRISKET), deposits, transfers, bill payments, and ledger queries.
 */

const STORAGE_KEY = 'brisma_bank_app_v1';

const BRISKO_THRESHOLD = 150_000_000;
const BRISTO_RATES = { 3: 0.055, 6: 0.06, 9: 0.065, 12: 0.07 };
const BRISKET_CONFIG = {
  produktif: {
    label: 'Produktif',
    min: 10_000_000,
    max: 250_000_000,
    tenors: [12, 24, 36, 48],
    monthlyRate: 0.0075,
    provisiRate: 0.0075,
    adminFee: 150_000
  },
  konsumtif: {
    label: 'Konsumtif',
    min: 5_000_000,
    max: 100_000_000,
    tenors: [6, 12, 24, 36],
    monthlyRate: 0.0095,
    provisiRate: 0.01,
    adminFee: 100_000
  }
};
const BRISKET_MONTHLY_RATE = BRISKET_CONFIG.konsumtif.monthlyRate;
const BRISKET_PROVISI_RATE = BRISKET_CONFIG.konsumtif.provisiRate;
const BRISKET_ADMIN_FEE = BRISKET_CONFIG.konsumtif.adminFee;

function getBriskoRate(balance) {
  return balance < BRISKO_THRESHOLD ? 0.025 : 0.035;
}

function addDaysISO(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function makeAccountNumber(prefix, seq) {
  return `${prefix}-${String(100000 + seq).slice(0, 6)}-${String((seq * 17) % 90 + 10)}`;
}

function buildSeedState() {
  const baseDate = '2026-11-28';
  return {
    version: 1,
    authenticated: true,
    isDemo: true,
    simDate: baseDate,
    dayCount: 0,
    hideBalances: false,
    nextSeq: 12,
    customer: {
      fullName: 'Budi Santoso',
      aliasName: 'Budi',
      nik: '3174081505900002',
      gender: 'Laki-laki',
      birthPlace: 'Jakarta',
      birthDate: '1990-05-15',
      maritalStatus: 'Kawin',
      religion: 'Islam',
      citizenship: 'WNI',
      education: 'S1',
      motherName: 'Sri Wahyuni',
      address: 'Jl. Kemang Raya No. 18, Jakarta Selatan',
      email: 'budi.santoso@example.com',
      phone: '0812-8800-1122',
      occupation: 'Manajer Operasional',
      npwp: '09.254.294.3-407.000',
      cif: 'CIF-880142',
      cardNumber: '4829 7700 3190 7865',
      cardExpiry: '11/30'
    },
    accounts: [
      {
        id: 'acc-brisko-1',
        product: 'BRISKO',
        label: 'Tabungan Harian BRISKO',
        accountNumber: '110-880142-01',
        balance: 162_500_000,
        status: 'Aktif',
        createdAt: '2026-11-01',
        dailyInterestTotal: 15_582
      },
      {
        id: 'acc-bristo-1',
        product: 'BRISTO',
        label: 'Deposito BRISTO 12 Bulan',
        accountNumber: '220-880142-01',
        balance: 25_000_000,
        tenorMonths: 12,
        rateAnnual: 0.07,
        openedAt: '2026-11-01',
        maturityDate: '2027-11-01',
        status: 'Aktif'
      },
      {
        id: 'acc-brisgo-1',
        product: 'BRISGO',
        label: 'Giro Perorangan BRISGO',
        accountNumber: '330-880142-01',
        giroType: 'perorangan',
        balance: 18_400_000,
        rateAnnual: 0.0075,
        status: 'Aktif',
        createdAt: '2026-11-05'
      }
    ],
    transactions: [
      {
        id: 'tx-seed-6',
        date: '2026-11-28',
        time: '00:05',
        type: 'credit',
        category: 'bunga',
        accountId: 'acc-brisko-1',
        product: 'BRISKO',
        title: 'Bunga Harian BRISKO',
        method: 'Daily Compounding 3,5% p.a',
        amount: 15_582,
        balanceAfter: 162_500_000,
        status: 'Berhasil'
      },
      {
        id: 'tx-seed-5',
        date: '2026-11-27',
        time: '14:22',
        type: 'debit',
        category: 'tagihan',
        accountId: 'acc-brisko-1',
        product: 'BRISKO',
        title: 'Tagihan Listrik PLN',
        method: 'IDPEL 538190024112',
        amount: 485_000,
        balanceAfter: 162_484_418,
        status: 'Berhasil'
      },
      {
        id: 'tx-seed-4',
        date: '2026-11-25',
        time: '10:15',
        type: 'credit',
        category: 'setor',
        accountId: 'acc-brisko-1',
        product: 'BRISKO',
        title: 'Setoran Tabungan BRISKO',
        method: 'Virtual Account BCA',
        amount: 20_000_000,
        balanceAfter: 162_969_418,
        status: 'Berhasil'
      },
      {
        id: 'tx-seed-3',
        date: '2026-11-21',
        time: '16:40',
        type: 'debit',
        category: 'transfer',
        accountId: 'acc-brisgo-1',
        product: 'BRISGO',
        title: 'Transfer ke Mitra Dagang',
        method: 'BI-FAST Bank Mandiri',
        amount: 3_600_000,
        balanceAfter: 18_400_000,
        status: 'Berhasil'
      },
      {
        id: 'tx-seed-2',
        date: '2026-11-12',
        time: '09:30',
        type: 'credit',
        category: 'setor',
        accountId: 'acc-brisgo-1',
        product: 'BRISGO',
        title: 'Setoran Awal Giro BRISGO',
        method: 'Transfer BI-FAST',
        amount: 22_000_000,
        balanceAfter: 22_000_000,
        status: 'Berhasil'
      },
      {
        id: 'tx-seed-1',
        date: '2026-11-01',
        time: '09:05',
        type: 'debit',
        category: 'produk',
        accountId: 'acc-brisko-1',
        product: 'BRISTO',
        title: 'Penempatan Deposito BRISTO 12 Bln',
        method: 'Debit Rekening BRISKO',
        amount: 25_000_000,
        balanceAfter: 142_969_418,
        status: 'Berhasil'
      }
    ]
  };
}

function emptyUnauthState() {
  return {
    version: 1,
    authenticated: false,
    isDemo: false,
    simDate: '2026-11-28',
    dayCount: 0,
    hideBalances: false,
    nextSeq: 1,
    customer: null,
    pendingOpening: null,
    accounts: [],
    transactions: []
  };
}

function parseAmount(value, label = 'Nominal') {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error(`${label} harus berupa angka lebih dari Rp 0.`);
  }
  return Math.round(num);
}

/**
 * Create a banking store instance bound to a Storage-like adapter.
 * @param {Storage} [storage]
 */
function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function createStore(storage = defaultStorage()) {
  let state = load();

  function load() {
    if (!storage) return emptyUnauthState();
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return emptyUnauthState();
      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        parsed.version !== 1 ||
        !Array.isArray(parsed.accounts) ||
        !Array.isArray(parsed.transactions) ||
        (parsed.authenticated && (!parsed.customer || typeof parsed.customer.fullName !== 'string'))
      ) {
        return emptyUnauthState();
      }
      return parsed;
    } catch {
      return emptyUnauthState();
    }
  }

  function save() {
    if (!storage) return;
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function nextId(prefix) {
    state.nextSeq += 1;
    return `${prefix}-${state.nextSeq}`;
  }

  function pushTx(tx) {
    state.transactions.unshift({
      id: nextId('tx'),
      date: state.simDate,
      time: '10:00',
      status: 'Berhasil',
      ...tx
    });
  }

  function getAccountOrThrow(id) {
    const acc = state.accounts.find((a) => a.id === id);
    if (!acc) throw new Error('Rekening yang dipilih tidak ditemukan.');
    return acc;
  }

  function assertLiquidSource(acc) {
    if (!['BRISKO', 'BRISGO'].includes(acc.product) || acc.status !== 'Aktif') {
      throw new Error('Sumber dana harus berupa rekening Tabungan BRISKO atau Giro BRISGO yang aktif.');
    }
  }

  function getState() {
    return structuredClone(state);
  }

  function loginDemo() {
    state = buildSeedState();
    save();
    return getState();
  }

  function resetDemo() {
    state = buildSeedState();
    save();
    return getState();
  }

  function logout() {
    state = emptyUnauthState();
    save();
    return getState();
  }

  function toggleHideBalances() {
    state.hideBalances = !state.hideBalances;
    save();
    return state.hideBalances;
  }

  function fieldError(message, field) {
    return Object.assign(new Error(message), { field });
  }

  function requireText(val, label, field, minLen = 2) {
    const clean = String(val || '').trim();
    if (clean.length < minLen) {
      throw fieldError(`${label} wajib diisi (minimal ${minLen} karakter).`, field);
    }
    return clean;
  }

  function validateOpeningPayload({
    fullName,
    aliasName,
    nik,
    gender,
    birthPlace,
    birthDate,
    maritalStatus,
    religion,
    citizenship,
    education,
    motherName,
    address,
    phone,
    email,
    occupation,
    npwp = '',
    initialProduct = 'BRISKO',
    initialDeposit = 1_000_000,
    giroType = 'perorangan',
    branch = 'Kantor Cabang Utama Palembang'
  }) {
    const cleanName = requireText(fullName, 'Nama lengkap', 'fullName', 3);
    const cleanAlias = requireText(aliasName, 'Nama alias / panggilan', 'aliasName', 2);
    const cleanNik = String(nik || '').replace(/\s+/g, '');
    if (!/^\d{16}$/.test(cleanNik)) {
      throw fieldError('NIK / No. Identitas wajib berisi 16 digit angka.', 'nik');
    }
    const cleanGender = requireText(gender, 'Jenis kelamin', 'gender', 4);
    const cleanBirthPlace = requireText(birthPlace, 'Tempat lahir', 'birthPlace', 2);
    const cleanBirthDate = String(birthDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanBirthDate) || Number.isNaN(Date.parse(cleanBirthDate))) {
      throw fieldError('Tanggal lahir wajib diisi dengan benar.', 'birthDate');
    }
    const cleanMarital = requireText(maritalStatus, 'Status perkawinan', 'maritalStatus', 3);
    const cleanReligion = requireText(religion, 'Agama', 'religion', 3);
    const cleanCitizenship = requireText(citizenship, 'Kewarganegaraan', 'citizenship', 3);
    const cleanEducation = requireText(education, 'Pendidikan terakhir', 'education', 2);
    const cleanMother = requireText(motherName, 'Nama ibu kandung', 'motherName', 3);
    const cleanAddress = requireText(address, 'Alamat tempat tinggal', 'address', 8);

    const cleanPhone = String(phone || '').trim();
    if (cleanPhone.replace(/\D/g, '').length < 9) {
      throw fieldError('No. HP aktif wajib diisi minimal 9 digit angka.', 'phone');
    }
    const cleanEmail = String(email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw fieldError('Alamat email wajib diisi dengan format yang valid.', 'email');
    }
    const cleanOccupation = requireText(occupation, 'Pekerjaan', 'occupation', 2);

    const cleanNpwp = String(npwp || '').trim();
    if (cleanNpwp) {
      const npwpDigits = cleanNpwp.replace(/\D/g, '');
      if (npwpDigits.length !== 15 && npwpDigits.length !== 16) {
        throw fieldError('Jika diisi, NPWP harus 15 atau 16 digit angka.', 'npwp');
      }
    }

    if (!['BRISKO', 'BRISGO'].includes(initialProduct)) {
      throw fieldError('Produk pembuka rekening hanya tersedia Tabungan BRISKO atau Giro BRISGO.', 'initialProduct');
    }

    const cleanGiroType = giroType === 'usaha' ? 'usaha' : 'perorangan';
    const amount = parseAmount(initialDeposit, 'Setoran awal');
    const minReq = initialProduct === 'BRISGO'
      ? (cleanGiroType === 'usaha' ? 1_000_000 : 500_000)
      : 100_000;
    if (amount < minReq) {
      throw fieldError(`Setoran awal minimal untuk ${initialProduct} adalah Rp ${minReq.toLocaleString('id-ID')}.`, 'initialDeposit');
    }

    const cleanBranch = String(branch || 'Kantor Cabang Utama Palembang').trim();

    return {
      customer: {
        fullName: cleanName,
        aliasName: cleanAlias,
        nik: cleanNik,
        gender: cleanGender,
        birthPlace: cleanBirthPlace,
        birthDate: cleanBirthDate,
        maritalStatus: cleanMarital,
        religion: cleanReligion,
        citizenship: cleanCitizenship,
        education: cleanEducation,
        motherName: cleanMother,
        address: cleanAddress,
        phone: cleanPhone,
        email: cleanEmail,
        occupation: cleanOccupation,
        npwp: cleanNpwp
      },
      initialProduct,
      initialDeposit: amount,
      giroType: cleanGiroType,
      branch: cleanBranch
    };
  }

  function activateOpening(validated, refCode = '') {
    state = {
      version: 1,
      authenticated: true,
      isDemo: false,
      simDate: '2026-11-28',
      dayCount: 0,
      hideBalances: false,
      nextSeq: 2,
      pendingOpening: null,
      customer: {
        ...validated.customer,
        cif: `CIF-${Math.floor(100000 + Math.random() * 899999)}`,
        cardNumber: '4829 7700 4410 2026',
        cardExpiry: '11/30'
      },
      accounts: [],
      transactions: []
    };

    const isGiro = validated.initialProduct === 'BRISGO';
    const acc = {
      id: nextId('acc'),
      product: validated.initialProduct,
      label: isGiro
        ? `Giro ${validated.giroType === 'usaha' ? 'Usaha' : 'Perorangan'} BRISGO`
        : 'Tabungan Harian BRISKO',
      accountNumber: makeAccountNumber(isGiro ? '330' : '110', state.nextSeq),
      balance: validated.initialDeposit,
      status: 'Aktif',
      createdAt: state.simDate,
      ...(!isGiro ? { dailyInterestTotal: 0 } : {}),
      ...(isGiro ? { giroType: validated.giroType, rateAnnual: validated.giroType === 'usaha' ? 0.0125 : 0.0075 } : {})
    };
    state.accounts.push(acc);
    pushTx({
      type: 'credit',
      category: 'setor',
      accountId: acc.id,
      product: acc.product,
      title: `Pembukaan & Setoran Awal ${acc.product}`,
      method: `Setoran Tunai Teller ${validated.branch}${refCode ? ` (${refCode})` : ''}`,
      amount: validated.initialDeposit,
      balanceAfter: validated.initialDeposit
    });
    save();
    return getState();
  }

  function submitOpeningApplication(payload) {
    const validated = validateOpeningPayload(payload);
    const refCode = `TLR-${Math.floor(100000 + Math.random() * 899999)}`;
    state = {
      ...emptyUnauthState(),
      pendingOpening: {
        refCode,
        status: 'Menunggu Setoran Awal di Teller Cabang',
        submittedAt: '2026-11-28',
        ...validated
      }
    };
    save();
    return getState();
  }

  function confirmTellerDeposit() {
    if (!state.pendingOpening) {
      throw new Error('Belum ada pengajuan pembukaan rekening yang menunggu setoran Teller.');
    }
    const { refCode, customer, initialProduct, initialDeposit, giroType, branch } = state.pendingOpening;
    return activateOpening({ customer, initialProduct, initialDeposit, giroType, branch }, refCode);
  }

  function cancelPendingOpening() {
    state.pendingOpening = null;
    save();
    return getState();
  }

  function registerCustomer(payload) {
    const validated = validateOpeningPayload(payload);
    return activateOpening(validated);
  }

  function deposit({ accountId, amount, method = 'QRIS', channelDetail = 'QRIS Instan' }) {
    const val = parseAmount(amount, 'Nominal setoran');
    if (val < 10_000) throw new Error('Minimal setoran adalah Rp 10.000.');
    const acc = getAccountOrThrow(accountId);
    assertLiquidSource(acc);

    acc.balance += val;
    pushTx({
      type: 'credit',
      category: 'setor',
      accountId: acc.id,
      product: acc.product,
      title: `Setoran Dana ${acc.product}`,
      method: channelDetail || method,
      amount: val,
      balanceAfter: acc.balance
    });
    save();
    return getState();
  }

  function transfer({ fromAccountId, toType = 'external', toAccountId, targetBank, targetAccountNumber, targetName, amount, note = '' }) {
    const val = parseAmount(amount, 'Nominal transfer');
    const src = getAccountOrThrow(fromAccountId);
    assertLiquidSource(src);
    if (val > src.balance) {
      throw new Error('Saldo rekening sumber tidak mencukupi untuk transfer ini.');
    }

    if (toType === 'internal') {
      const dst = getAccountOrThrow(toAccountId);
      assertLiquidSource(dst);
      if (src.id === dst.id) throw new Error('Rekening tujuan tidak boleh sama dengan rekening sumber.');
      src.balance -= val;
      dst.balance += val;
      pushTx({
        type: 'debit',
        category: 'transfer',
        accountId: src.id,
        product: src.product,
        title: `Transfer ke ${dst.product} (${dst.accountNumber})`,
        method: note ? `Pemindahbukuan: ${note}` : 'Pemindahbukuan Internal',
        amount: val,
        balanceAfter: src.balance
      });
      pushTx({
        type: 'credit',
        category: 'transfer',
        accountId: dst.id,
        product: dst.product,
        title: `Terima dari ${src.product} (${src.accountNumber})`,
        method: 'Pemindahbukuan Internal',
        amount: val,
        balanceAfter: dst.balance
      });
    } else {
      const cleanAcc = String(targetAccountNumber || '').trim();
      const cleanName = String(targetName || '').trim();
      if (!cleanAcc || !cleanName) throw new Error('Nomor rekening dan nama penerima wajib diisi.');
      src.balance -= val;
      pushTx({
        type: 'debit',
        category: 'transfer',
        accountId: src.id,
        product: src.product,
        title: `Transfer ke ${cleanName}`,
        method: `${targetBank || 'Bank Lain'} ${cleanAcc}`,
        amount: val,
        balanceAfter: src.balance
      });
    }
    save();
    return getState();
  }

  function payBill({ fromAccountId, category, customerRef, amount, brisketAccountId, brikitAccountId }) {
    const val = parseAmount(amount, 'Nominal pembayaran');
    const src = getAccountOrThrow(fromAccountId);
    assertLiquidSource(src);
    if (val > src.balance) {
      throw new Error('Saldo rekening tidak mencukupi untuk membayar tagihan ini.');
    }
    const cleanRef = String(customerRef || '').trim();
    if (!cleanRef) throw new Error('Nomor pelanggan atau referensi wajib diisi.');

    let title = `Pembayaran ${category}`;
    const targetLoanId = brisketAccountId || brikitAccountId;
    if ((category === 'BRISKET' || category === 'BRIKIT') && targetLoanId) {
      const loan = getAccountOrThrow(targetLoanId);
      if ((loan.product !== 'BRISKET' && loan.product !== 'BRIKIT') || loan.status !== 'Aktif') {
        throw new Error('Pinjaman BRISKET aktif tidak ditemukan.');
      }
      if (val !== loan.monthlyInstallment) {
        throw new Error(`Nominal angsuran BRISKET harus sesuai cicilan bulanan sebesar Rp ${loan.monthlyInstallment.toLocaleString('id-ID')}.`);
      }
      src.balance -= val;
      loan.remainingInstallments = Math.max(0, loan.remainingInstallments - 1);
      loan.balance = Math.max(0, loan.balance - loan.monthlyPrincipal);
      if (loan.remainingInstallments === 0) {
        loan.balance = 0;
        loan.status = 'Lunas';
      }
      title = `Angsuran Kredit BRISKET (${loan.accountNumber})`;
    } else {
      src.balance -= val;
      const labels = {
        PLN: 'Tagihan Listrik PLN',
        Pulsa: 'Pulsa & Paket Data',
        Internet: 'Tagihan Internet Wi-Fi',
        PDAM: 'Tagihan Air PDAM'
      };
      title = labels[category] || title;
    }

    pushTx({
      type: 'debit',
      category: 'tagihan',
      accountId: src.id,
      product: src.product,
      title,
      method: `Ref ${cleanRef}`,
      amount: val,
      balanceAfter: src.balance
    });
    save();
    return getState();
  }

  function openAccount({ product, initialAmount, tenorMonths = 12, giroType = 'perorangan', creditType = 'konsumtif', sourceAccountId }) {
    const val = parseAmount(initialAmount, 'Nominal pembukaan');

    if (product === 'BRISKO') {
      if (val < 100_000) throw new Error('Setoran awal minimal BRISKO adalah Rp 100.000.');
      const src = sourceAccountId ? getAccountOrThrow(sourceAccountId) : null;
      if (src) {
        assertLiquidSource(src);
        if (val > src.balance) throw new Error('Saldo rekening sumber tidak mencukupi.');
        src.balance -= val;
        pushTx({
          type: 'debit',
          category: 'produk',
          accountId: src.id,
          product: src.product,
          title: 'Setoran Awal Tabungan BRISKO Baru',
          method: 'Debit Rekening Sumber',
          amount: val,
          balanceAfter: src.balance
        });
      }
      const acc = {
        id: nextId('acc'),
        product: 'BRISKO',
        label: 'Tabungan Harian BRISKO',
        accountNumber: makeAccountNumber('110', state.nextSeq),
        balance: val,
        status: 'Aktif',
        createdAt: state.simDate,
        dailyInterestTotal: 0
      };
      state.accounts.push(acc);
      pushTx({
        type: 'credit',
        category: 'setor',
        accountId: acc.id,
        product: 'BRISKO',
        title: 'Pembukaan Tabungan BRISKO',
        method: src ? `Dari ${src.accountNumber}` : 'Setoran Awal',
        amount: val,
        balanceAfter: val
      });
      save();
      return structuredClone(acc);
    }

    if (product === 'BRISTO') {
      if (val < 1_000_000) throw new Error('Setoran awal minimal Deposito BRISTO adalah Rp 1.000.000.');
      const t = Number(tenorMonths);
      if (!BRISTO_RATES[t]) throw new Error('Tenor BRISTO harus 3, 6, 9, atau 12 bulan.');
      const src = getAccountOrThrow(sourceAccountId);
      assertLiquidSource(src);
      if (val > src.balance) throw new Error('Saldo rekening sumber tidak mencukupi untuk penempatan deposito.');

      src.balance -= val;
      const dep = {
        id: nextId('acc'),
        product: 'BRISTO',
        label: `Deposito BRISTO ${t} Bulan`,
        accountNumber: makeAccountNumber('220', state.nextSeq),
        balance: val,
        tenorMonths: t,
        rateAnnual: BRISTO_RATES[t],
        openedAt: state.simDate,
        maturityDate: addDaysISO(state.simDate, t * 30),
        status: 'Aktif'
      };
      state.accounts.push(dep);
      pushTx({
        type: 'debit',
        category: 'produk',
        accountId: src.id,
        product: 'BRISTO',
        title: `Penempatan Deposito BRISTO ${t} Bln`,
        method: `Debit ${src.accountNumber}`,
        amount: val,
        balanceAfter: src.balance
      });
      save();
      return structuredClone(dep);
    }

    if (product === 'BRISGO') {
      const minGiro = giroType === 'usaha' ? 1_000_000 : 500_000;
      if (val < minGiro) {
        throw new Error(`Setoran awal minimal Giro BRISGO ${giroType} adalah Rp ${minGiro.toLocaleString('id-ID')}.`);
      }
      const src = getAccountOrThrow(sourceAccountId);
      assertLiquidSource(src);
      if (val > src.balance) throw new Error('Saldo rekening sumber tidak mencukupi untuk pembukaan giro.');

      src.balance -= val;
      const giro = {
        id: nextId('acc'),
        product: 'BRISGO',
        label: `Giro ${giroType === 'usaha' ? 'Usaha' : 'Perorangan'} BRISGO`,
        accountNumber: makeAccountNumber('330', state.nextSeq),
        giroType,
        balance: val,
        rateAnnual: giroType === 'usaha' ? 0.0125 : 0.0075,
        status: 'Aktif',
        createdAt: state.simDate
      };
      state.accounts.push(giro);
      pushTx({
        type: 'debit',
        category: 'produk',
        accountId: src.id,
        product: src.product,
        title: `Setoran Awal Giro BRISGO (${giroType})`,
        method: `Debit ${src.accountNumber}`,
        amount: val,
        balanceAfter: src.balance
      });
      pushTx({
        type: 'credit',
        category: 'setor',
        accountId: giro.id,
        product: 'BRISGO',
        title: `Pembukaan Giro BRISGO (${giroType})`,
        method: `Dari ${src.accountNumber}`,
        amount: val,
        balanceAfter: val
      });
      save();
      return structuredClone(giro);
    }

    if (product === 'BRISKET' || product === 'BRIKIT') {
      const kind = creditType === 'produktif' ? 'produktif' : 'konsumtif';
      const cfg = BRISKET_CONFIG[kind];
      if (val < cfg.min || val > cfg.max) {
        throw new Error(`Plafon BRISKET ${cfg.label} harus antara Rp ${cfg.min.toLocaleString('id-ID')} dan Rp ${cfg.max.toLocaleString('id-ID')}.`);
      }
      const t = Number(tenorMonths);
      if (!cfg.tenors.includes(t)) {
        throw new Error(`Tenor BRISKET ${cfg.label} harus ${cfg.tenors.join(', ')} bulan.`);
      }
      const dst = getAccountOrThrow(sourceAccountId);
      assertLiquidSource(dst);

      const provisi = Math.round(val * cfg.provisiRate);
      const netDisbursement = val - provisi - cfg.adminFee;
      const monthlyPrincipal = Math.round(val / t);
      const monthlyInstallment = Math.round(val / t + val * cfg.monthlyRate);

      dst.balance += netDisbursement;
      const loan = {
        id: nextId('acc'),
        product: 'BRISKET',
        creditType: kind,
        label: `Kredit BRISKET ${cfg.label} ${t} Bulan`,
        accountNumber: makeAccountNumber('440', state.nextSeq),
        balance: val,
        principal: val,
        tenorMonths: t,
        remainingInstallments: t,
        monthlyPrincipal,
        monthlyInstallment,
        netDisbursement,
        status: 'Aktif',
        createdAt: state.simDate
      };
      state.accounts.push(loan);
      pushTx({
        type: 'credit',
        category: 'produk',
        accountId: dst.id,
        product: 'BRISKET',
        title: `Pencairan Kredit BRISKET ${cfg.label} ${t} Bln`,
        method: `Provisi ${(cfg.provisiRate * 100).toFixed(2)}% + Admin Rp ${cfg.adminFee.toLocaleString('id-ID')}`,
        amount: netDisbursement,
        balanceAfter: dst.balance
      });
      save();
      return structuredClone(loan);
    }

    throw new Error('Jenis produk tidak dikenali.');
  }

  function settleDeposit({ depositAccountId, targetAccountId, mode = 'mature' }) {
    const dep = getAccountOrThrow(depositAccountId);
    if (dep.product !== 'BRISTO' || dep.status !== 'Aktif') {
      throw new Error('Deposito BRISTO aktif tidak ditemukan.');
    }
    const dst = getAccountOrThrow(targetAccountId);
    assertLiquidSource(dst);

    let payout = dep.balance;
    let label = '';
    if (mode === 'break') {
      const penalty = Math.round(dep.balance * 0.005);
      payout = dep.balance - penalty;
      label = `Pencairan Awal BRISTO (Penalti 0,5%)`;
    } else {
      const gross = dep.balance * dep.rateAnnual * (dep.tenorMonths / 12);
      const tax = dep.balance > 7_500_000 ? gross * 0.2 : 0;
      payout = Math.round(dep.balance + gross - tax);
      label = `Pencairan Jatuh Tempo BRISTO ${dep.tenorMonths} Bln`;
    }

    dep.status = mode === 'break' ? 'Dicairkan Awal' : 'Jatuh Tempo';
    dep.balance = 0;
    dst.balance += payout;
    pushTx({
      type: 'credit',
      category: 'produk',
      accountId: dst.id,
      product: 'BRISTO',
      title: label,
      method: `Masuk ke ${dst.accountNumber}`,
      amount: payout,
      balanceAfter: dst.balance
    });
    save();
    return getState();
  }

  function simulateDays(days = 1) {
    const count = Math.min(365, Math.max(1, Math.round(Number(days) || 1)));
    for (let i = 0; i < count; i++) {
      state.dayCount += 1;
      state.simDate = addDaysISO(state.simDate, 1);

      for (const acc of state.accounts) {
        if (acc.product === 'BRISKO' && acc.status === 'Aktif' && acc.balance > 0) {
          const rate = getBriskoRate(acc.balance);
          const interest = acc.balance * (rate / 365);
          acc.balance += interest;
          acc.dailyInterestTotal = (acc.dailyInterestTotal || 0) + interest;

          pushTx({
            type: 'credit',
            category: 'bunga',
            accountId: acc.id,
            product: 'BRISKO',
            title: 'Bunga Harian BRISKO',
            method: `Daily Compounding ${(rate * 100).toFixed(1)}% p.a`,
            amount: interest,
            balanceAfter: acc.balance
          });
        }
      }
    }
    save();
    return getState();
  }

  function queryTransactions({ search = '', category = 'all', accountId = 'all', page = 1, pageSize = 8 } = {}) {
    const q = String(search).trim().toLowerCase();
    const filtered = state.transactions.filter((tx) => {
      if (category !== 'all' && tx.category !== category) return false;
      if (accountId !== 'all' && tx.accountId !== accountId) return false;
      if (q) {
        const hay = `${tx.title} ${tx.method} ${tx.product} ${tx.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(totalPages, Math.max(1, Number(page) || 1));
    const start = (safePage - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total,
      page: safePage,
      totalPages
    };
  }

  return {
    getState,
    loginDemo,
    resetDemo,
    logout,
    toggleHideBalances,
    submitOpeningApplication,
    confirmTellerDeposit,
    cancelPendingOpening,
    registerCustomer,
    deposit,
    transfer,
    payBill,
    openAccount,
    settleDeposit,
    simulateDays,
    queryTransactions
  };
}

const api = {
  STORAGE_KEY,
  BRISKO_THRESHOLD,
  BRISTO_RATES,
  BRISKET_CONFIG,
  BRISKET_MONTHLY_RATE,
  BRISKET_PROVISI_RATE,
  BRISKET_ADMIN_FEE,
  getBriskoRate,
  createStore
};
root.BrismaStore = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

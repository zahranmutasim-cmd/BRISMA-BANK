(function (root) {
/**
 * Client-side banking simulation store backed by localStorage for BRISMA Bank.
 * Implements daily compounding (BRISKO), term deposits (BRISTO), giro (BRISGO),
 * digital loans (BRISKET), deposits, transfers, bill payments, and ledger queries.
 */

const STORAGE_KEY = 'brisma_bank_app_v1';

const BRISKO_THRESHOLD = 150_000_000;
const BRISKO_MIN_HOLD = 50_000;
const BRISKO_ADMIN_FEE = 10_000;
const BRISKO_FREE_ADMIN_AVG = 5_000_000;
const BRISKO_CLOSE_FEE = 25_000;
const BRISKO_TAX_THRESHOLD = 7_500_000;
const BRISKO_TAX_RATE = 0.2;
const BRISTO_STAMP_FEE = 10_000;
const BRISTO_ARO_MODES = {
  'non-aro': 'Non-ARO (Cair saat jatuh tempo)',
  'aro-pokok': 'ARO Pokok Saja',
  'aro-pokok-bunga': 'ARO Pokok + Bunga'
};
const BRISGO_CYCLE_DAYS = 30;
const BRISGO_MIN_JASA_BALANCE = 5_000_000;
const BRISGO_TAX_THRESHOLD = 7_500_000;
const BRISGO_TAX_RATE = 0.2;
const BRISGO_CLOSE_FEE = 50_000;
const CLOSE_FEES = { BRISKO: BRISKO_CLOSE_FEE, BRISGO: BRISGO_CLOSE_FEE };
const BRISGO_CONFIG = {
  perorangan: {
    label: 'Perorangan',
    minInitial: 500_000,
    minBalance: 500_000,
    adminFee: 25_000,
    penaltyFee: 25_000,
    rateAnnual: 0.0075
  },
  usaha: {
    label: 'Usaha',
    minInitial: 1_000_000,
    minBalance: 1_500_000,
    adminFee: 35_000,
    penaltyFee: 25_000,
    rateAnnual: 0.0125
  }
};
const BRISTO_RATES = { 3: 0.055, 6: 0.06, 9: 0.065, 12: 0.07 };
const BRISKET_APPRAISAL_FEE = 500_000;
const BRISKET_LATE_DAILY_RATE = 0.001;
const BRISKET_CONFIG = {
  produktif: {
    label: 'Produktif',
    min: 10_000_000,
    max: 250_000_000,
    tenors: [12, 24, 36, 48],
    monthlyRate: 0.0075,
    provisiRate: 0.0075,
    adminFee: 150_000,
    earlyPenaltyRate: 0.015
  },
  konsumtif: {
    label: 'Konsumtif',
    min: 5_000_000,
    max: 100_000_000,
    tenors: [6, 12, 24, 36],
    monthlyRate: 0.0095,
    provisiRate: 0.01,
    adminFee: 100_000,
    earlyPenaltyRate: 0.02
  }
};
const BRISKET_MONTHLY_RATE = BRISKET_CONFIG.konsumtif.monthlyRate;
const BRISKET_PROVISI_RATE = BRISKET_CONFIG.konsumtif.provisiRate;
const BRISKET_ADMIN_FEE = BRISKET_CONFIG.konsumtif.adminFee;
const TRANSFER_CHANNELS = {
  BIFAST: { label: 'BI-FAST', min: 10_000, max: 99_999_999, fee: 2_500 },
  SKN: { label: 'SKN', min: 100_000_000, max: 500_000_000, fee: 20_000 },
  RTGS: { label: 'RTGS', min: 500_000_000, max: 1_000_000_000, fee: 30_000 }
};
const TOPUP_CATALOG = {
  ewallet: {
    label: 'E-Wallet',
    adminFee: 1_000,
    min: 10_000,
    providers: [
      { id: 'ShopeePay', label: 'ShopeePay' },
      { id: 'DANA', label: 'DANA' }
    ],
    presets: [20_000, 50_000, 100_000, 250_000, 500_000]
  },
  pulsa: {
    label: 'Pulsa',
    adminFee: 1_500,
    providers: [
      { id: 'Telkomsel', label: 'Telkomsel' },
      { id: 'Indosat', label: 'Indosat Ooredoo' },
      { id: 'XL Axiata', label: 'XL Axiata' },
      { id: 'Tri', label: 'Tri (3)' },
      { id: 'Smartfren', label: 'Smartfren' }
    ],
    packages: [
      { id: 'pulsa-15', label: 'Pulsa Rp 15.000', amount: 15_000 },
      { id: 'pulsa-25', label: 'Pulsa Rp 25.000', amount: 25_000 },
      { id: 'pulsa-50', label: 'Pulsa Rp 50.000', amount: 50_000 },
      { id: 'pulsa-100', label: 'Pulsa Rp 100.000', amount: 100_000 },
      { id: 'pulsa-150', label: 'Pulsa Rp 150.000', amount: 150_000 },
      { id: 'pulsa-200', label: 'Pulsa Rp 200.000', amount: 200_000 }
    ]
  },
  streaming: {
    label: 'Streaming',
    adminFee: 0,
    providers: [
      {
        id: 'Netflix',
        label: 'Netflix',
        packages: [
          { id: 'nf-mobile', label: 'Mobile (1 Bulan)', amount: 54_000 },
          { id: 'nf-basic', label: 'Basic (1 Bulan)', amount: 65_000 },
          { id: 'nf-std', label: 'Standard (1 Bulan)', amount: 120_000 },
          { id: 'nf-prem', label: 'Premium Ultra HD (1 Bulan)', amount: 186_000 }
        ]
      },
      {
        id: 'Disney+',
        label: 'Disney+ Hotstar',
        packages: [
          { id: 'dp-basic-m', label: 'Basic (1 Bulan)', amount: 65_000 },
          { id: 'dp-prem-m', label: 'Premium (1 Bulan)', amount: 119_000 },
          { id: 'dp-prem-y', label: 'Premium (1 Tahun)', amount: 799_000 }
        ]
      }
    ]
  }
};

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
        dailyInterestTotal: 15_582,
        cycleDays: 0,
        cycleBalanceSum: 0
      },
      {
        id: 'acc-bristo-1',
        product: 'BRISTO',
        label: 'Deposito BRISTO 12 Bulan',
        accountNumber: '220-880142-01',
        balance: 25_000_000,
        tenorMonths: 12,
        rateAnnual: 0.07,
        aroMode: 'non-aro',
        maturityTargetAccountId: 'acc-brisko-1',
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
  const raw = typeof value === 'string' && /^\s*\d{1,3}(\.\d{3})+\s*$/.test(value)
    ? value.replace(/\./g, '')
    : value;
  const num = Number(raw);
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

  function assertDebitAllowed(acc, totalDebit, field = 'amount') {
    if (totalDebit > acc.balance) {
      throw fieldError('Saldo rekening tidak mencukupi untuk transaksi ini.', field);
    }
    if (acc.product === 'BRISKO' && acc.balance - totalDebit < BRISKO_MIN_HOLD) {
      throw fieldError(
        `Transaksi ditolak: Tabungan BRISKO wajib menyisakan saldo mengendap minimal Rp ${BRISKO_MIN_HOLD.toLocaleString('id-ID')}.`,
        field
      );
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
    giroType = 'perorangan'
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
      ? BRISGO_CONFIG[cleanGiroType].minInitial
      : 100_000;
    if (amount < minReq) {
      throw fieldError(`Setoran awal minimal untuk ${initialProduct} adalah Rp ${minReq.toLocaleString('id-ID')}.`, 'initialDeposit');
    }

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
      giroType: cleanGiroType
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
      ...(!isGiro ? { dailyInterestTotal: 0, cycleDays: 0, cycleBalanceSum: 0 } : {}),
      ...(isGiro ? {
        giroType: validated.giroType,
        rateAnnual: BRISGO_CONFIG[validated.giroType].rateAnnual,
        cycleDays: 0,
        cycleBalanceSum: 0
      } : {})
    };
    state.accounts.push(acc);
    pushTx({
      type: 'credit',
      category: 'setor',
      accountId: acc.id,
      product: acc.product,
      title: `Pembukaan & Setoran Awal ${acc.product}`,
      method: refCode ? `Setoran Awal Tunai via Teller Cabang (${refCode})` : 'Setoran Awal Tunai via Teller Cabang',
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
    const { refCode, customer, initialProduct, initialDeposit, giroType } = state.pendingOpening;
    return activateOpening({ customer, initialProduct, initialDeposit, giroType }, refCode);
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

  function transfer({
    fromAccountId,
    toType = 'external',
    internalMode = 'own',
    toAccountId,
    channel = 'BIFAST',
    targetBank,
    targetAccountNumber,
    targetName,
    amount,
    note = ''
  }) {
    const val = parseAmount(amount, 'Nominal transfer');
    const src = getAccountOrThrow(fromAccountId);
    assertLiquidSource(src);
    const cleanNote = String(note || '').trim();
    const refCode = `TRF-${Math.floor(100000 + Math.random() * 899999)}`;

    let receipt = null;

    if (toType === 'internal') {
      if (val < 10_000) {
        throw fieldError('Minimal transfer sesama Bank BRISMA adalah Rp 10.000.', 'amount');
      }
      assertDebitAllowed(src, val, 'amount');

      if (internalMode === 'other') {
        const cleanAcc = String(targetAccountNumber || '').trim();
        const cleanName = String(targetName || '').trim();
        if (!cleanAcc || !cleanName) {
          throw fieldError('Nomor rekening BRISMA dan nama penerima wajib diisi.', 'targetAccountNumber');
        }
        src.balance -= val;
        pushTx({
          type: 'debit',
          category: 'transfer',
          accountId: src.id,
          product: src.product,
          title: `Transfer Sesama BRISMA ke ${cleanName}`,
          method: cleanNote ? `BRISMA Online ${cleanAcc} (${cleanNote})` : `BRISMA Online ${cleanAcc}`,
          amount: val,
          balanceAfter: src.balance
        });
        receipt = {
          refCode,
          date: state.simDate,
          fromLabel: `${src.label} (${src.accountNumber})`,
          recipientName: cleanName,
          recipientDetail: `Bank BRISMA • ${cleanAcc}`,
          channelLabel: 'Sesama Bank BRISMA (Online)',
          amount: val,
          adminFee: 0,
          totalDebit: val,
          note: cleanNote
        };
      } else {
        const dst = getAccountOrThrow(toAccountId);
        assertLiquidSource(dst);
        if (src.id === dst.id) {
          throw fieldError('Rekening tujuan tidak boleh sama dengan rekening sumber.', 'toAccountId');
        }
        src.balance -= val;
        dst.balance += val;
        pushTx({
          type: 'debit',
          category: 'transfer',
          accountId: src.id,
          product: src.product,
          title: `Transfer ke ${dst.product} (${dst.accountNumber})`,
          method: cleanNote ? `Sesama BRISMA Online (${cleanNote})` : 'Sesama BRISMA Online',
          amount: val,
          balanceAfter: src.balance
        });
        pushTx({
          type: 'credit',
          category: 'transfer',
          accountId: dst.id,
          product: dst.product,
          title: `Terima dari ${src.product} (${src.accountNumber})`,
          method: 'Sesama BRISMA Online',
          amount: val,
          balanceAfter: dst.balance
        });
        receipt = {
          refCode,
          date: state.simDate,
          fromLabel: `${src.label} (${src.accountNumber})`,
          recipientName: state.customer ? state.customer.fullName : dst.label,
          recipientDetail: `${dst.label} • ${dst.accountNumber}`,
          channelLabel: 'Sesama Bank BRISMA (Rekening Sendiri)',
          amount: val,
          adminFee: 0,
          totalDebit: val,
          note: cleanNote
        };
      }
    } else {
      const chKey = TRANSFER_CHANNELS[channel] ? channel : 'BIFAST';
      const cfg = TRANSFER_CHANNELS[chKey];
      const cleanAcc = String(targetAccountNumber || '').trim();
      const cleanName = String(targetName || '').trim();
      if (!cleanAcc || !cleanName) {
        throw fieldError('Nomor rekening dan nama penerima wajib diisi.', 'targetAccountNumber');
      }
      if (val < cfg.min) {
        throw fieldError(`Minimal transfer layanan ${cfg.label} adalah Rp ${cfg.min.toLocaleString('id-ID')}.`, 'amount');
      }
      const totalDebit = val + cfg.fee;
      assertDebitAllowed(src, totalDebit, 'amount');
      if (val > cfg.max) {
        throw fieldError(`Maksimal transfer layanan ${cfg.label} adalah Rp ${cfg.max.toLocaleString('id-ID')}.`, 'amount');
      }
      const cleanBank = targetBank || 'Bank Lain';
      src.balance -= totalDebit;
      pushTx({
        type: 'debit',
        category: 'transfer',
        accountId: src.id,
        product: src.product,
        title: `Transfer ${cfg.label} ke ${cleanName}`,
        method: `${cfg.label} Online • ${cleanBank} ${cleanAcc} (Admin Rp ${cfg.fee.toLocaleString('id-ID')})`,
        amount: totalDebit,
        balanceAfter: src.balance
      });
      receipt = {
        refCode,
        date: state.simDate,
        fromLabel: `${src.label} (${src.accountNumber})`,
        recipientName: cleanName,
        recipientDetail: `${cleanBank} • ${cleanAcc}`,
        channelLabel: `${cfg.label} Online`,
        amount: val,
        adminFee: cfg.fee,
        totalDebit,
        note: cleanNote
      };
    }

    save();
    return { ...getState(), receipt };
  }

  function payBill({ fromAccountId, category, customerRef, eduInstitution = '', amount, brisketAccountId, brikitAccountId }) {
    const val = parseAmount(amount, 'Nominal pembayaran');
    const src = getAccountOrThrow(fromAccountId);
    assertLiquidSource(src);
    assertDebitAllowed(src, val, 'amount');
    const cleanRef = String(customerRef || '').trim();
    if (!cleanRef) throw fieldError('Nomor pelanggan / NIM / ID wajib diisi.', 'customerRef');

    let title = `Pembayaran ${category}`;
    let method = `Ref ${cleanRef}`;
    const targetLoanId = brisketAccountId || brikitAccountId;
    if ((category === 'BRISKET' || category === 'BRIKIT') && targetLoanId) {
      const loan = getAccountOrThrow(targetLoanId);
      if ((loan.product !== 'BRISKET' && loan.product !== 'BRIKIT') || loan.status !== 'Aktif') {
        throw new Error('Pinjaman BRISKET aktif tidak ditemukan.');
      }
      const lateFee = loan.lateFeeAccrued || 0;
      const totalDue = loan.monthlyInstallment + lateFee;
      if (val !== totalDue) {
        const msg = lateFee > 0
          ? `Nominal angsuran BRISKET + denda telat (${loan.lateDays || 0} hari) harus sebesar Rp ${totalDue.toLocaleString('id-ID')} (cicilan Rp ${loan.monthlyInstallment.toLocaleString('id-ID')} + denda Rp ${lateFee.toLocaleString('id-ID')}).`
          : `Nominal angsuran BRISKET harus sesuai cicilan bulanan sebesar Rp ${loan.monthlyInstallment.toLocaleString('id-ID')}.`;
        throw fieldError(msg, 'amount');
      }
      src.balance -= val;
      loan.remainingInstallments = Math.max(0, loan.remainingInstallments - 1);
      loan.balance = Math.max(0, loan.balance - loan.monthlyPrincipal);
      loan.billingDayCount = 0;
      loan.lateDays = 0;
      loan.lateFeeAccrued = 0;
      if (loan.remainingInstallments === 0) {
        loan.balance = 0;
        loan.status = 'Lunas';
      }
      title = `Angsuran Kredit BRISKET (${loan.accountNumber})`;
      if (lateFee > 0) method = `Termasuk denda telat Rp ${lateFee.toLocaleString('id-ID')}`;
    } else if (category === 'Pendidikan') {
      const cleanInst = requireText(eduInstitution, 'Nama sekolah / kampus', 'eduInstitution', 3);
      src.balance -= val;
      title = `Tagihan Pendidikan - ${cleanInst}`;
      method = `NIM/NIS ${cleanRef}`;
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
      method,
      amount: val,
      balanceAfter: src.balance
    });
    save();
    return getState();
  }

  function topUp({ fromAccountId, category = 'ewallet', provider = 'ShopeePay', targetNumber, packageId = '', amount }) {
    const src = getAccountOrThrow(fromAccountId);
    assertLiquidSource(src);
    const cat = TOPUP_CATALOG[category];
    if (!cat) throw new Error('Kategori top up tidak dikenali.');

    const cleanTarget = String(targetNumber || '').trim();
    if (category === 'streaming') {
      if (cleanTarget.length < 4) {
        throw fieldError('Email, ID akun, atau nomor HP tujuan wajib diisi.', 'targetNumber');
      }
    } else if (cleanTarget.replace(/\D/g, '').length < 9) {
      throw fieldError('Nomor HP tujuan wajib diisi minimal 9 digit angka.', 'targetNumber');
    }

    const prov = cat.providers.find((p) => p.id === provider);
    if (!prov) throw fieldError('Penyedia layanan tidak valid.', 'provider');

    let val = 0;
    let pkgLabel = '';
    let voucherCode = '';

    if (category === 'ewallet') {
      val = parseAmount(amount, 'Nominal top up');
      if (val < cat.min) {
        throw fieldError(`Minimal top up ${prov.label} adalah Rp ${cat.min.toLocaleString('id-ID')}.`, 'amount');
      }
      pkgLabel = `Top Up ${prov.label}`;
    } else if (category === 'pulsa') {
      const pkg = cat.packages.find((p) => p.id === packageId) || cat.packages.find((p) => p.amount === Number(amount));
      if (!pkg) throw fieldError('Pilih paket nominal pulsa yang tersedia.', 'packageId');
      val = pkg.amount;
      pkgLabel = `${prov.label} ${pkg.label}`;
    } else {
      const pkg = prov.packages.find((p) => p.id === packageId);
      if (!pkg) throw fieldError(`Pilih paket langganan ${prov.label} yang tersedia.`, 'packageId');
      val = pkg.amount;
      pkgLabel = `${prov.label} ${pkg.label}`;
      voucherCode = `VCH-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 8999)}`;
    }

    const adminFee = cat.adminFee;
    const totalDebit = val + adminFee;
    assertDebitAllowed(src, totalDebit, 'amount');

    src.balance -= totalDebit;
    const refCode = `TOP-${Math.floor(100000 + Math.random() * 899999)}`;
    pushTx({
      type: 'debit',
      category: 'topup',
      accountId: src.id,
      product: src.product,
      title: `${pkgLabel} (${cleanTarget})`,
      method: adminFee ? `Top Up Online • Admin Rp ${adminFee.toLocaleString('id-ID')}` : 'Pembelian Digital Online • Gratis Admin',
      amount: totalDebit,
      balanceAfter: src.balance
    });
    save();

    return {
      ...getState(),
      receipt: {
        kind: 'topup',
        modalTitle: category === 'streaming' ? 'Pembelian Streaming Berhasil' : 'Top Up Berhasil',
        refCode,
        fromLabel: `${src.label} (${src.accountNumber})`,
        recipientName: pkgLabel,
        recipientDetail: `${prov.label} • ${cleanTarget}`,
        channelLabel: `${cat.label} Online`,
        amount: val,
        adminFee,
        totalDebit,
        voucherCode
      }
    };
  }

  function openAccount({
    product,
    initialAmount,
    tenorMonths = 12,
    aroMode = 'non-aro',
    giroType = 'perorangan',
    creditType = 'konsumtif',
    npwp = '',
    collateralType = '',
    collateralRef = '',
    sourceAccountId
  }) {
    const val = parseAmount(initialAmount, 'Nominal pembukaan');

    if (product === 'BRISKO') {
      if (val < 100_000) throw new Error('Setoran awal minimal BRISKO adalah Rp 100.000.');
      const src = sourceAccountId ? getAccountOrThrow(sourceAccountId) : null;
      if (src) {
        assertLiquidSource(src);
        assertDebitAllowed(src, val, 'initialAmount');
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
        dailyInterestTotal: 0,
        cycleDays: 0,
        cycleBalanceSum: 0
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
      const safeAro = BRISTO_ARO_MODES[aroMode] ? aroMode : 'non-aro';
      const src = getAccountOrThrow(sourceAccountId);
      assertLiquidSource(src);
      const totalDebit = val + BRISTO_STAMP_FEE;
      assertDebitAllowed(src, totalDebit, 'initialAmount');

      src.balance -= val;
      pushTx({
        type: 'debit',
        category: 'produk',
        accountId: src.id,
        product: 'BRISTO',
        title: `Penempatan Deposito BRISTO ${t} Bln`,
        method: `Debit ${src.accountNumber} (${BRISTO_ARO_MODES[safeAro]})`,
        amount: val,
        balanceAfter: src.balance
      });
      src.balance -= BRISTO_STAMP_FEE;
      pushTx({
        type: 'debit',
        category: 'biaya',
        accountId: src.id,
        product: 'BRISTO',
        title: 'Biaya Meterai Bilyet Deposito BRISTO',
        method: `Bilyet ${t} Bulan (${BRISTO_ARO_MODES[safeAro]})`,
        amount: BRISTO_STAMP_FEE,
        balanceAfter: src.balance
      });

      const dep = {
        id: nextId('acc'),
        product: 'BRISTO',
        label: `Deposito BRISTO ${t} Bulan`,
        accountNumber: makeAccountNumber('220', state.nextSeq),
        balance: val,
        tenorMonths: t,
        rateAnnual: BRISTO_RATES[t],
        aroMode: safeAro,
        maturityTargetAccountId: src.id,
        openedAt: state.simDate,
        maturityDate: addDaysISO(state.simDate, t * 30),
        status: 'Aktif'
      };
      state.accounts.push(dep);
      save();
      return structuredClone(dep);
    }

    if (product === 'BRISGO') {
      const cfg = BRISGO_CONFIG[giroType === 'usaha' ? 'usaha' : 'perorangan'];
      if (val < cfg.minInitial) {
        throw new Error(`Setoran awal minimal Giro BRISGO ${giroType} adalah Rp ${cfg.minInitial.toLocaleString('id-ID')}.`);
      }
      const src = getAccountOrThrow(sourceAccountId);
      assertLiquidSource(src);
      assertDebitAllowed(src, val, 'initialAmount');

      src.balance -= val;
      const giro = {
        id: nextId('acc'),
        product: 'BRISGO',
        label: `Giro ${cfg.label} BRISGO`,
        accountNumber: makeAccountNumber('330', state.nextSeq),
        giroType: giroType === 'usaha' ? 'usaha' : 'perorangan',
        balance: val,
        rateAnnual: cfg.rateAnnual,
        cycleDays: 0,
        cycleBalanceSum: 0,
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

      if (kind === 'konsumtif' && val > 50_000_000) {
        const rawNpwp = String(npwp || (state.customer && state.customer.npwp) || '').trim();
        const npwpDigits = rawNpwp.replace(/\D/g, '');
        if (npwpDigits.length !== 15 && npwpDigits.length !== 16) {
          throw fieldError('Pengajuan BRISKET Konsumtif di atas Rp 50.000.000 wajib melampirkan NPWP (15 atau 16 digit angka).', 'npwp');
        }
        if (state.customer && !state.customer.npwp) state.customer.npwp = rawNpwp;
      }

      let appraisalFee = 0;
      let cleanColType = '';
      let cleanColRef = '';
      if (kind === 'produktif' && val > 100_000_000) {
        cleanColType = String(collateralType || '').trim();
        cleanColRef = String(collateralRef || '').trim();
        if (!cleanColType || cleanColRef.length < 4) {
          throw fieldError('Pengajuan BRISKET Produktif di atas Rp 100.000.000 wajib mengisi jenis dan nomor agunan tambahan (BPKB/SHM).', 'collateralRef');
        }
        appraisalFee = BRISKET_APPRAISAL_FEE;
      }

      const provisi = Math.round(val * cfg.provisiRate);
      const netDisbursement = val - provisi - cfg.adminFee - appraisalFee;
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
        appraisalFee,
        collateralType: cleanColType,
        collateralRef: cleanColRef,
        billingDayCount: 0,
        lateDays: 0,
        lateFeeAccrued: 0,
        status: 'Aktif',
        createdAt: state.simDate
      };
      state.accounts.push(loan);
      const methodParts = [
        `Provisi ${(cfg.provisiRate * 100).toFixed(2)}%`,
        `Admin Rp ${cfg.adminFee.toLocaleString('id-ID')}`
      ];
      if (appraisalFee > 0) {
        methodParts.push(`Taksasi/Notaris Rp ${appraisalFee.toLocaleString('id-ID')} (${cleanColType})`);
      }
      pushTx({
        type: 'credit',
        category: 'produk',
        accountId: dst.id,
        product: 'BRISKET',
        title: `Pencairan Kredit BRISKET ${cfg.label} ${t} Bln`,
        method: methodParts.join(' + '),
        amount: netDisbursement,
        balanceAfter: dst.balance
      });
      save();
      return structuredClone(loan);
    }

    throw new Error('Jenis produk tidak dikenali.');
  }

  function closeAccount({ accountId, targetAccountId } = {}) {
    const acc = getAccountOrThrow(accountId);
    assertLiquidSource(acc);
    const closeFee = CLOSE_FEES[acc.product];
    if (acc.balance < closeFee) {
      throw new Error(`Saldo ${acc.product} tidak mencukupi untuk biaya penutupan rekening sebesar Rp ${closeFee.toLocaleString('id-ID')}.`);
    }

    const payout = acc.balance - closeFee;
    let dst = null;
    if (targetAccountId) {
      dst = getAccountOrThrow(targetAccountId);
      assertLiquidSource(dst);
      if (dst.id === acc.id) {
        throw new Error('Rekening tujuan pencairan sisa saldo tidak boleh sama dengan rekening yang ditutup.');
      }
    }

    acc.balance -= closeFee;
    pushTx({
      type: 'debit',
      category: 'biaya',
      accountId: acc.id,
      product: acc.product,
      title: `Biaya Penutupan Rekening ${acc.product}`,
      method: `Biaya tutup ${acc.accountNumber}`,
      amount: closeFee,
      balanceAfter: acc.balance
    });

    if (payout > 0) {
      if (dst) {
        dst.balance += payout;
        pushTx({
          type: 'debit',
          category: 'produk',
          accountId: acc.id,
          product: acc.product,
          title: `Transfer Sisa Saldo Penutupan ${acc.product}`,
          method: `Ke ${dst.accountNumber}`,
          amount: payout,
          balanceAfter: 0
        });
        pushTx({
          type: 'credit',
          category: 'setor',
          accountId: dst.id,
          product: dst.product,
          title: `Sisa Saldo Penutupan ${acc.accountNumber}`,
          method: `Dari penutupan ${acc.product}`,
          amount: payout,
          balanceAfter: dst.balance
        });
      } else {
        pushTx({
          type: 'debit',
          category: 'produk',
          accountId: acc.id,
          product: acc.product,
          title: `Pencairan Tunai Penutupan ${acc.product}`,
          method: 'Pencairan Tunai di Teller Cabang',
          amount: payout,
          balanceAfter: 0
        });
      }
    }

    acc.balance = 0;
    acc.status = 'Ditutup';
    save();
    return { ...getState(), closedPayout: payout, closeFee, payoutMode: dst ? 'transfer' : 'cash' };
  }

  function earlySettleLoan({ loanAccountId, fromAccountId }) {
    const loan = getAccountOrThrow(loanAccountId);
    if ((loan.product !== 'BRISKET' && loan.product !== 'BRIKIT') || loan.status !== 'Aktif') {
      throw new Error('Pinjaman BRISKET aktif tidak ditemukan.');
    }
    const src = getAccountOrThrow(fromAccountId);
    assertLiquidSource(src);

    const kind = loan.creditType === 'produktif' ? 'produktif' : 'konsumtif';
    const penaltyRate = BRISKET_CONFIG[kind].earlyPenaltyRate;
    const principal = loan.balance;
    const penaltyFee = Math.round(principal * penaltyRate);
    const lateFee = loan.lateFeeAccrued || 0;
    const totalPay = principal + penaltyFee + lateFee;
    assertDebitAllowed(src, totalPay, 'amount');

    src.balance -= totalPay;
    loan.balance = 0;
    loan.remainingInstallments = 0;
    loan.billingDayCount = 0;
    loan.lateDays = 0;
    loan.lateFeeAccrued = 0;
    loan.status = 'Lunas';

    const detailParts = [
      `Pokok Rp ${principal.toLocaleString('id-ID')}`,
      `Penalti ${(penaltyRate * 100).toFixed(1)}% (Rp ${penaltyFee.toLocaleString('id-ID')})`
    ];
    if (lateFee > 0) detailParts.push(`Denda telat Rp ${lateFee.toLocaleString('id-ID')}`);

    pushTx({
      type: 'debit',
      category: 'tagihan',
      accountId: src.id,
      product: src.product,
      title: `Pelunasan Dipercepat BRISKET (${loan.accountNumber})`,
      method: detailParts.join(' + '),
      amount: totalPay,
      balanceAfter: src.balance
    });
    save();
    return {
      ...getState(),
      settlement: { principal, penaltyRate, penaltyFee, lateFee, totalPay }
    };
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
        if (acc.product === 'BRISKO' && acc.status === 'Aktif') {
          acc.cycleDays = (acc.cycleDays || 0) + 1;
          acc.cycleBalanceSum = (acc.cycleBalanceSum || 0) + acc.balance;

          if (acc.balance > 0) {
            const rate = getBriskoRate(acc.balance);
            const gross = acc.balance * (rate / 365);
            const tax = acc.balance > BRISKO_TAX_THRESHOLD ? gross * BRISKO_TAX_RATE : 0;
            const netInterest = gross - tax;
            acc.balance += netInterest;
            acc.dailyInterestTotal = (acc.dailyInterestTotal || 0) + netInterest;

            pushTx({
              type: 'credit',
              category: 'bunga',
              accountId: acc.id,
              product: 'BRISKO',
              title: 'Bunga Harian BRISKO',
              method: tax > 0
                ? `Daily Compounding ${(rate * 100).toFixed(1)}% p.a (net PPh 20%)`
                : `Daily Compounding ${(rate * 100).toFixed(1)}% p.a`,
              amount: netInterest,
              balanceAfter: acc.balance
            });
          }

          if (acc.cycleDays >= 30) {
            const avgBalance = acc.cycleBalanceSum / acc.cycleDays;
            if (avgBalance < BRISKO_FREE_ADMIN_AVG) {
              const adminDebit = Math.min(acc.balance, BRISKO_ADMIN_FEE);
              if (adminDebit > 0) {
                acc.balance -= adminDebit;
                pushTx({
                  type: 'debit',
                  category: 'biaya',
                  accountId: acc.id,
                  product: 'BRISKO',
                  title: 'Biaya Administrasi Bulanan BRISKO',
                  method: 'Rata-rata saldo < Rp 5.000.000 (siklus 30 hari)',
                  amount: adminDebit,
                  balanceAfter: acc.balance
                });
              }
            }
            acc.cycleDays = 0;
            acc.cycleBalanceSum = 0;
          }
        } else if (acc.product === 'BRISTO' && acc.status === 'Aktif' && acc.maturityDate && state.simDate >= acc.maturityDate) {
          const aroMode = acc.aroMode || 'non-aro';
          const gross = acc.balance * acc.rateAnnual * (acc.tenorMonths / 12);
          const tax = acc.balance > 7_500_000 ? gross * 0.2 : 0;
          const netInterest = Math.round(gross - tax);
          const dst = (acc.maturityTargetAccountId
            && state.accounts.find((a) => a.id === acc.maturityTargetAccountId && a.status === 'Aktif' && ['BRISKO', 'BRISGO'].includes(a.product)))
            || state.accounts.find((a) => a.status === 'Aktif' && ['BRISKO', 'BRISGO'].includes(a.product));

          if (aroMode === 'aro-pokok-bunga') {
            acc.balance += netInterest;
            acc.openedAt = state.simDate;
            acc.maturityDate = addDaysISO(state.simDate, acc.tenorMonths * 30);
            pushTx({
              type: 'credit',
              category: 'bunga',
              accountId: acc.id,
              product: 'BRISTO',
              title: `ARO Pokok + Bunga Deposito BRISTO ${acc.tenorMonths} Bln`,
              method: tax > 0 ? 'Perpanjangan otomatis (net PPh 20%)' : 'Perpanjangan otomatis',
              amount: netInterest,
              balanceAfter: acc.balance
            });
          } else if (aroMode === 'aro-pokok' && dst) {
            dst.balance += netInterest;
            acc.openedAt = state.simDate;
            acc.maturityDate = addDaysISO(state.simDate, acc.tenorMonths * 30);
            pushTx({
              type: 'credit',
              category: 'bunga',
              accountId: dst.id,
              product: 'BRISTO',
              title: `Bunga ARO Pokok Deposito BRISTO ${acc.tenorMonths} Bln`,
              method: `Masuk ke ${dst.accountNumber}`,
              amount: netInterest,
              balanceAfter: dst.balance
            });
          } else if (dst) {
            const payout = acc.balance + netInterest;
            acc.status = 'Jatuh Tempo';
            acc.balance = 0;
            dst.balance += payout;
            pushTx({
              type: 'credit',
              category: 'produk',
              accountId: dst.id,
              product: 'BRISTO',
              title: `Pencairan Otomatis Non-ARO BRISTO ${acc.tenorMonths} Bln`,
              method: `Masuk ke ${dst.accountNumber}`,
              amount: payout,
              balanceAfter: dst.balance
            });
          }
        } else if ((acc.product === 'BRISKET' || acc.product === 'BRIKIT') && acc.status === 'Aktif' && acc.remainingInstallments > 0) {
          acc.billingDayCount = (acc.billingDayCount || 0) + 1;
          if (acc.billingDayCount > 30) {
            acc.lateDays = acc.billingDayCount - 30;
            acc.lateFeeAccrued = (acc.lateFeeAccrued || 0) + Math.round(acc.monthlyInstallment * BRISKET_LATE_DAILY_RATE);
          }
        } else if (acc.product === 'BRISGO' && acc.status === 'Aktif') {
          acc.cycleDays = (acc.cycleDays || 0) + 1;
          acc.cycleBalanceSum = (acc.cycleBalanceSum || 0) + acc.balance;

          if (acc.cycleDays >= BRISGO_CYCLE_DAYS) {
            const avgBalance = acc.cycleBalanceSum / acc.cycleDays;
            const cfg = BRISGO_CONFIG[acc.giroType === 'usaha' ? 'usaha' : 'perorangan'];

            if (avgBalance >= BRISGO_MIN_JASA_BALANCE) {
              const rate = acc.rateAnnual ?? cfg.rateAnnual;
              const grossInterest = avgBalance * (rate / 12);
              const tax = avgBalance > BRISGO_TAX_THRESHOLD ? grossInterest * BRISGO_TAX_RATE : 0;
              const netInterest = grossInterest - tax;
              if (netInterest > 0) {
                acc.balance += netInterest;
                pushTx({
                  type: 'credit',
                  category: 'bunga',
                  accountId: acc.id,
                  product: 'BRISGO',
                  title: 'Jasa Giro Bulanan BRISGO',
                  method: tax > 0
                    ? `Rata-rata ${(rate * 100).toFixed(2)}% p.a (net PPh 20%)`
                    : `Rata-rata ${(rate * 100).toFixed(2)}% p.a`,
                  amount: netInterest,
                  balanceAfter: acc.balance
                });
              }
            }

            const adminDebit = Math.min(acc.balance, cfg.adminFee);
            if (adminDebit > 0) {
              acc.balance -= adminDebit;
              pushTx({
                type: 'debit',
                category: 'biaya',
                accountId: acc.id,
                product: 'BRISGO',
                title: 'Biaya Administrasi Bulanan BRISGO',
                method: `Giro ${cfg.label} (siklus 30 hari)`,
                amount: adminDebit,
                balanceAfter: acc.balance
              });
            }

            if (avgBalance < cfg.minBalance) {
              const penaltyDebit = Math.min(acc.balance, cfg.penaltyFee);
              if (penaltyDebit > 0) {
                acc.balance -= penaltyDebit;
                pushTx({
                  type: 'debit',
                  category: 'biaya',
                  accountId: acc.id,
                  product: 'BRISGO',
                  title: 'Penalti Saldo Di Bawah Minimum BRISGO',
                  method: `Rata-rata < Rp ${cfg.minBalance.toLocaleString('id-ID')}`,
                  amount: penaltyDebit,
                  balanceAfter: acc.balance
                });
              }
            }

            acc.cycleDays = 0;
            acc.cycleBalanceSum = 0;
          }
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
    topUp,
    openAccount,
    closeAccount,
    settleDeposit,
    earlySettleLoan,
    simulateDays,
    queryTransactions
  };
}

const api = {
  STORAGE_KEY,
  BRISKO_THRESHOLD,
  BRISKO_MIN_HOLD,
  BRISKO_ADMIN_FEE,
  BRISKO_FREE_ADMIN_AVG,
  BRISKO_CLOSE_FEE,
  BRISKO_TAX_THRESHOLD,
  BRISTO_STAMP_FEE,
  BRISTO_ARO_MODES,
  BRISGO_CONFIG,
  BRISGO_CYCLE_DAYS,
  BRISGO_MIN_JASA_BALANCE,
  BRISGO_TAX_THRESHOLD,
  BRISGO_CLOSE_FEE,
  BRISTO_RATES,
  BRISKET_APPRAISAL_FEE,
  BRISKET_LATE_DAILY_RATE,
  BRISKET_CONFIG,
  BRISKET_MONTHLY_RATE,
  BRISKET_PROVISI_RATE,
  BRISKET_ADMIN_FEE,
  TRANSFER_CHANNELS,
  TOPUP_CATALOG,
  getBriskoRate,
  createStore
};
root.BrismaStore = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

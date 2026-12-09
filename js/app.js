(function () {
  'use strict';

  const { renderIcon } = globalThis.BrismaIcons;
  const {
    createStore,
    getBriskoRate,
    BRISKO_MIN_HOLD,
    BRISTO_STAMP_FEE,
    BRISTO_ARO_MODES,
    BRISGO_CONFIG,
    BRISTO_RATES,
    BRISKET_APPRAISAL_FEE,
    BRISKET_CONFIG,
    TRANSFER_CHANNELS,
    TOPUP_CATALOG
  } = globalThis.BrismaStore;
  const { renderPortfolioBar, renderCashflowChart } = globalThis.BrismaCharts;
  const {
    formatDigitsID,
    parseMoney,
    toTerbilangIDR,
    setMoneyInputValue,
    bindMoneyInput
  } = globalThis.BrismaMoney;

const store = createStore();
const root = document.getElementById('app-root');
const dialog = document.getElementById('confirm-dialog');

const VIEWS = [
  { id: 'ringkasan', label: 'Ringkasan', icon: 'dashboard' },
  { id: 'rekening', label: 'Rekening & Produk', icon: 'wallet' },
  { id: 'setor', label: 'Setor Dana', icon: 'deposit' },
  { id: 'transfer', label: 'Transfer', icon: 'transfer' },
  { id: 'topup', label: 'Top Up', icon: 'topup' },
  { id: 'tagihan', label: 'Bayar Tagihan', icon: 'receipt' },
  { id: 'mutasi', label: 'Riwayat Transaksi', icon: 'history' }
];

const ui = {
  view: getInitialView(),
  mobileNavOpen: false,
  feedback: null,
  toast: null,
  toastSeq: 0,
  transferReceipt: null,
  gateDraft: null,
  mutasiFilter: { search: '', category: 'all', accountId: 'all', page: 1 }
};

function pushToast(title, detail, amount = null) {
  ui.toastSeq += 1;
  const seq = ui.toastSeq;
  ui.toast = { title, detail, amount };
  setTimeout(() => {
    if (ui.toastSeq === seq && ui.toast) {
      ui.toast = null;
      const el = document.getElementById('app-toast');
      if (el) {
        el.classList.add('is-leaving');
        setTimeout(() => {
          if (ui.toastSeq === seq && el.parentNode) el.remove();
        }, 220);
      }
    }
  }, 4500);
}

function getInitialView() {
  const p = new URLSearchParams(location.search).get('view');
  return VIEWS.some((v) => v.id === p) ? p : 'ringkasan';
}

function setView(nextView) {
  ui.view = VIEWS.some((v) => v.id === nextView) ? nextView : 'ringkasan';
  ui.mobileNavOpen = false;
  ui.feedback = null;
  ui.transferReceipt = null;
  const url = new URL(location.href);
  url.searchParams.set('view', ui.view);
  history.replaceState(null, '', url);
  render();
  const mainEl = document.getElementById('app-content');
  if (mainEl) mainEl.focus({ preventScroll: true });
}

function formatIDR(n, hide = false) {
  if (hide) return 'Rp ••••••••';
  return 'Rp ' + Math.round(n).toLocaleString('id-ID');
}

function formatDateID(iso) {
  const [y, m, d] = iso.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${Number(d)} ${months[Number(m) - 1]} ${y}`;
}

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function askConfirm(title, desc, confirmLabel = 'Ya, lanjutkan') {
  return new Promise((resolve) => {
    document.getElementById('dlg-title').textContent = title;
    document.getElementById('dlg-desc').textContent = desc;
    const okBtn = document.getElementById('dlg-ok');
    const cancelBtn = document.getElementById('dlg-cancel');
    okBtn.textContent = confirmLabel;

    const cleanup = (result) => {
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      dialog.removeEventListener('cancel', onDialogCancel);
      if (dialog.open) dialog.close();
      resolve(result);
    };
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onDialogCancel = (e) => { e.preventDefault(); cleanup(false); };

    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    dialog.addEventListener('cancel', onDialogCancel);
    dialog.showModal();
  });
}

function getInitials(name) {
  const parts = String(name || 'NB').trim().split(/\s+/);
  return parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

function brandLogoSVG() {
  return '<img class="brand-logo-img" src="./assets/logo-brisma.png" width="1024" height="1024" alt="">';
}

function renderGate() {
  const st = store.getState();
  const pending = st.pendingOpening;
  const d = ui.gateDraft || {};
  const dc = d.customer || {};
  const prodVal = d.initialProduct || '';
  const giroVal = d.giroType === 'usaha' ? 'usaha' : 'perorangan';

  const productLabel = pending
    ? (pending.initialProduct === 'BRISGO'
      ? `Giro ${pending.giroType === 'usaha' ? 'Usaha' : 'Perorangan'} BRISGO`
      : 'Tabungan Harian BRISKO')
    : '';

  const rightPaneHtml = pending ? `
    <section class="gate-form-pane">
      <h2>Slip Setoran Awal Teller Cabang</h2>
      <p>Setoran awal pembukaan rekening dilakukan secara tatap muka di Teller cabang (tidak melalui pembayaran online).</p>

      <div class="teller-slip"> 
        <div class="teller-slip__head">
          <div>
            <span class="field-opt">Kode Referensi Teller</span>
            <div class="teller-slip__code">${escapeHTML(pending.refCode)}</div>
          </div>
          <span class="status-badge status-badge--warn">${escapeHTML(pending.status)}</span>
        </div>

        <dl class="summary-dl">
          <div class="summary-row"><dt>Nama calon nasabah</dt><dd>${escapeHTML(pending.customer.fullName)}</dd></div>
          <div class="summary-row"><dt>NIK / No. Identitas</dt><dd>${escapeHTML(pending.customer.nik)}</dd></div>
          <div class="summary-row"><dt>Produk pembuka</dt><dd>${escapeHTML(productLabel)}</dd></div>
          <div class="summary-row"><dt>Nominal setoran awal tunai</dt><dd>${escapeHTML(formatIDR(pending.initialDeposit))}</dd></div>
        </dl>

        <p class="field-help">Tunjukkan kode referensi ini kepada petugas Teller cabang saat menyerahkan uang tunai setoran awal. Begitu diverifikasi Teller, rekening akan otomatis aktif terbuka.</p>
      </div>

      <div class="teller-actions">
        <button type="button" id="btn-teller-confirm" class="app-btn app-btn--primary">
          ${renderIcon('check', 16)} Konfirmasi Setoran Diterima Teller
        </button>
        <button type="button" id="btn-teller-cancel" class="app-btn">Kembali &amp; Ubah Data</button>
      </div>
    </section>
  ` : `
    <section class="gate-form-pane">
      <h2>Formulir Pembukaan Rekening Bank</h2>
      <p>Lengkapi data identitas nasabah di bawah, lalu ajukan slip setoran awal tunai ke Teller cabang.</p>

      <form id="register-form" class="app-form" novalidate style="margin-top: var(--space-lg);">
        <div id="gate-feedback" class="form-feedback" aria-live="polite"></div>

        <fieldset class="gate-section">
          <legend>1. Data Identitas Diri</legend>
          <div class="form-row-2">
            <div class="field">
              <label for="reg-name">Nama lengkap</label>
              <input id="reg-name" name="fullName" type="text" autocomplete="name" placeholder="Contoh: Budi Santoso" required value="${escapeHTML(dc.fullName || '')}">
            </div>
            <div class="field">
              <label for="reg-alias">Nama alias / panggilan</label>
              <input id="reg-alias" name="aliasName" type="text" autocomplete="nickname" placeholder="Contoh: Budi" required value="${escapeHTML(dc.aliasName || '')}">
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="reg-nik">NIK / No. Identitas (16 digit)</label>
              <input id="reg-nik" name="nik" type="text" inputmode="numeric" maxlength="16" placeholder="16 digit angka NIK e-KTP" required value="${escapeHTML(dc.nik || '')}">
            </div>
            <div class="field">
              <label for="reg-gender">Jenis kelamin</label>
              <select id="reg-gender" name="gender" required>
                <option value="" ${!dc.gender ? 'selected' : ''}>Pilih jenis kelamin</option>
                <option value="Perempuan" ${dc.gender === 'Perempuan' ? 'selected' : ''}>Perempuan</option>
                <option value="Laki-laki" ${dc.gender === 'Laki-laki' ? 'selected' : ''}>Laki-laki</option>
              </select>
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="reg-bplace">Tempat lahir</label>
              <input id="reg-bplace" name="birthPlace" type="text" placeholder="Contoh: Palembang" required value="${escapeHTML(dc.birthPlace || '')}">
            </div>
            <div class="field">
              <label for="reg-bdate">Tanggal lahir</label>
              <input id="reg-bdate" name="birthDate" type="date" autocomplete="bday" required value="${escapeHTML(dc.birthDate || '')}">
            </div>
          </div>
        </fieldset>

        <fieldset class="gate-section">
          <legend>2. Data Pribadi &amp; Keluarga</legend>
          <div class="form-row-2">
            <div class="field">
              <label for="reg-marital">Status perkawinan</label>
              <select id="reg-marital" name="maritalStatus" required>
                <option value="" ${!dc.maritalStatus ? 'selected' : ''}>Pilih status perkawinan</option>
                <option value="Belum Kawin" ${dc.maritalStatus === 'Belum Kawin' ? 'selected' : ''}>Belum Kawin</option>
                <option value="Kawin" ${dc.maritalStatus === 'Kawin' ? 'selected' : ''}>Kawin</option>
                <option value="Cerai Hidup" ${dc.maritalStatus === 'Cerai Hidup' ? 'selected' : ''}>Cerai Hidup</option>
                <option value="Cerai Mati" ${dc.maritalStatus === 'Cerai Mati' ? 'selected' : ''}>Cerai Mati</option>
              </select>
            </div>
            <div class="field">
              <label for="reg-religion">Agama</label>
              <select id="reg-religion" name="religion" required>
                <option value="" ${!dc.religion ? 'selected' : ''}>Pilih agama</option>
                <option value="Islam" ${dc.religion === 'Islam' ? 'selected' : ''}>Islam</option>
                <option value="Kristen Protestan" ${dc.religion === 'Kristen Protestan' ? 'selected' : ''}>Kristen Protestan</option>
                <option value="Katolik" ${dc.religion === 'Katolik' ? 'selected' : ''}>Katolik</option>
                <option value="Hindu" ${dc.religion === 'Hindu' ? 'selected' : ''}>Hindu</option>
                <option value="Buddha" ${dc.religion === 'Buddha' ? 'selected' : ''}>Buddha</option>
                <option value="Konghucu" ${dc.religion === 'Konghucu' ? 'selected' : ''}>Konghucu</option>
              </select>
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="reg-citizenship">Kewarganegaraan</label>
              <select id="reg-citizenship" name="citizenship" required>
                <option value="" ${!dc.citizenship ? 'selected' : ''}>Pilih kewarganegaraan</option>
                <option value="WNI" ${dc.citizenship === 'WNI' ? 'selected' : ''}>WNI (Warga Negara Indonesia)</option>
                <option value="WNA" ${dc.citizenship === 'WNA' ? 'selected' : ''}>WNA (Warga Negara Asing)</option>
              </select>
            </div>
            <div class="field">
              <label for="reg-edu">Pendidikan terakhir</label>
              <select id="reg-edu" name="education" required>
                <option value="" ${!dc.education ? 'selected' : ''}>Pilih pendidikan terakhir</option>
                <option value="SD" ${dc.education === 'SD' ? 'selected' : ''}>SD</option>
                <option value="SMP" ${dc.education === 'SMP' ? 'selected' : ''}>SMP</option>
                <option value="SMA/SMK" ${dc.education === 'SMA/SMK' ? 'selected' : ''}>SMA / SMK</option>
                <option value="D3" ${dc.education === 'D3' ? 'selected' : ''}>D3</option>
                <option value="S1" ${dc.education === 'S1' ? 'selected' : ''}>S1</option>
                <option value="S2" ${dc.education === 'S2' ? 'selected' : ''}>S2</option>
                <option value="S3" ${dc.education === 'S3' ? 'selected' : ''}>S3</option>
              </select>
            </div>
          </div>

          <div class="field">
            <label for="reg-mother">Nama ibu kandung</label>
            <input id="reg-mother" name="motherName" type="text" placeholder="Nama lengkap ibu kandung" required value="${escapeHTML(dc.motherName || '')}">
          </div>
        </fieldset>

        <fieldset class="gate-section">
          <legend>3. Alamat, Kontak &amp; Pekerjaan</legend>
          <div class="field">
            <label for="reg-address">Alamat tempat tinggal</label>
            <textarea id="reg-address" name="address" rows="2" autocomplete="street-address" placeholder="Jalan, RT/RW, Kelurahan, Kecamatan, Kota" required>${escapeHTML(dc.address || '')}</textarea>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="reg-phone">No. HP aktif</label>
              <input id="reg-phone" name="phone" type="tel" autocomplete="tel" placeholder="Contoh: 081234567890" required value="${escapeHTML(dc.phone || '')}">
            </div>
            <div class="field">
              <label for="reg-email">Email</label>
              <input id="reg-email" name="email" type="email" autocomplete="email" placeholder="Contoh: nama@email.com" required value="${escapeHTML(dc.email || '')}">
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="reg-occupation">Pekerjaan</label>
              <input id="reg-occupation" name="occupation" type="text" placeholder="Contoh: Karyawan Swasta / Wiraswasta" required value="${escapeHTML(dc.occupation || '')}">
            </div>
            <div class="field">
              <label for="reg-npwp">NPWP <span class="field-opt">(Opsional)</span></label>
              <input id="reg-npwp" name="npwp" type="text" placeholder="Opsional, mis. 09.254.294.3-407.000" value="${escapeHTML(dc.npwp || '')}">
            </div>
          </div>
        </fieldset>

        <fieldset class="gate-section">
          <legend>4. Produk Pembuka &amp; Setoran Awal</legend>
          <div class="form-row-2">
            <div class="field">
              <label for="reg-prod">Produk pembuka</label>
              <select id="reg-prod" name="initialProduct" required>
                <option value="" ${!prodVal ? 'selected' : ''}>Pilih produk pembuka</option>
                <option value="BRISKO" ${prodVal === 'BRISKO' ? 'selected' : ''}>Tabungan BRISKO (min. Rp 100 rb)</option>
                <option value="BRISGO" ${prodVal === 'BRISGO' ? 'selected' : ''}>Giro BRISGO (min. Rp 500 rb)</option>
              </select>
            </div>
            <div class="field">
              <label for="reg-amt">Setoran awal tunai di Teller (Rp)</label>
              <input id="reg-amt" name="initialDeposit" type="text" inputmode="numeric" autocomplete="off" data-money-input placeholder="Contoh: 5.000.000" value="${escapeHTML(d.initialDeposit ? formatDigitsID(d.initialDeposit) : '')}" required>
              <span class="field-help money-terbilang" id="reg-amt-help" aria-live="polite">${escapeHTML(d.initialDeposit ? toTerbilangIDR(d.initialDeposit) : 'Masukkan nominal dalam rupiah')}</span>
            </div>
          </div>

          <div class="field" id="reg-giro-wrap" ${prodVal === 'BRISGO' ? '' : 'hidden'}>
            <label for="reg-giro">Jenis Giro BRISGO</label>
            <select id="reg-giro" name="giroType">
              <option value="perorangan" ${giroVal === 'perorangan' ? 'selected' : ''}>Perorangan (setoran awal min. Rp 500 rb)</option>
              <option value="usaha" ${giroVal === 'usaha' ? 'selected' : ''}>Badan usaha (setoran awal min. Rp 1 jt)</option>
            </select>
          </div>
        </fieldset>

        <button type="submit" class="app-btn app-btn--primary">KIRIM</button>
      </form>
    </section>
  `;

  root.innerHTML = `
    <main id="app-content" tabindex="-1" class="gate-shell">
      <div class="gate-frame">
        <section class="gate-brand">
          <div>
            <div class="gate-wordmark-row">
              ${brandLogoSVG()}
              <span class="wordmark">BRISMA BANK</span>
            </div>
            <h1>Portal Aplikasi Nasabah</h1>
            <p>Pembukaan rekening awal tersedia untuk Tabungan BRISKO dan Giro BRISGO dengan setoran awal langsung via Teller cabang.</p>
            <ul class="gate-points">
              <li>${renderIcon('check', 16)} Setoran awal dilakukan tatap muka di Teller cabang</li>
              <li>${renderIcon('check', 16)} Rekening otomatis aktif begitu Teller menerima setoran</li>
              <li>${renderIcon('check', 16)} Deposito BRISTO &amp; Kredit BRISKET tersedia setelah rekening aktif</li>
            </ul>
          </div>

          <div class="gate-demo-box">
            <a class="gate-back" href="./index.html">
              ${renderIcon('chevronLeft', 16)} Kembali ke Website Publik
            </a>
          </div>
        </section>

        ${rightPaneHtml}
      </div>
    </main>
  `;

  if (pending) {
    document.getElementById('btn-teller-confirm').addEventListener('click', () => {
      ui.gateDraft = null;
      store.confirmTellerDeposit();
      const msg = 'Setoran awal berhasil diterima Teller cabang. Rekening Anda telah aktif!';
      ui.feedback = { type: 'success', message: msg };
      pushToast('Rekening Berhasil Dibuka', msg, pending.initialDeposit);
      render();
    });
    document.getElementById('btn-teller-cancel').addEventListener('click', () => {
      ui.gateDraft = pending;
      store.cancelPendingOpening();
      render();
    });
    return;
  }

  const regProd = document.getElementById('reg-prod');
  const regGiroWrap = document.getElementById('reg-giro-wrap');
  regProd.addEventListener('change', () => {
    if (regGiroWrap) regGiroWrap.hidden = regProd.value !== 'BRISGO';
  });

  bindMoneyInput(document.getElementById('reg-amt'), document.getElementById('reg-amt-help'));

  const regForm = document.getElementById('register-form');
  regForm.addEventListener('input', (ev) => clearFieldInvalid(ev.target));
  regForm.addEventListener('change', (ev) => clearFieldInvalid(ev.target));
  regForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(regForm);
    try {
      store.submitOpeningApplication({
        fullName: fd.get('fullName'),
        aliasName: fd.get('aliasName'),
        nik: fd.get('nik'),
        gender: fd.get('gender'),
        birthPlace: fd.get('birthPlace'),
        birthDate: fd.get('birthDate'),
        maritalStatus: fd.get('maritalStatus'),
        religion: fd.get('religion'),
        citizenship: fd.get('citizenship'),
        education: fd.get('education'),
        motherName: fd.get('motherName'),
        address: fd.get('address'),
        phone: fd.get('phone'),
        email: fd.get('email'),
        occupation: fd.get('occupation'),
        npwp: fd.get('npwp'),
        initialProduct: fd.get('initialProduct'),
        initialDeposit: parseMoney(fd.get('initialDeposit')),
        giroType: fd.get('giroType')
      });
      render();
    } catch (err) {
      const target = (err.field && regForm.querySelector(`[name="${err.field}"]`))
        || (/nama/i.test(err.message) ? document.getElementById('reg-name') : document.getElementById('reg-amt'));
      showFormError(regForm, err.message, target);
    }
  });
}

function clearFieldInvalid(el) {
  if (el && el.hasAttribute && el.hasAttribute('aria-invalid')) {
    el.removeAttribute('aria-invalid');
  }
}

function showFormError(form, message, fieldEl) {
  const fb = form.querySelector('.form-feedback');
  if (fb) {
    if (!fb.id) fb.id = `${form.id || 'form'}-feedback`;
    fb.className = 'form-feedback is-error';
    fb.setAttribute('role', 'alert');
    fb.textContent = message;
  }
  if (fieldEl) {
    fieldEl.setAttribute('aria-invalid', 'true');
    if (fb && fb.id) fieldEl.setAttribute('aria-describedby', fb.id);
    fieldEl.focus();
  }
}

function renderLedgerRows(items, hideBalances) {
  return items.map((tx) => {
    const sign = tx.type === 'credit' ? '+' : '-';
    const cls = tx.type === 'credit' ? 'amt-credit' : 'amt-debit';
    return `
      <tr>
        <td class="num">${escapeHTML(formatDateID(tx.date))}</td>
        <td>
          <strong>${escapeHTML(tx.title)}</strong>
        </td>
        <td>${escapeHTML(tx.product)}</td>
        <td>${escapeHTML(tx.method)}</td>
        <td>
          <span class="status-badge status-badge--ok">
            ${renderIcon('check', 14)} ${escapeHTML(tx.status)}
          </span>
        </td>
        <td class="num ${cls}">${sign}${escapeHTML(formatIDR(tx.amount, hideBalances))}</td>
      </tr>
    `;
  }).join('');
}

function renderRingkasan(st) {
  const activeSavings = st.accounts.filter((a) => a.status === 'Aktif' && ['BRISKO', 'BRISTO', 'BRISGO'].includes(a.product));
  const totalSavings = activeSavings.reduce((s, a) => s + a.balance, 0);
  const briskoAcc = st.accounts.find((a) => a.product === 'BRISKO' && a.status === 'Aktif');
  const activeRate = briskoAcc ? (getBriskoRate(briskoAcc.balance) * 100).toFixed(1) + '% p.a' : 'Belum aktif';
  const latest = st.transactions.slice(0, 5);

  return `
    <div class="dash-row-top">
      <section class="panel">
        <div class="panel-head">
          <h2>Total Saldo Simpanan</h2>
        </div>
        <div class="balance-figure">${escapeHTML(formatIDR(totalSavings, st.hideBalances))}</div>
        <p class="balance-sub">Suku bunga BRISKO aktif saat ini: <strong>${activeRate}</strong></p>

        <dl class="summary-dl" style="margin-top: var(--space-md);">
          <div class="summary-row">
            <dt>Rekening aktif</dt>
            <dd>${st.accounts.filter((a) => a.status === 'Aktif').length} produk</dd>
          </div>
          <div class="summary-row">
            <dt>Akumulasi bunga harian</dt>
            <dd>${escapeHTML(formatIDR(briskoAcc ? briskoAcc.dailyInterestTotal || 0 : 0, st.hideBalances))}</dd>
          </div>
        </dl>

        <div class="quick-actions">
          <button type="button" class="app-btn app-btn--primary" data-goto="setor">${renderIcon('deposit', 16)} Setor Dana</button>
          <button type="button" class="app-btn" data-goto="transfer">${renderIcon('transfer', 16)} Transfer</button>
          <button type="button" class="app-btn" data-goto="tagihan">${renderIcon('receipt', 16)} Bayar Tagihan</button>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <h2>Kartu Debit BRISMA</h2>
          <button type="button" class="app-btn" data-goto="rekening">${renderIcon('plus', 16)} Kelola</button>
        </div>
        <figure class="vcard-figure">
          <div class="brisma-card" role="img" aria-label="Kartu Debit BRISMA Prioritas milik ${escapeHTML(st.customer.fullName)}">
            <div class="brisma-card__top">
              <span class="brisma-card__brand">BRISMA PRIORITAS</span>
              <span class="brisma-card__type">DEBIT</span>
            </div>
            <div class="brisma-card__chip-row" aria-hidden="true">
              <svg width="38" height="28" viewBox="0 0 38 28" fill="none">
                <rect x="0.75" y="0.75" width="36.5" height="26.5" rx="4.5" fill="#d9b56c" stroke="#f0d79c" stroke-width="1.2"/>
                <path d="M12 1v26M26 1v26M1 10h11M26 10h11M1 18h11M26 18h11M12 14h14" stroke="#7d5c24" stroke-width="1"/>
              </svg>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#e6c687" stroke-width="1.8" stroke-linecap="round">
                <path d="M6.5 8.5a5.5 5.5 0 0 1 0 7"/>
                <path d="M10 6a9 9 0 0 1 0 12"/>
                <path d="M13.5 3.5a12.5 12.5 0 0 1 0 17"/>
              </svg>
            </div>
            <div class="brisma-card__number">${escapeHTML(st.hideBalances ? '•••• •••• •••• ' + st.customer.cardNumber.slice(-4) : st.customer.cardNumber)}</div>
            <div class="brisma-card__bottom">
              <div class="brisma-card__meta">
                <span class="brisma-card__label">Pemegang Kartu</span>
                <span class="brisma-card__val">${escapeHTML(st.customer.fullName.toUpperCase())}</span>
              </div>
              <div class="brisma-card__meta brisma-card__meta--right">
                <span class="brisma-card__label">Berlaku Hingga</span>
                <span class="brisma-card__val">${escapeHTML(st.customer.cardExpiry)}</span>
              </div>
            </div>
          </div>
        </figure>
        <dl class="summary-dl" style="margin-top: var(--space-md);">
          <div class="summary-row">
            <dt>Nomor kartu</dt>
            <dd>${escapeHTML(st.hideBalances ? '•••• •••• •••• ' + st.customer.cardNumber.slice(-4) : st.customer.cardNumber)}</dd>
          </div>
          <div class="summary-row">
            <dt>Pemegang</dt>
            <dd>${escapeHTML(st.customer.fullName)}</dd>
          </div>
          <div class="summary-row">
            <dt>Berlaku hingga</dt>
            <dd>${escapeHTML(st.customer.cardExpiry)}</dd>
          </div>
        </dl>
      </section>

      <section class="panel">
        <div class="panel-head">
          <h2>Proporsi Simpanan</h2>
        </div>
        ${renderPortfolioBar(st.accounts, st.hideBalances)}
      </section>
    </div>

    <div class="dash-row-bottom">
      <section class="panel">
        <div class="panel-head">
          <h2>Arus Dana Masuk dan Keluar</h2>
        </div>
        ${renderCashflowChart(st.transactions, st.hideBalances)}
      </section>

      <section class="panel">
        <div class="panel-head">
          <h2>Transaksi Terakhir</h2>
          <button type="button" class="app-btn" data-goto="mutasi">Lihat semua transaksi</button>
        </div>
        ${latest.length ? `
          <div class="app-table-wrap">
            <table class="ledger-table">
              <thead>
                <tr>
                  <th scope="col">Tanggal</th>
                  <th scope="col">Keterangan</th>
                  <th scope="col">Produk</th>
                  <th scope="col">Metode</th>
                  <th scope="col">Status</th>
                  <th scope="col">Nominal</th>
                </tr>
              </thead>
              <tbody>
                ${renderLedgerRows(latest, st.hideBalances)}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="empty-state">
            ${renderIcon('history', 24)}
            <p>Belum ada riwayat transaksi pada akun ini.</p>
            <button type="button" class="app-btn app-btn--primary" data-goto="setor">Setor Dana Pertama</button>
          </div>
        `}
      </section>
    </div>
  `;
}

function renderRekening(st) {
  const liquidAccounts = st.accounts.filter((a) => a.status === 'Aktif' && ['BRISKO', 'BRISGO'].includes(a.product));
  const sourceOptions = liquidAccounts
    .map((a) => `<option value="${a.id}">${escapeHTML(a.label)} (${escapeHTML(a.accountNumber)}), ${escapeHTML(formatIDR(a.balance, st.hideBalances))}</option>`)
    .join('');

  const accountCards = st.accounts.map((acc) => {
    let extra = `No. Rekening ${acc.accountNumber}`;
    if (acc.product === 'BRISKO') {
      extra += `, Bunga aktif ${(getBriskoRate(acc.balance) * 100).toFixed(1)}% p.a, Saldo mengendap ${formatIDR(BRISKO_MIN_HOLD)}, Siklus ${acc.cycleDays || 0}/30 hari`;
    } else if (acc.product === 'BRISGO') {
      const cfg = BRISGO_CONFIG[acc.giroType === 'usaha' ? 'usaha' : 'perorangan'];
      const rate = acc.rateAnnual ?? cfg.rateAnnual;
      extra += `, Jasa giro ${(rate * 100).toFixed(2)}% p.a, Admin ${formatIDR(cfg.adminFee)}/bln (Min. ${formatIDR(cfg.minBalance)}), Siklus ${acc.cycleDays || 0}/30 hari`;
    } else if (acc.product === 'BRISTO') {
      const aroText = BRISTO_ARO_MODES[acc.aroMode || 'non-aro'] || 'Non-ARO';
      extra += `, Bunga ${(acc.rateAnnual * 100).toFixed(1)}% p.a, ${aroText}, Jatuh tempo ${formatDateID(acc.maturityDate)}`;
    } else if (acc.product === 'BRISKET' || acc.product === 'BRIKIT') {
      const lateText = acc.lateFeeAccrued > 0
        ? `, Telat ${acc.lateDays} hari (Denda ${formatIDR(acc.lateFeeAccrued, st.hideBalances)})`
        : '';
      extra += `, Sisa ${acc.remainingInstallments} dari ${acc.tenorMonths} bln, Cicilan ${formatIDR(acc.monthlyInstallment, st.hideBalances)}/bln${lateText}`;
    }

    let actions = '';
    if (acc.status === 'Aktif' && ['BRISKO', 'BRISGO'].includes(acc.product)) {
      const closeLabel = acc.product === 'BRISKO' ? 'Tutup Rekening (Biaya Rp 25 rb)' : 'Tutup Rekening (Biaya Rp 50 rb)';
      actions = `
        <button type="button" class="app-btn" data-goto="setor">Setor ke Rekening</button>
        <button type="button" class="app-btn app-btn--danger" data-close="${acc.id}">${closeLabel}</button>
      `;
    } else if (acc.status === 'Aktif' && acc.product === 'BRISTO') {
      if (liquidAccounts.length) {
        actions = `
          <button type="button" class="app-btn" data-settle="mature" data-id="${acc.id}">Simulasi Jatuh Tempo</button>
          <button type="button" class="app-btn app-btn--danger" data-settle="break" data-id="${acc.id}">Break Awal (Penalti 0,5%)</button>
        `;
      } else {
        actions = `<span class="field-help">Buka Tabungan BRISKO atau Giro BRISGO terlebih dahulu untuk tujuan pencairan deposito.</span>`;
      }
    } else if (acc.status === 'Aktif' && (acc.product === 'BRISKET' || acc.product === 'BRIKIT')) {
      const kind = acc.creditType === 'produktif' ? 'produktif' : 'konsumtif';
      const penPct = (BRISKET_CONFIG[kind].earlyPenaltyRate * 100).toFixed(1).replace('.', ',');
      actions = `<button type="button" class="app-btn" data-goto="tagihan">Bayar Angsuran</button>`
        + (liquidAccounts.length
          ? `<button type="button" class="app-btn app-btn--danger" data-early-settle="${acc.id}">Lunasi Dipercepat (Penalti ${penPct}%)</button>`
          : '');
    }

    return `
      <div class="account-item">
        <div>
          <h3>${escapeHTML(acc.label)}</h3>
          <p>${escapeHTML(extra)}</p>
        </div>
        <div class="account-item__bal">
          <strong>${escapeHTML(formatIDR(acc.balance, st.hideBalances))}</strong>
          ${acc.status !== 'Aktif' ? `<span class="status-badge ${acc.status === 'Lunas' ? 'status-badge--ok' : 'status-badge--warn'}">${escapeHTML(acc.status)}</span>` : ''}
        </div>
        ${actions ? `<div class="account-item__actions">${actions}</div>` : ''}
      </div>
    `;
  }).join('');

  const c = st.customer || {};
  const maskedNik = c.nik
    ? (st.hideBalances ? `${c.nik.slice(0, 4)}••••••••${c.nik.slice(-4)}` : c.nik)
    : '-';
  const ttlText = c.birthPlace || c.birthDate
    ? `${c.birthPlace || '-'}${c.birthDate ? `, ${formatDateID(c.birthDate)}` : ''}`
    : '-';

  return `
    <div class="two-col-work">
      <div class="rekening-stack">
        <section class="panel">
          <div class="panel-head">
            <h2>Daftar Rekening &amp; Produk Aktif</h2>
          </div>
          <div class="account-rows">${accountCards}</div>
        </section>

        <section class="panel">
          <div class="panel-head">
            <h2>Data Profil Nasabah</h2>
            <span class="topbar-meta">${escapeHTML(c.cif || '-')}</span>
          </div>
          <dl class="summary-dl">
            <div class="summary-row"><dt>Nama lengkap</dt><dd>${escapeHTML(c.fullName || '-')}</dd></div>
            <div class="summary-row"><dt>Nama alias / panggilan</dt><dd>${escapeHTML(c.aliasName || '-')}</dd></div>
            <div class="summary-row"><dt>NIK / No. Identitas</dt><dd>${escapeHTML(maskedNik)}</dd></div>
            <div class="summary-row"><dt>Jenis kelamin</dt><dd>${escapeHTML(c.gender || '-')}</dd></div>
            <div class="summary-row"><dt>Tempat, tanggal lahir</dt><dd>${escapeHTML(ttlText)}</dd></div>
            <div class="summary-row"><dt>Status perkawinan</dt><dd>${escapeHTML(c.maritalStatus || '-')}</dd></div>
            <div class="summary-row"><dt>Agama</dt><dd>${escapeHTML(c.religion || '-')}</dd></div>
            <div class="summary-row"><dt>Kewarganegaraan</dt><dd>${escapeHTML(c.citizenship || '-')}</dd></div>
            <div class="summary-row"><dt>Pendidikan terakhir</dt><dd>${escapeHTML(c.education || '-')}</dd></div>
            <div class="summary-row"><dt>Nama ibu kandung</dt><dd>${escapeHTML(st.hideBalances && c.motherName ? '••••••••' : (c.motherName || '-'))}</dd></div>
            <div class="summary-row"><dt>Alamat tempat tinggal</dt><dd>${escapeHTML(c.address || '-')}</dd></div>
            <div class="summary-row"><dt>No. HP aktif</dt><dd>${escapeHTML(c.phone || '-')}</dd></div>
            <div class="summary-row"><dt>Email</dt><dd>${escapeHTML(c.email || '-')}</dd></div>
            <div class="summary-row"><dt>Pekerjaan</dt><dd>${escapeHTML(c.occupation || '-')}</dd></div>
            <div class="summary-row"><dt>NPWP (opsional)</dt><dd>${escapeHTML(c.npwp || 'Tidak diisi')}</dd></div>
          </dl>
        </section>
      </div>

      <section class="panel panel--tinted">
        <div class="panel-head">
          <h2>Buka Rekening / Ajukan Produk</h2>
        </div>
        <p class="balance-sub">Formulir ringkas tanpa unggah dokumen persyaratan.</p>

        <form id="open-product-form" class="app-form" novalidate style="margin-top: var(--space-md);">
          ${renderFeedbackBanner()}

          <div class="field">
            <label for="open-prod">Pilih produk</label>
            <select id="open-prod" name="product">
              <option value="BRISKO">Tabungan BRISKO (min. Rp 100 rb)</option>
              <option value="BRISTO">Deposito BRISTO (min. Rp 1 jt)</option>
              <option value="BRISGO">Giro BRISGO (min. Rp 500 rb)</option>
              <option value="BRISKET">Kredit Digital BRISKET (Produktif &amp; Konsumtif)</option>
            </select>
          </div>

          <div class="field" id="open-src-wrap">
            <label for="open-src" id="open-src-label">Rekening sumber dana / pencairan</label>
            <select id="open-src" name="sourceAccountId">${sourceOptions}</select>
          </div>

          <div class="field">
            <label for="open-amt" id="open-amt-label">Nominal pembukaan (Rp)</label>
            <input id="open-amt" name="initialAmount" type="text" inputmode="numeric" autocomplete="off" data-money-input placeholder="Contoh: 5.000.000" value="" required>
            <span class="field-help money-terbilang" id="open-amt-help" aria-live="polite">Masukkan nominal dalam rupiah</span>
          </div>

          <div class="field" id="open-tenor-field" hidden>
            <label for="open-tenor" id="open-tenor-label">Jangka waktu</label>
            <select id="open-tenor" name="tenorMonths">
              <option value="3">3 bulan (5,5% p.a)</option>
              <option value="6">6 bulan (6,0% p.a)</option>
              <option value="9">9 bulan (6,5% p.a)</option>
              <option value="12" selected>12 bulan (7,0% p.a)</option>
            </select>
          </div>

          <div class="field" id="open-aro-field" hidden>
            <label for="open-aro">Instruksi jatuh tempo (ARO / Non-ARO)</label>
            <select id="open-aro" name="aroMode">
              <option value="non-aro">Non-ARO (Cair otomatis ke rekening penampung)</option>
              <option value="aro-pokok">ARO Pokok Saja (Bunga cair, pokok perpanjang otomatis)</option>
              <option value="aro-pokok-bunga">ARO Pokok + Bunga (Semua digulung otomatis)</option>
            </select>
          </div>

          <div class="field" id="open-giro-field" hidden>
            <label for="open-giro">Tipe giro</label>
            <select id="open-giro" name="giroType">
              <option value="perorangan">Perorangan (min. Rp 500.000)</option>
              <option value="usaha">Badan usaha (min. Rp 1.000.000)</option>
            </select>
          </div>

          <div class="field" id="open-credit-field" hidden>
            <label for="open-credit-type">Jenis kredit BRISKET</label>
            <select id="open-credit-type" name="creditType">
              <option value="produktif">Kredit Produktif (Modal Usaha, 0,75%/bln)</option>
              <option value="konsumtif">Kredit Konsumtif (Multiguna, 0,95%/bln)</option>
            </select>
          </div>

          <div class="field" id="open-npwp-field" hidden>
            <label for="open-npwp">NPWP (Wajib untuk Konsumtif &gt; Rp 50 jt)</label>
            <input id="open-npwp" name="npwp" type="text" placeholder="15 atau 16 digit, mis. 09.254.294.3-407.000" value="${escapeHTML(c.npwp || '')}">
          </div>

          <div id="open-collateral-field" hidden>
            <div class="form-row-2">
              <div class="field">
                <label for="open-col-type">Jenis agunan (&gt; Rp 100 jt)</label>
                <select id="open-col-type" name="collateralType">
                  <option value="BPKB Kendaraan">BPKB Kendaraan</option>
                  <option value="SHM / SHGB">SHM / SHGB Properti</option>
                </select>
              </div>
              <div class="field">
                <label for="open-col-ref">Nomor / Keterangan agunan</label>
                <input id="open-col-ref" name="collateralRef" type="text" placeholder="Mis. SHM No. 04512 / BPKB B 1234">
              </div>
            </div>
            <span class="field-help">Plafon Produktif di atas Rp 100 jt wajib agunan tambahan dan dikenakan biaya taksasi/notaris Rp 500.000.</span>
          </div>

          <div id="open-preview" class="summary-dl"></div>

          <button type="submit" id="open-submit" class="app-btn app-btn--primary">Proses Pembukaan</button>
        </form>
      </section>
    </div>
  `;
}

function renderNoLiquidEmpty(title) {
  return `
    <section class="panel">
      <div class="panel-head">
        <h2>${title}</h2>
      </div>
      <div class="empty-state">
        ${renderIcon('wallet', 24)}
        <p>Anda belum memiliki rekening Tabungan BRISKO atau Giro BRISGO aktif untuk melakukan transaksi ini.</p>
        <button type="button" class="app-btn app-btn--primary" data-goto="rekening">Buka Tabungan BRISKO</button>
      </div>
    </section>
  `;
}

function renderSetor(st) {
  const liquid = st.accounts.filter((a) => a.status === 'Aktif' && ['BRISKO', 'BRISGO'].includes(a.product));
  if (!liquid.length) return renderNoLiquidEmpty('Setor Dana / Menabung');
  const options = liquid
    .map((a) => `<option value="${a.id}">${escapeHTML(a.label)} (${escapeHTML(a.accountNumber)}), ${escapeHTML(formatIDR(a.balance, st.hideBalances))}</option>`)
    .join('');

  return `
    <div class="two-col-work">
      <section class="panel">
        <div class="panel-head">
          <h2>Setor Dana / Menabung</h2>
        </div>

        <form id="deposit-form" class="app-form" novalidate>
          ${renderFeedbackBanner()}

          <div class="field">
            <label for="dep-acc">Rekening tujuan</label>
            <select id="dep-acc" name="accountId">${options}</select>
          </div>

          <div class="field">
            <label for="dep-amt">Nominal setoran (Rp)</label>
            <input id="dep-amt" name="amount" type="text" inputmode="numeric" autocomplete="off" data-money-input value="5.000.000" required>
            <span class="field-help money-terbilang" id="dep-amt-help" aria-live="polite">Lima juta rupiah</span>
            <div class="preset-row">
              <button type="button" class="preset-btn" data-fill-amt="500000">Rp 500 rb</button>
              <button type="button" class="preset-btn" data-fill-amt="5000000">Rp 5 jt</button>
              <button type="button" class="preset-btn" data-fill-amt="25000000">Rp 25 jt</button>
            </div>
          </div>

          <div class="field">
            <label>Pilih metode pembayaran</label>
            <div class="method-grid">
              <div class="method-option">
                <input type="radio" name="method" id="m-va" value="Virtual Account BCA" checked>
                <label for="m-va">${renderIcon('bank', 16)} Virtual Account</label>
              </div>
              <div class="method-option">
                <input type="radio" name="method" id="m-qris" value="QRIS Instan">
                <label for="m-qris">${renderIcon('qr', 16)} QRIS Instan</label>
              </div>
              <div class="method-option">
                <input type="radio" name="method" id="m-bifast" value="Transfer BI-FAST">
                <label for="m-bifast">${renderIcon('transfer', 16)} BI-FAST</label>
              </div>
            </div>
          </div>

          <button type="submit" class="app-btn app-btn--primary">Setor Sekarang</button>
        </form>
      </section>

      <aside class="panel panel--tinted">
        <div class="panel-head">
          <h3>Dampak Setoran ke Bunga BRISKO</h3>
        </div>
        <div id="deposit-preview" class="summary-dl"></div>
      </aside>
    </div>
  `;
}

function renderTransfer(st) {
  const liquid = st.accounts.filter((a) => a.status === 'Aktif' && ['BRISKO', 'BRISGO'].includes(a.product));
  if (!liquid.length) return renderNoLiquidEmpty('Transfer Dana');
  const srcOptions = liquid
    .map((a) => `<option value="${a.id}">${escapeHTML(a.label)} (${escapeHTML(a.accountNumber)}), ${escapeHTML(formatIDR(a.balance, st.hideBalances))}</option>`)
    .join('');

  return `
    <div class="two-col-work">
      <section class="panel">
        <div class="panel-head">
          <h2>Transfer Dana Online</h2>
        </div>

        <form id="transfer-form" class="app-form" novalidate>
          ${renderFeedbackBanner()}

          <div class="form-row-2">
            <div class="field">
              <label for="tf-type">Jenis transfer</label>
              <select id="tf-type" name="toType">
                <option value="external">Antarbank (Bank Lain)</option>
                <option value="internal">Sesama Bank BRISMA</option>
              </select>
            </div>

            <div class="field">
              <label for="tf-from">Dari rekening</label>
              <select id="tf-from" name="fromAccountId">${srcOptions}</select>
            </div>
          </div>

          <div id="tf-internal-wrap" class="app-form" hidden>
            <div class="field">
              <label for="tf-int-mode">Tujuan sesama BRISMA</label>
              <select id="tf-int-mode" name="internalMode">
                <option value="own">Rekening BRISMA Milik Sendiri</option>
                <option value="other">Rekening BRISMA Nasabah Lain</option>
              </select>
            </div>

            <div id="tf-int-own-wrap" class="field">
              <label for="tf-to-int">Ke rekening BRISMA tujuan</label>
              <select id="tf-to-int" name="toAccountId">${srcOptions}</select>
            </div>

            <div id="tf-int-other-wrap" class="form-row-2" hidden>
              <div class="field">
                <label for="tf-brisma-acc">Nomor rekening BRISMA tujuan</label>
                <input id="tf-brisma-acc" name="brismaAccountNumber" type="text" placeholder="Contoh: 110-880210-44">
              </div>
              <div class="field">
                <label for="tf-brisma-name">Nama penerima BRISMA</label>
                <input id="tf-brisma-name" name="brismaRecipientName" type="text" placeholder="Nama pemilik rekening">
              </div>
            </div>
          </div>

          <div id="tf-ext-wrap" class="app-form">
            <div class="field">
              <label>Layanan transfer antarbank (Online)</label>
              <div class="method-grid">
                <div class="method-option method-option--stack">
                  <input type="radio" name="channel" id="ch-bifast" value="BIFAST" checked>
                  <label for="ch-bifast">
                    <span>BI-FAST</span>
                    <span class="method-sub">&lt; Rp 100 jt • Admin Rp 2.500</span>
                  </label>
                </div>
                <div class="method-option method-option--stack">
                  <input type="radio" name="channel" id="ch-skn" value="SKN">
                  <label for="ch-skn">
                    <span>SKN</span>
                    <span class="method-sub">100 jt – 500 jt • Admin Rp 20 rb</span>
                  </label>
                </div>
                <div class="method-option method-option--stack">
                  <input type="radio" name="channel" id="ch-rtgs" value="RTGS">
                  <label for="ch-rtgs">
                    <span>RTGS</span>
                    <span class="method-sub">500 jt – 1 M • Admin Rp 30 rb</span>
                  </label>
                </div>
              </div>
            </div>

            <div class="form-row-2">
              <div class="field">
                <label for="tf-bank">Bank tujuan</label>
                <select id="tf-bank" name="targetBank">
                  <option value="Bank Mandiri">Bank Mandiri</option>
                  <option value="BCA">BCA</option>
                  <option value="BRI">BRI</option>
                  <option value="BNI">BNI</option>
                  <option value="BSI">BSI</option>
                  <option value="CIMB Niaga">CIMB Niaga</option>
                </select>
              </div>
              <div class="field">
                <label for="tf-accnum">Nomor rekening tujuan</label>
                <input id="tf-accnum" name="targetAccountNumber" type="text" value="133009812345" required>
              </div>
            </div>

            <div class="field">
              <label for="tf-name">Nama penerima</label>
              <input id="tf-name" name="targetName" type="text" value="CV Mitra Sejahtera" required>
            </div>
          </div>

          <div class="field">
            <label for="tf-amt">Nominal transfer (Rp)</label>
            <input id="tf-amt" name="amount" type="text" inputmode="numeric" autocomplete="off" data-money-input value="1.000.000" required>
            <span class="field-help money-terbilang" id="tf-amt-help" aria-live="polite">Satu juta rupiah</span>
          </div>

          <div id="tf-preview" class="summary-dl"></div>

          <button type="submit" class="app-btn app-btn--primary">Kirim Transfer Online</button>
        </form>
      </section>

      <aside class="panel panel--tinted">
        <div class="panel-head">
          <h3>Cara Transfer &amp; Ketentuan</h3>
        </div>

        <ol class="transfer-guide">
          <li><strong>Sesama Bank BRISMA:</strong> Pilih jenis <em>Sesama Bank BRISMA</em>, tentukan rekening sendiri atau nomor rekening BRISMA lain, masukkan nominal min. Rp 10.000, lalu kirim. <strong>Gratis biaya admin.</strong></li>
          <li><strong>Antarbank Online:</strong> Pilih <em>Antarbank (Bank Lain)</em>, pilih layanan sesuai nominal (<strong>BI-FAST</strong>, <strong>SKN</strong>, atau <strong>RTGS</strong>), isi bank serta rekening tujuan, lalu kirim.</li>
        </ol>

        <dl class="summary-dl">
          <div class="summary-row"><dt>Saluran transfer</dt><dd>Online Real-Time</dd></div>
          <div class="summary-row"><dt>Sesama Bank BRISMA</dt><dd>Min. Rp 10.000 • Gratis (Rp 0)</dd></div>
          <div class="summary-row"><dt>BI-FAST (Antarbank)</dt><dd>&lt; Rp 100 jt • Admin Rp 2.500</dd></div>
          <div class="summary-row"><dt>SKN (Kliring)</dt><dd>Rp 100 jt – Rp 500 jt • Admin Rp 20.000</dd></div>
          <div class="summary-row"><dt>RTGS</dt><dd>Rp 500 jt – Rp 1 Miliar • Admin Rp 30.000</dd></div>
          <div class="summary-row"><dt>Validasi saldo</dt><dd>Saldo rekening dicek otomatis</dd></div>
        </dl>
      </aside>
    </div>
  `;
}

function renderTopUp(st) {
  const liquid = st.accounts.filter((a) => a.status === 'Aktif' && ['BRISKO', 'BRISGO'].includes(a.product));
  if (!liquid.length) return renderNoLiquidEmpty('Top Up & Pembelian Digital');
  const srcOptions = liquid
    .map((a) => `<option value="${a.id}">${escapeHTML(a.label)} (${escapeHTML(a.accountNumber)}), ${escapeHTML(formatIDR(a.balance, st.hideBalances))}</option>`)
    .join('');

  const ewPresets = TOPUP_CATALOG.ewallet.presets
    .map((amt) => `<button type="button" class="preset-btn" data-topup-amt="${amt}">Rp ${(amt / 1000).toLocaleString('id-ID')} rb</button>`)
    .join('');

  return `
    <div class="two-col-work">
      <section class="panel">
        <div class="panel-head">
          <h2>Top Up &amp; Pembelian Digital</h2>
        </div>

        <form id="topup-form" class="app-form" novalidate>
          ${renderFeedbackBanner()}

          <div class="field">
            <label>Pilih kategori pembelian</label>
            <div class="method-grid">
              <div class="method-option">
                <input type="radio" name="category" id="top-cat-ewallet" value="ewallet" checked>
                <label for="top-cat-ewallet">${renderIcon('wallet', 16)} E-Wallet</label>
              </div>
              <div class="method-option">
                <input type="radio" name="category" id="top-cat-pulsa" value="pulsa">
                <label for="top-cat-pulsa">${renderIcon('phone', 16)} Pulsa</label>
              </div>
              <div class="method-option">
                <input type="radio" name="category" id="top-cat-streaming" value="streaming">
                <label for="top-cat-streaming">${renderIcon('tv', 16)} Streaming</label>
              </div>
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label for="top-provider" id="top-provider-label">Pilih dompet digital</label>
              <select id="top-provider" name="provider"></select>
            </div>
            <div class="field">
              <label for="top-target" id="top-target-label">Nomor HP E-Wallet</label>
              <input id="top-target" name="targetNumber" type="text" value="081234567890" required>
            </div>
          </div>

          <div id="top-ewallet-wrap" class="field">
            <label for="top-amt">Nominal top up (Rp)</label>
            <input id="top-amt" name="amount" type="text" inputmode="numeric" autocomplete="off" data-money-input value="100.000" required>
            <span class="field-help money-terbilang" id="top-amt-help" aria-live="polite">Seratus ribu rupiah</span>
            <div class="preset-row">${ewPresets}</div>
          </div>

          <div id="top-pkg-wrap" class="field" hidden>
            <label for="top-pkg" id="top-pkg-label">Pilih nominal paket</label>
            <select id="top-pkg" name="packageId"></select>
          </div>

          <div class="field">
            <label for="top-from">Bayar dari rekening</label>
            <select id="top-from" name="fromAccountId">${srcOptions}</select>
          </div>

          <div id="top-preview" class="summary-dl"></div>

          <button type="submit" class="app-btn app-btn--primary">Proses Top Up Online</button>
        </form>
      </section>

      <aside class="panel panel--tinted">
        <div class="panel-head">
          <h3>Layanan &amp; Biaya Top Up</h3>
        </div>
        <dl class="summary-dl">
          <div class="summary-row"><dt>E-Wallet (ShopeePay, DANA)</dt><dd>Min. Rp 10.000 • Admin Rp 1.000</dd></div>
          <div class="summary-row"><dt>Pulsa Reguler (All Operator)</dt><dd>Rp 15 rb – Rp 200 rb • Admin Rp 1.500</dd></div>
          <div class="summary-row"><dt>Netflix (Mobile – Premium)</dt><dd>Rp 54 rb – Rp 186 rb • Gratis Admin</dd></div>
          <div class="summary-row"><dt>Disney+ Hotstar</dt><dd>Rp 65 rb – Rp 799 rb • Gratis Admin</dd></div>
          <div class="summary-row"><dt>Voucher Streaming</dt><dd>Otomatis terbit di resi &amp; mutasi</dd></div>
        </dl>
      </aside>
    </div>
  `;
}

function renderTagihan(st) {
  const liquid = st.accounts.filter((a) => a.status === 'Aktif' && ['BRISKO', 'BRISGO'].includes(a.product));
  if (!liquid.length) return renderNoLiquidEmpty('Bayar Tagihan');
  const loans = st.accounts.filter((a) => a.status === 'Aktif' && (a.product === 'BRISKET' || a.product === 'BRIKIT'));
  const srcOptions = liquid
    .map((a) => `<option value="${a.id}">${escapeHTML(a.label)} (${escapeHTML(a.accountNumber)}), ${escapeHTML(formatIDR(a.balance, st.hideBalances))}</option>`)
    .join('');

  const loanOptions = loans
    .map((l) => {
      const due = l.monthlyInstallment + (l.lateFeeAccrued || 0);
      const lateSuffix = l.lateFeeAccrued > 0 ? ` + Denda ${formatIDR(l.lateFeeAccrued)}` : '';
      return `<option value="${l.id}" data-amt="${due}" data-ref="${l.accountNumber}">${escapeHTML(l.label)}, Total ${escapeHTML(formatIDR(due))}${escapeHTML(lateSuffix)}</option>`;
    })
    .join('');

  return `
    <div class="two-col-work">
      <section class="panel">
        <div class="panel-head">
          <h2>Bayar Tagihan</h2>
        </div>

        <form id="bill-form" class="app-form" novalidate>
          ${renderFeedbackBanner()}

          <div class="field">
            <label>Pilih jenis tagihan</label>
            <div class="method-grid">
              <div class="method-option">
                <input type="radio" name="category" id="b-pln" value="PLN" checked>
                <label for="b-pln">${renderIcon('pln', 16)} Listrik PLN</label>
              </div>
              <div class="method-option">
                <input type="radio" name="category" id="b-pulsa" value="Pulsa">
                <label for="b-pulsa">${renderIcon('phone', 16)} Pulsa &amp; Data</label>
              </div>
              <div class="method-option">
                <input type="radio" name="category" id="b-wifi" value="Internet">
                <label for="b-wifi">${renderIcon('wifi', 16)} Internet Wi-Fi</label>
              </div>
              <div class="method-option">
                <input type="radio" name="category" id="b-pdam" value="PDAM">
                <label for="b-pdam">${renderIcon('pdam', 16)} Air PDAM</label>
              </div>
              <div class="method-option">
                <input type="radio" name="category" id="b-edu" value="Pendidikan">
                <label for="b-edu">${renderIcon('education', 16)} Pendidikan</label>
              </div>
              ${loans.length ? `
                <div class="method-option">
                  <input type="radio" name="category" id="b-brisket" value="BRISKET">
                  <label for="b-brisket">${renderIcon('card', 16)} Angsuran BRISKET</label>
                </div>
              ` : ''}
            </div>
          </div>

          <div class="field" id="bill-edu-wrap" hidden>
            <label for="bill-edu-inst">Nama sekolah / universitas</label>
            <input id="bill-edu-inst" name="eduInstitution" type="text" placeholder="Contoh: Universitas Sriwijaya / SMA Negeri 1">
          </div>

          ${loans.length ? `
            <div class="field" id="bill-loan-wrap" hidden>
              <label for="bill-loan-id">Pilih pinjaman BRISKET</label>
              <select id="bill-loan-id" name="brisketAccountId">${loanOptions}</select>
            </div>
          ` : ''}

          <div class="form-row-2">
            <div class="field">
              <label for="bill-ref" id="bill-ref-label">Nomor pelanggan / ID</label>
              <input id="bill-ref" name="customerRef" type="text" value="538190024112" required>
            </div>
            <div class="field">
              <label for="bill-amt">Nominal bayar (Rp)</label>
              <input id="bill-amt" name="amount" type="text" inputmode="numeric" autocomplete="off" data-money-input value="350.000" required>
              <span class="field-help money-terbilang" id="bill-amt-help" aria-live="polite">Tiga ratus lima puluh ribu rupiah</span>
            </div>
          </div>

          <div class="field">
            <label for="bill-from">Bayar dari rekening</label>
            <select id="bill-from" name="fromAccountId">${srcOptions}</select>
          </div>

          <button type="submit" class="app-btn app-btn--primary">Bayar Tagihan</button>
        </form>
      </section>

      <aside class="panel panel--tinted">
        <div class="panel-head">
          <h3>Status Pinjaman BRISKET</h3>
        </div>
        ${loans.length ? `
          <dl class="summary-dl">
            ${loans.map((l) => `
              <div class="summary-row">
                <dt>${escapeHTML(l.accountNumber)} (${l.remainingInstallments}x sisa${l.lateFeeAccrued > 0 ? ` • Telat ${l.lateDays} hr` : ''})</dt>
                <dd>${escapeHTML(formatIDR(l.monthlyInstallment + (l.lateFeeAccrued || 0), st.hideBalances))}</dd>
              </div>
            `).join('')}
          </dl>
        ` : `
          <div class="empty-state">
            ${renderIcon('card', 24)}
            <p>Anda belum memiliki pinjaman BRISKET aktif.</p>
            <button type="button" class="app-btn" data-goto="rekening">Ajukan BRISKET</button>
          </div>
        `}
      </aside>
    </div>
  `;
}

function renderMutasi(st) {
  const res = store.queryTransactions({
    search: ui.mutasiFilter.search,
    category: ui.mutasiFilter.category,
    accountId: ui.mutasiFilter.accountId,
    page: ui.mutasiFilter.page,
    pageSize: 8
  });

  const accOpts = st.accounts
    .map((a) => `<option value="${a.id}" ${ui.mutasiFilter.accountId === a.id ? 'selected' : ''}>${escapeHTML(a.label)} (${escapeHTML(a.accountNumber)})</option>`)
    .join('');

  return `
    <section class="panel">
      <div class="panel-head">
        <h2>Riwayat Transaksi Lengkap</h2>
        <span class="topbar-meta">${res.total} transaksi ditemukan</span>
      </div>

      <div class="filter-toolbar">
        <div class="search-box">
          ${renderIcon('search', 16)}
          <input id="mut-search" type="search" placeholder="Cari keterangan, metode, atau tanggal..." value="${escapeHTML(ui.mutasiFilter.search)}" aria-label="Cari riwayat transaksi">
        </div>

        <select id="mut-cat" aria-label="Filter kategori transaksi">
          <option value="all" ${ui.mutasiFilter.category === 'all' ? 'selected' : ''}>Semua kategori</option>
          <option value="setor" ${ui.mutasiFilter.category === 'setor' ? 'selected' : ''}>Setoran dana</option>
          <option value="bunga" ${ui.mutasiFilter.category === 'bunga' ? 'selected' : ''}>Bunga &amp; Jasa Giro</option>
          <option value="biaya" ${ui.mutasiFilter.category === 'biaya' ? 'selected' : ''}>Biaya &amp; Penalti</option>
          <option value="transfer" ${ui.mutasiFilter.category === 'transfer' ? 'selected' : ''}>Transfer</option>
          <option value="topup" ${ui.mutasiFilter.category === 'topup' ? 'selected' : ''}>Top Up &amp; Streaming</option>
          <option value="tagihan" ${ui.mutasiFilter.category === 'tagihan' ? 'selected' : ''}>Bayar tagihan</option>
          <option value="produk" ${ui.mutasiFilter.category === 'produk' ? 'selected' : ''}>Pembukaan / pencairan produk</option>
        </select>

        <select id="mut-acc" aria-label="Filter rekening">
          <option value="all">Semua rekening</option>
          ${accOpts}
        </select>
      </div>

      ${res.items.length ? `
        <div class="app-table-wrap">
          <table class="ledger-table">
            <thead>
              <tr>
                <th scope="col">Tanggal</th>
                <th scope="col">Keterangan</th>
                <th scope="col">Produk</th>
                <th scope="col">Metode</th>
                <th scope="col">Status</th>
                <th scope="col">Nominal</th>
              </tr>
            </thead>
            <tbody>
              ${renderLedgerRows(res.items, st.hideBalances)}
            </tbody>
          </table>
        </div>

        <div class="pagination-bar">
          <span>Halaman ${res.page} dari ${res.totalPages}</span>
          <div style="display:flex; gap: var(--space-xs);">
            <button type="button" class="app-btn app-btn--icon" id="mut-prev" ${res.page <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">${renderIcon('chevronLeft', 16)}</button>
            <button type="button" class="app-btn app-btn--icon" id="mut-next" ${res.page >= res.totalPages ? 'disabled' : ''} aria-label="Halaman berikutnya">${renderIcon('chevronRight', 16)}</button>
          </div>
        </div>
      ` : st.transactions.length === 0 ? `
        <div class="empty-state">
          ${renderIcon('history', 24)}
          <p>Belum ada riwayat transaksi pada akun ini.</p>
          <button type="button" class="app-btn app-btn--primary" data-goto="setor">Setor Dana Pertama</button>
        </div>
      ` : `
        <div class="empty-state">
          ${renderIcon('search', 24)}
          <p>Tidak ada transaksi yang cocok dengan filter saat ini.</p>
          <button type="button" class="app-btn" id="mut-clear">Reset Filter</button>
        </div>
      `}
    </section>
  `;
}

function renderFeedbackBanner() {
  if (!ui.feedback) return `<div class="form-feedback" aria-live="polite"></div>`;
  if (ui.feedback.type === 'error') {
    return `<div class="form-feedback is-error" role="status" aria-live="polite">${escapeHTML(ui.feedback.message)}</div>`;
  }
  return `<div class="form-feedback is-success" role="status" aria-live="polite">${renderIcon('check', 16)} <span>${escapeHTML(ui.feedback.message)}</span></div>`;
}

function renderTransferPopup() {
  const r = ui.transferReceipt;
  if (!r) return '';
  return `
    <div id="transfer-popup" class="tx-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="tx-modal-title">
      <div class="tx-modal">
        <div class="tx-modal__head">
          <div class="tx-modal__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle class="toast-ring" cx="12" cy="12" r="10"/>
              <path class="toast-check" d="m8 12.5 2.8 2.8 5.4-5.6"/>
            </svg>
          </div>
          <h2 id="tx-modal-title">${escapeHTML(r.modalTitle || 'Transfer Online Berhasil')}</h2>
          <p>Transaksi telah diproses melalui layanan <strong>${escapeHTML(r.channelLabel)}</strong>.</p>
        </div>

        <dl class="summary-dl">
          <div class="summary-row"><dt>No. Referensi</dt><dd>${escapeHTML(r.refCode)}</dd></div>
          <div class="summary-row"><dt>Dari rekening</dt><dd>${escapeHTML(r.fromLabel)}</dd></div>
          <div class="summary-row"><dt>${r.kind === 'topup' ? 'Produk / Paket' : 'Penerima'}</dt><dd>${escapeHTML(r.recipientName)}</dd></div>
          <div class="summary-row"><dt>Tujuan</dt><dd>${escapeHTML(r.recipientDetail)}</dd></div>
          <div class="summary-row"><dt>Nominal</dt><dd>${escapeHTML(formatIDR(r.amount))}</dd></div>
          <div class="summary-row"><dt>Biaya admin</dt><dd>${r.adminFee ? escapeHTML(formatIDR(r.adminFee)) : 'Gratis (Rp 0)'}</dd></div>
          <div class="summary-row"><dt>Total didebit</dt><dd>${escapeHTML(formatIDR(r.totalDebit))}</dd></div>
          ${r.voucherCode ? `<div class="summary-row"><dt>Kode voucher</dt><dd><strong>${escapeHTML(r.voucherCode)}</strong></dd></div>` : ''}
          ${r.note ? `<div class="summary-row"><dt>Berita acara</dt><dd>${escapeHTML(r.note)}</dd></div>` : ''}
        </dl>

        <div class="tx-modal__actions">
          <button type="button" id="btn-close-tx-modal" class="app-btn app-btn--primary">Tutup Resi</button>
        </div>
      </div>
    </div>
  `;
}

function renderToast() {
  if (!ui.toast) return '';
  return `
    <div id="app-toast" class="app-toast" role="status" aria-live="polite">
      <div class="app-toast__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <circle class="toast-ring" cx="12" cy="12" r="10"/>
          <path class="toast-check" d="m8 12.5 2.8 2.8 5.4-5.6"/>
        </svg>
      </div>
      <div class="app-toast__body">
        <strong>${escapeHTML(ui.toast.title)}</strong>
        <p>${escapeHTML(ui.toast.detail)}</p>
        ${ui.toast.amount ? `<span class="app-toast__amt">${escapeHTML(formatIDR(ui.toast.amount))}</span>` : ''}
      </div>
      <button type="button" class="app-toast__close" id="btn-toast-close" aria-label="Tutup notifikasi">
        ${renderIcon('x', 16)}
      </button>
      <span class="app-toast__bar" aria-hidden="true"></span>
    </div>
  `;
}

function renderWorkspace() {
  const st = store.getState();
  const activeNav = VIEWS.find((v) => v.id === ui.view) || VIEWS[0];

  let viewHtml = '';
  if (ui.view === 'ringkasan') viewHtml = renderRingkasan(st);
  else if (ui.view === 'rekening') viewHtml = renderRekening(st);
  else if (ui.view === 'setor') viewHtml = renderSetor(st);
  else if (ui.view === 'transfer') viewHtml = renderTransfer(st);
  else if (ui.view === 'topup') viewHtml = renderTopUp(st);
  else if (ui.view === 'tagihan') viewHtml = renderTagihan(st);
  else viewHtml = renderMutasi(st);

  root.innerHTML = `
    <div class="app-shell" id="app-shell">
      <button type="button" id="mobile-nav-backdrop" class="app-backdrop${ui.mobileNavOpen ? ' is-open' : ''}" aria-label="Tutup menu navigasi" tabindex="-1"></button>
      <aside id="app-sidebar" class="app-sidebar${ui.mobileNavOpen ? ' is-open' : ''}" aria-label="Menu aplikasi nasabah">
        <div class="sidebar-head">
          <a class="sidebar-brand" href="./app.html">
            ${brandLogoSVG()}
            <span class="wordmark">BRISMA App</span>
          </a>
          <button type="button" id="btn-nav-close" class="sidebar-close" aria-label="Tutup menu">
            ${renderIcon('x', 18)}
          </button>
        </div>

        <div class="sidebar-profile">
          <div class="avatar-initials">${escapeHTML(getInitials(st.customer.fullName))}</div>
          <div class="profile-meta">
            <strong>${escapeHTML(st.customer.fullName)}</strong>
            <span>${escapeHTML(st.customer.cif)}</span>
          </div>
        </div>

        <nav aria-label="Navigasi aplikasi">
          <ul class="sidebar-nav">
            ${VIEWS.map((v) => `
              <li>
                <button type="button" data-nav="${v.id}" ${v.id === ui.view ? 'aria-current="page"' : ''}>
                  ${renderIcon(v.icon, 20)}
                  <span>${v.label}</span>
                </button>
              </li>
            `).join('')}
          </ul>
        </nav>

        <div class="sidebar-footer">
          <a class="sidebar-util" href="./index.html">
            ${renderIcon('globe', 20)}
            <span>Website Publik</span>
          </a>
          <button type="button" class="sidebar-util" id="btn-logout">
            ${renderIcon('logout', 20)}
            <span>Keluar Simulasi</span>
          </button>
        </div>
      </aside>

      <div class="app-main">
        <header class="app-topbar">
          <div class="topbar-left">
            <button type="button" id="btn-nav-toggle" class="app-btn app-btn--icon mobile-menu-btn" aria-label="Buka menu navigasi" aria-expanded="${ui.mobileNavOpen ? 'true' : 'false'}" aria-controls="app-sidebar">
              ${renderIcon('menu', 18)}
            </button>
            <div class="topbar-title">
              <h1>${activeNav.label}</h1>
              <div class="topbar-meta">Tanggal simulasi ${escapeHTML(formatDateID(st.simDate))} (Hari ke-${st.dayCount})</div>
            </div>
          </div>

          <div class="topbar-actions">
            <button type="button" class="app-btn app-btn--icon" id="btn-toggle-bal" aria-label="${st.hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}" title="${st.hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}">
              ${renderIcon(st.hideBalances ? 'eyeOff' : 'eye', 16)}
            </button>
            <button type="button" class="app-btn app-btn--sim" id="btn-sim-1">
              ${renderIcon('calendar', 16)} Simulasi +1 Hari
            </button>
            <button type="button" class="app-btn" id="btn-sim-7">
              +7 Hari
            </button>
            <button type="button" class="app-btn" id="btn-sim-30">
              +30 Hari
            </button>
            <button type="button" class="app-btn" id="btn-reset-demo">
              ${renderIcon('reset', 16)} Reset Demo
            </button>
          </div>
        </header>

        <main id="app-content" tabindex="-1" class="app-workspace">
          ${viewHtml}
        </main>
      </div>
    </div>
    ${renderToast()}
    ${renderTransferPopup()}
  `;

  bindWorkspaceEvents(st);
}

function runSimulatedAction(fn) {
  const shell = document.getElementById('app-shell');
  if (shell) shell.classList.add('is-loading');
  setTimeout(() => {
    fn();
    render();
  }, 140);
}

function bindWorkspaceEvents(st) {
  const txPopup = document.getElementById('transfer-popup');
  const closeTxModalBtn = document.getElementById('btn-close-tx-modal');
  if (closeTxModalBtn) {
    closeTxModalBtn.addEventListener('click', () => {
      ui.transferReceipt = null;
      render();
    });
    closeTxModalBtn.focus();
  }
  if (txPopup) {
    txPopup.addEventListener('click', (e) => {
      if (e.target === txPopup) {
        ui.transferReceipt = null;
        render();
      }
    });
    txPopup.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        ui.transferReceipt = null;
        render();
      }
    });
  }

  const closeToast = document.getElementById('btn-toast-close');
  if (closeToast) {
    closeToast.addEventListener('click', () => {
      ui.toastSeq += 1;
      ui.toast = null;
      const el = document.getElementById('app-toast');
      if (el) {
        el.classList.add('is-leaving');
        setTimeout(() => { if (el.parentNode) el.remove(); }, 220);
      }
    });
  }

  const navToggleBtn = document.getElementById('btn-nav-toggle');
  const navCloseBtn = document.getElementById('btn-nav-close');
  const navBackdrop = document.getElementById('mobile-nav-backdrop');
  const navSidebar = document.getElementById('app-sidebar');
  const appShellEl = document.getElementById('app-shell');

  const setMobileNav = (open) => {
    ui.mobileNavOpen = Boolean(open);
    if (navSidebar) {
      if (ui.mobileNavOpen) navSidebar.classList.add('is-open');
      else navSidebar.classList.remove('is-open');
    }
    if (navBackdrop) {
      if (ui.mobileNavOpen) navBackdrop.classList.add('is-open');
      else navBackdrop.classList.remove('is-open');
    }
    if (navToggleBtn) {
      navToggleBtn.setAttribute('aria-expanded', ui.mobileNavOpen ? 'true' : 'false');
    }
  };

  if (navToggleBtn) navToggleBtn.addEventListener('click', () => setMobileNav(!ui.mobileNavOpen));
  if (navCloseBtn) navCloseBtn.addEventListener('click', () => setMobileNav(false));
  if (navBackdrop) navBackdrop.addEventListener('click', () => setMobileNav(false));
  if (appShellEl) {
    appShellEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && ui.mobileNavOpen) {
        setMobileNav(false);
        if (navToggleBtn) navToggleBtn.focus();
      }
    });
  }

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => setView(btn.dataset.nav));
  });
  document.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => setView(btn.dataset.goto));
  });

  document.getElementById('btn-logout').addEventListener('click', () => {
    ui.mobileNavOpen = false;
    ui.toastSeq += 1;
    ui.toast = null;
    ui.transferReceipt = null;
    ui.feedback = null;
    store.logout();
    render();
  });

  document.getElementById('btn-toggle-bal').addEventListener('click', () => {
    store.toggleHideBalances();
    render();
  });

  document.getElementById('btn-sim-1').addEventListener('click', () => {
    runSimulatedAction(() => {
      store.simulateDays(1);
      ui.feedback = { type: 'success', message: 'Simulasi maju 1 hari selesai. Bunga harian BRISKO (net PPh 20% bila > Rp 7,5 jt) tercatat di riwayat transaksi.' };
    });
  });

  document.getElementById('btn-sim-7').addEventListener('click', () => {
    runSimulatedAction(() => {
      store.simulateDays(7);
      ui.feedback = { type: 'success', message: 'Simulasi maju 7 hari selesai. Bunga berbunga harian BRISKO tercatat di riwayat transaksi.' };
    });
  });

  document.getElementById('btn-sim-30').addEventListener('click', () => {
    runSimulatedAction(() => {
      store.simulateDays(30);
      ui.feedback = {
        type: 'success',
        message: 'Simulasi maju 30 hari selesai. Bunga BRISKO & admin bulanan, siklus Giro BRISGO, jatuh tempo/ARO BRISTO, serta evaluasi angsuran BRISKET tercatat.'
      };
      pushToast('Simulasi +30 Hari Selesai', 'Penyelesaian bulanan tercatat di riwayat transaksi.');
    });
  });

  document.getElementById('btn-reset-demo').addEventListener('click', async () => {
    const ok = await askConfirm(
      'Reset Data Demo',
      'Seluruh perubahan saldo, rekening baru, dan mutasi akan dikembalikan ke data awal simulasi. Lanjutkan?',
      'Reset Sekarang'
    );
    if (ok) {
      store.resetDemo();
      ui.transferReceipt = null;
      ui.feedback = null;
      render();
    }
  });

  if (ui.view === 'setor') bindSetorView(st);
  else if (ui.view === 'rekening') bindRekeningView(st);
  else if (ui.view === 'transfer') bindTransferView();
  else if (ui.view === 'topup') bindTopUpView();
  else if (ui.view === 'tagihan') bindTagihanView();
  else if (ui.view === 'mutasi') bindMutasiView();
}

function bindSetorView(st) {
  const form = document.getElementById('deposit-form');
  if (!form) return;
  const accSel = document.getElementById('dep-acc');
  const amtIn = document.getElementById('dep-amt');
  const amtHelp = document.getElementById('dep-amt-help');
  const prev = document.getElementById('deposit-preview');

  const updatePreview = () => {
    const acc = st.accounts.find((a) => a.id === accSel.value);
    const val = parseMoney(amtIn.value);
    if (!acc) return;
    const nextBal = acc.balance + val;
    if (acc.product === 'BRISKO') {
      const curRate = (getBriskoRate(acc.balance) * 100).toFixed(1);
      const nextRate = (getBriskoRate(nextBal) * 100).toFixed(1);
      prev.innerHTML = `
        <div class="summary-row"><dt>Saldo saat ini</dt><dd>${escapeHTML(formatIDR(acc.balance, st.hideBalances))}</dd></div>
        <div class="summary-row"><dt>Suku bunga sekarang</dt><dd>${curRate}% p.a</dd></div>
        <div class="summary-row"><dt>Saldo setelah setor</dt><dd>${escapeHTML(formatIDR(nextBal, st.hideBalances))}</dd></div>
        <div class="summary-row"><dt>Suku bunga setelah setor</dt><dd>${nextRate}% p.a</dd></div>
      `;
    } else {
      prev.innerHTML = `
        <div class="summary-row"><dt>Saldo giro saat ini</dt><dd>${escapeHTML(formatIDR(acc.balance, st.hideBalances))}</dd></div>
        <div class="summary-row"><dt>Saldo setelah setor</dt><dd>${escapeHTML(formatIDR(nextBal, st.hideBalances))}</dd></div>
      `;
    }
  };

  bindMoneyInput(amtIn, amtHelp, updatePreview);
  form.querySelectorAll('[data-fill-amt]').forEach((b) => {
    b.addEventListener('click', () => {
      setMoneyInputValue(amtIn, amtHelp, b.dataset.fillAmt);
      clearFieldInvalid(amtIn);
      updatePreview();
    });
  });
  form.addEventListener('input', (ev) => clearFieldInvalid(ev.target));
  accSel.addEventListener('change', updatePreview);
  updatePreview();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const amt = parseMoney(fd.get('amount'));
    try {
      store.deposit({
        accountId: fd.get('accountId'),
        amount: amt,
        method: fd.get('method'),
        channelDetail: fd.get('method')
      });
      const msg = `Setoran sebesar ${formatIDR(amt)} melalui ${fd.get('method')} berhasil masuk ke rekening.`;
      ui.feedback = { type: 'success', message: msg };
      pushToast('Setoran Dana Berhasil', `Masuk ke rekening via ${fd.get('method')}`, amt);
      render();
    } catch (err) {
      showFormError(form, err.message, amtIn);
    }
  });
}

function bindRekeningView(st) {
  const hasLiquid = st.accounts.some((a) => a.status === 'Aktif' && ['BRISKO', 'BRISGO'].includes(a.product));

  document.querySelectorAll('[data-settle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mode = btn.dataset.settle;
      const depId = btn.dataset.id;
      const target = st.accounts.find((a) => a.status === 'Aktif' && ['BRISKO', 'BRISGO'].includes(a.product));
      if (!target) return;
      if (mode === 'break') {
        const ok = await askConfirm(
          'Pencairan Awal Deposito BRISTO',
          'Mencairkan deposito sebelum jatuh tempo mengenakan penalti 0,5% dari pokok dan bunga berjalan tidak dibayarkan. Lanjutkan?',
          'Cairkan Awal'
        );
        if (!ok) return;
      }
      try {
        store.settleDeposit({ depositAccountId: depId, targetAccountId: target.id, mode });
        const settleMsg = mode === 'break' ? 'Deposito dicairkan lebih awal dengan penalti 0,5%.' : 'Deposito jatuh tempo telah dicairkan beserta bunga bersih.';
        ui.feedback = { type: 'success', message: settleMsg };
        pushToast('Pencairan Deposito Berhasil', settleMsg);
        render();
      } catch (err) {
        ui.feedback = { type: 'error', message: err.message };
        render();
      }
    });
  });

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const accId = btn.dataset.close;
      const acc = st.accounts.find((a) => a.id === accId);
      if (!acc) return;
      const fee = acc.product === 'BRISKO' ? 25_000 : 50_000;
      const otherLiquid = st.accounts.find((a) => a.id !== accId && a.status === 'Aktif' && ['BRISKO', 'BRISGO'].includes(a.product));
      const payout = Math.max(0, acc.balance - fee);
      const payoutDesc = otherLiquid
        ? `Sisa saldo sebesar ${formatIDR(payout)} akan dipindahkan ke ${otherLiquid.label} (${otherLiquid.accountNumber}).`
        : `Karena ini rekening simpanan cair terakhir, sisa saldo sebesar ${formatIDR(payout)} akan dicairkan tunai via simulasi.`;
      const ok = await askConfirm(
        `Tutup Rekening ${acc.product}`,
        `Penutupan ${acc.label} (${acc.accountNumber}) dikenakan biaya administrasi penutupan ${formatIDR(fee)}. ${payoutDesc} Lanjutkan?`,
        'Tutup Rekening'
      );
      if (!ok) return;
      try {
        const res = store.closeAccount({ accountId: accId, targetAccountId: otherLiquid ? otherLiquid.id : undefined });
        const msg = res.payoutMode === 'transfer'
          ? `${acc.label} berhasil ditutup. Sisa saldo ${formatIDR(res.closedPayout)} dipindahkan ke rekening aktif lain.`
          : `${acc.label} berhasil ditutup. Sisa saldo ${formatIDR(res.closedPayout)} dicairkan tunai via simulasi.`;
        ui.feedback = { type: 'success', message: msg };
        pushToast('Penutupan Rekening Berhasil', msg, res.closedPayout);
        render();
      } catch (err) {
        ui.feedback = { type: 'error', message: err.message };
        render();
      }
    });
  });

  document.querySelectorAll('[data-early-settle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const loanId = btn.dataset.earlySettle;
      const loan = st.accounts.find((a) => a.id === loanId);
      const src = st.accounts.find((a) => a.status === 'Aktif' && ['BRISKO', 'BRISGO'].includes(a.product));
      if (!loan || !src) return;
      const kind = loan.creditType === 'produktif' ? 'produktif' : 'konsumtif';
      const penRate = BRISKET_CONFIG[kind].earlyPenaltyRate;
      const penFee = Math.round(loan.balance * penRate);
      const lateFee = loan.lateFeeAccrued || 0;
      const totalPay = loan.balance + penFee + lateFee;
      const ok = await askConfirm(
        'Pelunasan Dipercepat BRISKET',
        `Sisa pokok ${formatIDR(loan.balance)} + penalti ${(penRate * 100).toFixed(1)}% (${formatIDR(penFee)})${lateFee > 0 ? ` + denda telat ${formatIDR(lateFee)}` : ''} = total ${formatIDR(totalPay)} akan didebit dari ${src.label} (${src.accountNumber}). Lanjutkan?`,
        'Lunasi Sekarang'
      );
      if (!ok) return;
      try {
        store.earlySettleLoan({ loanAccountId: loanId, fromAccountId: src.id });
        const msg = `Pinjaman ${loan.accountNumber} lunas dipercepat sebesar ${formatIDR(totalPay)}.`;
        ui.feedback = { type: 'success', message: msg };
        pushToast('Pelunasan Dipercepat Berhasil', msg, totalPay);
        render();
      } catch (err) {
        ui.feedback = { type: 'error', message: err.message };
        render();
      }
    });
  });

  const form = document.getElementById('open-product-form');
  const prodSel = document.getElementById('open-prod');
  const srcWrap = document.getElementById('open-src-wrap');
  const amtIn = document.getElementById('open-amt');
  const amtHelp = document.getElementById('open-amt-help');
  const tenorField = document.getElementById('open-tenor-field');
  const tenorSel = document.getElementById('open-tenor');
  const aroField = document.getElementById('open-aro-field');
  const giroField = document.getElementById('open-giro-field');
  const creditField = document.getElementById('open-credit-field');
  const creditSel = document.getElementById('open-credit-type');
  const npwpField = document.getElementById('open-npwp-field');
  const collateralField = document.getElementById('open-collateral-field');
  const srcLabel = document.getElementById('open-src-label');
  const amtLabel = document.getElementById('open-amt-label');
  const submitBtn = document.getElementById('open-submit');
  const prev = document.getElementById('open-preview');

  const syncFormUI = () => {
    const p = prodSel.value;
    const cKind = creditSel ? (creditSel.value === 'produktif' ? 'produktif' : 'konsumtif') : 'konsumtif';
    const cCfg = BRISKET_CONFIG[cKind];
    if (p === 'BRISKET') {
      const curAmt = parseMoney(amtIn.value);
      if (curAmt > 0 && (curAmt < cCfg.min || curAmt > cCfg.max)) {
        setMoneyInputValue(amtIn, amtHelp, cKind === 'produktif' ? 50_000_000 : 25_000_000);
      }
    }
    tenorField.hidden = !(p === 'BRISTO' || p === 'BRISKET');
    if (aroField) aroField.hidden = p !== 'BRISTO';
    giroField.hidden = p !== 'BRISGO';
    if (creditField) creditField.hidden = p !== 'BRISKET';
    if (srcWrap) srcWrap.hidden = p === 'BRISKO' && !hasLiquid;
    if (submitBtn) submitBtn.disabled = !hasLiquid && p !== 'BRISKO';
    srcLabel.textContent = p === 'BRISKET' ? 'Rekening tujuan pencairan dana' : 'Rekening sumber dana';
    amtLabel.textContent = p === 'BRISKET'
      ? `Plafon BRISKET ${cCfg.label} (${formatIDR(cCfg.min)} s.d. ${formatIDR(cCfg.max)})`
      : 'Nominal pembukaan (Rp)';

    if (p === 'BRISTO') {
      tenorSel.innerHTML = `
        <option value="3">3 bulan (5,5% p.a)</option>
        <option value="6">6 bulan (6,0% p.a)</option>
        <option value="9">9 bulan (6,5% p.a)</option>
        <option value="12" selected>12 bulan (7,0% p.a)</option>
      `;
    } else if (p === 'BRISKET') {
      const ratePct = (cCfg.monthlyRate * 100).toFixed(2).replace('.', ',');
      tenorSel.innerHTML = cCfg.tenors
        .map((t, idx) => `<option value="${t}" ${idx === 1 ? 'selected' : ''}>${t} bulan (${ratePct}% flat/bln)</option>`)
        .join('');
    }
    updateOpenPreview();
  };

  const updateOpenPreview = () => {
    const p = prodSel.value;
    const val = parseMoney(amtIn.value);
    const cKind = creditSel ? (creditSel.value === 'produktif' ? 'produktif' : 'konsumtif') : 'konsumtif';
    if (npwpField) npwpField.hidden = !(p === 'BRISKET' && cKind === 'konsumtif' && val > 50_000_000);
    if (collateralField) collateralField.hidden = !(p === 'BRISKET' && cKind === 'produktif' && val > 100_000_000);

    if (p === 'BRISTO') {
      const m = Number(tenorSel.value) || 12;
      const r = BRISTO_RATES[m] || 0.07;
      const gross = val * r * (m / 12);
      const tax = val > 7_500_000 ? gross * 0.2 : 0;
      const net = gross - tax;
      prev.innerHTML = `
        <div class="summary-row"><dt>Suku bunga</dt><dd>${(r * 100).toFixed(1)}% p.a</dd></div>
        <div class="summary-row"><dt>Biaya meterai bilyet</dt><dd>${escapeHTML(formatIDR(BRISTO_STAMP_FEE))}</dd></div>
        <div class="summary-row"><dt>Total debit pembukaan</dt><dd>${escapeHTML(formatIDR(val + BRISTO_STAMP_FEE))}</dd></div>
        <div class="summary-row"><dt>Bunga kotor</dt><dd>${escapeHTML(formatIDR(gross))}</dd></div>
        <div class="summary-row"><dt>Pajak PPh 20%</dt><dd>${escapeHTML(formatIDR(tax))}</dd></div>
        <div class="summary-row"><dt>Bunga bersih</dt><dd>${escapeHTML(formatIDR(net))}</dd></div>
      `;
    } else if (p === 'BRISKET') {
      const cCfg = BRISKET_CONFIG[cKind];
      const m = Number(tenorSel.value) || cCfg.tenors[0];
      const prov = val * cCfg.provisiRate;
      const appraisal = cKind === 'produktif' && val > 100_000_000 ? BRISKET_APPRAISAL_FEE : 0;
      const totalCut = prov + cCfg.adminFee + appraisal;
      const netDisb = Math.max(0, val - totalCut);
      const pokokBln = val / m;
      const bungaBln = val * cCfg.monthlyRate;
      const inst = pokokBln + bungaBln;
      prev.innerHTML = `
        <div class="summary-row"><dt>Pokok + bunga flat/bln</dt><dd>${escapeHTML(formatIDR(pokokBln))} + ${escapeHTML(formatIDR(bungaBln))}</dd></div>
        <div class="summary-row"><dt>Potongan provisi &amp; admin</dt><dd>${escapeHTML(formatIDR(prov + cCfg.adminFee))}</dd></div>
        ${appraisal > 0 ? `<div class="summary-row"><dt>Biaya taksasi &amp; notaris agunan</dt><dd>${escapeHTML(formatIDR(appraisal))}</dd></div>` : ''}
        <div class="summary-row"><dt>Dana cair bersih</dt><dd>${escapeHTML(formatIDR(netDisb))}</dd></div>
        <div class="summary-row"><dt>Angsuran tetap per bulan</dt><dd>${escapeHTML(formatIDR(inst))}</dd></div>
      `;
    } else {
      prev.innerHTML = '';
    }
  };

  bindMoneyInput(amtIn, amtHelp, updateOpenPreview);
  form.addEventListener('input', (ev) => clearFieldInvalid(ev.target));
  prodSel.addEventListener('change', syncFormUI);
  if (creditSel) creditSel.addEventListener('change', syncFormUI);
  tenorSel.addEventListener('change', updateOpenPreview);
  syncFormUI();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    try {
      const created = store.openAccount({
        product: fd.get('product'),
        initialAmount: parseMoney(fd.get('initialAmount')),
        tenorMonths: fd.get('tenorMonths'),
        aroMode: fd.get('aroMode'),
        giroType: fd.get('giroType'),
        creditType: fd.get('creditType'),
        npwp: fd.get('npwp'),
        collateralType: fd.get('collateralType'),
        collateralRef: fd.get('collateralRef'),
        sourceAccountId: fd.get('sourceAccountId') || undefined
      });
      const openMsg = `${created.label} (${created.accountNumber}) berhasil dibuat.`;
      ui.feedback = { type: 'success', message: openMsg };
      pushToast('Produk Berhasil Dibuka', openMsg, created.balance);
      render();
    } catch (err) {
      const target = (err.field && form.querySelector(`[name="${err.field}"]`)) || amtIn;
      showFormError(form, err.message, target);
    }
  });
}

function bindTransferView() {
  const form = document.getElementById('transfer-form');
  if (!form) return;
  const tfType = document.getElementById('tf-type');
  const intWrap = document.getElementById('tf-internal-wrap');
  const extWrap = document.getElementById('tf-ext-wrap');
  const intMode = document.getElementById('tf-int-mode');
  const intOwnWrap = document.getElementById('tf-int-own-wrap');
  const intOtherWrap = document.getElementById('tf-int-other-wrap');
  const amtIn = document.getElementById('tf-amt');
  const amtHelp = document.getElementById('tf-amt-help');
  const prev = document.getElementById('tf-preview');

  const syncTransferUI = () => {
    const isInt = tfType.value === 'internal';
    if (intWrap) intWrap.hidden = !isInt;
    if (extWrap) extWrap.hidden = isInt;
    const isOtherBrisma = isInt && intMode && intMode.value === 'other';
    if (intOwnWrap) intOwnWrap.hidden = isOtherBrisma;
    if (intOtherWrap) intOtherWrap.hidden = !isOtherBrisma;

    let fee = 0;
    let serviceLabel = 'Sesama Bank BRISMA (Online)';
    if (!isInt) {
      const checkedCh = form.querySelector('input[name="channel"]:checked');
      const chKey = checkedCh && TRANSFER_CHANNELS[checkedCh.value] ? checkedCh.value : 'BIFAST';
      const cfg = TRANSFER_CHANNELS[chKey];
      fee = cfg.fee;
      serviceLabel = `${cfg.label} Online`;
    }

    const val = parseMoney(amtIn.value);
    if (prev) {
      prev.innerHTML = `
        <div class="summary-row"><dt>Layanan</dt><dd>${escapeHTML(serviceLabel)}</dd></div>
        <div class="summary-row"><dt>Nominal transfer</dt><dd>${escapeHTML(formatIDR(val))}</dd></div>
        <div class="summary-row"><dt>Biaya admin</dt><dd>${fee ? escapeHTML(formatIDR(fee)) : 'Gratis (Rp 0)'}</dd></div>
        <div class="summary-row"><dt>Total debit rekening</dt><dd>${escapeHTML(formatIDR(val + fee))}</dd></div>
      `;
    }
  };

  bindMoneyInput(amtIn, amtHelp, syncTransferUI);
  form.addEventListener('input', (ev) => {
    clearFieldInvalid(ev.target);
    syncTransferUI();
  });
  form.addEventListener('change', (ev) => {
    clearFieldInvalid(ev.target);
    syncTransferUI();
  });
  syncTransferUI();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const toType = fd.get('toType');
    const internalMode = fd.get('internalMode') || 'own';
    const isOtherBrisma = toType === 'internal' && internalMode === 'other';
    try {
      const res = store.transfer({
        fromAccountId: fd.get('fromAccountId'),
        toType,
        internalMode,
        toAccountId: fd.get('toAccountId'),
        channel: fd.get('channel') || 'BIFAST',
        targetBank: fd.get('targetBank'),
        targetAccountNumber: isOtherBrisma ? fd.get('brismaAccountNumber') : fd.get('targetAccountNumber'),
        targetName: isOtherBrisma ? fd.get('brismaRecipientName') : fd.get('targetName'),
        amount: parseMoney(fd.get('amount'))
      });
      const r = res.receipt;
      const tfMsg = `Transfer ${r.channelLabel} sebesar ${formatIDR(r.amount)} ke ${r.recipientName} berhasil diproses.`;
      ui.feedback = { type: 'success', message: tfMsg };
      ui.transferReceipt = r;
      pushToast('Transfer Berhasil', `${r.channelLabel} ke ${r.recipientName}`, r.amount);
      render();
    } catch (err) {
      const target = (err.field === 'targetAccountNumber' && isOtherBrisma && document.getElementById('tf-brisma-acc'))
        || (err.field && form.querySelector(`[name="${err.field}"]`))
        || (/rekening dan nama/i.test(err.message) ? document.getElementById('tf-accnum') : amtIn);
      showFormError(form, err.message, target);
    }
  });
}

function bindTopUpView() {
  const form = document.getElementById('topup-form');
  if (!form) return;
  const provSel = document.getElementById('top-provider');
  const provLabel = document.getElementById('top-provider-label');
  const targetIn = document.getElementById('top-target');
  const targetLabel = document.getElementById('top-target-label');
  const ewWrap = document.getElementById('top-ewallet-wrap');
  const pkgWrap = document.getElementById('top-pkg-wrap');
  const pkgLabel = document.getElementById('top-pkg-label');
  const pkgSel = document.getElementById('top-pkg');
  const amtIn = document.getElementById('top-amt');
  const amtHelp = document.getElementById('top-amt-help');
  const prev = document.getElementById('top-preview');

  let currentCat = '';
  let currentProv = '';

  const getSelectedCat = () => {
    const checked = form.querySelector('input[name="category"]:checked');
    return checked && TOPUP_CATALOG[checked.value] ? checked.value : 'ewallet';
  };

  const syncPackages = (catKey, provId) => {
    const cat = TOPUP_CATALOG[catKey];
    if (!pkgSel) return;
    if (catKey === 'pulsa') {
      pkgSel.innerHTML = cat.packages
        .map((p) => `<option value="${escapeHTML(p.id)}">${escapeHTML(p.label)} (${escapeHTML(formatIDR(p.amount))})</option>`)
        .join('');
    } else if (catKey === 'streaming') {
      const prov = cat.providers.find((p) => p.id === provId) || cat.providers[0];
      pkgSel.innerHTML = prov.packages
        .map((p) => `<option value="${escapeHTML(p.id)}">${escapeHTML(p.label)} — ${escapeHTML(formatIDR(p.amount))}</option>`)
        .join('');
    }
  };

  const updatePreview = () => {
    const catKey = getSelectedCat();
    const cat = TOPUP_CATALOG[catKey];
    const provId = provSel ? provSel.value : cat.providers[0].id;
    const provObj = cat.providers.find((p) => p.id === provId) || cat.providers[0];
    let itemVal = 0;
    let serviceText = provObj.label;

    if (catKey === 'ewallet') {
      itemVal = amtIn ? parseMoney(amtIn.value) : 0;
      serviceText = `Top Up ${provObj.label}`;
    } else if (catKey === 'pulsa') {
      const pkg = cat.packages.find((p) => p.id === (pkgSel && pkgSel.value)) || cat.packages[0];
      itemVal = pkg.amount;
      serviceText = `${provObj.label} ${pkg.label}`;
    } else {
      const pkg = provObj.packages.find((p) => p.id === (pkgSel && pkgSel.value)) || provObj.packages[0];
      itemVal = pkg.amount;
      serviceText = `${provObj.label} ${pkg.label}`;
    }

    const fee = cat.adminFee;
    if (prev) {
      prev.innerHTML = `
        <div class="summary-row"><dt>Produk / Layanan</dt><dd>${escapeHTML(serviceText)}</dd></div>
        <div class="summary-row"><dt>Harga / Nominal</dt><dd>${escapeHTML(formatIDR(itemVal))}</dd></div>
        <div class="summary-row"><dt>Biaya admin</dt><dd>${fee ? escapeHTML(formatIDR(fee)) : 'Gratis (Rp 0)'}</dd></div>
        <div class="summary-row"><dt>Total didebit</dt><dd>${escapeHTML(formatIDR(itemVal + fee))}</dd></div>
      `;
    }
  };

  const syncTopUpUI = () => {
    const catKey = getSelectedCat();
    const cat = TOPUP_CATALOG[catKey];
    const catChanged = catKey !== currentCat;

    if (ewWrap) ewWrap.hidden = catKey !== 'ewallet';
    if (pkgWrap) pkgWrap.hidden = catKey === 'ewallet';

    if (catChanged) {
      currentCat = catKey;
      if (provSel) {
        provSel.innerHTML = cat.providers
          .map((p) => `<option value="${escapeHTML(p.id)}">${escapeHTML(p.label)}</option>`)
          .join('');
      }
      if (catKey === 'ewallet') {
        if (provLabel) provLabel.textContent = 'Pilih dompet digital';
        if (targetLabel) targetLabel.textContent = 'Nomor HP E-Wallet';
        if (targetIn) {
          targetIn.placeholder = '081234567890';
          if (targetIn.value.includes('@')) targetIn.value = '081234567890';
        }
      } else if (catKey === 'pulsa') {
        if (provLabel) provLabel.textContent = 'Pilih operator seluler';
        if (targetLabel) targetLabel.textContent = 'Nomor HP tujuan';
        if (pkgLabel) pkgLabel.textContent = 'Pilih nominal pulsa';
        if (targetIn) {
          targetIn.placeholder = '081234567890';
          if (targetIn.value.includes('@')) targetIn.value = '081234567890';
        }
      } else {
        if (provLabel) provLabel.textContent = 'Pilih platform streaming';
        if (targetLabel) targetLabel.textContent = 'Email / ID akun streaming';
        if (pkgLabel) pkgLabel.textContent = 'Pilih paket langganan';
        if (targetIn) {
          targetIn.placeholder = 'email@contoh.com atau No. HP';
          if (/^08\d+$/.test(targetIn.value.trim())) targetIn.value = 'rina.kusuma@example.com';
        }
      }
      currentProv = provSel ? provSel.value : '';
      syncPackages(catKey, currentProv);
    } else if (provSel && provSel.value !== currentProv) {
      currentProv = provSel.value;
      if (catKey === 'streaming') syncPackages(catKey, currentProv);
    }

    updatePreview();
  };

  bindMoneyInput(amtIn, amtHelp, updatePreview);

  form.querySelectorAll('[data-topup-amt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (amtIn) {
        setMoneyInputValue(amtIn, amtHelp, btn.dataset.topupAmt);
        clearFieldInvalid(amtIn);
      }
      updatePreview();
    });
  });

  form.addEventListener('input', (ev) => {
    clearFieldInvalid(ev.target);
    updatePreview();
  });
  form.addEventListener('change', (ev) => {
    clearFieldInvalid(ev.target);
    syncTopUpUI();
  });
  syncTopUpUI();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    try {
      const res = store.topUp({
        fromAccountId: fd.get('fromAccountId'),
        category: fd.get('category'),
        provider: fd.get('provider'),
        targetNumber: fd.get('targetNumber'),
        packageId: fd.get('packageId'),
        amount: parseMoney(fd.get('amount'))
      });
      const r = res.receipt;
      const msg = `${r.recipientName} (${r.recipientDetail}) berhasil diproses.`;
      ui.feedback = { type: 'success', message: msg };
      ui.transferReceipt = r;
      pushToast(r.modalTitle, r.recipientName, r.totalDebit);
      render();
    } catch (err) {
      const target = (err.field === 'targetNumber' && targetIn)
        || (err.field === 'packageId' && pkgSel)
        || (err.field === 'provider' && provSel)
        || amtIn;
      showFormError(form, err.message, target);
    }
  });
}

function bindTagihanView() {
  const form = document.getElementById('bill-form');
  if (!form) return;
  const eduWrap = document.getElementById('bill-edu-wrap');
  const eduInstIn = document.getElementById('bill-edu-inst');
  const loanWrap = document.getElementById('bill-loan-wrap');
  const loanSel = document.getElementById('bill-loan-id');
  const refLabel = document.getElementById('bill-ref-label');
  const refIn = document.getElementById('bill-ref');
  const amtIn = document.getElementById('bill-amt');
  const amtHelp = document.getElementById('bill-amt-help');

  const syncCategory = () => {
    const checked = form.querySelector('input[name="category"]:checked');
    const val = checked ? checked.value : 'PLN';
    const isLoan = val === 'BRISKET';
    const isEdu = val === 'Pendidikan';
    if (eduWrap) eduWrap.hidden = !isEdu;
    if (loanWrap) loanWrap.hidden = !isLoan;
    if (refLabel) {
      refLabel.textContent = isEdu
        ? 'Nomor Induk (NIM / NIS / ID Tagihan)'
        : isLoan
          ? 'No. Pinjaman BRISKET'
          : 'Nomor pelanggan / ID';
    }
    if (isEdu && refIn && refIn.value === '538190024112') {
      refIn.placeholder = 'Contoh: 09021182429001';
    }
    if (isLoan && loanSel && loanSel.selectedOptions[0]) {
      refIn.value = loanSel.selectedOptions[0].dataset.ref;
      setMoneyInputValue(amtIn, amtHelp, loanSel.selectedOptions[0].dataset.amt);
    }
  };

  bindMoneyInput(amtIn, amtHelp);
  form.addEventListener('input', (ev) => clearFieldInvalid(ev.target));
  form.querySelectorAll('input[name="category"]').forEach((r) => r.addEventListener('change', syncCategory));
  if (loanSel) loanSel.addEventListener('change', syncCategory);
  syncCategory();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const amt = parseMoney(fd.get('amount'));
    try {
      store.payBill({
        fromAccountId: fd.get('fromAccountId'),
        category: fd.get('category'),
        customerRef: fd.get('customerRef'),
        eduInstitution: fd.get('eduInstitution'),
        amount: amt,
        brisketAccountId: fd.get('brisketAccountId')
      });
      const billMsg = `Pembayaran ${fd.get('category')} sebesar ${formatIDR(amt)} berhasil.`;
      ui.feedback = { type: 'success', message: billMsg };
      pushToast('Pembayaran Berhasil', `${fd.get('category')} (${fd.get('customerRef')}) lunas terbayar.`, amt);
      render();
    } catch (err) {
      const target = (err.field === 'eduInstitution' && eduInstIn)
        || (err.field === 'customerRef' && refIn)
        || (/pelanggan|NIM/i.test(err.message) ? refIn : amtIn);
      showFormError(form, err.message, target);
    }
  });
}

function bindMutasiView() {
  const searchEl = document.getElementById('mut-search');
  const catEl = document.getElementById('mut-cat');
  const accEl = document.getElementById('mut-acc');
  const prevBtn = document.getElementById('mut-prev');
  const nextBtn = document.getElementById('mut-next');
  const clearBtn = document.getElementById('mut-clear');

  searchEl.addEventListener('input', () => {
    ui.mutasiFilter.search = searchEl.value;
    ui.mutasiFilter.page = 1;
    render();
    const nextSearch = document.getElementById('mut-search');
    if (nextSearch) {
      nextSearch.focus();
      nextSearch.setSelectionRange(nextSearch.value.length, nextSearch.value.length);
    }
  });
  catEl.addEventListener('change', () => {
    ui.mutasiFilter.category = catEl.value;
    ui.mutasiFilter.page = 1;
    render();
  });
  accEl.addEventListener('change', () => {
    ui.mutasiFilter.accountId = accEl.value;
    ui.mutasiFilter.page = 1;
    render();
  });
  if (prevBtn) prevBtn.addEventListener('click', () => { ui.mutasiFilter.page -= 1; render(); });
  if (nextBtn) nextBtn.addEventListener('click', () => { ui.mutasiFilter.page += 1; render(); });
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      ui.mutasiFilter = { search: '', category: 'all', accountId: 'all', page: 1 };
      render();
    });
  }
}

function render() {
  const st = store.getState();
  if (!st.authenticated) renderGate();
  else renderWorkspace();
}

render();
})();

# BRISMA Bank Web Application Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the GitHub Pages-ready BRISMA Bank Customer Web Application (`app.html`) with `localStorage` persistence, daily-compounding simulation, complete transaction flows, centralized Lucide-style SVG icons, and the smartphone icon link from the public website (`index.html`, `produk.html`).

**Architecture:** Modular vanilla HTML/CSS/JS static multi-page architecture sharing `tokens.css` and `base.css` from the public website. Business rules, `localStorage` state, and daily-compounding math live in pure ES/UMD-compatible modules (`js/store.js`, `js/charts.js`, `js/icons.js`) testable directly via Node `node:test`, while `js/app.js` binds DOM views, keyboard accessibility, and live updates inside `app.html` styled by `app.css` under Hallmark `--scope app`.

**Tech Stack:** Vanilla HTML5, CSS3 (`tokens.css` OKLCH tokens + `base.css`), Modular JavaScript (ES Modules or browser scripts with Node `node:test` unit suite), `localStorage`, Hallmark `sloplint.mjs`.

**Spec:** `docs/superpowers/specs/2026-11-28-brisma-app-design.md`

## Global Constraints
- Static GitHub Pages hosting only: zero backend, zero database server; persist all state in `localStorage` key `brisma_bank_app_v1` with seed demo account + reset demo action.
- Public navbar cleanup: remove `Layanan 1500-888` text from `index.html` and `produk.html` and replace with a single `20px` smartphone SVG icon link to `./app.html`.
- Visual palette (Option 2): Deep Burgundy (`--color-field-deep` / `--color-field`) sidebar & virtual debit card, Warm Ivory (`--color-paper`) workspace, Burgundy solid (`--color-accent`) primary actions, Champagne Gold (`--color-gold`) strictly limited to sidebar active indicator/logo, virtual card chip, and `Simulasi +1 Hari` emphasis.
- Icon discipline (Hallmark + UI/UX Pro Max): single consistent Lucide-style inline SVG set (`24x24` viewBox, `stroke-width: 1.75`, `20px` nav / `16px` inline & table, zero emojis, zero colored coin tiles).
- Data viz discipline (`hallmark/references/data-viz.md`): inline SVG only (`stacked horizontal bar` + `grouped bar chart`), zero donut/pie/gauge charts, zero gradients/shadows on marks, `tabular-nums` everywhere.
- Hallmark `--scope app` compliance: `/* Hallmark · shape: app screen ... */` stamp on line 1 of `app.css`, all colors/fonts through `tokens.css`, no `transition: all`, no eyebrows or tracked-caps labels, `36px-40px` controls (`44px` hit target), `:focus-visible` >= 3:1 contrast, 4 data states (`loading`, `empty`, `error`, `full`).
- No document upload in app: opening products uses concise pre-filled/simple forms.
- Desktop-first layout (`>= 1024px`) for this phase.

## Review Focus
- **BRISKO tier threshold boundary (`Rp 150.000.000`):** Depositing money that pushes balance from `< 150.000.000` to `>= 150.000.000` (or transferring out below `150.000.000`) must immediately recalculate the active daily interest rate (`2,5%` vs `3,5% p.a`) on the very next simulated day.
- **BRISTO early break vs maturity & PPh 20% tax:** Breaking a BRISTO deposit early deducts `0,5%` penalty from principal with `0` interest; maturing pays principal + gross interest minus `20%` PPh final when principal `> Rp 7.500.000`, and both must fail cleanly if destination account is missing.
- **Insufficient balance & negative/NaN input guard:** Setor, Transfer, Bayar Tagihan, Opening BRISTO/BRISGO from source account, or paying BRIKIT installment with `<= 0`, `NaN`, or `amount > source.balance` must throw/return a clear validation error without mutating balances or creating ledger rows.
- **Corrupted or empty `localStorage` recovery:** Invalid JSON or missing schema version in `localStorage` must fall back cleanly to unauthenticated/seed state without crashing `app.html`.
- **Keyboard & empty-state usability:** Newly registered accounts with `0` transactions or filtered mutasi queries returning `0` matches must render an explicit empty state with a recovery action, and sidebar/tab/modal controls must preserve `:focus-visible` and Escape/keyboard navigation.

---

### Task 1: Update Public Website Navbar & App Tokens

**Files:**
- Modify: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\tokens.css`
- Modify: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\styles.css`
- Modify: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\index.html`
- Modify: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\produk.html`

**Interfaces:**
- Produces: Semantic app status/surface CSS tokens in `tokens.css` (`--color-success-soft`, `--color-error-soft`, `--color-warning`, `--color-warning-soft`, `--color-sidebar-hover`, `--color-sidebar-active`) and `.nav-app-link` smartphone icon link to `./app.html` in `index.html` and `produk.html`.

- [ ] **Step 1: Extend `tokens.css` with app status & sidebar surface tokens**
  Add semantic OKLCH tokens (`--color-success-soft`, `--color-error-soft`, `--color-warning`, `--color-warning-soft`, `--color-sidebar-hover`, `--color-sidebar-active`) inside `:root` so `app.css` uses zero literal colors.
- [ ] **Step 2: Replace `.nav-hotline` in `styles.css`, `index.html`, and `produk.html` with smartphone icon link `.nav-app-link`**
  Use a crisp `20x20` Lucide-style smartphone SVG inside `<a class="nav-app-link" href="./app.html" aria-label="Buka Aplikasi BRISMA" title="Buka Aplikasi BRISMA">` (44x44px hit target, `:focus-visible` gold outline, no text beside it).
- [ ] **Step 3: Verify public website passes Hallmark `sloplint`**
  Run: `node "C:\Users\LENOVO\.gemini\config\skills\design\hallmark\scripts\sloplint.mjs" index.html produk.html --genre editorial`
  Expected: `sloplint: clean. 0 FAIL, 0 REFLEX, 0 WARN across 2 file(s).`

---

### Task 2: Centralized Icon Registry (`js/icons.js`)

**Files:**
- Create: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\js\icons.js`
- Test: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\tests\store.test.mjs`

**Interfaces:**
- Produces: Named export `ICONS` map and `renderIcon(name: string, size?: number, className?: string): string` returning clean accessible `aria-hidden="true"` Lucide-style inline SVG (`viewBox="0 0 24 24"`, `stroke-width="1.75"`, `stroke="currentColor"`).
- Required icon keys: `smartphone`, `dashboard`, `wallet`, `deposit`, `transfer`, `receipt`, `history`, `globe`, `logout`, `calendar`, `reset`, `search`, `plus`, `eye`, `eyeOff`, `card`, `qr`, `bank`, `pln`, `wifi`, `pdam`, `phone`, `check`, `clock`, `alert`, `chevronLeft`, `chevronRight`, `x`.

- [ ] **Step 1: Write failing test checking every required icon renders valid SVG with `aria-hidden="true"` and `stroke-width="1.75"`**
- [ ] **Step 2: Run test to verify failure** (`node --test tests/store.test.mjs`)
- [ ] **Step 3: Implement `js/icons.js` cleanly as a pure ES module**
- [ ] **Step 4: Run test to verify pass**

---

### Task 3: Banking State Engine & Daily Compounding Logic (`js/store.js`)

**Files:**
- Create: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\js\store.js`
- Test: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\tests\store.test.mjs`

**Interfaces:**
- Produces: Pure state engine class/functions accepting a storage adapter (defaulting to `window.localStorage` in browser, injectable memory adapter in Node tests):
  - `createStore(storage?)` returning API:
    - `getState()` / `loginDemo()` / `registerCustomer({ fullName, email, phone, initialProduct, initialDeposit, giroType, bristoTenor })` / `logout()` / `resetDemo()`
    - `getBriskoRate(balance)` -> `0.025 | 0.035`
    - `deposit({ accountId, amount, method, channelDetail })`
    - `transfer({ fromAccountId, toType, toAccountId, targetBank, targetAccountNumber, targetName, amount, note })`
    - `payBill({ fromAccountId, category, customerRef, amount, brikitAccountId? })`
    - `openAccount({ product, initialAmount, tenorMonths?, giroType?, sourceAccountId? })`
    - `settleDeposit({ depositAccountId, targetAccountId, mode: 'mature' | 'break' })`
    - `simulateDays(days: number)` (daily loop: computes `bal * rate / 365`, adds to BRISKO balance, advances `simDate`, logs daily interest ledger entries, updates `dayCount`)
    - `queryTransactions({ search, category, accountId, page, pageSize })`

- [ ] **Step 1: Write comprehensive failing unit tests in `tests/store.test.mjs`** covering:
  - Seed demo account balances match ledger consistency + safe fallback on corrupted `localStorage` JSON.
  - BRISKO threshold crossing: `< 150.000.000` earns `2.5% p.a / 365`, deposit pushing to `>= 150.000.000` earns `3.5% p.a / 365` on `simulateDays(1)` and compounds on `simulateDays(7)`.
  - BRISTO opening (`min 1.000.000`), maturity payout (20% PPh final for `> 7.500.000`), and early `break` (`0.5%` principal penalty, 0 interest).
  - BRISGO opening (`500.000` personal / `1.000.000` business) & BRIKIT digital loan (`5jt - 200jt`, `1%` provisi + `100.000` admin deducted from net disbursement, `0.85%/month` flat installment payable via `payBill`).
  - Rejection of invalid/negative amounts and insufficient balance without mutating state.
  - Registration of new customer with concise inputs (no document upload).
- [ ] **Step 2: Run `node --test tests/store.test.mjs` to verify tests fail**
- [ ] **Step 3: Implement `js/store.js`**
- [ ] **Step 4: Run `node --test tests/store.test.mjs` to verify all tests pass**

---

### Task 4: Hallmark-Compliant SVG Data Visualization (`js/charts.js`)

**Files:**
- Create: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\js\charts.js`
- Test: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\tests\store.test.mjs`

**Interfaces:**
- Produces:
  - `renderPortfolioBar(accounts)`: returns HTML + inline SVG stacked horizontal bar showing BRISKO vs BRISTO vs BRISGO share with legend & tabular Rupiah labels (zero pie/donut/gauge, zero mark shadows/gradients).
  - `renderCashflowChart(transactions)`: returns HTML + inline SVG grouped bar chart (baseline 0, 1px `--color-rule` gridlines, `<= 24px` bars, `aria-label` data summary, empty-state fallback if 0 transactions).

- [ ] **Step 1: Write failing unit tests in `tests/store.test.mjs`** asserting `renderPortfolioBar` and `renderCashflowChart` emit valid `<svg>` with accessible summary, baseline `0`, no `<circle>` donut arcs, and handle empty account/transaction arrays cleanly.
- [ ] **Step 2: Run `node --test tests/store.test.mjs` to verify failure**
- [ ] **Step 3: Implement `js/charts.js`**
- [ ] **Step 4: Run `node --test tests/store.test.mjs` to verify pass**

---

### Task 5: Desktop App UI (`app.html`, `app.css`, `js/app.js`)

**Files:**
- Create: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\app.css`
- Create: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\app.html`
- Create: `C:\Users\LENOVO\.gemini\antigravity\scratch\brisma-bank\js\app.js`

**Interfaces:**
- Consumes: `tokens.css`, `base.css`, `js/icons.js`, `js/store.js`, `js/charts.js`.
- Produces: Complete Desktop Web Banking application (`app.html`) supporting Entry Gate (1-click demo + concise registration), 6 views (`ringkasan`, `rekening`, `setor`, `transfer`, `tagihan`, `mutasi`) persisted in URL (`?view=...`), `Simulasi +1 Hari` / `+7 Hari`, `Reset Demo`, balance visibility toggle, 4 data states (`loading`, `empty`, `error`, `full`), inline field validation (`aria-invalid` + `aria-live`), and confirmation dialog for destructive actions (`Reset Demo`, `Break Deposito`).

- [ ] **Step 1: Write `app.css` with Hallmark `--scope app` stamp and strict Option 2 Burgundy + Ivory + restrained Champagne Gold styling**
  - Line 1 stamp: `/* Hallmark · shape: app screen · genre: editorial · theme: custom · posture: committed · accent: oklch(32% 0.122 12) · v2.0.0 */`
  - Fixed sidebar (`260px` Deep Burgundy `--color-field-deep`) + scrollable main workspace (`--color-paper`), `36px-40px` app controls with `44px` hit target, `:focus-visible` contrast >= 3:1, `prefers-reduced-motion: reduce`, zero literal colors/fonts, zero `transition: all`, zero eyebrows or tracked-caps labels.
- [ ] **Step 2: Write `app.html` semantic desktop shell (no empty hardcoded states; clear `<main>`, `<nav>`, `<header>`, `<div aria-live="polite">`)**
- [ ] **Step 3: Write `js/app.js` wiring all 6 views, forms, calculators, charts, confirmation dialogs, and URL state**
- [ ] **Step 4: Run `sloplint.mjs` on ALL files**
  Run:
  - `node "C:\Users\LENOVO\.gemini\config\skills\design\hallmark\scripts\sloplint.mjs" index.html produk.html --genre editorial`
  - `node "C:\Users\LENOVO\.gemini\config\skills\design\hallmark\scripts\sloplint.mjs" app.html --scope app --genre editorial`
  Expected: `0 FAIL, 0 REFLEX` on all files.

---

### Task 6: Verification, Hallmark Fresh-Context Review & Build Log

**Files:**
- Modify (if review finds issues): `app.html`, `app.css`, `js/app.js`, `index.html`, `produk.html`
- Update: `.hallmark/log.json`

- [ ] **Step 1: Run full unit test suite** (`node --test tests/store.test.mjs`)
- [ ] **Step 2: Run Hallmark `sloplint.mjs`** across `index.html`, `produk.html`, and `app.html --scope app`
- [ ] **Step 3: Run fresh-context Hallmark Finish Review** via subagent reading `references/review-finish.md` on `app.html` + `app.css` + updated `index.html`/`produk.html`
- [ ] **Step 4: Fix any review findings, re-verify tests + sloplint, and append `scope: app` entry via `theme.mjs log`**

# FinTrack v18.4 - Personal Expense Tracker (PWA)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Built with HTML5](https://img.shields.io/badge/HTML-5-E34F26?logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![Styled with CSS3](https://img.shields.io/badge/CSS-3-1572B6?logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![PWA Ready](https://img.shields.io/badge/PWA-Installable-5A0FC8?logo=pwa&logoColor=white)](https://web.dev/progressive-web-apps/)
[![Deployed on Cloudflare Pages](https://img.shields.io/badge/Deployed%20on-Cloudflare%20Pages-F38020?logo=cloudflare&logoColor=white)](https://fintrack-ar.pages.dev)
[![GitHub](https://img.shields.io/badge/GitHub-Repository-181717?logo=github&logoColor=white)](https://github.com/ayush-rathour/fintrack)

> **FinTrack** is a modern, offline-first personal expense tracker built with semantic HTML5, hand-written CSS3, and vanilla JavaScript (ES6+). Packaged as an installable Progressive Web App, it lets users record, search, filter, analyse, share, and export everyday spending with all data kept entirely on-device in `localStorage`. No accounts, no backend, no network calls beyond loading static assets and CDN libraries.

**Live Application:** https://fintrack-ar.pages.dev

**Installable APK:** https://ayushrathour.site/assets/files/fintrack_latest.apk

> **Note:** FinTrack currently focuses on expense tracking only. Income tracking and full balance management are not yet implemented (see Roadmap).

---

# Table of Contents

1. Overview
2. Key Features
3. Tech Stack
4. Project Structure
5. Application Modules
6. Getting Started
7. Configuration Guide
8. Deployment
9. Performance & Accessibility
10. Privacy & Security
11. Browser Support
12. What's New in v18.4
13. Version Information
14. Roadmap
15. Credits & Attributions
16. Contact
17. License

---

# Overview

FinTrack is a lightweight, framework-free finance app that helps people track and understand their spending without any server, account, or cloud dependency. Everything - the transaction ledger, the theme preference, the PIN hash, the monthly budget - lives in the browser's `localStorage` on the user's own device.

The v18 interface is a ground-up redesign called **Midnight Sapphire**: deep ink navy, a sapphire primary and a champagne-gold highlight, with an **Ivory** light theme that echoes the AR.dev portfolio. It is a five-page app (**Dashboard**, **Transactions**, **Insights**, **Analytics**, **Settings**) with a sidebar on desktop, an icon rail on tablets and a floating bottom bar on phones. Expenses are added from a shared sheet (a centred dialog on desktop, a bottom sheet on mobile) available on every page. The dashboard's centrepiece is a spending-flow diagram that shows how the month's money splits across categories.

---

# Key Features

## User Experience & Interface

- **Five-page app shell** (Dashboard / Transactions / Insights / Analytics / Settings) with a sidebar on desktop, an icon rail on tablets, and a floating bottom bar on phones.
- **Midnight Sapphire (dark) and Ivory (light) themes**, switched from Settings; the choice is persisted in `localStorage` and re-applied on load. Charts, category colours, and badge colours all have dedicated dark-mode palettes.
- **Shared add/edit expense sheet** available on every page (centred dialog on desktop, bottom sheet on mobile), plus an `n` keyboard shortcut and `transactions.html?cat=food` style deep links.
- **Animated statistics**: dashboard figures count up/down smoothly whenever the underlying numbers change.
- **Skeleton loading state** utility for the transaction list, and **scroll-reveal** animations (via `IntersectionObserver`) for list items beyond the first six.
- **Ripple effect** on primary buttons, category chips, sort buttons, timer segments, PIN keys, and modal buttons.
- **Toast notification system** (success / error / info / warning) with auto-dismiss progress bars, plus a dedicated **undo toast** used for deletions.
- **Glass-style modal windows** for confirmations, custom export, data import, and the monthly summary bill preview.
- Fully **responsive layout** from 320px phones to wide desktops, with dedicated breakpoints for small phones, tablets, and desktop.

---

## Expense Management

### Recording & Editing

- Add an expense with **description** (up to 60 characters, with a live counter that turns amber near the limit and red/pulses at the limit), **amount**, **date**, and **category**.
- **In-place editing**: choosing edit on a transaction loads it back into the shared sheet and swaps the submit button to "Update Expense."
- **One-click delete with a 5-second Undo window** via a dedicated undo toast - deleted items can be restored before the toast expires.
- Smooth **exit/entry animations**: new rows get a border "flash," deleted rows animate out and collapse, and the list uses keyed diffing so re-renders don't cause flicker.

### Categories

Transactions are organised into eight built-in categories, each with its own icon and colour (light/dark variants):

- Food & Dining
- Travel
- Shopping
- Health
- Fun
- Bills
- Education
- Other

### Browsing, Search, Sort & Filter

- **Instant search** (debounced) across description, amount, formatted date, and category.
- **Sort toggle** by Date or Amount, click again to flip ascending/descending (with an animated arrow icon).
- **Category filter** to narrow the list to a single category, also reachable through `?cat=` deep links.
- **Empty state** illustration when no transactions match the current filters.

---

## Spending Analytics & Visualisation (Dashboard & Analytics pages)

### Live Summary Stats (Dashboard)

- **Today** - today's spend and transaction count.
- **Daily average** - based on the span of days between the first and last recorded expense (capped at 90 days) and the number of active days it covers.
- **Biggest this month** - the largest single expense of the current month.
- **All-time spent** - total amount and total number of expenses.
- **Where your money went** - a spending-flow diagram showing how the month's total splits across categories, with a month stepper to look at earlier months.
- **Month in brief** - a ring summary of the month, plus an interactive daily **spending trend**.
- **Monthly budget bar** (set in Settings): fills proportionally to spend, turns amber past 80% and red/pulsing once over budget, and shows remaining/over-budget amount.
- **Recent transactions** with a link through to the full list.

### Interactive Charts (Chart.js)

All charts respect the selected time period (**7 Days / 30 Days / 3 Months / All Time**, via an animated sliding-pill switcher) and automatically re-theme when switching light/dark mode:

- **Daily Spending Trend** - a filled line chart of spend per day, with gradient fill and smart point sizing for dense data.
- **Category Breakdown** - a doughnut chart with a generated legend beneath it.
- **Weekly Comparison** - a bar chart of the last 8 Monday-Sunday calendar weeks, highlighting the current week and the single highest-spending week, plus a stat strip (This Week / Last Week / % Change / Records).
- Each chart shows a friendly **empty-state overlay** (icon + message) instead of a blank canvas when there's no data for the selected period.
- Every chart can be **exported as a PNG** via a dedicated download button on its card.

---

## Smart Insights Engine (Insights page)

Insight cards are generated dynamically from the current transaction data and rendered as **expandable accordion cards** (tap to expand a detail panel; only one stays open at a time). Cards currently generated:

1. **This Month** - total spend, count, daily average, and a breakdown of the month's top 3 categories, with a biggest-expense callout.
2. **Top Spending Category** - the all-time leading category with its share of total spend, a full category breakdown bar list, and the top 5 individual expenses in that category.
3. **Weekly Trend** - compares the last 7 days to the previous 7 days (increasing / decreasing / stable), with a day-by-day bar breakdown of the current week.
4. **Largest Expense** - the single biggest transaction on record, its % of total spend, and a top-5 "biggest expenses" list.
5. **30-Day Daily Average** - average daily spend over the trailing 30 days, a projected monthly total, and a week-by-week (Week 1-4) breakdown.
6. **Recurring Expense** - auto-detects any description repeated 3+ times, shows total/average/yearly-projected spend on it, its most recent occurrences, and a ranked list of all other recurring expenses.

Each card includes a short plain-language observation and a practical tip; cards only appear when there's enough data to support them (e.g., the recurring-expense card is skipped entirely if nothing repeats).

---

## Security & Privacy

Your expense data never leaves your device: there is no login and no cloud sync. The only tracking is Google Analytics (anonymous page-usage statistics); your expense data is never sent to it.

### PIN Lock

- **4-digit PIN** entered via an on-screen numeric keypad (also supports the physical keyboard: digits, Backspace/Delete, Enter).
- PINs are never stored in plain text - each PIN is combined with a randomly generated, persisted salt and hashed with **SHA-256** (`crypto.subtle.digest`) before being saved to `localStorage`.
- Full **Set / Change / Remove PIN** flows, each requiring the correct current PIN before a change or removal takes effect.
- **3 wrong attempts trigger a 30-second lockout**, with a live countdown message; the lockout state is persisted so it survives a page refresh.
- **Auto-lock on inactivity**: choose 15s / 30s / 1m / 2m / Off from a segmented control in Settings. Any mouse move, key press, touch, click, or scroll resets the idle timer; once it fires (and a PIN is set), the PIN overlay reappears automatically.
- The PIN stays unlocked across pages within a browser tab.
- Visual feedback on entry: dots fill as digits are typed, the PIN box shakes on a wrong entry, and flashes green on success.

### Data Ownership

- All expenses, the PIN hash + salt, the theme choice, the budget, and the auto-lock preference are stored exclusively in the browser's `localStorage`.
- **Clear All Data** (in Settings, behind a confirmation modal) wipes `localStorage` entirely - including the PIN - and reloads the app.

---

## Data Import & Export

### Export

- **Export PDF** - a full, all-time report generated client-side with **jsPDF + jsPDF-AutoTable**: branded header, generation date, five summary stat cards (total expenses, total amount, 90-day daily average, highest-spend category, highest-spend day), a complete sorted transaction table, and a footer with page numbers and a linked developer credit on every page.
- **Export JSON** - downloads the full transaction array as a formatted `.json` backup file.
- **Custom Export** - opens a modal to choose a **time period** (This Month / Last Month / Last 3 Months / This Year / Custom Range with start & end date pickers) and/or a **category filter**, with a live "matching transactions" counter, then export the filtered result as either a similarly branded **PDF** or a **JSON** file.
- **Export chart images** - any of the three Chart.js visualisations can be saved as a standalone PNG.

### Share Monthly Summary (new in v18.4)

**Settings → Share monthly summary** now produces a **bill-style image** instead of a plain text digest. The image is drawn on-device with the Canvas API (no extra libraries, works offline) as a white ticket with side notches, a dashed tear line, a scalloped bottom edge, and a barcode, regardless of the active theme. It contains the same data the old text summary had:

- The month and year, with the FinTrack icon.
- **Total spent**, **Transactions**, and **Daily average**.
- **Trend** versus last month (percentage and amount, red when spending rose and green when it fell); omitted when there is no data for last month.
- **Budget** (amount, % used, amount left, progress bar) when a monthly budget is set.
- **Top 3 categories** with colour dots, amounts, and share of the month.
- The **biggest expense** with its description and date.

A preview modal opens with **Share**, **Save image**, and **Close** buttons:

- **Share** uses the native share sheet with the image file (`navigator.share` with files) and only appears on browsers that support sharing files, mostly phones.
- **Save image** downloads the bill as a high-resolution PNG (`FinTrack-<Month>-<Year>.png`).
- If the image cannot be generated, FinTrack falls back to the previous text summary (native share or copy to clipboard), so sharing never fails outright.
- The barcode is purely decorative and is generated deterministically from the month, total, and transaction count.

### Import

- Import from **CSV or JSON** via a file picker.
- CSV parsing handles quoted fields and commas within quotes (a minimal RFC 4180-style line parser).
- After parsing, a preview modal shows how many valid transactions were detected, then lets the user choose:
  - **Merge** - appends new transactions while skipping exact duplicates (matched on date + description + amount), reporting how many were added vs. skipped.
  - **Replace All** - wipes the existing ledger and replaces it with the imported data.

---

## Storage Usage Summary

The Settings page's **Storage** panel shows, live:

- Total number of recorded expenses.
- The size of the stored expense data (via `Blob` size, in KB).
- Total `localStorage` usage across all keys used by the app (in KB).

---

## Progressive Web App

FinTrack ships a `manifest.json` and a `service-worker.js`, making it installable and offline-capable:

- **Installable** on Android, iOS, Windows, macOS, and Linux, with standalone display mode and a dedicated app icon.
- **App shortcuts** (long-press the icon on supported platforms) for "Add Expense" and "View Insights."
- **Offline-first caching**: the service worker pre-caches the app shell (HTML, CSS, JS, manifest, icon) plus the Chart.js, jsPDF, Phosphor Icons, and Google Fonts CDN assets on install, serves cached responses instantly, and refreshes the cache in the background on every fetch (stale-while-revalidate style). Navigation requests fall back to the cached `index.html` if the network is unavailable.
- **Automatic cache versioning**: the service worker's `CACHE_NAME` is bumped with each release (currently `fintrack-expense-v19.1`), and old caches are purged on activation so returning users always receive the latest files.

---

# Tech Stack

| Category            | Technology                                                             |
| ------------------- | ---------------------------------------------------------------------- |
| Markup              | HTML5 (Semantic HTML, ARIA attributes)                                 |
| Styling             | CSS3 (Custom Properties, Flexbox, CSS Grid, Animations, Media Queries) |
| Scripting           | Vanilla JavaScript (ES6+)                                              |
| Data Visualisation  | Chart.js                                                               |
| Summary Image       | Canvas 2D API (bill-style monthly summary, no library)                 |
| PDF Generation      | jsPDF + jsPDF-AutoTable                                                |
| Icons               | Phosphor Icons (duotone + bold weights, used across the UI)            |
| Fonts               | Google Fonts: Bricolage Grotesque (display), Figtree (body)            |
| Offline Support     | Service Worker (cache-first with background refresh)                   |
| Storage             | Browser `localStorage`                                                 |
| Progressive Web App | Web App Manifest                                                       |
| Hosting             | Cloudflare Pages                                                       |
| Version Control     | Git & GitHub                                                           |

**Build Process:** None (no package manager, bundler, or framework required.)

**CDNs Used:** Chart.js, jsPDF, jsPDF-AutoTable, Phosphor Icons, Google Fonts.

---

# Project Structure

```text
.
├── index.html            # Dashboard
├── transactions.html     # Search, sort, filter, edit expenses
├── insights.html         # Expandable smart-insight cards
├── analytics.html        # Chart.js charts
├── settings.html         # Theme, budget, PIN, import/export, share summary, about
├── manifest.json         # Web App Manifest (must stay in the root)
├── service-worker.js     # Offline caching (must stay in the root for full scope)
├── css/
│   └── styles.css        # Design tokens (dark + light) and all components
├── js/
│   ├── shell.js          # Shared chrome: sidebar, top bar, mobile nav, add sheet, PIN, modals
│   ├── script.js         # Core logic: state, rendering, charts, PDF, PIN, summary bill
│   └── home.js           # Dashboard-only widgets
├── assets/
│   └── icons/
│       └── icon.png               # Single app icon (512 px) used for favicon, PWA, iOS, in-app logo and the summary bill
├── LICENCE
└── README.md
```

> **Note:** All application files should remain within the project root. The relative paths in the manifest, service worker, and `<link>`/`<script>` tags depend on this structure for correct offline caching. The summary bill loads `assets/icons/icon.png` from the same origin; hosting the icon elsewhere would taint the canvas and block image export.

---

# Application Modules

| Module              | Description                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Dashboard**       | Today / daily average / biggest / all-time stats, spending flow, month in brief, trend, budget bar and recent transactions. |
| **Transactions**    | Searchable, sortable, filterable ledger with in-place edit and undoable delete.                                             |
| **Insights**        | Auto-generated, expandable analysis cards covering monthly, category, trend, and recurring data.                            |
| **Analytics**       | Chart.js visualisations (trend, category doughnut, weekly comparison) with PNG export.                                      |
| **Settings**        | Theme, budget, auto-lock timer, data export/import, share summary bill, storage stats, PIN security, About info.            |
| **Security**        | SHA-256-hashed PIN lock, lockout protection, and inactivity auto-lock.                                                      |
| **Import & Export** | CSV/JSON import (merge or replace), full & custom PDF/JSON export, chart PNG export, bill-image share.                      |

---

# Getting Started

## Prerequisites

FinTrack requires no build tools, package managers, or external dependencies to run locally - just a modern web browser.

## Running Locally

### 1. Clone the Repository

```bash
git clone https://github.com/ayush-rathour/fintrack.git
cd fintrack
```

### 2. Verify Project Files

Ensure the following are present in the project root:

- `index.html`, `transactions.html`, `insights.html`, `analytics.html`, `settings.html`
- `css/styles.css`
- `js/shell.js`, `js/script.js`, `js/home.js`
- `manifest.json`
- `service-worker.js`
- `assets/icons/icon.png`

### 3. Start a Local Server (Recommended)

Serving through a lightweight local server ensures the Service Worker, PWA install prompt, and the summary image export behave correctly (opening `index.html` directly via `file://` will work for most of the UI but skips service worker registration, and browsers treat the icon as cross-origin, which blocks saving the summary image).

Using Python:

```bash
python -m http.server 8000
```

Using Node.js:

```bash
npx http-server .
```

### 4. Open the Application

Visit `http://localhost:8000` in your browser. The service worker registers automatically on load, and the app becomes installable on supported browsers.

---

# Configuration Guide

| What to Change             | Where                                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------- |
| Application title          | `index.html` `<title>`                                                                               |
| Meta tags & SEO            | Each page's `<head>`                                                                                 |
| Theme colours (dark/light) | `css/styles.css` `:root`/`[data-theme="dark"]` and `[data-theme="light"]` custom properties          |
| Categories & icons         | `js/script.js` `CAT`, `CAT_COLORS`, `CAT_COLORS_DARK` objects                                        |
| Chart appearance           | `js/script.js` `renderTrendChart`, `renderCategoryChart`, `renderWeeklyChart`, `getChartDefaults`    |
| Insight rules              | `js/script.js` `renderInsights()`                                                                    |
| PIN security logic         | `js/script.js` PIN system block (hashing, lockout, auto-lock)                                        |
| PDF layout                 | `js/script.js` `export-pdf` handler & `generateCustomPDFReport()`                                    |
| Summary bill content       | `js/script.js` `getMonthlySummaryData()` (what is shown) and `layoutSummaryBill()` (how it is drawn) |
| Summary bill preview modal | `js/shell.js` `#summary-modal` markup and `css/styles.css` `.summary-box` / `.summary-img`           |
| Import validation          | `js/script.js` `importFile` change handler & `parseCSVLine()`                                        |
| Auto-lock durations        | `settings.html` `.timer-seg` buttons + `js/script.js` `initTimerSegments()`                          |
| Service Worker cache       | `service-worker.js` `CACHE_NAME`, `APP_SHELL`                                                        |
| Application icon           | `assets/icons/icon.png` (the only icon file; replace it with a 512×512 PNG)                          |
| PWA metadata               | `manifest.json`                                                                                      |

---

# Deployment

FinTrack is a static PWA and can be deployed to any static hosting provider - no server-side processing required.

**Live Application:** https://fintrack-ar.pages.dev
**Repository:** https://github.com/ayush-rathour/fintrack

## Deploying to Cloudflare Pages

1. Push the project to GitHub or GitLab.
2. In the Cloudflare dashboard, go to **Workers & Pages**, create a new Pages project and connect the repository.
3. Leave the **Build Command** empty.
4. Set the **Build Output Directory** to the project root (`/`).
5. Deploy.

## Deploying to Other Static Hosts

Equally compatible with Netlify, GitHub Pages, Vercel, Firebase Hosting, Surge, Render Static Sites, or any static file server. Preserve the full directory structure so the manifest and service worker resolve correctly.

> **After each release:** bump `CACHE_NAME` in `service-worker.js` so installed copies pick up the new files.

---

# Performance & Accessibility

### Performance

- No frameworks or bundlers - plain HTML/CSS/JS served directly.
- Service-worker asset caching for fast repeat loads and offline use.
- Chart.js instances are updated in place (not destroyed/recreated) where possible to avoid flicker and reduce work.
- Keyed DOM diffing for the transaction list avoids full re-renders on every change.
- CSS custom properties drive theming so no JS re-styling pass is needed beyond toggling `data-theme`.
- The summary bill is rendered only on demand, at 3x resolution for sharp sharing, and its image URL is released as soon as the preview closes.

### Accessibility

- Semantic HTML5 structure with `role`, `aria-modal`, `aria-live`, `aria-selected`, and `aria-expanded` attributes on interactive regions (PIN dialog, tabs, insight cards, toast region).
- Keyboard support for the PIN pad (digits, Backspace/Delete) and `focus-visible` outlines on all major interactive controls.
- Descriptive `aria-label`s on icon-only buttons (theme toggle, keypad delete/submit, search input).
- The summary bill preview is a labelled dialog and its image has descriptive alt text.
- Touch targets sized for mobile use, with actions always visible (not hover-only) on small screens.

---

# Privacy & Security

FinTrack does not require user accounts, registration, or internet connectivity to function, and does not use cloud storage or external databases. The site uses Google Analytics to collect anonymous usage statistics (e.g. page views, device and country); no transaction data is ever included. All transaction data, security settings, and preferences remain exclusively in the browser's `localStorage` on the user's own device.

- No transaction data is ever transmitted anywhere - the only network requests are for loading the static app shell, its CDN dependencies (fonts, icons, Chart.js, jsPDF), and Google Analytics.
- PIN codes are salted and SHA-256 hashed before storage; the plain PIN is never persisted.
- The summary bill is generated entirely on the device; it is only shared when the user taps Share or saves it.
- Data only leaves the device when the user explicitly exports or shares it.

---

# Browser Support

FinTrack relies on modern browser features:

- CSS Custom Properties, Grid, and Flexbox
- Service Workers & Web App Manifest
- `localStorage`
- ES6+ JavaScript
- `crypto.subtle` (Web Crypto API) for PIN hashing
- Canvas rendering (Chart.js and the summary bill)
- `IntersectionObserver` for scroll-reveal
- Web Share API with files (optional) for sharing the summary image; browsers without it simply offer **Save image**

Tested on the latest stable releases of Chrome, Edge, Firefox, Safari, Brave, Opera, and Samsung Internet. Older browsers lacking these APIs (particularly Web Crypto and Service Workers) will lose PIN security and offline support respectively.

---

# What's New in v18.4

- **Bill-style monthly summary:** Settings → Share monthly summary now creates a ticket-style bill image (same data as the old text digest) with a preview, a Share button where supported, and a Save image button. The text digest remains as an automatic fallback.
- Redesigned UI (Midnight Sapphire dark theme, Ivory light theme), fully responsive from 320px phones to wide desktops.
- Multi-page structure; the PIN stays unlocked across pages within a browser tab.
- Dashboard with spending flow, month stepper, month-in-brief ring and interactive trend.
- Shared add/edit expense sheet, `n` keyboard shortcut, and `transactions.html?cat=food` deep links.
- New FinTrack mark (trend line, rupee magnifier, gold arrow) with SVG, ICO, PNG, Apple touch and maskable versions.
- Files organised into `css/`, `js/` and `assets/icons/`.
- All existing data (`localStorage`) carries over unchanged.

---

# Version Information

| Property         | Value                  |
| ---------------- | ---------------------- |
| Current Version  | **v18.4**              |
| Release Type     | Stable                 |
| Application Type | Progressive Web App    |
| Platform         | Static Web Application |
| Build System     | None                   |
| Offline Support  | Yes                    |
| Primary Language | Vanilla JavaScript     |

---

# Roadmap

Planned for future releases:

- Income tracking and full balance management
- Multiple/named budgets and savings goals
- Multi-currency support
- Recurring-expense automation (auto-logging, not just detection)
- Richer, exportable analytics reports
- Optional cross-device data sync
- Deeper AI-assisted financial insights

These aim to grow FinTrack from a dedicated expense tracker into a fuller personal finance tool while keeping its privacy-first, local-only design.

---

# Credits & Attributions

### Libraries

- **Chart.js** - interactive data visualisation.
- **jsPDF** & **jsPDF-AutoTable** - client-side PDF report generation.
- **Phosphor Icons** (duotone + bold) - primary iconography throughout the UI.
- **Google Fonts (Bricolage Grotesque, Figtree)** - typefaces.

### Inspiration

Design inspiration drawn from modern fintech products, Notion, and contemporary banking/budgeting dashboards. The bill-style summary takes its ticket layout from a payment-receipt reference design.

All application logic, interface design, security implementation, analytics engine, and documentation were designed and developed by **Ayush Rathour** unless otherwise stated.

---

# Contact

**Ayush Rathour**
Frontend Developer · Saharanpur, Uttar Pradesh, India

- **Portfolio:** https://ayushrathour.site
- **Live Application:** https://fintrack-ar.pages.dev
- **GitHub:** https://github.com/ayush-rathour
- **Email:** ayushrathour.dev@gmail.com

For collaborations, feature suggestions, or bug reports, please get in touch via GitHub or email.

---

# License

This project is licensed under the **MIT License**. The software is provided **"as is"**, without warranty of any kind.

> **Please Note:** While the source code is MIT-licensed, the FinTrack name, branding, visual identity, icons, and original content remain the intellectual property of the author. If reusing this project as a template, please replace all branding and project-specific content with your own.

---

<p align="center">
Built with precision, privacy, and a passion for better personal finance - by <strong>Ayush Rathour</strong>
</p>

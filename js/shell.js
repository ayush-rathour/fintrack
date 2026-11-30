/* =====================================================
   FinTrack v18.4 - shell.js
   Builds the chrome shared by every page (sidebar, top bar,
   mobile nav, add-expense sheet, PIN lock, modals, toasts)
   and wraps the page's own <main id="page"> content.
   Must load BEFORE script.js.
   ===================================================== */
(function () {
  "use strict";

  const body = document.body;
  const page = body.dataset.page || "home";

  const NAV = [
    {
      id: "home",
      href: "index.html",
      label: "Dashboard",
      icon: "ph-squares-four",
    },
    {
      id: "transactions",
      href: "transactions.html",
      label: "Transactions",
      icon: "ph-receipt",
    },
    {
      id: "insights",
      href: "insights.html",
      label: "Insights",
      icon: "ph-lightbulb",
    },
    {
      id: "analytics",
      href: "analytics.html",
      label: "Analytics",
      icon: "ph-chart-line",
    },
    {
      id: "settings",
      href: "settings.html",
      label: "Settings",
      icon: "ph-gear-six",
    },
  ];

  // Browsers without cross-document View Transitions get a simple fade-in instead
  if (!("onpagereveal" in window))
    document.documentElement.classList.add("ft-no-vt");

  const logo = () =>
    '<img class="logo-mark" src="assets/icons/icon.png" alt="" width="34" height="34" />';

  const navLinks = (cls) =>
    NAV.map(
      (n) =>
        `<a class="${cls}${n.id === page ? " active" : ""}" href="${n.href}" title="${n.label}"${
          n.id === page ? ' aria-current="page"' : ""
        }><i class="ph-duotone ${n.icon}"></i><span>${n.label}</span></a>`,
    ).join("");

  // Mobile bottom bar: icons only (label kept for screen readers via aria-label).
  // The active tab carries a pill that glides to the next tab during navigation.
  const bottomLinks = NAV.map((n) => {
    const on = n.id === page;
    return `<a class="bn-link${on ? " active" : ""}" href="${n.href}" aria-label="${n.label}" title="${n.label}"${
      on ? ' aria-current="page"' : ""
    }>${on ? '<span class="bn-pill" aria-hidden="true"></span>' : ""}<i class="${on ? "ph-bold" : "ph-duotone"} ${n.icon}"></i></a>`;
  }).join("");

  const longDate = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const title = body.dataset.title || "FinTrack";
  const sub = body.dataset.sub === "today" ? longDate : body.dataset.sub || "";

  let hasPin = false;
  let needsUnlock = false;
  try {
    hasPin = !!localStorage.getItem("userPIN");
    needsUnlock = hasPin && sessionStorage.getItem("ft_unlocked") !== "1";
  } catch (_) {}

  const cats = [
    ["food", "ph-fork-knife", "Food"],
    ["travel", "ph-car", "Travel"],
    ["shopping", "ph-shopping-bag", "Shopping"],
    ["health", "ph-heartbeat", "Health"],
    ["entertainment", "ph-game-controller", "Fun"],
    ["bills", "ph-receipt", "Bills"],
    ["education", "ph-book-open", "Learning"],
    ["other", "ph-dots-nine", "Other"],
  ];

  const frame = `
    <div class="app">
      <aside class="side" aria-label="Primary">
        <a class="brand" href="index.html" aria-label="FinTrack home">
          ${logo()}
          <span class="brand-name"><span class="brand-fin">Fin</span><span class="brand-track">Track</span></span>
        </a>
        <nav class="side-nav">${navLinks("side-link")}</nav>
        <div class="side-foot">
          <div class="privacy-note">
            <i class="ph-duotone ph-shield-check"></i>
            <p>Your expenses never leave this device.</p>
          </div>
          <a class="credit" href="https://ayushrathour.site" target="_blank" rel="noopener noreferrer">v18.4 · AR.dev</a>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <a class="topbar-brand" href="index.html" aria-label="FinTrack home">${logo()}</a>
          <div class="topbar-title">
            <h1>${title}</h1>
            ${sub ? `<p>${sub}</p>` : ""}
          </div>
          <div class="topbar-actions">
            <div class="header-chip" title="Total spent this month">
              <span class="chip-label">This month</span>
              <span class="chip-amount">₹<span id="header-month-total">0</span></span>
            </div>
            <button type="button" class="icon-btn" id="lock-now" aria-label="Lock FinTrack" title="Lock FinTrack">
              <i class="ph-duotone ph-lock-key"></i>
            </button>
            <button type="button" class="icon-btn" id="theme-quick" aria-label="Switch theme"></button>
            <button type="button" class="btn btn-primary add-top" data-open-sheet>
              <i class="ph-bold ph-plus"></i> Add expense
            </button>
          </div>
        </header>
        <div class="view" id="view-slot"></div>
      </div>
    </div>

    <nav class="bottom-nav" aria-label="Primary">${bottomLinks}</nav>
    <button type="button" class="fab" data-open-sheet aria-label="Add expense"><i class="ph-bold ph-plus"></i></button>

    <!-- Add / edit expense -->
    <div class="sheet-backdrop" id="sheet" hidden>
      <section class="form-card sheet-panel" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div class="sheet-grab" aria-hidden="true"></div>
        <header class="sheet-head">
          <h2 id="sheet-title">Add expense</h2>
          <button type="button" class="icon-btn" data-close-sheet aria-label="Close"><i class="ph-bold ph-x"></i></button>
        </header>
        <form id="expense-form" novalidate>
          <div class="amount-field">
            <label class="field-label" for="exp-amount">Amount</label>
            <div class="amount-wrap">
              <span class="amount-sym" aria-hidden="true">₹</span>
              <input class="amount-input" type="number" id="exp-amount" placeholder="0.00" min="0" step="0.01" inputmode="decimal" required />
            </div>
          </div>
          <div class="field-group">
            <label class="field-label" for="exp-desc">What was it for? <span id="desc-counter" class="desc-counter"></span></label>
            <input class="field-input" type="text" id="exp-desc" placeholder="Lunch, cab, groceries" autocomplete="off" required />
          </div>
          <div class="field-group">
            <label class="field-label" for="exp-date">Date</label>
            <input class="field-input" type="date" id="exp-date" required />
          </div>
          <div class="field-group">
            <span class="field-label" id="cat-label">Category</span>
            <div class="cat-grid" id="cat-grid" role="group" aria-labelledby="cat-label">
              ${cats
                .map(
                  (
                    [k, ic, lb],
                    i,
                  ) => `<button type="button" class="cat-btn${i === 0 ? " active" : ""}" data-cat="${k}">
                    <span class="cat-btn-icon cat-${k}"><i class="ph-duotone ${ic}"></i></span>
                    <span class="cat-btn-label">${lb}</span></button>`,
                )
                .join("")}
            </div>
          </div>
          <button type="submit" class="btn-record"><i class="ph-bold ph-plus"></i> Add expense</button>
        </form>
      </section>
    </div>

    <!-- PIN lock -->
    <div id="pin-overlay" class="pin-overlay" style="display:${needsUnlock ? "flex" : "none"}" role="dialog" aria-modal="true" aria-label="PIN lock">
      <div class="pin-box">
        <div class="pin-logo">${logo()}</div>
        <h2 id="pin-title">Secure Access</h2>
        <p id="pin-subtitle" class="pin-sub">Enter your PIN to continue</p>
        <div id="pin-dots" class="pin-dots" role="status"><span></span><span></span><span></span><span></span></div>
        <div class="pin-keypad" role="group" aria-label="PIN keypad">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" class="pin-key" data-key="${n}">${n}</button>`).join("")}
          <button type="button" class="pin-key pin-action" data-action="clear" aria-label="Delete"><i class="ph-bold ph-backspace"></i></button>
          <button type="button" class="pin-key" data-key="0">0</button>
          <button type="button" class="pin-key pin-action pin-go" data-action="submit" aria-label="Submit"><i class="ph-bold ph-check"></i></button>
        </div>
        <p id="pin-msg" class="pin-error" style="display:none" role="alert"></p>
        <p id="pin-retry-msg" class="pin-retry" style="display:none" role="status"></p>
      </div>
    </div>

    <!-- Custom export -->
    <div id="export-modal" class="modal-backdrop" style="display:none" role="dialog" aria-modal="true" aria-labelledby="export-title">
      <div class="modal-box modal-wide">
        <div class="modal-icon-wrap"><i class="ph-duotone ph-file-arrow-down"></i></div>
        <h3 id="export-title">Custom export</h3>
        <p>Choose a period and category, then export what matches.</p>
        <div class="mfield">
          <label class="field-label" for="export-period-select">Period</label>
          <select class="field-input" id="export-period-select">
            <option value="this-month" selected>This month</option>
            <option value="last-month">Last month</option>
            <option value="last-3-months">Last 3 months</option>
            <option value="this-year">This year</option>
            <option value="last-year">Last year</option>
            <option value="custom">Custom range</option>
          </select>
        </div>
        <div id="export-custom-dates-wrap" class="mfield-row" style="display:none">
          <div class="mfield"><label class="field-label" for="export-start-date">From</label><input class="field-input" type="date" id="export-start-date" /></div>
          <div class="mfield"><label class="field-label" for="export-end-date">To</label><input class="field-input" type="date" id="export-end-date" /></div>
        </div>
        <div class="mfield">
          <label class="field-label" for="export-cat-select">Category</label>
          <select class="field-input" id="export-cat-select">
            <option value="all" selected>All categories</option>
            <option value="food">Food &amp; Dining</option>
            <option value="travel">Travel</option>
            <option value="shopping">Shopping</option>
            <option value="health">Health</option>
            <option value="entertainment">Entertainment</option>
            <option value="bills">Bills</option>
            <option value="education">Education</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div id="export-preview-count" class="export-count">Matching transactions: 0</div>
        <div class="modal-btns">
          <button type="button" class="mbtn mbtn-primary" id="confirm-export-pdf"><i class="ph-duotone ph-file-pdf"></i> PDF</button>
          <button type="button" class="mbtn mbtn-outline" id="confirm-export-json"><i class="ph-duotone ph-file-code"></i> JSON</button>
          <button type="button" class="mbtn mbtn-ghost" id="cancel-export">Cancel</button>
        </div>
      </div>
    </div>

    <!-- Import -->
    <div id="import-modal" class="modal-backdrop" style="display:none" role="dialog" aria-modal="true" aria-labelledby="import-title">
      <div class="modal-box">
        <div class="modal-icon-wrap"><i class="ph-duotone ph-upload-simple"></i></div>
        <h3 id="import-title">Import preview</h3>
        <p id="import-summary">0 transactions detected.</p>
        <div class="modal-btns">
          <button type="button" class="mbtn mbtn-outline" id="merge-data">Merge</button>
          <button type="button" class="mbtn mbtn-primary" id="replace-data">Replace all</button>
          <button type="button" class="mbtn mbtn-ghost" id="cancel-import">Cancel</button>
        </div>
      </div>
    </div>

    <!-- Monthly summary bill -->
    <div id="summary-modal" class="modal-backdrop" style="display:none" role="dialog" aria-modal="true" aria-labelledby="summary-title">
      <div class="modal-box summary-box">
        <h3 id="summary-title" class="sr-only">Monthly summary</h3>
        <img id="summary-img" class="summary-img" alt="Monthly spending summary shown as a bill" />
        <div class="modal-btns">
          <button type="button" class="mbtn mbtn-primary" id="summary-share"><i class="ph-duotone ph-share-network"></i> Share</button>
          <button type="button" class="mbtn mbtn-outline" id="summary-save"><i class="ph-duotone ph-download-simple"></i> Save image</button>
          <button type="button" class="mbtn mbtn-ghost" id="summary-close">Close</button>
        </div>
      </div>
    </div>

    <!-- Confirm -->
    <div id="confirm-modal" class="modal-backdrop" style="display:none" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <div class="modal-box">
        <div class="modal-icon-wrap modal-icon-danger"><i class="ph-duotone ph-warning"></i></div>
        <h3 id="confirm-title">Confirm</h3>
        <p id="confirm-msg">Are you sure?</p>
        <div class="modal-btns">
          <button type="button" class="mbtn mbtn-outline" id="confirm-cancel-btn">Cancel</button>
          <button type="button" class="mbtn mbtn-danger" id="confirm-ok-btn">Confirm</button>
        </div>
      </div>
    </div>

    <input type="file" id="import-file" accept=".csv,.json" style="display:none" aria-hidden="true" />
    <div id="toast-container" role="region" aria-live="polite"></div>
  `;

  // Wrap the page's own content with the frame
  const pageEl = document.getElementById("page");
  body.insertAdjacentHTML("afterbegin", frame);
  if (pageEl) document.getElementById("view-slot").appendChild(pageEl);

  /* ---------------- Add / edit sheet ---------------- */
  const sheet = document.getElementById("sheet");
  let lastFocus = null;

  window.openSheet = function () {
    lastFocus = document.activeElement;
    sheet.hidden = false;
    body.classList.add("no-scroll");
    requestAnimationFrame(() => sheet.classList.add("open"));
    setTimeout(() => document.getElementById("exp-amount").focus(), 80);
  };

  window.closeSheet = function (saved) {
    if (sheet.hidden) return;
    sheet.classList.remove("open");
    body.classList.remove("no-scroll");
    setTimeout(() => {
      sheet.hidden = true;
    }, 240);
    // Closing mid-edit abandons the edit and clears the form
    if (!saved && typeof editingId !== "undefined" && editingId) {
      cancelEdit();
      document.getElementById("exp-desc").value = "";
      document.getElementById("exp-amount").value = "";
      document.getElementById("exp-date").value = today();
      document.getElementById("desc-counter").textContent = "";
      document
        .querySelectorAll(".cat-btn")
        .forEach((b, i) => b.classList.toggle("active", i === 0));
      activeCategory = "food";
    }
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };

  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-sheet]")) {
      e.preventDefault();
      window.openSheet();
    } else if (e.target.closest("[data-close-sheet]") || e.target === sheet) {
      window.closeSheet(false);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !sheet.hidden) window.closeSheet(false);

    // "n" opens a new expense from anywhere (not while typing)
    const t = e.target;
    const typing = t && /^(input|textarea|select)$/i.test(t.tagName);
    const pinOpen =
      document.getElementById("pin-overlay").style.display !== "none";
    if (
      e.key === "n" &&
      !typing &&
      !pinOpen &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      sheet.hidden
    ) {
      e.preventDefault();
      window.openSheet();
    }

    // Keep Tab inside the open sheet
    if (e.key === "Tab" && !sheet.hidden) {
      const f = [
        ...sheet.querySelectorAll("button, input, select, a[href]"),
      ].filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  /* ---------------- Lock now ---------------- */
  document.getElementById("lock-now").addEventListener("click", () => {
    if (!localStorage.getItem("userPIN")) {
      if (typeof showToast === "function")
        showToast("Set a PIN in Settings to use the lock.", "info");
      return;
    }
    try {
      sessionStorage.removeItem("ft_unlocked");
    } catch (_) {}
    if (typeof openPinOverlay === "function") openPinOverlay("unlock");
  });

  /* ---------------- Deep link: ?action=add-expense ---------------- */
  const deepLink = () => {
    const action = new URLSearchParams(location.search).get("action");
    if (action === "add-expense") window.openSheet();
  };
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", deepLink);
  else deepLink();

  /* ---------------- Page transition direction ----------------
     Moving to a tab further right/down the nav slides the new page in from
     the right; moving back slides it in from the left. */
  const idxOf = (u) => {
    try {
      const f =
        new URL(u, location.href).pathname.split("/").pop() || "index.html";
      return NAV.findIndex((n) => n.href === f);
    } catch (_) {
      return -1;
    }
  };
  const addDir = (vt, from, to) => {
    if (!vt || !vt.types || from < 0 || to < 0) return;
    vt.types.add(to > from ? "ft-forward" : to < from ? "ft-back" : "ft-same");
  };
  window.addEventListener("pageswap", (e) => {
    if (e.viewTransition && e.activation && e.activation.entry)
      addDir(
        e.viewTransition,
        idxOf(location.href),
        idxOf(e.activation.entry.url),
      );
  });
  window.addEventListener("pagereveal", (e) => {
    const a = window.navigation && navigation.activation;
    if (e.viewTransition && a && a.from)
      addDir(e.viewTransition, idxOf(a.from.url), idxOf(location.href));
  });
})();

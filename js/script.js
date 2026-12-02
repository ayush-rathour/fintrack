// =====================================================
// FinTrack v18.4 - script.js (multi-page engine)
// =====================================================

// =====================================================
// MULTI-PAGE HELPERS
// Every page only contains part of the UI. $id() returns a detached
// placeholder when an element is absent so shared logic never throws.
// =====================================================
const _ftStub = {};
function $id(id) {
  return (
    document.getElementById(id) ||
    _ftStub[id] ||
    (_ftStub[id] = document.createElement("div"))
  );
}
const hasEl = (id) => !!document.getElementById(id);

// =====================================================
// DATA & STATE
// =====================================================

/** @type {Array<{id:number, desc:string, amount:number, date:string, cat:string}>} */
let expenses = JSON.parse(localStorage.getItem("ft_expenses") || "[]");

let activeFilter = "all";
let activeSort = "date-desc";
let activeCategory = "food";
let activePeriod = 7;
let activeTabIndex = 0;

/** Chart.js instances (kept so we can update instead of rebuild) */
let chartTrend = null,
  chartCategory = null,
  chartWeekly = null;

// =====================================================
// CATEGORY METADATA
// =====================================================

const CAT = {
  food: { icon: "ph-duotone ph-fork-knife", label: "Food & Dining" },
  travel: { icon: "ph-duotone ph-car", label: "Travel" },
  shopping: { icon: "ph-duotone ph-shopping-bag", label: "Shopping" },
  health: { icon: "ph-duotone ph-heartbeat", label: "Health" },
  entertainment: {
    icon: "ph-duotone ph-game-controller",
    label: "Entertainment",
  },
  bills: { icon: "ph-duotone ph-receipt", label: "Bills" },
  education: { icon: "ph-duotone ph-book-open", label: "Education" },
  other: { icon: "ph-duotone ph-dots-nine", label: "Other" },
};

const CAT_COLORS = {
  food: "#C98310",
  travel: "#1F5BD6",
  shopping: "#7C4DDB",
  health: "#12915F",
  entertainment: "#D6395A",
  bills: "#0E8FA8",
  education: "#4A55D6",
  other: "#6B7794",
};

const CAT_COLORS_DARK = {
  food: "#F2B35C",
  travel: "#4F8BFF",
  shopping: "#B58CFF",
  health: "#44D6A0",
  entertainment: "#FF7A93",
  bills: "#3CC8E0",
  education: "#8C98FF",
  other: "#8D99B5",
};

// =====================================================
// THEME SYSTEM
// =====================================================

let activeTheme = localStorage.getItem("ft_theme") || "dark";

function applyTheme(mode) {
  if (mode !== "light" && mode !== "dark") mode = "light";
  activeTheme = mode;
  localStorage.setItem("ft_theme", mode);
  document.documentElement.setAttribute("data-theme", mode);

  const toggle = $id("theme-toggle");
  const btns = toggle.querySelectorAll(".theme-btn");
  const idx = mode === "dark" ? 1 : 0;

  btns.forEach((b, i) => b.classList.toggle("active", i === idx));
  toggle.setAttribute("data-active", idx + 1);

  const quick = document.getElementById("theme-quick");
  if (quick) {
    quick.innerHTML =
      mode === "dark"
        ? '<i class="ph-duotone ph-sun"></i>'
        : '<i class="ph-duotone ph-moon"></i>';
    quick.setAttribute(
      "aria-label",
      mode === "dark" ? "Switch to light theme" : "Switch to dark theme",
    );
  }

  // Refresh charts when this page has them
  if (hasEl("trendChart") && typeof Chart !== "undefined") {
    renderCharts();
  }
}

function initThemeToggle() {
  document
    .getElementById("theme-quick")
    ?.addEventListener("click", () => applyTheme(isDark() ? "light" : "dark"));
  document.querySelectorAll(".theme-btn").forEach((btn) => {
    btn.addEventListener("click", () => applyTheme(btn.dataset.mode));
  });
  const stored = localStorage.getItem("ft_theme") || "dark";
  applyTheme(stored === "system" ? "dark" : stored);
}

function isDark() {
  return document.documentElement.getAttribute("data-theme") === "dark";
}

function getChartColors() {
  return isDark() ? CAT_COLORS_DARK : CAT_COLORS;
}

// =====================================================
// INACTIVITY TIMER
// =====================================================

let AUTO_LOCK = parseInt(localStorage.getItem("ft_autolock") || "30000", 10);

/** Reposition the sliding pill behind the active timer segment */
function updateTimerPill() {
  const segsEl = $id("timer-segments");
  const activeBtn = segsEl?.querySelector(".timer-seg.active");
  if (!segsEl || !activeBtn) return;
  const sr = segsEl.getBoundingClientRect();
  const br = activeBtn.getBoundingClientRect();
  segsEl.style.setProperty("--timer-pill-left", br.left - sr.left + 3 + "px");
  segsEl.style.setProperty("--timer-pill-width", br.width - 2 + "px");
}

function initTimerSegments() {
  const segs = document.querySelectorAll(".timer-seg");
  segs.forEach((seg) => {
    const ms = parseInt(seg.dataset.ms, 10);
    seg.classList.toggle("active", ms === AUTO_LOCK);
    seg.addEventListener("click", () => {
      AUTO_LOCK = ms;
      localStorage.setItem("ft_autolock", ms);
      segs.forEach((s) =>
        s.classList.toggle("active", parseInt(s.dataset.ms, 10) === ms),
      );
      updateTimerPill();
      resetIdle();
      showToast(
        ms === 0
          ? "Auto-lock disabled."
          : `Auto-lock set to ${seg.textContent.trim()}.`,
        ms === 0 ? "info" : "success",
      );
    });
  });
  setTimeout(updateTimerPill, 50);
}

// =====================================================
// DESCRIPTION COUNTER + INPUT VALIDATION
// =====================================================

const DESC_MAX = 60;

function initInputEnhancements() {
  const descInput = $id("exp-desc");
  const counter = $id("desc-counter");
  const amountInput = $id("exp-amount");

  descInput.setAttribute("maxlength", DESC_MAX);

  descInput.addEventListener("input", () => {
    const len = descInput.value.length;
    const remaining = DESC_MAX - len;
    counter.textContent = len > 0 ? `${len}/${DESC_MAX}` : "";
    counter.className =
      "desc-counter" +
      (remaining <= 5 ? " at-limit" : remaining <= 15 ? " near-limit" : "");
  });

  amountInput.addEventListener("input", () => {
    const val = parseFloat(amountInput.value);
    amountInput.classList.toggle("input-valid", !isNaN(val) && val > 0);
  });

  amountInput.addEventListener("blur", () => {
    if (!amountInput.value) amountInput.classList.remove("input-valid");
  });
}

// =====================================================
// SKELETON LOADER
// =====================================================

function showSkeleton(count = 3) {
  const list = $id("expense-list");
  const empty = $id("empty-state");
  empty.style.display = "none";
  list.innerHTML = Array.from(
    { length: count },
    () => `
    <li class="skeleton-item">
      <div class="skeleton-block skeleton-icon"></div>
      <div class="skeleton-body">
        <div class="skeleton-block skeleton-line-a"></div>
        <div class="skeleton-block skeleton-line-b"></div>
      </div>
      <div class="skeleton-block skeleton-amount"></div>
    </li>`,
  ).join("");
}

// =====================================================
// SCROLL-REVEAL
// =====================================================

let revealObserver = null;

function initScrollReveal() {
  if (revealObserver) revealObserver.disconnect();
  revealObserver = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.remove("reveal-hidden");
          entry.target.classList.add("reveal-visible");
          revealObserver.unobserve(entry.target);
        }
      }),
    { threshold: 0.1, rootMargin: "0px 0px -20px 0px" },
  );
}

/** Apply reveal animation to items beyond index 5 (off-screen on load) */
function observeExpenseItems() {
  if (!revealObserver) return;
  document.querySelectorAll(".expense-item").forEach((item, i) => {
    if (i >= 6) {
      item.classList.add("reveal-hidden");
      revealObserver.observe(item);
    }
  });
}

// =====================================================
// FORMATTING HELPERS
// =====================================================

function fmt(n) {
  return Number(n).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtCompact(n) {
  if (n >= 100000) return "₹" + (n / 100000).toFixed(1) + "L";
  if (n >= 1000) return "₹" + (n / 1000).toFixed(1) + "K";
  return "₹" + fmt(n);
}

function formatDate(dateStr) {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function today() {
  return new Date().toISOString().split("T")[0];
}

function saveExpenses() {
  localStorage.setItem("ft_expenses", JSON.stringify(expenses));
}

/** Returns expenses within the last `period` days (0 = all) */
function getFiltered(period = activePeriod) {
  if (!period) return [...expenses];
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - period);
  return expenses.filter((e) => new Date(e.date + "T00:00:00") >= cutoff);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// =====================================================
// RIPPLE EFFECT
// =====================================================

function addRipple(e) {
  const btn = e.currentTarget;
  const target = btn;
  if (!target) return;

  target.querySelector(".ripple-wave")?.remove();

  const rect = target.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 2.2;
  const x = (e.clientX ?? rect.left + rect.width / 2) - rect.left - size / 2;
  const y = (e.clientY ?? rect.top + rect.height / 2) - rect.top - size / 2;

  const ripple = document.createElement("span");
  ripple.className = "ripple-wave";
  ripple.style.cssText = `width:${size}px;height:${size}px;left:${x}px;top:${y}px;position:absolute;`;
  target.appendChild(ripple);
  ripple.addEventListener("animationend", () => ripple.remove(), {
    once: true,
  });
}

function attachRipples() {
  const sel = ".btn-record, .cat-btn, .period-btn, .mbtn, .pin-key, .timer-seg";
  document
    .querySelectorAll(sel)
    .forEach((el) => el.addEventListener("click", addRipple));
}

// =====================================================
// ANIMATED NUMBER COUNTER
// =====================================================

function animateNumber(el, target, decimals = 2, duration = 500) {
  const start = parseFloat(el.textContent.replace(/,/g, "")) || 0;
  const diff = target - start;
  if (Math.abs(diff) < 0.01) return;

  const startTime = performance.now();

  // Trigger CSS pop class on the parent .stat-value
  const valEl = el.closest(".stat-value") || el.parentElement;
  valEl?.classList.remove("num-updated");
  requestAnimationFrame(() =>
    requestAnimationFrame(() => valEl?.classList.add("num-updated")),
  );
  setTimeout(() => valEl?.classList.remove("num-updated"), 450);

  function step(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 4); // ease-out quart
    el.textContent = Number(start + diff * eased).toLocaleString("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

// =====================================================
// TOAST NOTIFICATIONS
// =====================================================

function showToast(msg, type = "info") {
  const icons = {
    success: "ph-duotone ph-check-circle",
    error: "ph-duotone ph-x-circle",
    info: "ph-duotone ph-info",
    warning: "ph-duotone ph-warning-circle",
  };

  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.innerHTML = `<i class="${icons[type] ?? icons.info}"></i><span>${msg}</span><div class="toast-progress"></div>`;
  $id("toast-container").appendChild(t);

  setTimeout(() => {
    t.classList.add("hiding");
    t.addEventListener("animationend", () => t.remove(), { once: true });
  }, 3400);
}

/**
 * Toast with an inline "Undo" action. The timer runs for `duration` ms;
 * clicking Undo cancels the timer and fires `onUndo` before the toast closes.
 */
function showUndoToast(msg, onUndo, duration = 5000) {
  const t = document.createElement("div");
  t.className = "toast info toast-undo";
  t.innerHTML = `
    <i class="ph-duotone ph-trash"></i>
    <span>${msg}</span>
    <button type="button" class="toast-undo-btn">Undo</button>
    <div class="toast-progress" style="animation-duration:${duration}ms;"></div>`;
  $id("toast-container").appendChild(t);

  let settled = false;
  const closeToast = () => {
    if (t.classList.contains("hiding")) return;
    t.classList.add("hiding");
    t.addEventListener("animationend", () => t.remove(), { once: true });
  };

  const timer = setTimeout(() => {
    if (!settled) {
      settled = true;
      closeToast();
    }
  }, duration);

  t.querySelector(".toast-undo-btn").addEventListener("click", () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    onUndo?.();
    closeToast();
  });
}

// =====================================================
// CATEGORY PICKER
// =====================================================

document.querySelectorAll(".cat-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document
      .querySelectorAll(".cat-btn")
      .forEach((b) => b.classList.remove("active", "just-selected"));
    btn.classList.add("active", "just-selected");
    activeCategory = btn.dataset.cat;
    btn.addEventListener(
      "animationend",
      () => btn.classList.remove("just-selected"),
      { once: true },
    );
  });
});

// =====================================================
// ADD / EDIT EXPENSE - form submit handler
// =====================================================

$id("expense-form").addEventListener("submit", (e) => {
  e.preventDefault();

  const desc = $id("exp-desc").value.trim();
  const amount = parseFloat($id("exp-amount").value);
  const date = $id("exp-date").value;

  if (!desc) {
    showToast("Description is required.", "warning");
    return;
  }
  if (!amount || amount <= 0) {
    showToast("Enter a valid amount.", "warning");
    return;
  }
  if (!date) {
    showToast("Select a date.", "warning");
    return;
  }

  if (editingId) {
    // Update existing entry in-place
    const idx = expenses.findIndex((ex) => ex.id === editingId);
    if (idx !== -1)
      expenses[idx] = {
        id: editingId,
        desc,
        amount,
        date,
        cat: activeCategory,
      };
    cancelEdit();
    saveExpenses();
    renderExpenseList();
    updateStats();
    showToast("Changes saved.", "success");
  } else {
    // New entry
    const expense = { id: Date.now(), desc, amount, date, cat: activeCategory };
    expenses.push(expense);
    saveExpenses();

    renderExpenseList();
    updateStats();

    // Flash the new item with a border glow
    setTimeout(() => {
      const newItem = document.querySelector(
        `.expense-item[data-id="${expense.id}"]`,
      );
      if (newItem) {
        newItem.classList.add("new-flash");
        newItem.addEventListener(
          "animationend",
          () => newItem.classList.remove("new-flash"),
          { once: true },
        );
      }
    }, 50);

    showToast("Expense added.", "success");
  }

  // Reset form fields
  $id("exp-desc").value = "";
  $id("exp-amount").value = "";
  $id("exp-date").value = today();
  $id("desc-counter").textContent = "";

  window.closeSheet?.(true);

  // Reset category picker to Food
  document
    .querySelectorAll(".cat-btn")
    .forEach((b) => b.classList.remove("active", "just-selected"));
  document.querySelector('.cat-btn[data-cat="food"]').classList.add("active");
  activeCategory = "food";
});

// =====================================================
// EDIT EXPENSE
// =====================================================

let editingId = null;

function editExpense(id) {
  const exp = expenses.find((e) => e.id === id);
  if (!exp) return;

  cancelEdit(); // clear any prior editing state

  editingId = id;
  $id("exp-desc").value = exp.desc;
  $id("exp-amount").value = exp.amount;
  $id("exp-date").value = exp.date;

  // Sync category picker
  document.querySelectorAll(".cat-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.cat === exp.cat);
  });
  activeCategory = exp.cat;

  // Visual editing indicator on form
  document.querySelector(".form-card").classList.add("editing-mode");
  document.querySelector(".btn-record").innerHTML =
    '<i class="ph-duotone ph-floppy-disk"></i> Save changes';

  // Dim the item being edited
  document.querySelectorAll(".expense-item").forEach((el) => {
    el.classList.toggle("being-edited", parseInt(el.dataset.id) === id);
  });

  $id("sheet-title").textContent = "Edit expense";
  window.openSheet?.();
}

function cancelEdit() {
  if (!editingId) return;
  editingId = null;
  document.querySelector(".form-card").classList.remove("editing-mode");
  document.querySelector(".btn-record").innerHTML =
    '<i class="ph-bold ph-plus"></i> Add expense';
  $id("sheet-title").textContent = "Add expense";
  document
    .querySelectorAll(".expense-item")
    .forEach((el) => el.classList.remove("being-edited"));
}

// =====================================================
// DELETE EXPENSE
// =====================================================

function deleteExpense(id) {
  const idx = expenses.findIndex((e) => e.id === id);
  if (idx === -1) return;

  // Keep a copy so we can restore it if the user hits Undo
  const removedExpense = expenses[idx];
  const wasEditingThis = editingId === id;
  if (wasEditingThis) cancelEdit();

  const finalizeRemoval = () => {
    expenses = expenses.filter((e) => e.id !== id);
    saveExpenses();
    renderExpenseList();
    updateStats();
  };

  const item = document.querySelector(`.expense-item[data-id="${id}"]`);
  if (item) {
    item.classList.add("removing");
    setTimeout(finalizeRemoval, 310);
  } else {
    finalizeRemoval();
  }

  showUndoToast(
    `Deleted "${escapeHtml(removedExpense.desc)}"`,
    () => {
      // Only restore if it hasn't already been re-added some other way
      if (!expenses.some((e) => e.id === removedExpense.id)) {
        expenses.push(removedExpense);
        saveExpenses();
        renderExpenseList();
        updateStats();
        showToast("Expense restored.", "success");
      }
    },
    5000,
  );
}

// =====================================================
// RENDER EXPENSE LIST - keyed diffing for smooth updates
// =====================================================

function renderExpenseList() {
  const list = $id("expense-list");
  const empty = $id("empty-state");
  const query = ($id("search-input").value || "").toLowerCase().trim();

  // Sort
  let items = [...expenses];
  if (activeSort === "amount-desc")
    items.sort((a, b) => b.amount - a.amount || b.id - a.id);
  else if (activeSort === "amount-asc")
    items.sort((a, b) => a.amount - b.amount || a.id - b.id);
  else if (activeSort === "date-asc")
    items.sort((a, b) => new Date(a.date) - new Date(b.date) || a.id - b.id);
  else items.sort((a, b) => new Date(b.date) - new Date(a.date) || b.id - a.id);

  // Category filter
  if (activeFilter !== "all")
    items = items.filter((e) => e.cat === activeFilter);

  // Search filter (all query words must appear)
  if (query) {
    items = items.filter((e) => {
      const text =
        `${e.desc} ${e.amount} ${formatDate(e.date)} ${e.cat}`.toLowerCase();
      return query.split(" ").every((w) => text.includes(w));
    });
  }

  const shownSum = items.reduce((t, e) => t + e.amount, 0);
  $id("list-count").textContent =
    items.length === expenses.length
      ? `${items.length} expense${items.length !== 1 ? "s" : ""}`
      : `${items.length} of ${expenses.length} expenses`;
  $id("list-sum").textContent = "₹" + fmt(shownSum);

  const limit = parseInt(list.dataset.limit || "0", 10);
  if (limit > 0) items = items.slice(0, limit);

  if (!items.length) {
    list.innerHTML = "";
    $id("empty-title").textContent = expenses.length
      ? "Nothing matches"
      : "No expenses yet";
    $id("empty-text").textContent = expenses.length
      ? "Try a different search or clear the category filter."
      : "Add your first expense and your month starts to take shape.";
    $id("empty-add").style.display = expenses.length ? "none" : "";
    empty.style.display = "flex";
    return;
  }
  empty.style.display = "none";

  const newIds = new Set(items.map((e) => e.id));

  // Remove stale items
  list.querySelectorAll(".expense-item").forEach((el) => {
    if (!newIds.has(parseInt(el.dataset.id))) {
      el.classList.add("removing");
      setTimeout(() => el.remove(), 310);
    }
  });

  // Insert or update items in order
  items.forEach((e, i) => {
    const cat = CAT[e.cat] || CAT.other;
    const html = `
      <div class="exp-icon cat-${e.cat}"><i class="${cat.icon}"></i></div>
      <div class="exp-body">
        <div class="exp-desc">${escapeHtml(e.desc)}</div>
        <div class="exp-meta">
          <span class="exp-date">${formatDate(e.date)}</span>
          <span class="exp-cat-badge badge-${e.cat}">${cat.label}</span>
        </div>
      </div>
      <span class="exp-amount">₹${fmt(e.amount)}</span>
      <div class="exp-actions">
        <button type="button" class="exp-edit" onclick="editExpense(${e.id})" aria-label="Edit ${escapeHtml(e.desc)}"><i class="ph-duotone ph-pencil-simple"></i></button>
        <button type="button" class="exp-delete" onclick="deleteExpense(${e.id})" aria-label="Delete ${escapeHtml(e.desc)}"><i class="ph-duotone ph-trash"></i></button>
      </div>`;

    let el = list.querySelector(`.expense-item[data-id="${e.id}"]`);
    if (!el) {
      el = document.createElement("li");
      el.setAttribute("role", "listitem");
      el.className = "expense-item";
      el.dataset.id = e.id;
      el.innerHTML = html;
      list.insertBefore(el, list.children[i] ?? null);
    } else {
      if (el._ftHtml !== html) el.innerHTML = html;
      const ref = list.children[i] ?? null;
      if (el !== ref) list.insertBefore(el, ref);
    }

    el._ftHtml = html;
    el.classList.toggle("being-edited", e.id === editingId);
  });

  observeExpenseItems();
}

// =====================================================
// STATS - single-pass computation
// =====================================================

function updateStats() {
  const todayStr = today();
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  let total = 0,
    todayAmt = 0,
    todayCount = 0,
    monthTotal = 0;
  const dateSet = new Set();
  const allMs = [];

  for (const e of expenses) {
    total += e.amount;
    dateSet.add(e.date);
    allMs.push(new Date(e.date + "T00:00:00").getTime());

    if (e.date === todayStr) {
      todayAmt += e.amount;
      todayCount++;
    }

    const d = new Date(e.date + "T00:00:00");
    if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
      monthTotal += e.amount;
    }
  }

  // Daily average: use span of dates, capped at 90 days
  let spanDays = dateSet.size;
  if (expenses.length > 1 && allMs.length > 1) {
    const fullSpan =
      Math.round((Math.max(...allMs) - Math.min(...allMs)) / 86400000) + 1;
    spanDays = Math.min(fullSpan, 90);
  }
  const avg = spanDays > 0 ? total / spanDays : 0;

  // DOM updates
  animateNumber($id("stat-total"), total);
  animateNumber($id("stat-today"), todayAmt);
  animateNumber($id("stat-avg"), avg);
  animateNumber($id("header-month-total"), monthTotal);

  $id("stat-total-count").textContent =
    `${expenses.length} Expense${expenses.length !== 1 ? "s" : ""}`;
  $id("stat-today-count").textContent =
    `${todayCount} Transaction${todayCount !== 1 ? "s" : ""}`;
  $id("stat-avg-days").textContent =
    `Across ${spanDays} day${spanDays !== 1 ? "s" : ""}`;

  updateBudgetBar(monthTotal);

  window.onDataChange?.({ monthTotal, total, todayAmt, avg });

  // Flash header chip
  const chip = document.querySelector(".header-chip");
  chip?.classList.remove("updated");
  requestAnimationFrame(() =>
    requestAnimationFrame(() => chip?.classList.add("updated")),
  );
}

// =====================================================
// BUDGET BAR
// =====================================================

function updateBudgetBar(monthTotal) {
  const budget = parseFloat(localStorage.getItem("ft_budget") || "0");
  const bar = $id("budget-bar-wrap");
  const hasBudget = budget > 0;
  $id("budget-empty").style.display = hasBudget ? "none" : "";
  bar.style.display = hasBudget ? "" : "none";
  if (!hasBudget) return;

  const pct = Math.min((monthTotal / budget) * 100, 100);
  const fill = $id("budget-bar-fill");
  const lbl = $id("budget-bar-label");

  fill.style.width = pct + "%";
  fill.className =
    "budget-fill" +
    (pct >= 100 ? " budget-over" : pct >= 80 ? " budget-warn" : "");

  const remaining = budget - monthTotal;
  if (remaining <= 0) {
    lbl.textContent = `Over budget by ₹${fmt(Math.abs(remaining))}`;
    lbl.className = "budget-label budget-label-over";
  } else {
    lbl.textContent = `₹${fmt(remaining)} left of ₹${fmt(budget)} budget`;
    lbl.className = "budget-label" + (pct >= 80 ? " budget-label-warn" : "");
  }
}

// =====================================================
// SHARE MONTHLY SUMMARY (bill-style image)
// =====================================================

// Collects the same numbers the old text summary used.
function getMonthlySummaryData() {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  const monthExpenses = expenses.filter((e) => {
    const d = new Date(e.date + "T00:00:00");
    return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  });
  if (!monthExpenses.length) return null;

  const total = monthExpenses.reduce((s, e) => s + e.amount, 0);
  const uniqueDays = new Set(monthExpenses.map((e) => e.date)).size;
  const dailyAvg = uniqueDays > 0 ? total / uniqueDays : 0;

  const catTotals = {};
  monthExpenses.forEach((e) => {
    catTotals[e.cat] = (catTotals[e.cat] || 0) + e.amount;
  });
  const topCats = Object.entries(catTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([cat, amt]) => ({
      cat,
      label: (CAT[cat] || CAT.other).label,
      amount: amt,
      pct: Math.round((amt / total) * 100),
    }));

  const biggest = monthExpenses.reduce(
    (m, e) => (e.amount > m.amount ? e : m),
    monthExpenses[0],
  );

  const lastMonthDate = new Date(currentYear, currentMonth - 1, 1);
  const lastTotal = expenses
    .filter((e) => {
      const d = new Date(e.date + "T00:00:00");
      return (
        d.getMonth() === lastMonthDate.getMonth() &&
        d.getFullYear() === lastMonthDate.getFullYear()
      );
    })
    .reduce((s, e) => s + e.amount, 0);

  let trend = null;
  if (lastTotal > 0) {
    const diff = total - lastTotal;
    trend = {
      up: diff > 0,
      pct: Math.abs((diff / lastTotal) * 100).toFixed(0),
      diff: Math.abs(diff),
    };
  }

  const budgetVal = parseFloat(localStorage.getItem("ft_budget") || "0");
  const budget =
    budgetVal > 0
      ? {
          amount: budgetVal,
          pct: Math.round((total / budgetVal) * 100),
          left: Math.max(budgetVal - total, 0),
        }
      : null;

  return {
    monthName: now.toLocaleString("en-US", { month: "long", year: "numeric" }),
    total,
    txCount: monthExpenses.length,
    dailyAvg,
    trend,
    budget,
    topCats,
    biggest,
  };
}

// Plain-text version, kept only as a fallback if the image cannot be made.
function buildSummaryText(s) {
  const div = "─".repeat(30);
  const sign = s.trend && s.trend.up ? "+" : "-";
  return [
    `FinTrack - ${s.monthName}`,
    div,
    `Total Spent    ₹${fmt(s.total)}`,
    `Transactions   ${s.txCount}`,
    `Daily Average  ₹${fmt(s.dailyAvg)}`,
    s.trend
      ? `Trend          ${sign}${s.trend.pct}% vs last month (${sign}₹${fmt(s.trend.diff)})`
      : null,
    s.budget
      ? `Budget         ₹${fmt(s.budget.amount)}  |  ${s.budget.pct}% used  |  ₹${fmt(s.budget.left)} left`
      : null,
    div,
    `Top Categories`,
    ...s.topCats.map(
      (c) => `${c.label.padEnd(14)} ₹${fmt(c.amount)} (${c.pct}%)`,
    ),
    div,
    `Biggest Expense`,
    `₹${fmt(s.biggest.amount)} - ${s.biggest.desc}`,
    formatDate(s.biggest.date),
    div,
    `Tracked with FinTrack`,
  ]
    .filter(Boolean)
    .join("\n");
}

function loadSummaryIcon() {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "assets/icons/icon.png";
  });
}

// Deterministic, decorative barcode so the same month always looks the same.
function summaryBarcode(seedText) {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const rnd = () => {
    h ^= h << 13;
    h >>>= 0;
    h ^= h >>> 17;
    h ^= h << 5;
    h >>>= 0;
    return h / 4294967296;
  };
  const bars = [];
  for (let i = 0; i < 46; i++) bars.push(1 + Math.floor(rnd() * 4));
  let digits = "";
  for (let i = 0; i < 22; i++) digits += Math.floor(rnd() * 10);
  return { bars, digits };
}

// Draws the bill. Called once with draw=false to measure, then draw=true.
function layoutSummaryBill(ctx, s, icon, W, draw) {
  const PAD = 20; // space around the ticket
  const TW = W - PAD * 2; // ticket width
  const X = PAD;
  const IN = 30; // inner padding
  const L = X + IN;
  const R = X + TW - IN;
  const CW = R - L;
  const INK = "#14192b";
  const MUTED = "#6a7288";
  const LINE = "#d3d7e0";
  const BG = "#e9eaee";
  const display = '"Bricolage Grotesque", "Figtree", system-ui, sans-serif';
  const body = '"Figtree", system-ui, -apple-system, "Segoe UI", sans-serif';

  const setFont = (weight, size, family = body) => {
    ctx.font = `${weight} ${size}px ${family}`;
  };
  const spaced = (px) => {
    if ("letterSpacing" in ctx) ctx.letterSpacing = px + "px";
  };
  const fit = (text, maxW) => {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(t + "…").width > maxW)
      t = t.slice(0, -1);
    return t.trimEnd() + "…";
  };
  const text = (str, x, y, color, align = "left") => {
    if (!draw) return;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
  };
  const label = (str, x, y, align = "left") => {
    setFont(600, 11.5);
    spaced(0.8);
    text(str.toUpperCase(), x, y, MUTED, align);
    spaced(0);
  };
  const dashed = (y, x1, x2, color = LINE) => {
    if (!draw) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([9, 8]);
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
    ctx.restore();
  };
  const roundRect = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  ctx.textBaseline = "alphabetic";
  const notches = []; // circles cut out of the ticket edge
  let y = PAD + 36;

  // ---- Header
  const ICON = 60;
  if (draw && icon) {
    ctx.save();
    roundRect(W / 2 - ICON / 2, y, ICON, ICON, 15);
    ctx.clip();
    ctx.drawImage(icon, W / 2 - ICON / 2, y, ICON, ICON);
    ctx.restore();
  }
  y += ICON + 34;
  setFont(700, 27, display);
  text(s.monthName, W / 2, y, INK, "center");
  y += 28;
  setFont(400, 15);
  text("Your monthly spending summary", W / 2, y, MUTED, "center");
  y += 36;

  // ---- Tear line with side notches
  const tearY = y;
  notches.push({ x: X, y: tearY, r: 15 }, { x: X + TW, y: tearY, r: 15 });
  dashed(tearY, X + 36, X + TW - 36);
  y += 42;

  // ---- Key figures
  const statRow = (lLabel, lValue, rLabel, rValue, rColor, rSub) => {
    label(lLabel, L, y);
    if (rLabel) label(rLabel, R, y, "right");
    y += 26;
    setFont(700, 21, display);
    text(lValue, L, y, INK);
    if (rValue) {
      setFont(700, 21, display);
      text(rValue, R, y, rColor || INK, "right");
    }
    if (rSub) {
      y += 19;
      setFont(500, 12.5);
      text(rSub, R, y, MUTED, "right");
    }
    y += 34;
  };

  statRow("Total spent", "₹" + fmt(s.total), "Transactions", String(s.txCount));
  if (s.trend) {
    statRow(
      "Daily average",
      "₹" + fmt(s.dailyAvg),
      "Trend",
      `${s.trend.up ? "+" : "-"}${s.trend.pct}%`,
      s.trend.up ? "#d03253" : "#0f8a5a",
      `${s.trend.up ? "+" : "-"}₹${fmt(s.trend.diff)} vs last month`,
    );
  } else {
    statRow("Daily average", "₹" + fmt(s.dailyAvg));
  }

  // ---- Budget pill
  if (s.budget) {
    const bh = 94;
    if (draw) {
      ctx.fillStyle = "#edf1fd";
      roundRect(L, y, CW, bh, 16);
      ctx.fill();
      // twin discs, echoing the card badge in the reference
      ctx.fillStyle = "#2f6bf0";
      ctx.beginPath();
      ctx.arc(L + 28, y + 30, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(232,176,60,0.92)";
      ctx.beginPath();
      ctx.arc(L + 40, y + 30, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    setFont(600, 16);
    text(`Budget ₹${fmt(s.budget.amount)}`, L + 64, y + 28, INK);
    setFont(500, 13.5);
    const over = s.budget.pct > 100;
    text(
      `${s.budget.pct}% used  |  ₹${fmt(s.budget.left)} left`,
      L + 64,
      y + 47,
      over ? "#d03253" : MUTED,
    );
    if (draw) {
      const bx = L + 20;
      const bw = CW - 40;
      const by = y + 68;
      ctx.fillStyle = "rgba(47,107,240,0.16)";
      roundRect(bx, by, bw, 8, 4);
      ctx.fill();
      const fill = Math.min(s.budget.pct, 100) / 100;
      ctx.fillStyle =
        s.budget.pct > 100
          ? "#d03253"
          : s.budget.pct >= 80
            ? "#e0a030"
            : "#2f6bf0";
      if (fill > 0) {
        roundRect(bx, by, Math.max(bw * fill, 8), 8, 4);
        ctx.fill();
      }
    }
    y += bh + 30;
  }

  dashed(y, L, R);
  y += 34;

  // ---- Top categories
  label("Top categories", L, y);
  y += 4;
  s.topCats.forEach((c) => {
    y += 32;
    if (draw) {
      ctx.fillStyle = CAT_COLORS[c.cat] || CAT_COLORS.other;
      ctx.beginPath();
      ctx.arc(L + 5, y - 5, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    setFont(600, 15.5);
    text(fit(c.label, CW * 0.5), L + 20, y, INK);
    setFont(700, 15.5);
    const amt = "₹" + fmt(c.amount);
    text(amt, R, y, INK, "right");
    const amtW = ctx.measureText(amt).width;
    setFont(500, 13);
    text(`${c.pct}%`, R - amtW - 10, y, MUTED, "right");
  });
  y += 46;

  // ---- Biggest expense
  label("Biggest expense", L, y);
  y += 28;
  setFont(700, 17.5, display);
  const bigAmt = "₹" + fmt(s.biggest.amount);
  const bigW = ctx.measureText(bigAmt).width;
  text(bigAmt, R, y, INK, "right");
  setFont(600, 15.5);
  text(fit(s.biggest.desc || "Expense", CW - bigW - 16), L, y, INK);
  y += 22;
  setFont(500, 13.5);
  text(formatDate(s.biggest.date), L, y, MUTED);
  y += 36;

  dashed(y, X + 8, X + TW - 8);
  y += 32;

  // ---- Barcode
  const code = summaryBarcode(`${s.monthName}|${s.total}|${s.txCount}`);
  const unit = 2.4;
  const gap = 1.6;
  let totalW = 0;
  code.bars.forEach((b) => (totalW += b * unit + gap));
  let bx = W / 2 - totalW / 2;
  const barH = 56;
  if (draw) {
    ctx.fillStyle = "#0b0b0d";
    code.bars.forEach((b, i) => {
      const w = b * unit;
      if (i % 2 === 0) ctx.fillRect(bx, y, w, barH);
      bx += w + gap;
    });
  }
  y += barH + 15;
  setFont(500, 10.5);
  spaced(1.2);
  text(code.digits, W / 2, y, INK, "center");
  spaced(0);
  y += 26;
  setFont(500, 12.5);
  text("Tracked with FinTrack", W / 2, y, MUTED, "center");
  y += 30;

  const ticketBottom = y + 16;
  // ---- Scalloped bottom edge
  const scallopR = 14;
  const count = Math.floor(TW / (scallopR * 3.1));
  const step = TW / count;
  for (let i = 0; i < count; i++) {
    notches.push({ x: X + step * (i + 0.5), y: ticketBottom, r: scallopR });
  }

  const H = ticketBottom + PAD;
  if (draw) {
    // Ticket body goes underneath the text already drawn: white fill first,
    // then its soft shadow beneath that
    ctx.save();
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#ffffff";
    roundRect(X, PAD, TW, ticketBottom - PAD, 20);
    ctx.fill();
    ctx.shadowColor = "rgba(20,25,43,0.16)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    roundRect(X, PAD, TW, ticketBottom - PAD, 20);
    ctx.fill();
    ctx.restore();
    // Cut-outs show the backdrop colour
    ctx.save();
    ctx.fillStyle = BG;
    notches.forEach((n) => {
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }
  return { H, BG };
}

async function renderSummaryImage(s) {
  try {
    await Promise.all([
      document.fonts.load('700 24px "Bricolage Grotesque"'),
      document.fonts.load('500 14px "Figtree"'),
      document.fonts.load('700 14px "Figtree"'),
    ]);
  } catch (_) {
    /* fall back to system fonts */
  }
  const icon = await loadSummaryIcon();
  const W = 440;
  const scale = 3;

  const probe = document.createElement("canvas").getContext("2d");
  const { H, BG } = layoutSummaryBill(probe, s, icon, W, false);

  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = Math.ceil(H * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  layoutSummaryBill(ctx, s, icon, W, true);
  // Backdrop goes underneath everything already drawn
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
      "image/png",
    ),
  );
}

let summaryBlob = null;
let summaryUrl = null;
let summaryName = "FinTrack-summary.png";

function closeSummaryModal() {
  $id("summary-modal").style.display = "none";
  if (summaryUrl) URL.revokeObjectURL(summaryUrl);
  summaryUrl = null;
  summaryBlob = null;
}

async function shareMonthlySummary() {
  const s = getMonthlySummaryData();
  if (!s) {
    showToast("No expenses this month to share.", "warning");
    return;
  }

  try {
    summaryBlob = await renderSummaryImage(s);
  } catch (err) {
    // Fall back to the old text summary so sharing never fails outright
    const txt = buildSummaryText(s);
    if (navigator.share) {
      navigator
        .share({ title: `FinTrack - ${s.monthName}`, text: txt })
        .catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard
        .writeText(txt)
        .then(() => showToast("Summary copied to clipboard!", "success"))
        .catch(() => showToast("Could not copy.", "error"));
    } else {
      showToast("Could not create the summary image.", "error");
    }
    return;
  }

  summaryName = `FinTrack-${s.monthName.replace(/\s+/g, "-")}.png`;
  if (summaryUrl) URL.revokeObjectURL(summaryUrl);
  summaryUrl = URL.createObjectURL(summaryBlob);
  $id("summary-img").src = summaryUrl;

  const file = new File([summaryBlob], summaryName, { type: "image/png" });
  const canShareFile =
    !!navigator.canShare && navigator.canShare({ files: [file] });
  $id("summary-share").style.display = canShareFile ? "" : "none";
  $id("summary-modal").style.display = "flex";
}

function downloadSummaryImage() {
  if (!summaryBlob) return;
  const a = document.createElement("a");
  a.href = summaryUrl;
  a.download = summaryName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast("Summary image saved!", "success");
}

async function shareSummaryImage() {
  if (!summaryBlob) return;
  const file = new File([summaryBlob], summaryName, { type: "image/png" });
  try {
    await navigator.share({ files: [file], title: "FinTrack monthly summary" });
  } catch (_) {
    /* cancelled */
  }
}

// =====================================================
// SORT BUTTONS
// =====================================================

document.querySelectorAll(".sort-btn[data-sort]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const newSort = btn.dataset.sort;

    // Toggle direction if clicking the active sort again
    if (activeSort === newSort) {
      activeSort =
        newSort === "date-desc"
          ? "date-asc"
          : newSort === "date-asc"
            ? "date-desc"
            : newSort === "amount-desc"
              ? "amount-asc"
              : "amount-desc";
    } else {
      activeSort = newSort;
    }

    document.querySelectorAll(".sort-btn[data-sort]").forEach((b) => {
      b.classList.remove("active");
      const icon = b.querySelector(".sort-icon");
      if (icon) {
        const isDate = b.dataset.sort.startsWith("date");
        const isAsc =
          (isDate && activeSort === "date-asc") ||
          (!isDate && activeSort === "amount-asc");
        icon.className =
          "ph-bold sort-icon " +
          (isDate
            ? isAsc
              ? "ph-sort-ascending"
              : "ph-sort-descending"
            : isAsc
              ? "ph-sort-ascending"
              : "ph-sort-descending");
      }
    });

    btn.classList.add("active");
    btn.dataset.sort = activeSort;
    renderExpenseList();
  });
});

// =====================================================
// CATEGORY DROPDOWN FILTER
// =====================================================

const catFilterBtn = $id("cat-filter-btn");
const catDropdown = $id("cat-dropdown");
const catChevron = $id("cat-chevron");

catFilterBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  const isOpen = catDropdown.style.display !== "none";
  catDropdown.style.display = isOpen ? "none" : "block";
  catChevron.style.transform = isOpen ? "" : "rotate(180deg)";
});

document.addEventListener("click", () => {
  catDropdown.style.display = "none";
  catChevron.style.transform = "";
});

catDropdown.addEventListener("click", (e) => e.stopPropagation());

document.querySelectorAll(".cat-drop-item").forEach((item) => {
  item.addEventListener("click", () => {
    activeFilter = item.dataset.filter;
    document
      .querySelectorAll(".cat-drop-item")
      .forEach((i) => i.classList.remove("active"));
    item.classList.add("active");
    $id("cat-filter-label").textContent =
      activeFilter === "all" ? "Category" : item.textContent.trim();
    catDropdown.style.display = "none";
    catChevron.style.transform = "";
    catFilterBtn.classList.toggle("active", activeFilter !== "all");
    renderExpenseList();
  });
});

// =====================================================
// SEARCH - debounced for performance
// =====================================================

let _searchDebounce = null;
$id("search-input").addEventListener("input", () => {
  clearTimeout(_searchDebounce);
  _searchDebounce = setTimeout(renderExpenseList, 200);
});

// =====================================================
// INSIGHTS - month hero + expandable insight cards
// =====================================================

function renderInsights() {
  const container = $id("insights-container");

  // ── Empty state ─────────────────────────────────────
  if (!expenses.length) {
    container.innerHTML = `
      <div class="card ins-empty">
        <div class="ins-empty-ico"><i class="ph-duotone ph-lightbulb"></i></div>
        <h2 class="ins-empty-title">No insights yet</h2>
        <p class="ins-empty-text">Add a few expenses and FinTrack will start spotting patterns: where your money goes, how this week compares, and what repeats.</p>
        <button type="button" class="btn btn-primary" data-open-sheet><i class="ph-bold ph-plus"></i> Add an expense</button>
      </div>`;
    return;
  }

  // ── Helpers ─────────────────────────────────────────
  const pad = (n) => String(n).padStart(2, "0");
  const keyOf = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dateOf = (s) => new Date(s + "T00:00:00");
  const sum = (arr) => arr.reduce((s, e) => s + e.amount, 0);
  const ck = (k) => (CAT[k] ? k : "other");
  const catVar = (k) => `var(--c-${ck(k)})`;
  const money = (n) => "₹" + fmt(n);
  const big = (n) => {
    const [i, d] = fmt(n).split(".");
    return `<span class="ins-cur">₹</span>${i}<span class="ins-dec">.${d}</span>`;
  };
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  const now = new Date();
  const grandTotal = sum(expenses);

  // Daily totals (all time) for the 14-day strip
  const dayTotals = {};
  expenses.forEach((e) => {
    dayTotals[e.date] = (dayTotals[e.date] || 0) + e.amount;
  });

  // ── This month ──────────────────────────────────────
  const thisMonthExp = expenses.filter((e) => {
    const d = dateOf(e.date);
    return (
      d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
    );
  });
  const monthTotal = sum(thisMonthExp);
  const monthCount = thisMonthExp.length;
  const monthDays = new Set(thisMonthExp.map((e) => e.date)).size;
  const monthAvg = monthDays > 0 ? monthTotal / monthDays : 0;
  const monthCatTotals = {};
  thisMonthExp.forEach((e) => {
    monthCatTotals[e.cat] = (monthCatTotals[e.cat] || 0) + e.amount;
  });
  const monthCats = Object.entries(monthCatTotals).sort((a, b) => b[1] - a[1]);
  const monthMax = monthCount
    ? thisMonthExp.reduce(
        (m, e) => (e.amount > m.amount ? e : m),
        thisMonthExp[0],
      )
    : null;
  const daysInMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
  ).getDate();
  const pace = monthTotal > 0 ? (monthTotal / now.getDate()) * daysInMonth : 0;
  const budget = parseFloat(localStorage.getItem("ft_budget") || "0");
  const monthLabel = now.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  // ── Week vs week ────────────────────────────────────
  const sevenAgo = new Date(now);
  sevenAgo.setDate(now.getDate() - 7);
  const fourteenAgo = new Date(now);
  fourteenAgo.setDate(now.getDate() - 14);
  const thisWeekItems = expenses.filter((e) => dateOf(e.date) >= sevenAgo);
  const lastWeekItems = expenses.filter((e) => {
    const d = dateOf(e.date);
    return d >= fourteenAgo && d < sevenAgo;
  });
  const thisWeek = sum(thisWeekItems);
  const lastWeek = sum(lastWeekItems);
  const weekDiff = thisWeek - lastWeek;
  const weekPct =
    lastWeek > 0 ? Math.round(Math.abs(weekDiff / lastWeek) * 100) : null;

  // ── Hero: 14-day strip ──────────────────────────────
  const strip = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    strip.push({
      d,
      amt: dayTotals[keyOf(d)] || 0,
      today: i === 0,
    });
  }
  const stripMax = Math.max(...strip.map((s) => s.amt), 0);
  const peak = stripMax > 0 ? strip.find((s) => s.amt === stripMax) : null;
  const dayLabel = (d) =>
    d.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  const readDefault = peak
    ? `<b>Peak day</b> · ${dayLabel(peak.d)} · ${money(peak.amt)}`
    : "No spending in the last 14 days";

  const barsHtml = strip
    .map((s) => {
      const h =
        stripMax > 0 && s.amt > 0 ? Math.max((s.amt / stripMax) * 100, 6) : 0;
      return `<button type="button" class="ins-bar${s.today ? " is-today" : ""}${s.amt === stripMax && stripMax > 0 ? " is-peak" : ""}${s.amt === 0 ? " is-zero" : ""}"
        data-read="<b>${dayLabel(s.d)}</b> · ${s.amt > 0 ? money(s.amt) : "No spending"}"
        aria-label="${dayLabel(s.d)}: ${s.amt > 0 ? money(s.amt) : "no spending"}">
        <span class="ins-bar-track"><span class="ins-bar-fill" style="height:${h}%"></span></span>
        <span class="ins-bar-lbl">${s.d.toLocaleDateString("en-US", { weekday: "narrow" })}</span>
      </button>`;
    })
    .join("");

  // ── Hero: category mix ──────────────────────────────
  const mixHtml = monthCats.length
    ? `<div class="ins-seg" role="img" aria-label="This month by category">${monthCats
        .map(
          ([c, a]) =>
            `<span style="flex:${a};background:${catVar(c)}" title="${CAT[ck(c)].label}"></span>`,
        )
        .join("")}</div>
      <ul class="ins-legend">${monthCats
        .slice(0, 3)
        .map(([c, a]) => {
          const info = CAT[ck(c)];
          const p = monthTotal > 0 ? Math.round((a / monthTotal) * 100) : 0;
          return `<li style="--c:${catVar(c)}"><span class="ins-dot"></span><span class="ins-lg-name">${info.label}</span><span class="ins-lg-amt">${money(a)}</span><span class="ins-lg-pct">${p}%</span></li>`;
        })
        .join("")}</ul>`
    : `<p class="ins-muted">Nothing logged this month yet.</p>`;

  // ── Hero: delta chip, budget, tip ───────────────────
  let deltaHtml = "";
  if (weekPct !== null && weekDiff !== 0) {
    const up = weekDiff > 0;
    deltaHtml = `<span class="ins-delta ${up ? "up" : "down"}"><i class="ph-duotone ${up ? "ph-trend-up" : "ph-trend-down"}"></i>${up ? "+" : "−"}${weekPct}%</span><span class="ins-delta-note">vs the previous 7 days</span>`;
  } else if (thisWeek > 0) {
    deltaHtml = `<span class="ins-delta flat"><i class="ph-bold ph-minus"></i>${money(thisWeek)}</span><span class="ins-delta-note">in the last 7 days</span>`;
  }

  let budgetHtml = "";
  if (budget > 0) {
    const used = (monthTotal / budget) * 100;
    const cls = used >= 100 ? " budget-over" : used >= 80 ? " budget-warn" : "";
    const left = budget - monthTotal;
    budgetHtml = `<div class="ins-budget">
      <div class="ins-budget-top"><span>Monthly budget</span><b>${Math.round(used)}% used</b></div>
      <div class="budget-track"><div class="budget-fill${cls}" style="width:${Math.min(used, 100)}%"></div></div>
      <div class="ins-budget-note">${left < 0 ? `Over by ${money(Math.abs(left))}` : `${money(left)} left of ${money(budget)}`}</div>
    </div>`;
  } else {
    budgetHtml = `<a class="ins-budget-link" href="settings.html"><i class="ph-duotone ph-target"></i> Set a monthly budget to track it here</a>`;
  }

  const heroText = monthCount
    ? `You logged <b>${plural(monthCount, "expense")}</b> across <b>${plural(monthDays, "day")}</b> this month.`
    : `Nothing logged this month yet. Here is how the last two weeks looked.`;
  const heroTip = !monthCount
    ? "Add today's expenses to keep your insights fresh."
    : monthTotal > 10000
      ? "Over ₹10K this month - consider reviewing your spending."
      : "Spending looks balanced. Keep it up!";

  const heroHtml = `
    <section class="card ins-hero">
      <div class="ins-hero-main">
        <div class="ins-eyebrow"><span class="ins-live"></span>${monthLabel}</div>
        <div class="ins-hero-amt">${big(monthTotal)}</div>
        ${deltaHtml ? `<div class="ins-delta-row">${deltaHtml}</div>` : ""}
        <p class="ins-hero-text">${heroText}</p>
        ${monthMax ? `<p class="ins-hero-hl"><i class="ph-duotone ph-coins"></i> Biggest: <b>${money(monthMax.amount)}</b> on ${escapeHtml(monthMax.desc)}</p>` : ""}
        ${budgetHtml}
        <div class="ins-tip"><i class="ph-duotone ph-lightbulb"></i><span>${heroTip}</span></div>
      </div>
      <div class="ins-hero-side">
        <div class="ins-panel">
          <div class="ins-panel-head"><span class="ins-panel-title">Last 14 days</span><span class="ins-read" id="ins-read" aria-live="polite">${readDefault}</span></div>
          <div class="ins-spark" data-default="${readDefault.replace(/"/g, "&quot;")}">${barsHtml}</div>
        </div>
        <div class="ins-panel">
          <div class="ins-panel-head"><span class="ins-panel-title">This month by category</span></div>
          ${mixHtml}
        </div>
      </div>
      <div class="ins-stats">
        <div class="ins-stat"><span class="ins-stat-lbl">Expenses</span><span class="ins-stat-val">${monthCount}</span></div>
        <div class="ins-stat"><span class="ins-stat-lbl">Daily average</span><span class="ins-stat-val">${money(monthAvg)}</span></div>
        <div class="ins-stat"><span class="ins-stat-lbl">Active days</span><span class="ins-stat-val">${monthDays}<small> / ${daysInMonth}</small></span></div>
        <div class="ins-stat"><span class="ins-stat-lbl">Month-end pace</span><span class="ins-stat-val">${pace > 0 ? money(pace) : "-"}</span></div>
      </div>
    </section>`;

  // ── Detail-panel building blocks ────────────────────
  const pill = (label, val, color) =>
    `<div class="ins-detail-stat-pill"><span class="idsp-label">${label}</span><span class="idsp-val"${color ? ` style="color:${color}"` : ""}>${val}</span></div>`;
  const pills = (arr) => `<div class="ins-detail-stats">${arr.join("")}</div>`;
  const section = (title, body) =>
    `<div class="ins-detail-section"><div class="ins-detail-section-title">${title}</div>${body}</div>`;
  const rows = (html, empty) =>
    `<div class="ins-detail-rows">${html || `<p class="ins-detail-empty">${empty}</p>`}</div>`;
  const barRow = ({ label, pct, color, val, extra, hl, minw }) =>
    `<div class="ins-detail-row${hl ? " ins-detail-row-highlight" : ""}">
      <span class="ins-detail-label"${minw ? ` style="min-width:${minw}px"` : ""}>${label}</span>
      <div class="ins-detail-bar-wrap"><div class="ins-detail-bar" style="width:${pct}%${color ? `;background:${color}` : ""}"></div></div>
      <span class="ins-detail-val">${val}${extra ? ` <span class="ins-detail-pct">${extra}</span>` : ""}</span>
    </div>`;
  const kvRow = (left, right) =>
    `<div class="ins-detail-stat-row"><span>${left}</span><span>${right}</span></div>`;

  const cards = [];

  // ── Card: Top category ──────────────────────────────
  const catTotals = {};
  expenses.forEach((e) => {
    catTotals[e.cat] = (catTotals[e.cat] || 0) + e.amount;
  });
  const allCats = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
  const topCatEntry = allCats[0];

  if (topCatEntry) {
    const [topKey, topAmt] = topCatEntry;
    const pct = ((topAmt / grandTotal) * 100).toFixed(1);
    const info = CAT[ck(topKey)];
    const topItems = expenses
      .filter((e) => e.cat === topKey)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    cards.push({
      id: "topcat",
      accent: catVar(topKey),
      icon: info.icon,
      title: "Top spending category",
      metric: `${pct}<span class="ins-unit">%</span>`,
      sub: `of all spending went to <b>${info.label}</b>`,
      text: `Most of your money went into <b>${info.label}</b> - about <b>${pct}%</b> of total spend.`,
      viz: `<div class="ins-seg ins-seg-lg" role="img" aria-label="Spending by category">${allCats
        .map(
          ([c, a]) =>
            `<span class="${c === topKey ? "is-top" : ""}" style="flex:${a};background:${catVar(c)}" title="${CAT[ck(c)].label}"></span>`,
        )
        .join("")}</div>`,
      tip: `Check your ${info.label} expenses - can you cut back?`,
      detail: () => {
        const catRows = allCats
          .map(([c, a]) =>
            barRow({
              label: `<i class="${CAT[ck(c)].icon}" style="color:${catVar(c)}"></i> ${CAT[ck(c)].label}`,
              pct: grandTotal > 0 ? ((a / grandTotal) * 100).toFixed(1) : 0,
              color: catVar(c),
              val: money(a),
              extra: `${grandTotal > 0 ? ((a / grandTotal) * 100).toFixed(1) : 0}%`,
              hl: c === topKey,
            }),
          )
          .join("");
        const topRows = topItems
          .map((e) =>
            kvRow(
              `${escapeHtml(e.desc)} <small>${formatDate(e.date)}</small>`,
              `<b>${money(e.amount)}</b>`,
            ),
          )
          .join("");
        return (
          section("All categories", rows(catRows, "No category data")) +
          section(`Top ${info.label} expenses`, rows(topRows, "None yet"))
        );
      },
    });
  }

  // ── Card: Weekly trend ──────────────────────────────
  if (thisWeek || lastWeek) {
    const increased = weekDiff > 0;
    const same = weekDiff === 0;
    const dayMap = {};
    thisWeekItems.forEach((e) => {
      dayMap[e.date] = (dayMap[e.date] || 0) + e.amount;
    });
    const maxDay = Math.max(...Object.values(dayMap), 1);
    const maxWeek = Math.max(thisWeek, lastWeek, 1);

    cards.push({
      id: "weekly",
      accent: same
        ? "var(--primary)"
        : increased
          ? "var(--danger)"
          : "var(--success)",
      icon: same
        ? "ph-bold ph-arrows-left-right"
        : increased
          ? "ph-bold ph-trend-up"
          : "ph-bold ph-trend-down",
      title: same
        ? "Spending consistent"
        : increased
          ? "Spending increased"
          : "Spending decreased",
      metric:
        weekPct === null
          ? big(thisWeek)
          : `<span class="ins-metric-dir">${same ? "" : increased ? "+" : "−"}</span>${weekPct}<span class="ins-unit">%</span>`,
      metricTone:
        weekPct === null || same ? "" : increased ? "is-up" : "is-down",
      sub:
        weekPct === null
          ? "spent in the last 7 days"
          : "vs the previous 7 days",
      text: same
        ? `Your spending stayed about the same this week at <b>${money(thisWeek)}</b>.`
        : increased
          ? `You spent <b>${money(thisWeek)}</b> this week, up from <b>${money(lastWeek)}</b> last week${weekPct ? ` <b>(+${weekPct}%)</b>` : ""}.`
          : `You reduced spending to <b>${money(thisWeek)}</b> from <b>${money(lastWeek)}</b> last week${weekPct ? ` <b>(−${weekPct}%)</b>` : ""}.`,
      viz: `<div class="ins-vs">
          <div class="ins-vs-row"><span class="ins-vs-lbl">This week</span><div class="ins-vs-track"><div class="ins-vs-fill now" style="width:${(thisWeek / maxWeek) * 100}%"></div></div><span class="ins-vs-val">${fmtCompact(thisWeek)}</span></div>
          <div class="ins-vs-row"><span class="ins-vs-lbl">Last week</span><div class="ins-vs-track"><div class="ins-vs-fill prev" style="width:${(lastWeek / maxWeek) * 100}%"></div></div><span class="ins-vs-val">${fmtCompact(lastWeek)}</span></div>
        </div>`,
      tip: increased
        ? "Spending is up - try to cut back this week."
        : "Great work - spending is down!",
      detail: () => {
        const thisAvg = thisWeekItems.length
          ? thisWeek /
            Math.max(new Set(thisWeekItems.map((e) => e.date)).size, 1)
          : 0;
        const dayRows = Object.entries(dayMap)
          .sort()
          .map(([date, amt]) =>
            barRow({
              label: dateOf(date).toLocaleDateString("en-US", {
                weekday: "short",
                day: "numeric",
                month: "short",
              }),
              pct: ((amt / maxDay) * 100).toFixed(0),
              val: money(amt),
              minw: 80,
            }),
          )
          .join("");
        return (
          pills([
            pill("This week", money(thisWeek)),
            pill("Last week", money(lastWeek)),
            pill(
              "Change",
              weekPct === null
                ? "-"
                : `${weekDiff > 0 ? "+" : weekDiff < 0 ? "−" : ""}${weekPct}%`,
              same ? "" : weekDiff > 0 ? "var(--danger)" : "var(--success)",
            ),
            pill("Daily avg", money(thisAvg)),
          ]) +
          section(
            "This week, day by day",
            rows(dayRows, "No spending this week"),
          )
        );
      },
    });
  }

  // ── Card: Largest expense ───────────────────────────
  {
    const sorted = [...expenses].sort((a, b) => b.amount - a.amount);
    const max = sorted[0];
    const top5 = sorted.slice(0, 5);
    const totalPct =
      grandTotal > 0 ? ((max.amount / grandTotal) * 100).toFixed(1) : 0;
    const info = CAT[ck(max.cat)];

    cards.push({
      id: "largest",
      accent: "var(--gold)",
      icon: "ph-duotone ph-coins",
      title: "Largest expense",
      metric: big(max.amount),
      sub: `${escapeHtml(max.desc)} · ${formatDate(max.date)}`,
      text: `Your biggest expense was <b>${money(max.amount)}</b> on <b>${escapeHtml(max.desc)}</b> on <b>${formatDate(max.date)}</b>.`,
      viz: `<div class="ins-chips">
          <span class="ins-chip" style="--c:${catVar(max.cat)}"><span class="ins-dot"></span>${info.label}</span>
          <span class="ins-chip plain">${totalPct}% of all spending</span>
        </div>`,
      tip: "Plan ahead for big-ticket expenses.",
      detail: () => {
        const maxAmt = top5[0].amount;
        const r = top5
          .map((e, i) =>
            barRow({
              label: `<i class="${CAT[ck(e.cat)].icon}" style="color:${catVar(e.cat)}"></i> ${escapeHtml(e.desc)}`,
              pct: ((e.amount / maxAmt) * 100).toFixed(0),
              color: catVar(e.cat),
              val: money(e.amount),
              hl: i === 0,
            }),
          )
          .join("");
        return (
          pills([
            pill("Amount", money(max.amount)),
            pill("Date", formatDate(max.date)),
            pill("Category", info.label),
            pill("% of total", `${totalPct}%`),
          ]) + section("Top 5 biggest expenses", rows(r, "None yet"))
        );
      },
    });
  }

  // ── Card: 30-day daily average ──────────────────────
  const thirtyAgo = new Date(now);
  thirtyAgo.setDate(now.getDate() - 30);
  const last30 = expenses.filter((e) => dateOf(e.date) >= thirtyAgo);

  if (last30.length) {
    const l30total = sum(last30);
    const l30days = new Set(last30.map((e) => e.date)).size;
    const l30avg = l30total / (l30days || 1);
    const wk = [0, 0, 0, 0]; // oldest → newest
    last30.forEach((e) => {
      const daysAgo = Math.floor((now - dateOf(e.date)) / 86400000);
      if (daysAgo < 7) wk[3] += e.amount;
      else if (daysAgo < 14) wk[2] += e.amount;
      else if (daysAgo < 21) wk[1] += e.amount;
      else wk[0] += e.amount;
    });
    const maxWk = Math.max(...wk, 1);

    cards.push({
      id: "avg",
      accent: "var(--primary)",
      icon: "ph-duotone ph-chart-bar",
      title: "30-day daily average",
      metric: `${big(l30avg)}<span class="ins-unit">/day</span>`,
      sub: `across ${plural(l30days, "active day")}`,
      text: `On average, you spent <b>${money(l30avg)}</b> per day over the last 30 days.`,
      viz: `<div class="ins-cols" role="img" aria-label="Weekly totals, oldest to newest">${wk
        .map(
          (a, i) => `<div class="ins-col${i === 3 ? " is-now" : ""}">
            <span class="ins-col-track"><span class="ins-col-fill" style="height:${a > 0 ? Math.max((a / maxWk) * 100, 6) : 0}%"></span></span>
            <span class="ins-col-lbl">W${i + 1}</span>
          </div>`,
        )
        .join("")}</div>`,
      tip:
        l30avg > 500
          ? "Daily spending is high - track small costs too."
          : "Daily spending looks under control.",
      detail: () => {
        const wkRows = wk
          .map((a, i) =>
            barRow({
              label: `Week ${i + 1}`,
              pct: ((a / maxWk) * 100).toFixed(0),
              val: money(a),
              extra: `avg ${money(a / 7)}/d`,
              hl: i === 3,
            }),
          )
          .join("");
        return (
          pills([
            pill("Daily avg", money(l30avg)),
            pill("30-day total", money(l30total)),
            pill("Active days", l30days),
            pill("Projected / mo", money(l30avg * 30)),
          ]) +
          section("Weekly spending (last 30 days)", rows(wkRows, "No data"))
        );
      },
    });
  }

  // ── Card: Recurring expense ─────────────────────────
  const descCount = {};
  expenses.forEach((e) => {
    const k = e.desc.toLowerCase().trim();
    descCount[k] = (descCount[k] || 0) + 1;
  });
  const recList = Object.entries(descCount)
    .filter(([, c]) => c >= 3)
    .sort((a, b) => b[1] - a[1]);
  const recurring = recList[0];

  if (recurring) {
    const recItems = expenses
      .filter((e) => e.desc.toLowerCase().trim() === recurring[0])
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    const recAmt = sum(recItems);
    const recAvg = recAmt / recItems.length;

    cards.push({
      id: "recurring",
      accent: "var(--c-shopping)",
      icon: "ph-duotone ph-arrows-clockwise",
      title: "Recurring expense",
      metric: `<span class="ins-metric-dir">×</span>${recurring[1]}`,
      sub: `"${escapeHtml(recurring[0])}"`,
      text: `You spent on <b>"${escapeHtml(recurring[0])}"</b> ${recurring[1]} times, totaling <b>${money(recAmt)}</b>.`,
      viz: `<div class="ins-chips">
          <span class="ins-chip plain">${money(recAmt)} total</span>
          <span class="ins-chip plain">${money(recAvg)} each</span>
        </div>`,
      tip: "Review this recurring expense - is it still necessary?",
      detail: () => {
        const recent = recItems
          .slice(0, 5)
          .map((e) => kvRow(formatDate(e.date), `<b>${money(e.amount)}</b>`))
          .join("");
        const all = recList
          .slice(0, 5)
          .map(([desc, count]) => {
            const total = sum(
              expenses.filter((e) => e.desc.toLowerCase().trim() === desc),
            );
            return kvRow(
              `<b>${escapeHtml(desc)}</b> <small>×${count}</small>`,
              money(total),
            );
          })
          .join("");
        return (
          pills([
            pill("Occurrences", `${recItems.length}×`),
            pill("Total spent", money(recAmt)),
            pill("Avg per time", money(recAvg)),
            pill("Yearly est.", money(recAvg * 12)),
          ]) +
          section(
            `Recent - "${escapeHtml(recurring[0])}"`,
            rows(recent, "None yet"),
          ) +
          section("All recurring expenses", rows(all, "None yet"))
        );
      },
    });
  }

  // ── Render ──────────────────────────────────────────
  const n = cards.length;
  const spans =
    { 1: [12], 2: [6, 6], 3: [7, 5, 12], 4: [7, 5, 6, 6], 5: [7, 5, 4, 4, 4] }[
      n
    ] || [];

  const cardsHtml = cards
    .map(
      (c, i) => `
    <article class="ins-card ins-expandable s${spans[i] || 6}" data-ins-id="${c.id}"
         style="--accent:${c.accent};animation-delay:${0.08 + i * 0.06}s"
         role="button" tabindex="0" aria-expanded="false">
      <header class="ins-card-head">
        <span class="ins-icon"><i class="${c.icon}"></i></span>
        <h3 class="ins-title">${c.title}</h3>
        <span class="ins-more"><span class="ins-more-lbl">Details</span><i class="ph-bold ph-caret-down ins-chevron"></i></span>
      </header>
      <div class="ins-metric ${c.metricTone || ""}">${c.metric}</div>
      <div class="ins-sub">${c.sub}</div>
      <p class="ins-text">${c.text}</p>
      ${c.viz || ""}
      <div class="ins-tip"><i class="ph-duotone ph-lightbulb"></i><span>${c.tip}</span></div>
      <div class="ins-detail-panel">
        <div class="ins-detail-inner">${c.detail()}</div>
      </div>
    </article>`,
    )
    .join("");

  container.innerHTML = `${heroHtml}<div class="ins-grid">${cardsHtml}</div>`;

  // 14-day strip readout (hover, focus and tap)
  const read = container.querySelector("#ins-read");
  const spark = container.querySelector(".ins-spark");
  if (spark && read) {
    const setRead = (btn) => {
      spark
        .querySelectorAll(".ins-bar.is-active")
        .forEach((b) => b.classList.remove("is-active"));
      if (btn) {
        btn.classList.add("is-active");
        read.innerHTML = btn.dataset.read;
      } else {
        read.innerHTML = spark.dataset.default;
      }
    };
    spark.querySelectorAll(".ins-bar").forEach((b) => {
      b.addEventListener("pointerenter", () => setRead(b));
      b.addEventListener("focus", () => setRead(b));
      b.addEventListener("click", () => setRead(b));
    });
    spark.addEventListener("pointerleave", () => setRead(null));
  }

  // Expand / collapse cards (one open at a time)
  container.querySelectorAll(".ins-expandable").forEach((card) => {
    const toggle = (e) => {
      if (e.target.closest("a")) return;
      const isOpen = card.classList.contains("ins-open");
      container
        .querySelectorAll(".ins-expandable.ins-open")
        .forEach((other) => {
          if (other !== card) {
            other.classList.remove("ins-open");
            other.setAttribute("aria-expanded", "false");
          }
        });
      card.classList.toggle("ins-open", !isOpen);
      card.setAttribute("aria-expanded", String(!isOpen));
      if (!isOpen)
        setTimeout(
          () => card.scrollIntoView({ behavior: "smooth", block: "nearest" }),
          80,
        );
    };
    card.addEventListener("click", toggle);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggle(e);
      }
    });
  });
}

// =====================================================
// CHARTS
// =====================================================

/** Reposition the sliding pill in the period switcher */
function updatePeriodPill() {
  const switcher = document.querySelector(".period-switcher");
  const activeBtn = switcher?.querySelector(".period-btn.active");
  if (!switcher || !activeBtn) return;
  const sr = switcher.getBoundingClientRect();
  const br = activeBtn.getBoundingClientRect();
  switcher.style.setProperty("--pill-left", br.left - sr.left + 4 + "px");
  switcher.style.setProperty("--pill-width", br.width - 8 + "px");
}

document.querySelectorAll(".period-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document
      .querySelectorAll(".period-btn")
      .forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activePeriod = parseInt(btn.dataset.period);
    updatePeriodPill();
    renderCharts();
  });
});

function renderCharts() {
  renderTrendChart();
  renderCategoryChart();
  renderWeeklyChart();
}

/** Returns common Chart.js style defaults based on current theme */
function getChartDefaults() {
  const dark = isDark();
  return {
    gridColor: dark ? "rgba(140,165,225,0.09)" : "rgba(20,35,70,0.07)",
    tickColor: dark ? "#6F7E9E" : "#7C87A3",
    tooltipBg: dark ? "#111B30" : "#ffffff",
    tooltipBorder: dark ? "#25324F" : "#DDD9CF",
    tooltipTitle: dark ? "#EDF1FA" : "#0E1630",
    tooltipBody: dark ? "#9AA8C4" : "#4C5878",
    lineColor: dark ? "#4F8BFF" : "#1F5BD6",
    lineGrad0: dark ? "rgba(79,139,255,0.34)" : "rgba(31,91,214,0.22)",
    lineGrad1: dark ? "rgba(79,139,255,0.00)" : "rgba(31,91,214,0.00)",
  };
}

function renderTrendChart() {
  const data = getFiltered(activePeriod);
  const dailyMap = {};
  data.forEach((e) => {
    dailyMap[e.date] = (dailyMap[e.date] || 0) + e.amount;
  });

  const dates = Object.keys(dailyMap).sort();
  const amounts = dates.map((d) => dailyMap[d]);
  const labels = dates.map((d) => {
    const dt = new Date(d + "T00:00:00");
    return `${dt.getDate()} ${dt.toLocaleString("en-US", { month: "short" })}`;
  });

  const canvas = $id("trendChart");
  const emptyEl = $id("trendChart-empty");

  if (!dates.length) {
    // Nothing to plot for this period - destroy any existing chart and
    // show a clean empty state instead of an empty/broken canvas.
    chartTrend?.destroy();
    chartTrend = null;
    canvas.style.display = "none";
    if (emptyEl) emptyEl.style.display = "flex";
    return;
  }
  canvas.style.display = "block";
  if (emptyEl) emptyEl.style.display = "none";

  const ctx = canvas.getContext("2d");
  const defs = getChartDefaults();
  const grad = ctx.createLinearGradient(0, 0, 0, 200);
  grad.addColorStop(0, defs.lineGrad0);
  grad.addColorStop(1, defs.lineGrad1);

  if (chartTrend) {
    chartTrend.data.labels = labels;
    chartTrend.data.datasets[0].data = amounts;
    chartTrend.data.datasets[0].borderColor = defs.lineColor;
    chartTrend.data.datasets[0].backgroundColor = grad;
    chartTrend.data.datasets[0].pointBackgroundColor = defs.lineColor;
    chartTrend.data.datasets[0].pointRadius = amounts.length > 20 ? 2 : 4;
    chartTrend.options.scales.x.ticks.color = defs.tickColor;
    chartTrend.options.scales.y.ticks.color = defs.tickColor;
    chartTrend.options.scales.y.grid.color = defs.gridColor;
    chartTrend.options.plugins.tooltip.backgroundColor = defs.tooltipBg;
    chartTrend.options.plugins.tooltip.borderColor = defs.tooltipBorder;
    chartTrend.options.plugins.tooltip.titleColor = defs.tooltipTitle;
    chartTrend.options.plugins.tooltip.bodyColor = defs.tooltipBody;
    chartTrend.update();
    return;
  }

  chartTrend = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Spent (₹)",
          data: amounts,
          borderColor: defs.lineColor,
          backgroundColor: grad,
          fill: true,
          tension: 0.42,
          pointRadius: amounts.length > 20 ? 2 : 4,
          pointHoverRadius: 7,
          pointBackgroundColor: defs.lineColor,
          borderWidth: 2.5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: defs.tooltipBg,
          borderColor: defs.tooltipBorder,
          borderWidth: 1,
          titleColor: defs.tooltipTitle,
          bodyColor: defs.tooltipBody,
          padding: 12,
          cornerRadius: 12,
          displayColors: false,
          titleFont: { family: "Figtree", weight: "800", size: 12 },
          bodyFont: { family: "Figtree", size: 13 },
          callbacks: {
            title: (items) => items[0].label,
            label: (i) => `  Spent: ₹${fmt(i.raw)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            font: { size: 10, family: "Figtree" },
            color: defs.tickColor,
            maxTicksLimit: 8,
          },
          border: { display: false },
        },
        y: {
          grid: { color: defs.gridColor },
          ticks: {
            font: { size: 10, family: "Figtree" },
            color: defs.tickColor,
            callback: (v) => `₹${v >= 1000 ? (v / 1000).toFixed(1) + "K" : v}`,
          },
          border: { display: false },
          beginAtZero: true,
        },
      },
    },
  });
}

function renderCategoryChart() {
  const data = getFiltered(activePeriod);
  const catMap = {};
  data.forEach((e) => {
    catMap[e.cat] = (catMap[e.cat] || 0) + e.amount;
  });

  const cats = Object.keys(catMap).sort((a, b) => catMap[b] - catMap[a]);
  const amounts = cats.map((c) => catMap[c]);
  const colors = cats.map((c) => getChartColors()[c] || "#616161");
  const labels = cats.map((c) => CAT[c]?.label || c);

  const canvas = $id("categoryChart");
  const emptyEl = $id("categoryChart-empty");

  if (!cats.length) {
    $id("category-legend").innerHTML = "";
    chartCategory?.destroy();
    chartCategory = null;
    canvas.style.display = "none";
    if (emptyEl) emptyEl.style.display = "flex";
    return;
  }
  canvas.style.display = "block";
  if (emptyEl) emptyEl.style.display = "none";

  const defs = getChartDefaults();
  const ctx = canvas.getContext("2d");
  const borderCol = isDark() ? "#0C1322" : "#ffffff";

  if (chartCategory) {
    chartCategory.data.labels = labels;
    chartCategory.data.datasets[0].data = amounts;
    chartCategory.data.datasets[0].backgroundColor = colors;
    chartCategory.data.datasets[0].borderColor = borderCol;
    chartCategory.options.plugins.tooltip.backgroundColor = defs.tooltipBg;
    chartCategory.options.plugins.tooltip.borderColor = defs.tooltipBorder;
    chartCategory.options.plugins.tooltip.titleColor = defs.tooltipTitle;
    chartCategory.options.plugins.tooltip.bodyColor = defs.tooltipBody;
    chartCategory.update();
  } else {
    chartCategory = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels,
        datasets: [
          {
            data: amounts,
            backgroundColor: colors,
            borderWidth: 3,
            borderColor: borderCol,
            hoverOffset: 10,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "68%",
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: defs.tooltipBg,
            borderColor: defs.tooltipBorder,
            borderWidth: 1,
            titleColor: defs.tooltipTitle,
            bodyColor: defs.tooltipBody,
            padding: 12,
            cornerRadius: 12,
            displayColors: true,
            boxWidth: 10,
            boxHeight: 10,
            boxPadding: 4,
            titleFont: { family: "Figtree", weight: "800", size: 12 },
            bodyFont: { family: "Figtree", size: 13 },
            callbacks: {
              label: (i) => {
                const total = amounts.reduce((a, b) => a + b, 0);
                const pct = total ? ((i.raw / total) * 100).toFixed(1) : 0;
                return `  ₹${fmt(i.raw)}  (${pct}%)`;
              },
            },
          },
        },
      },
    });
  }

  // Rebuild legend
  $id("category-legend").innerHTML = cats
    .map(
      (c, i) => `
    <div class="cat-legend-item">
      <div class="cat-legend-dot" style="background:${colors[i]};"></div>
      <span>${labels[i]}</span>
    </div>`,
    )
    .join("");
}

function renderWeeklyChart() {
  const now = new Date();

  // Find the Monday of the current calendar week
  const daysFromMonday = (now.getDay() + 6) % 7;
  const thisMonday = new Date(now);
  thisMonday.setHours(0, 0, 0, 0);
  thisMonday.setDate(now.getDate() - daysFromMonday);

  // Build 8 Mon-Sun calendar weeks, oldest first
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const weekStart = new Date(thisMonday);
    weekStart.setDate(thisMonday.getDate() - i * 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    const mo = weekStart.toLocaleString("en-US", { month: "short" });
    const label = `${weekStart.getDate()} ${mo}`;

    const weekItems = expenses.filter((e) => {
      const d = new Date(e.date + "T00:00:00");
      return d >= weekStart && d <= weekEnd;
    });
    weeks.push({
      label,
      total: weekItems.reduce((s, e) => s + e.amount, 0),
      count: weekItems.length,
    });
  }

  const currentWeek = weeks[weeks.length - 1];
  const prevWeek = weeks[weeks.length - 2];
  const weekDiff = currentWeek.total - prevWeek.total;
  const weekDiffPct =
    prevWeek.total > 0 ? ((weekDiff / prevWeek.total) * 100).toFixed(0) : null;

  $id("weekly-summary").innerHTML = `
    <div class="weekly-stat-pill">
      <span class="pill-label">This Week</span>
      <span class="pill-val">${fmtCompact(currentWeek.total)}</span>
    </div>
    <div class="weekly-stat-pill">
      <span class="pill-label">Last Week</span>
      <span class="pill-val">${fmtCompact(prevWeek.total)}</span>
    </div>
    <div class="weekly-stat-pill ${weekDiff > 0 ? "pill-up" : weekDiff < 0 ? "pill-down" : ""}">
      <span class="pill-label">Change</span>
      <span class="pill-val">${weekDiff > 0 ? "+" : ""}${weekDiffPct !== null ? weekDiffPct + "%" : "-"}</span>
    </div>
    <div class="weekly-stat-pill">
      <span class="pill-label">Records</span>
      <span class="pill-val">${currentWeek.count}</span>
    </div>`;

  const maxVal = Math.max(...weeks.map((w) => w.total));
  const canvas = $id("weeklyChart");
  const emptyEl = $id("weeklyChart-empty");

  if (maxVal === 0) {
    // No expenses at all across the last 8 weeks - show empty state instead
    // of a flat, all-zero bar chart.
    chartWeekly?.destroy();
    chartWeekly = null;
    canvas.style.display = "none";
    if (emptyEl) emptyEl.style.display = "flex";
    return;
  }
  canvas.style.display = "block";
  if (emptyEl) emptyEl.style.display = "none";

  const defs = getChartDefaults();
  const ctx = canvas.getContext("2d");
  const primary = isDark() ? "#4F8BFF" : "#1F5BD6";
  const muted = isDark() ? "#25324F" : "#D5DCEC";

  const barColors = weeks.map((w, i) => {
    if (i === weeks.length - 1) return primary; // current week
    if (w.total === maxVal && maxVal > 0)
      return isDark() ? "#E8CB8E" : "#B8892D"; // highest
    return muted;
  });

  if (chartWeekly) {
    chartWeekly.data.labels = weeks.map((w) => w.label);
    chartWeekly.data.datasets[0].data = weeks.map((w) => w.total);
    chartWeekly.data.datasets[0].backgroundColor = barColors;
    chartWeekly.options.scales.x.ticks.color = defs.tickColor;
    chartWeekly.options.scales.y.ticks.color = defs.tickColor;
    chartWeekly.options.scales.y.grid.color = defs.gridColor;
    chartWeekly.options.plugins.tooltip.backgroundColor = defs.tooltipBg;
    chartWeekly.options.plugins.tooltip.borderColor = defs.tooltipBorder;
    chartWeekly.options.plugins.tooltip.titleColor = defs.tooltipTitle;
    chartWeekly.options.plugins.tooltip.bodyColor = defs.tooltipBody;
    chartWeekly.update();
    return;
  }

  chartWeekly = new Chart(ctx, {
    type: "bar",
    data: {
      labels: weeks.map((w) => w.label),
      datasets: [
        {
          label: "Weekly Spend (₹)",
          data: weeks.map((w) => w.total),
          backgroundColor: barColors,
          borderRadius: 8,
          borderSkipped: false,
          borderWidth: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: defs.tooltipBg,
          borderColor: defs.tooltipBorder,
          borderWidth: 1,
          titleColor: defs.tooltipTitle,
          bodyColor: defs.tooltipBody,
          padding: 12,
          cornerRadius: 12,
          displayColors: false,
          titleFont: { family: "Figtree", weight: "800", size: 12 },
          bodyFont: { family: "Figtree", size: 13 },
          callbacks: {
            title: (items) =>
              weeks[items[0].dataIndex]?.label + " (Mon–Sun)" ?? "",
            label: (i) => `  Total: ₹${fmt(i.raw)}`,
            afterLabel: (i) =>
              `  ${weeks[i.dataIndex].count} transaction${weeks[i.dataIndex].count !== 1 ? "s" : ""}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            font: { size: 11, family: "Figtree" },
            color: defs.tickColor,
          },
          border: { display: false },
        },
        y: {
          grid: { color: defs.gridColor },
          ticks: {
            font: { size: 10, family: "Figtree" },
            color: defs.tickColor,
            callback: (v) => `₹${v >= 1000 ? (v / 1000).toFixed(1) + "K" : v}`,
          },
          border: { display: false },
          beginAtZero: true,
        },
      },
      animation: { duration: 550, easing: "easeOutQuart" },
    },
  });
}

// Chart export buttons
$id("export-trend-chart").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = $id("trendChart").toDataURL("image/png");
  a.download = "FinTrack_Trend.png";
  a.click();
  showToast("Chart exported!", "info");
});

$id("export-donut-chart").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = $id("categoryChart").toDataURL("image/png");
  a.download = "FinTrack_Categories.png";
  a.click();
  showToast("Chart exported!", "info");
});

$id("export-weekly-chart").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = $id("weeklyChart").toDataURL("image/png");
  a.download = "FinTrack_Weekly.png";
  a.click();
  showToast("Chart exported!", "info");
});

// =====================================================
// STORAGE STATS
// =====================================================

function updateStorageStats() {
  const dataStr = localStorage.getItem("ft_expenses") || "[]";
  $id("usage-count").textContent = expenses.length;
  $id("usage-size").textContent =
    (new Blob([dataStr]).size / 1024).toFixed(2) + " KB";

  let lsSize = 0;
  for (const k in localStorage) {
    if (Object.prototype.hasOwnProperty.call(localStorage, k)) {
      lsSize += k.length + (localStorage.getItem(k) || "").length;
    }
  }
  $id("usage-ls").textContent = (lsSize / 1024).toFixed(2) + " KB";

  // Load saved budget value into field
  $id("budget-input").value = localStorage.getItem("ft_budget") || "";
}

// =====================================================
// ORIGINAL EXPORT PDF & JSON (All Time)
// =====================================================

// =====================================================
// SHARED PDF BUILDER - FinTrack Light ("Ivory") theme
// =====================================================

function buildFinTrackPDF(dataset, opts) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const ml = 14,
    mr = 14,
    uw = pw - ml - mr;

  // Light theme tokens (mirrors css/styles.css [data-theme="light"])
  const INK = [14, 22, 48],
    TEXT2 = [76, 88, 120],
    TEXT3 = [124, 135, 163],
    PRIMARY = [31, 91, 214],
    PRIMARY_SOFT = [226, 234, 249],
    GOLD = [143, 106, 31],
    GOLD_SOFT = [243, 234, 214],
    BG = [243, 241, 236],
    SURFACE = [255, 255, 255],
    SURFACE2 = [248, 247, 243],
    SURFACE3 = [239, 236, 229],
    LINE = [225, 222, 215];

  const hex2rgb = (h) => {
    const n = parseInt(h.replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const catColor = (k) => hex2rgb(CAT_COLORS[k] || CAT_COLORS.other);
  const catLabel = (k) => (CAT[k] || CAT.other).label;

  const fmtR = (n) => `Rs. ${fmt(n)}`;
  const safeStr = (s) => String(s || "").replace(/[^\x00-\xFF]/g, "");
  const fit = (txt, w) => {
    const l = doc.splitTextToSize(String(txt), w);
    return l.length > 1 ? l[0].replace(/.{0,2}$/, "..") : l[0] || "";
  };

  const paintBg = () => {
    doc.setFillColor(...BG).rect(0, 0, pw, ph, "F");
  };
  const card = (x, y, w, h, fill) => {
    doc
      .setFillColor(...(fill || SURFACE))
      .setDrawColor(...LINE)
      .setLineWidth(0.25)
      .roundedRect(x, y, w, h, 3, 3, "FD");
  };
  const sectionTitle = (txt, x, y) => {
    doc
      .setFont("helvetica", "bold")
      .setFontSize(8)
      .setTextColor(...GOLD);
    doc.text(txt, x, y);
  };

  // ---------- Stats ----------
  const total = dataset.reduce((s, e) => s + e.amount, 0);
  const catTotals = {},
    dayTotals = {};
  dataset.forEach((e) => {
    catTotals[e.cat] = (catTotals[e.cat] || 0) + e.amount;
    dayTotals[e.date] = (dayTotals[e.date] || 0) + e.amount;
  });
  const catSorted = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
  const topCat = catSorted[0];
  const topDay = Object.entries(dayTotals).sort((a, b) => b[1] - a[1])[0];
  const dates = dataset.map((e) => e.date).sort();
  const rangeLbl =
    dates.length && dates[0] !== dates[dates.length - 1]
      ? `${formatDate(dates[0])} - ${formatDate(dates[dates.length - 1])}`
      : dates.length
        ? formatDate(dates[0])
        : "-";
  const avgDaily = (() => {
    if (dataset.length < 2) return total;
    const ms = dataset.map((e) => new Date(e.date + "T00:00:00").getTime());
    const span = Math.min(
      Math.round((Math.max(...ms) - Math.min(...ms)) / 86400000) + 1,
      90,
    );
    return total / (span || 1);
  })();
  const nowLbl = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  // ---------- Page 1: background + header ----------
  paintBg();
  doc.setFillColor(...PRIMARY).roundedRect(ml, 13, 11, 11, 3, 3, "F");
  doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(255, 255, 255);
  doc.text("F", ml + 5.5, 20.8, { align: "center" });
  doc
    .setFont("helvetica", "bold")
    .setFontSize(17)
    .setTextColor(...INK);
  doc.text("FinTrack", ml + 15, 20.5);
  doc
    .setFont("helvetica", "normal")
    .setFontSize(8.5)
    .setTextColor(...TEXT3);
  doc.text("Personal Finance Tracker", ml + 15, 25);

  doc
    .setFont("helvetica", "bold")
    .setFontSize(11)
    .setTextColor(...INK);
  doc.text(opts.title, pw - mr, 19.5, { align: "right" });
  doc
    .setFont("helvetica", "normal")
    .setFontSize(8.5)
    .setTextColor(...TEXT3);
  doc.text(`Generated ${nowLbl}`, pw - mr, 25, { align: "right" });

  doc
    .setDrawColor(...LINE)
    .setLineWidth(0.25)
    .line(ml, 30, pw - mr, 30);
  doc
    .setDrawColor(...PRIMARY)
    .setLineWidth(0.9)
    .line(ml, 30, ml + 22, 30);
  doc.setLineWidth(0.2);

  // ---------- Hero card ----------
  const heroY = 37,
    heroH = 34;
  card(ml, heroY, uw, heroH);
  doc
    .setFillColor(...PRIMARY)
    .roundedRect(ml, heroY + 7, 1.6, heroH - 14, 0.8, 0.8, "F");
  doc
    .setFont("helvetica", "bold")
    .setFontSize(7.5)
    .setTextColor(...TEXT3);
  doc.text("TOTAL SPENT", ml + 8, heroY + 10);
  doc
    .setFont("helvetica", "bold")
    .setFontSize(24)
    .setTextColor(...INK);
  doc.text(fmtR(total), ml + 8, heroY + 22);
  doc
    .setFont("helvetica", "normal")
    .setFontSize(8.5)
    .setTextColor(...TEXT2);
  doc.text(
    `${dataset.length} transaction${dataset.length === 1 ? "" : "s"}  |  ${rangeLbl}`,
    ml + 8,
    heroY + 29,
  );

  // Period / category pills (right side)
  const pills = [{ t: opts.periodLabel, fill: PRIMARY_SOFT, col: PRIMARY }];
  if (opts.categoryLabel)
    pills.push({ t: opts.categoryLabel, fill: GOLD_SOFT, col: GOLD });
  let py = heroY + 9;
  doc.setFont("helvetica", "bold").setFontSize(8);
  pills.forEach((p) => {
    const w = doc.getTextWidth(p.t) + 9;
    const px = pw - mr - 6 - w;
    doc
      .setFillColor(...p.fill)
      .roundedRect(px, py - 4.6, w, 7.2, 3.6, 3.6, "F");
    doc.setTextColor(...p.col);
    doc.text(p.t, px + w / 2, py, { align: "center" });
    py += 10;
  });

  // ---------- 4 stat cards ----------
  const sY = heroY + heroH + 5,
    sH = 25,
    gap = 4,
    sW = (uw - gap * 3) / 4;
  const topPct = topCat && total ? Math.round((topCat[1] / total) * 100) : 0;
  const stats = [
    { label: "TRANSACTIONS", value: String(dataset.length), sub: "entries" },
    { label: "DAILY AVERAGE", value: fmtR(avgDaily), sub: "per day" },
    {
      label: "TOP CATEGORY",
      value: topCat ? catLabel(topCat[0]) : "-",
      sub: topCat ? `${fmtR(topCat[1])} (${topPct}%)` : "",
      color: topCat ? catColor(topCat[0]) : null,
    },
    {
      label: "TOP SPEND DAY",
      value: topDay ? formatDate(topDay[0]) : "-",
      sub: topDay ? fmtR(topDay[1]) : "",
    },
  ];
  stats.forEach((s, i) => {
    const cx = ml + i * (sW + gap);
    card(cx, sY, sW, sH);
    const tx = cx + 5,
      mw = sW - 9;
    doc
      .setFont("helvetica", "bold")
      .setFontSize(6.5)
      .setTextColor(...TEXT3);
    doc.text(s.label, tx, sY + 7);
    if (s.color) doc.setFillColor(...s.color).circle(tx + 1, sY + 13, 1.2, "F");
    doc
      .setFont("helvetica", "bold")
      .setFontSize(10.5)
      .setTextColor(...INK);
    doc.text(
      fit(s.value, mw - (s.color ? 4 : 0)),
      tx + (s.color ? 4 : 0),
      sY + 14.2,
    );
    doc
      .setFont("helvetica", "normal")
      .setFontSize(7)
      .setTextColor(...TEXT2);
    doc.text(fit(s.sub, mw), tx, sY + 20.5);
  });

  // ---------- Category breakdown ----------
  let y = sY + sH + 8;
  const rows = catSorted.slice(0, 8);
  if (rows.length) {
    const bH = 15 + rows.length * 8;
    card(ml, y, uw, bH);
    sectionTitle("SPENDING BY CATEGORY", ml + 6, y + 9);
    const barX = ml + 50,
      barW = uw - 50 - 46;
    rows.forEach(([k, v], i) => {
      const ry = y + 17 + i * 8;
      const pct = total ? v / total : 0;
      doc.setFillColor(...catColor(k)).circle(ml + 8, ry - 1, 1.4, "F");
      doc
        .setFont("helvetica", "normal")
        .setFontSize(8.5)
        .setTextColor(...INK);
      doc.text(catLabel(k), ml + 12, ry);
      doc
        .setFillColor(...SURFACE3)
        .roundedRect(barX, ry - 3, barW, 3.4, 1.7, 1.7, "F");
      doc
        .setFillColor(...catColor(k))
        .roundedRect(barX, ry - 3, Math.max(barW * pct, 2), 3.4, 1.7, 1.7, "F");
      doc
        .setFont("helvetica", "bold")
        .setFontSize(8)
        .setTextColor(...INK);
      doc.text(fmtR(v), pw - mr - 6, ry, { align: "right" });
      doc
        .setFont("helvetica", "normal")
        .setFontSize(7.5)
        .setTextColor(...TEXT3);
      doc.text(`${Math.round(pct * 100)}%`, pw - mr - 38, ry, {
        align: "right",
      });
    });
    y += bH + 9;
  }

  // ---------- Transactions table ----------
  sectionTitle("TRANSACTION HISTORY", ml, y);
  doc
    .setFont("helvetica", "normal")
    .setFontSize(8)
    .setTextColor(...TEXT3);
  doc.text(`${dataset.length} total`, pw - mr, y, { align: "right" });

  const body = [...dataset]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id))
    .map((e) => [
      formatDate(e.date),
      safeStr(e.desc),
      catLabel(e.cat),
      fmtR(e.amount),
    ]);
  const catKeyByRow = [...dataset]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id))
    .map((e) => e.cat);

  doc.autoTable({
    startY: y + 4,
    head: [["Date", "Description", "Category", "Amount"]],
    body,
    foot: [["", "Total", "", fmtR(total)]],
    showFoot: "lastPage",
    theme: "plain",
    styles: {
      font: "helvetica",
      fontSize: 8.8,
      textColor: INK,
      overflow: "linebreak",
      cellPadding: { top: 3.2, bottom: 3.2, left: 4, right: 4 },
      lineWidth: 0,
    },
    headStyles: {
      fillColor: INK,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
    },
    bodyStyles: { fillColor: SURFACE },
    alternateRowStyles: { fillColor: SURFACE2 },
    footStyles: {
      fillColor: PRIMARY_SOFT,
      textColor: PRIMARY,
      fontStyle: "bold",
      fontSize: 9.5,
    },
    columnStyles: {
      0: { cellWidth: 28, textColor: TEXT2 },
      1: { cellWidth: "auto" },
      2: { cellWidth: 42 },
      3: { cellWidth: 36, halign: "right", fontStyle: "bold" },
    },
    margin: { left: ml, right: mr, top: 22, bottom: 22 },
    didParseCell: (d) => {
      if (d.section === "body" && d.column.index === 2) {
        d.cell.styles.cellPadding = {
          top: 3.2,
          bottom: 3.2,
          left: 9,
          right: 3,
        };
      }
    },
    didDrawCell: (d) => {
      if (d.section === "body") {
        // hairline separator
        doc
          .setDrawColor(...LINE)
          .setLineWidth(0.15)
          .line(
            d.cell.x,
            d.cell.y + d.cell.height,
            d.cell.x + d.cell.width,
            d.cell.y + d.cell.height,
          );
        // category colour dot
        if (d.column.index === 2) {
          doc
            .setFillColor(...catColor(catKeyByRow[d.row.index]))
            .circle(d.cell.x + 5, d.cell.y + d.cell.height / 2, 1.3, "F");
        }
      }
    },
    didAddPage: () => {
      paintBg();
      doc.setFillColor(...PRIMARY).roundedRect(ml, 9, 6, 6, 1.6, 1.6, "F");
      doc
        .setFont("helvetica", "bold")
        .setFontSize(8)
        .setTextColor(255, 255, 255);
      doc.text("F", ml + 3, 13.3, { align: "center" });
      doc.setFontSize(10).setTextColor(...INK);
      doc.text("FinTrack", ml + 9, 13.6);
      doc
        .setFont("helvetica", "normal")
        .setFontSize(8)
        .setTextColor(...TEXT3);
      doc.text(opts.title, pw - mr, 13.6, { align: "right" });
      doc
        .setDrawColor(...LINE)
        .setLineWidth(0.25)
        .line(ml, 18, pw - mr, 18);
    },
  });

  // ---------- Footer on every page ----------
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc
      .setDrawColor(...LINE)
      .setLineWidth(0.25)
      .line(ml, ph - 16, pw - mr, ph - 16);
    doc
      .setFont("helvetica", "normal")
      .setFontSize(8)
      .setTextColor(...TEXT3);
    doc.text("FinTrack", ml, ph - 10);
    doc.text(`Page ${i} of ${pageCount}`, pw / 2, ph - 10, { align: "center" });
    doc.setFont("helvetica", "bold").setTextColor(...PRIMARY);
    doc.textWithLink("AR.dev", pw - mr, ph - 10, {
      url: "https://ayushrathour.site",
      align: "right",
    });
  }

  doc.save(opts.fileName);
}

$id("export-pdf").addEventListener("click", () => {
  if (!expenses.length) {
    showToast("No expenses to export.", "warning");
    return;
  }

  try {
    buildFinTrackPDF(expenses, {
      title: "Expense Report",
      periodLabel: "All time",
      fileName: "FinTrack_Expenses.pdf",
    });
    showToast("PDF exported!", "info");
  } catch (err) {
    console.error(err);
    showToast("PDF export failed.", "error");
  }
});

$id("export-json").addEventListener("click", () => {
  if (!expenses.length) {
    showToast("No expenses to export.", "warning");
    return;
  }
  const blob = new Blob([JSON.stringify(expenses, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "FinTrack_Expenses.json";
  a.click();
  URL.revokeObjectURL(a.href);
  showToast("JSON exported!", "info");
});

// =====================================================
// CUSTOM EXPORT MODAL & FILTERING LOGIC
// =====================================================

const exportModal = $id("export-modal");
const exportPeriodSelect = $id("export-period-select");
const exportCustomDatesWrap = $id("export-custom-dates-wrap");
const exportStartDate = $id("export-start-date");
const exportEndDate = $id("export-end-date");
const exportCatSelect = $id("export-cat-select");
const exportPreviewCount = $id("export-preview-count");

function getFilteredExportData() {
  const period = exportPeriodSelect.value;
  const cat = exportCatSelect.value;
  const now = new Date();

  let filtered = [...expenses];

  if (period === "this-month") {
    filtered = filtered.filter((e) => {
      const d = new Date(e.date + "T00:00:00");
      return (
        d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
      );
    });
  } else if (period === "last-month") {
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    filtered = filtered.filter((e) => {
      const d = new Date(e.date + "T00:00:00");
      return (
        d.getMonth() === lastMonth.getMonth() &&
        d.getFullYear() === lastMonth.getFullYear()
      );
    });
  } else if (period === "last-3-months") {
    // Calendar-aligned: from the 1st of the month 2 months back through today
    // (e.g. run in September -> Jul 1 - Sep 30), not a rolling "last 90 days".
    const cutoff = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    filtered = filtered.filter((e) => new Date(e.date + "T00:00:00") >= cutoff);
  } else if (period === "this-year") {
    filtered = filtered.filter((e) => {
      const d = new Date(e.date + "T00:00:00");
      return d.getFullYear() === now.getFullYear();
    });
  } else if (period === "last-year") {
    filtered = filtered.filter((e) => {
      const d = new Date(e.date + "T00:00:00");
      return d.getFullYear() === now.getFullYear() - 1;
    });
  } else if (period === "custom") {
    const start = exportStartDate.value;
    const end = exportEndDate.value;
    if (start) {
      filtered = filtered.filter((e) => e.date >= start);
    }
    if (end) {
      filtered = filtered.filter((e) => e.date <= end);
    }
  }

  if (cat !== "all") {
    filtered = filtered.filter((e) => e.cat === cat);
  }

  return filtered;
}

function updateExportPreview() {
  const count = getFilteredExportData().length;
  exportPreviewCount.textContent = `Matching transactions: ${count}`;
}

exportPeriodSelect.addEventListener("change", () => {
  const isCustom = exportPeriodSelect.value === "custom";
  exportCustomDatesWrap.style.display = isCustom ? "grid" : "none";
  if (isCustom && !exportEndDate.value) {
    exportEndDate.value = today();
  }
  updateExportPreview();
});

exportStartDate.addEventListener("input", updateExportPreview);
exportEndDate.addEventListener("input", updateExportPreview);
exportCatSelect.addEventListener("change", updateExportPreview);

$id("custom-export").addEventListener("click", () => {
  if (!expenses.length) {
    showToast("No expenses to export.", "warning");
    return;
  }
  exportPeriodSelect.value = "this-month";
  exportCatSelect.value = "all";
  exportCustomDatesWrap.style.display = "none";
  exportStartDate.value = "";
  exportEndDate.value = "";
  updateExportPreview();
  exportModal.style.display = "flex";
});

$id("cancel-export").addEventListener("click", () => {
  exportModal.style.display = "none";
});

$id("confirm-export-pdf").addEventListener("click", () => {
  const filteredData = getFilteredExportData();
  if (!filteredData.length) {
    showToast("No expenses match the selected filters.", "warning");
    return;
  }
  exportModal.style.display = "none";
  generateCustomPDFReport(filteredData);
});

$id("confirm-export-json").addEventListener("click", () => {
  const filteredData = getFilteredExportData();
  if (!filteredData.length) {
    showToast("No expenses match the selected filters.", "warning");
    return;
  }
  exportModal.style.display = "none";

  const blob = new Blob([JSON.stringify(filteredData, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `FinTrack_Expenses_${exportPeriodSelect.value}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast("Filtered JSON exported!", "info");
});

function generateCustomPDFReport(dataset) {
  try {
    const sel = exportPeriodSelect.options[exportPeriodSelect.selectedIndex];
    let periodLabel = sel ? sel.text.trim() : "Custom range";
    if (exportPeriodSelect.value === "custom") periodLabel = "Custom range";
    buildFinTrackPDF(dataset, {
      title: "Custom Expense Report",
      periodLabel,
      categoryLabel:
        exportCatSelect.value !== "all"
          ? (CAT[exportCatSelect.value] || CAT.other).label
          : "",
      fileName: "FinTrack_Expenses_Filtered.pdf",
    });
    showToast("Filtered PDF exported!", "info");
  } catch (err) {
    console.error(err);
    showToast("PDF export failed.", "error");
  }
}

// =====================================================
// IMPORT DATA
// =====================================================

const importFile = $id("import-file");
const importModal = $id("import-modal");
let pendingImports = [];

$id("import-data").addEventListener("click", () => {
  importFile.value = "";
  importFile.click();
});

/** Minimal RFC 4180-compliant CSV line parser */
function parseCSVLine(line) {
  const result = [];
  let cur = "",
    inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' && line[i + 1] === '"') {
      cur += '"';
      i++;
    } else if (c === '"') {
      inQ = !inQ;
    } else if (c === "," && !inQ) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += c;
    }
  }
  result.push(cur.trim());
  return result;
}

importFile.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const ext = file.name.split(".").pop().toLowerCase();
  const reader = new FileReader();

  reader.onload = (ev) => {
    try {
      let imported = [];

      if (ext === "json") {
        imported = JSON.parse(ev.target.result);
        if (!Array.isArray(imported)) {
          showToast("Invalid JSON format.", "error");
          return;
        }
        imported = imported
          .map((x) => ({
            id: x.id || Date.now() + Math.random(),
            desc: x.desc || x.description || "",
            amount: Math.abs(parseFloat(x.amount) || 0),
            date: x.date || today(),
            cat: x.cat || "other",
          }))
          .filter((x) => x.desc && x.amount > 0);
      } else if (ext === "csv") {
        const rows = ev.target.result
          .split(/\r?\n/)
          .map((r) => r.trim())
          .filter((r) => r);
        if (rows.length <= 1) {
          showToast("CSV appears empty.", "error");
          return;
        }
        imported = rows
          .slice(1)
          .map((row) => {
            const [date, desc, amount, cat] = parseCSVLine(row);
            if (!date || !desc || !amount) return null;
            const amt = Math.abs(parseFloat(amount.replace(/[^0-9.\-]/g, "")));
            if (isNaN(amt) || amt <= 0) return null;
            return {
              id: Date.now() + Math.random(),
              date: new Date(date.trim()).toISOString().split("T")[0],
              desc: desc.replace(/(^"|"$)/g, "").trim(),
              amount: amt,
              cat: cat?.trim() || "other",
            };
          })
          .filter(Boolean);
      } else {
        showToast("Use .json or .csv files.", "error");
        return;
      }

      if (!imported.length) {
        showToast("No valid expenses found.", "warning");
        return;
      }

      pendingImports = imported;
      $id("import-summary").textContent =
        `${imported.length} expense${imported.length !== 1 ? "s" : ""} detected. Choose merge or replace.`;
      importModal.style.display = "flex";
    } catch (err) {
      console.error(err);
      showToast("Import failed.", "error");
    }
  };
  reader.readAsText(file);
});

$id("cancel-import").addEventListener("click", () => {
  importModal.style.display = "none";
  pendingImports = [];
});

$id("replace-data").addEventListener("click", () => {
  expenses = pendingImports;
  saveExpenses();
  importModal.style.display = "none";
  renderExpenseList();
  updateStats();
  showToast("Data replaced!", "success");
  pendingImports = [];
});

$id("merge-data").addEventListener("click", () => {
  let added = 0,
    skipped = 0;
  pendingImports.forEach((t) => {
    const dup = expenses.some(
      (x) =>
        x.date === t.date &&
        x.desc.toLowerCase() === t.desc.toLowerCase() &&
        x.amount === t.amount,
    );
    if (dup) skipped++;
    else {
      expenses.push(t);
      added++;
    }
  });
  saveExpenses();
  importModal.style.display = "none";
  renderExpenseList();
  updateStats();
  showToast(
    `${added} added, ${skipped} skipped.`,
    skipped > 0 ? "info" : "success",
  );
  pendingImports = [];
});

// =====================================================
// CONFIRM MODAL (promise-based)
// =====================================================

function openConfirm(title, msg) {
  return new Promise((resolve) => {
    const modal = $id("confirm-modal");
    $id("confirm-title").textContent = title;
    $id("confirm-msg").textContent = msg;
    modal.style.display = "flex";

    const ok = $id("confirm-ok-btn");
    const cancel = $id("confirm-cancel-btn");
    const close = (result) => {
      modal.style.display = "none";
      ok.removeEventListener("click", yes);
      cancel.removeEventListener("click", no);
      resolve(result);
    };
    const yes = () => close(true),
      no = () => close(false);
    ok.addEventListener("click", yes);
    cancel.addEventListener("click", no);
  });
}

// =====================================================
// CLEAR DATA
// =====================================================

$id("clear-data").addEventListener("click", async () => {
  const ok = await openConfirm(
    "Clear All Data",
    "This will permanently delete all recorded expenses and your PIN. This cannot be undone.",
  );
  if (ok) {
    localStorage.clear();
    showToast("App reset. All data cleared.", "warning");
    setTimeout(() => location.reload(), 800);
  }
});

// =====================================================
// BUDGET INPUT
// =====================================================

$id("budget-input").addEventListener("input", (e) => {
  const val = parseFloat(e.target.value);
  if (!isNaN(val) && val >= 0) localStorage.setItem("ft_budget", val);
  else localStorage.removeItem("ft_budget");

  // Re-compute bar with current month total
  const now = new Date();
  const monthTotal = expenses
    .filter((ex) => {
      const d = new Date(ex.date + "T00:00:00");
      return (
        d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
      );
    })
    .reduce((s, ex) => s + ex.amount, 0);
  updateBudgetBar(monthTotal);
  if (!isNaN(val) && val > 0) showToast("Budget updated!", "success");
});

// =====================================================
// SHARE SUMMARY
// =====================================================

$id("share-summary").addEventListener("click", shareMonthlySummary);
$id("summary-share").addEventListener("click", shareSummaryImage);
$id("summary-save").addEventListener("click", downloadSummaryImage);
$id("summary-close").addEventListener("click", closeSummaryModal);
$id("summary-modal").addEventListener("click", (e) => {
  if (e.target.id === "summary-modal") closeSummaryModal();
});

// =====================================================
// PIN SYSTEM
// =====================================================

const PIN_LENGTH = 4;
let enteredPIN = "",
  pinMode = "unlock",
  setTempPIN = "";
let attempts = parseInt(localStorage.getItem("pinAttempts") || "0", 10);
let lockUntil = parseInt(localStorage.getItem("pinLockUntil") || "0", 10);

/** Returns or generates a persistent salt for PIN hashing */
function getPINSalt() {
  let salt = localStorage.getItem("ft_pin_salt");
  if (!salt) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    salt = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    localStorage.setItem("ft_pin_salt", salt);
  }
  return salt;
}

async function hashPIN(pin) {
  const salted = getPINSalt() + pin;
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(salted),
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const savePIN = (hash) => localStorage.setItem("userPIN", hash);
const getPIN = () => localStorage.getItem("userPIN");
const removePIN = () => localStorage.removeItem("userPIN");
const persistLock = () => {
  localStorage.setItem("pinAttempts", attempts);
  localStorage.setItem("pinLockUntil", lockUntil || 0);
};
const clearLock = () => {
  attempts = 0;
  lockUntil = 0;
  localStorage.removeItem("pinAttempts");
  localStorage.removeItem("pinLockUntil");
};
const isLocked = () => lockUntil && Date.now() < lockUntil;

function openPinOverlay(mode = "unlock", hint = "") {
  pinMode = mode;
  setTempPIN = "";
  enteredPIN = "";
  updatePinDots();

  const titles = {
    unlock: "Secure Access",
    set: "Set New PIN",
    confirm_set: "Confirm PIN",
    change_verify: "Verify Current PIN",
    remove_verify: "Confirm Remove PIN",
  };
  const subs = {
    unlock: hint || "Enter your PIN to continue",
    set: "Enter a new 4-digit PIN",
    confirm_set: "Re-enter the new PIN to confirm",
    change_verify: "Enter your current PIN to change it",
    remove_verify: "Enter your current PIN to remove it",
  };

  $id("pin-title").textContent = titles[mode] || "PIN";
  $id("pin-subtitle").textContent = subs[mode] || hint;
  $id("pin-overlay").style.display = "flex";
  showPinMsg("");
}

function hidePinOverlay() {
  try {
    sessionStorage.setItem("ft_unlocked", "1");
  } catch (_) {}
  $id("pin-overlay").style.display = "none";
  enteredPIN = "";
  setTempPIN = "";
  updatePinDots();
}

function showPinMsg(msg) {
  const el = $id("pin-msg");
  el.innerHTML = msg;
  el.style.display = msg ? "block" : "none";
}

function updatePinDots() {
  document
    .querySelectorAll("#pin-dots span")
    .forEach((s, i) => s.classList.toggle("filled", i < enteredPIN.length));
}

function shakePin() {
  const b = document.querySelector(".pin-box");
  b.classList.add("shake");
  setTimeout(() => b.classList.remove("shake"), 380);
}

function startLockout() {
  lockUntil = Date.now() + 30000;
  persistLock();
  const r = $id("pin-retry-msg");
  r.style.display = "block";
  const iv = setInterval(() => {
    const rem = Math.ceil((lockUntil - Date.now()) / 1000);
    if (rem <= 0) {
      r.style.display = "none";
      clearInterval(iv);
      clearLock();
    } else r.textContent = `Locked. Try again in ${rem}s`;
  }, 1000);
}

function handleKeyInput(key) {
  if (isLocked()) return;
  if (/^\d$/.test(key)) {
    if (enteredPIN.length < PIN_LENGTH) {
      enteredPIN += key;
      updatePinDots();
      if (enteredPIN.length === PIN_LENGTH) setTimeout(processPIN, 180);
    }
  } else if (key === "clear") {
    enteredPIN = enteredPIN.slice(0, -1);
    updatePinDots();
  } else if (key === "submit") {
    if (enteredPIN.length === PIN_LENGTH) processPIN();
    else showPinMsg(`Enter ${PIN_LENGTH} digits`);
  }
}

async function processPIN() {
  if (isLocked()) return;
  const stored = getPIN();

  // Step 1 of set: capture new PIN
  if (pinMode === "set") {
    if (!/^\d{4}$/.test(enteredPIN)) {
      showPinMsg("PIN must be 4 digits");
      enteredPIN = "";
      updatePinDots();
      return;
    }
    setTempPIN = enteredPIN;
    enteredPIN = "";
    updatePinDots();
    pinMode = "confirm_set";
    $id("pin-title").textContent = "Confirm PIN";
    $id("pin-subtitle").textContent = "Re-enter new PIN to confirm";
    showPinMsg("");
    return;
  }

  // Step 2 of set: confirm new PIN
  if (pinMode === "confirm_set") {
    if (enteredPIN === setTempPIN) {
      savePIN(await hashPIN(enteredPIN));
      clearLock();
      showToast("PIN set!", "success");
      hidePinOverlay();
    } else {
      shakePin();
      showPinMsg("PINs did not match. Try again.");
      enteredPIN = "";
      setTempPIN = "";
      updatePinDots();
      pinMode = "set";
      $id("pin-title").textContent = "Set New PIN";
      $id("pin-subtitle").textContent = "Enter a new 4-digit PIN";
    }
    return;
  }

  // Verify current PIN for change / remove flows
  const hashed = await hashPIN(enteredPIN);

  if (pinMode === "change_verify") {
    if (!stored) {
      hidePinOverlay();
      return;
    }
    if (hashed === stored) {
      enteredPIN = "";
      updatePinDots();
      pinMode = "set";
      $id("pin-title").textContent = "Set New PIN";
      $id("pin-subtitle").textContent = "Enter a new 4-digit PIN";
      showPinMsg("");
    } else {
      attempts++;
      persistLock();
      shakePin();
      if (attempts >= 3) {
        startLockout();
        showToast("Locked for 30s.", "warning");
      } else showPinMsg("Wrong PIN");
      enteredPIN = "";
      updatePinDots();
    }
    return;
  }

  if (pinMode === "remove_verify") {
    if (!stored) {
      hidePinOverlay();
      return;
    }
    if (hashed === stored) {
      removePIN();
      clearLock();
      showToast("PIN removed.", "success");
      hidePinOverlay();
    } else {
      attempts++;
      persistLock();
      shakePin();
      if (attempts >= 3) {
        startLockout();
        showToast("Locked for 30s.", "warning");
      } else showPinMsg("Wrong PIN");
      enteredPIN = "";
      updatePinDots();
    }
    return;
  }

  // Default: unlock
  if (!stored) {
    hidePinOverlay();
    return;
  }
  if (hashed === stored) {
    clearLock();
    document.querySelector(".pin-box").classList.add("success-flash");
    setTimeout(hidePinOverlay, 280);
    showToast("Unlocked!", "success");
  } else {
    attempts++;
    persistLock();
    shakePin();
    if (attempts >= 3) {
      startLockout();
      showToast("Locked for 30s.", "warning");
    } else showPinMsg("Wrong PIN");
    enteredPIN = "";
    updatePinDots();
  }
}

// PIN keypad - handle both click and touchend for reliability on iOS
document.querySelectorAll(".pin-key").forEach((btn) => {
  const handler = (e) => {
    e.preventDefault();
    const k = btn.dataset.key || btn.dataset.action;
    if (k) handleKeyInput(k);
  };
  btn.addEventListener("click", handler);
  btn.addEventListener("touchend", handler, { passive: false });
});

// Physical keyboard support when overlay is visible
window.addEventListener("keydown", (e) => {
  if ($id("pin-overlay").style.display === "none") return;
  if (e.key >= "0" && e.key <= "9") handleKeyInput(e.key);
  else if (e.key === "Backspace" || e.key === "Delete") handleKeyInput("clear");
  else if (e.key === "Enter") handleKeyInput("submit");
});

// PIN settings buttons
$id("set-pin").addEventListener("click", () => {
  openPinOverlay(getPIN() ? "change_verify" : "set");
});

$id("remove-pin").addEventListener("click", () => {
  if (!getPIN()) {
    showToast("No PIN set.", "info");
    return;
  }
  openPinOverlay("remove_verify");
});

// =====================================================
// AUTO-LOCK (Inactivity Timer)
// =====================================================

let idleTimer;
let _lastIdleReset = 0;

function resetIdle() {
  const now = Date.now();
  if (idleTimer && now - _lastIdleReset < 1000) return;
  _lastIdleReset = now;
  clearTimeout(idleTimer);
  if (AUTO_LOCK === 0) return;
  idleTimer = setTimeout(() => {
    if (getPIN() && $id("pin-overlay").style.display === "none") {
      try {
        sessionStorage.removeItem("ft_unlocked");
      } catch (_) {}
      openPinOverlay("unlock", "Locked after inactivity. Enter your PIN.");
    }
  }, AUTO_LOCK);
}

["mousemove", "keydown", "touchstart", "click", "scroll"].forEach((ev) =>
  window.addEventListener(ev, resetIdle, { passive: true }),
);
resetIdle();

// =====================================================
// RESPONSIVE PILL POSITIONS - recalculate on resize
// =====================================================

window.addEventListener(
  "resize",
  () => {
    updatePeriodPill();
    updateTimerPill();
  },
  { passive: true },
);

// =====================================================
// INITIALISATION
// =====================================================

// Start as soon as the DOM is ready instead of waiting for every image, font
// and third-party script (analytics, CDNs) to finish: much faster first render.
function ftOnReady(fn) {
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", fn);
  else fn();
}

ftOnReady(() => {
  // Set today's date as default
  $id("exp-date").value = today();

  // Init subsystems
  initThemeToggle();
  initTimerSegments();
  initInputEnhancements();
  initScrollReveal();
  attachRipples();

  // Page-specific rendering
  if (hasEl("insights-container")) renderInsights();
  if (hasEl("trendChart")) renderCharts();
  if (hasEl("usage-count") || hasEl("budget-input")) updateStorageStats();

  // Init sliding pill positions once layout and web fonts are settled
  requestAnimationFrame(() => {
    updatePeriodPill();
    updateTimerPill();
  });
  if (document.fonts && document.fonts.ready)
    document.fonts.ready.then(() => {
      updatePeriodPill();
      updateTimerPill();
    });

  // Initial render
  renderExpenseList();
  updateStats();

  // Deep links: transactions.html?cat=food&q=uber
  const qp = new URLSearchParams(location.search);
  const qCat = qp.get("cat");
  if (qCat && CAT[qCat]) {
    document.querySelector(`.cat-drop-item[data-filter="${qCat}"]`)?.click();
  }
  const qText = qp.get("q");
  if (qText && hasEl("search-input")) {
    $id("search-input").value = qText;
    renderExpenseList();
  }

  // Show PIN overlay if one is set and this tab has not been unlocked yet
  let unlocked = false;
  try {
    unlocked = sessionStorage.getItem("ft_unlocked") === "1";
  } catch (_) {}
  if (getPIN() && !unlocked) openPinOverlay("unlock");
  if (isLocked()) startLockout();
});

/* =====================================================
   FinTrack v18.3 - home.js
   Dashboard-only widgets. Reads the shared `expenses`
   array from script.js and re-renders on every change.
   ===================================================== */
(function () {
  "use strict";
  if (document.body.dataset.page !== "home") return;

  const $ = (id) => document.getElementById(id);
  const MONTHS = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const now = new Date();
  const view = { y: now.getFullYear(), m: now.getMonth() };
  const isCurrent = () =>
    view.y === now.getFullYear() && view.m === now.getMonth();
  const daysInMonth = () => new Date(view.y, view.m + 1, 0).getDate();
  const inr = (n) =>
    "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
  const compact = (n) =>
    n >= 100000
      ? "₹" + (n / 100000).toFixed(1).replace(/\.0$/, "") + "L"
      : n >= 1000
        ? "₹" + (n / 1000).toFixed(1).replace(/\.0$/, "") + "K"
        : "₹" + Math.round(n);
  const budgetValue = () =>
    parseFloat(localStorage.getItem("ft_budget") || "0") || 0;

  function monthData() {
    return expenses.filter((e) => {
      const d = new Date(e.date + "T00:00:00");
      return d.getFullYear() === view.y && d.getMonth() === view.m;
    });
  }

  /* ---------------- Month stepper ---------------- */
  function renderStepper() {
    $("month-label").textContent = `${MONTHS[view.m]} ${view.y}`;
    $("month-next").disabled = isCurrent();
  }
  function step(delta) {
    const d = new Date(view.y, view.m + delta, 1);
    if (d > new Date(now.getFullYear(), now.getMonth(), 1)) return;
    view.y = d.getFullYear();
    view.m = d.getMonth();
    renderAll(false);
  }

  /* ---------------- Spending flow ---------------- */
  const ROW_H = 64;

  function renderFlow(animate) {
    const host = $("flow");
    const data = monthData();
    const total = data.reduce((s, e) => s + e.amount, 0);
    const budget = budgetValue();
    const days = new Set(data.map((e) => e.date)).size;

    $("flow-total").textContent = "₹" + fmt(total);
    $("flow-sub").textContent = data.length
      ? budget
        ? `${Math.round((total / budget) * 100)}% of your ${inr(budget)} budget · ${data.length} expense${data.length !== 1 ? "s" : ""}`
        : `${data.length} expense${data.length !== 1 ? "s" : ""} across ${days} day${days !== 1 ? "s" : ""}`
      : "Nothing logged yet";

    if (!data.length) {
      host.innerHTML = `<div class="flow-empty">
        <p>No expenses in ${MONTHS[view.m]} yet.</p>
        <span>Add one and your spending flow appears here.</span>
        ${isCurrent() ? '<button type="button" class="btn btn-soft" data-open-sheet><i class="ph-bold ph-plus"></i> Add expense</button>' : ""}
      </div>`;
      $("flow-note").textContent = "";
      return;
    }

    const by = {};
    data.forEach((e) => (by[e.cat] = (by[e.cat] || 0) + e.amount));
    let rows = Object.entries(by)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, amt]) => ({
        cat,
        amt,
        label: CAT[cat]?.label || cat,
        link: true,
      }));
    if (rows.length > 5) {
      const rest = rows.slice(4);
      rows = rows
        .slice(0, 4)
        .concat([
          {
            cat: "other",
            amt: rest.reduce((s, r) => s + r.amt, 0),
            label: `${rest.length} more categories`,
            link: false,
          },
        ]);
    }

    const H = rows.length * ROW_H;
    const srcH = Math.min(H * 0.7, H - 16);
    const srcTop = (H - srcH) / 2;
    const rawH = rows.map((r) => (r.amt / total) * srcH);
    let cursor = srcTop;

    const defs = [];
    const ribbons = rows.map((r, i) => {
      const hs = rawH[i];
      const y0a = cursor;
      const y0b = cursor + hs;
      cursor += hs;
      const ht = Math.max(6, Math.min(ROW_H * 0.58, hs));
      const cy = ROW_H * (i + 0.5);
      const y1a = cy - ht / 2;
      const y1b = cy + ht / 2;
      defs.push(`<linearGradient id="fg${i}" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" style="stop-color:var(--c-${r.cat})" stop-opacity=".18"/>
        <stop offset="1" style="stop-color:var(--c-${r.cat})" stop-opacity=".9"/></linearGradient>`);
      const d = `M0 ${y0a.toFixed(1)} C46 ${y0a.toFixed(1)} 54 ${y1a.toFixed(1)} 100 ${y1a.toFixed(1)} L100 ${y1b.toFixed(1)} C54 ${y1b.toFixed(1)} 46 ${y0b.toFixed(1)} 0 ${y0b.toFixed(1)} Z`;
      return `<path class="rib" data-i="${i}" d="${d}" fill="url(#fg${i})"/>`;
    });

    const targets = rows
      .map((r, i) => {
        const pct = Math.round((r.amt / total) * 100);
        const inner = `<span class="ft-name">${r.label}</span><span class="ft-amt">${inr(r.amt)}</span><span class="ft-pct">${pct}%</span>`;
        return `<li style="--c:var(--c-${r.cat})" data-i="${i}">${
          r.link
            ? `<a href="transactions.html?cat=${r.cat}">${inner}</a>`
            : `<div>${inner}</div>`
        }</li>`;
      })
      .join("");

    host.innerHTML = `<div class="flow${animate ? " draw" : ""}" style="--rows:${rows.length}">
      <div class="flow-src" aria-hidden="true"><i></i></div>
      <svg class="flow-svg" viewBox="0 0 100 ${H}" preserveAspectRatio="none" aria-hidden="true"><defs>${defs.join("")}</defs>${ribbons.join("")}</svg>
      <ul class="flow-targets">${targets}</ul>
    </div>`;

    const flow = host.firstElementChild;
    flow.querySelectorAll(".flow-targets li").forEach((li) => {
      const on = () => flow.setAttribute("data-active", li.dataset.i);
      li.addEventListener("pointerenter", on);
      li.addEventListener("focusin", on);
      li.addEventListener("pointerleave", () =>
        flow.removeAttribute("data-active"),
      );
      li.addEventListener("focusout", () =>
        flow.removeAttribute("data-active"),
      );
    });
    const style = document.createElement("style");
    style.textContent = rows
      .map(
        (_, i) =>
          `.flow[data-active="${i}"] .rib:not([data-i="${i}"]){opacity:.16}.flow[data-active="${i}"] .flow-targets li:not([data-i="${i}"]){opacity:.45}`,
      )
      .join("");
    flow.prepend(style);

    const top = rows[0];
    const share = Math.round((top.amt / total) * 100);
    $("flow-note").textContent =
      rows.length === 1
        ? `Everything this month went to ${top.label}.`
        : `${top.label} takes the biggest share at ${share}% of ${MONTHS[view.m]}.`;
  }

  /* ---------------- Month in brief ---------------- */
  function renderBrief() {
    const data = monthData();
    const spent = data.reduce((s, e) => s + e.amount, 0);
    const budget = budgetValue();
    const dim = daysInMonth();
    const day = isCurrent() ? now.getDate() : dim;
    const left = dim - day;

    const ringPct = budget ? Math.min(spent / budget, 1) : day / dim;
    const over = budget && spent > budget;
    const warn = budget && spent / budget >= 0.8;
    const R = 46;
    const C = 2 * Math.PI * R;
    const ring = $("brief-ring");
    ring.style.strokeDasharray = `${(C * ringPct).toFixed(1)} ${C.toFixed(1)}`;
    ring.setAttribute(
      "class",
      "ring-fg" + (over ? " is-over" : warn ? " is-warn" : ""),
    );
    $("brief-ring-num").textContent = budget
      ? Math.round((spent / budget) * 100) + "%"
      : `${day}`;
    $("brief-ring-cap").textContent = budget ? "of budget" : `of ${dim} days`;

    let head;
    let status;
    let tone;
    if (!data.length) {
      head = `No expenses in ${MONTHS[view.m]} yet.`;
      status = isCurrent() ? "Ready when you are" : "Quiet month";
      tone = "calm";
    } else if (budget) {
      const p = Math.round((spent / budget) * 100);
      if (isCurrent()) {
        head = `You've used ${p}% of your budget${left > 0 ? ` with ${left} day${left !== 1 ? "s" : ""} left.` : " on the last day of the month."}`;
      } else {
        head = `You used ${p}% of your budget in ${MONTHS[view.m]}.`;
      }
      const expected = day / dim;
      if (over) {
        status = `Over by ${inr(spent - budget)}`;
        tone = "bad";
      } else if (spent / budget > expected + 0.08 && isCurrent()) {
        status = "Ahead of pace";
        tone = "warn";
      } else {
        status = isCurrent() ? "On track" : "Within budget";
        tone = "good";
      }
    } else {
      head = `You've spent ${inr(spent)} across ${data.length} expense${data.length !== 1 ? "s" : ""}.`;
      status = "No budget set";
      tone = "calm";
    }
    $("brief-head").textContent = head;
    const st = $("brief-status");
    st.textContent = status;
    st.className = "brief-status tone-" + tone;

    let extra = "";
    if (data.length && isCurrent() && day >= 3 && left > 0) {
      extra = `At this pace you'll finish near ${inr((spent / day) * dim)}.`;
    } else if (!budget) {
      extra = "Set a monthly budget to see how your pace compares.";
    }
    $("brief-extra").textContent = extra;
    $("brief-cta").innerHTML = budget
      ? '<a class="btn btn-onblue" href="insights.html">See all insights</a>'
      : '<a class="btn btn-onblue" href="settings.html#budget">Set a budget</a>';
  }

  /* ---------------- Trend (SVG drawn at pixel size) ---------------- */
  function renderTrend() {
    const host = $("trend");
    const data = monthData();
    const dim = daysInMonth();
    const last = isCurrent() ? now.getDate() : dim;
    const vals = Array.from({ length: last }, () => 0);
    data.forEach((e) => {
      const d = parseInt(e.date.slice(8, 10), 10);
      if (d <= last) vals[d - 1] += e.amount;
    });
    const peak = Math.max(...vals);
    $("trend-peak").textContent =
      peak > 0
        ? `Peak ${inr(peak)} on ${vals.indexOf(peak) + 1} ${MONTHS[view.m].slice(0, 3)}`
        : "No spending yet";

    const W = host.clientWidth || 520;
    const H = 230;
    const pad = { l: 44, r: 12, t: 14, b: 28 };
    if (peak === 0) {
      host.innerHTML = `<div class="trend-empty">Daily spending will draw here.</div>`;
      return;
    }
    const nice = (v) => {
      const p = Math.pow(10, Math.floor(Math.log10(v)));
      const n = v / p;
      return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
    };
    const yMax = nice(peak * 1.12);
    const x = (i) =>
      pad.l +
      (last === 1
        ? (W - pad.l - pad.r) / 2
        : (i / (last - 1)) * (W - pad.l - pad.r));
    const y = (v) => pad.t + (1 - v / yMax) * (H - pad.t - pad.b);
    const pts = vals.map((v, i) => [x(i), y(v)]);

    let line = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const mx = (pts[i - 1][0] + pts[i][0]) / 2;
      line += ` C${mx.toFixed(1)} ${pts[i - 1][1].toFixed(1)} ${mx.toFixed(1)} ${pts[i][1].toFixed(1)} ${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)}`;
    }
    const base = H - pad.b;
    const area = `${line} L${pts[pts.length - 1][0].toFixed(1)} ${base} L${pts[0][0].toFixed(1)} ${base} Z`;

    const grid = [0, 0.5, 1]
      .map((t) => {
        const v = yMax * t;
        return `<line class="tg" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="tl" x="${pad.l - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${compact(v)}</text>`;
      })
      .join("");
    const xs = [
      ...new Set([1, Math.ceil(last / 3), Math.ceil((last * 2) / 3), last]),
    ];
    const xl = xs
      .map(
        (d) =>
          `<text class="tl" x="${x(d - 1).toFixed(1)}" y="${H - 8}" text-anchor="${d === 1 ? "start" : d === last ? "end" : "middle"}">${d}</text>`,
      )
      .join("");

    host.innerHTML = `<svg class="trend-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily spending this month">
      <defs><linearGradient id="tfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--primary)" stop-opacity=".38"/><stop offset="1" stop-color="var(--primary)" stop-opacity="0"/></linearGradient></defs>
      ${grid}${xl}
      <path d="${area}" fill="url(#tfill)"/>
      <path d="${line}" class="tline"/>
      <g class="thover" hidden><line class="tcross" y1="${pad.t}" y2="${base}"/><circle r="5.5" class="tdot"/></g>
      <rect class="thit" x="${pad.l}" y="0" width="${W - pad.l - pad.r}" height="${H}" fill="transparent"/>
    </svg><div class="ttip" hidden></div>`;

    const svg = host.querySelector("svg");
    const hover = svg.querySelector(".thover");
    const tip = host.querySelector(".ttip");
    const move = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ev.clientX - r.left;
      const t = (px - pad.l) / (W - pad.l - pad.r);
      const i = Math.max(0, Math.min(last - 1, Math.round(t * (last - 1))));
      const [cx, cy] = pts[i];
      hover.hidden = false;
      hover.querySelector("line").setAttribute("x1", cx);
      hover.querySelector("line").setAttribute("x2", cx);
      hover.querySelector("circle").setAttribute("cx", cx);
      hover.querySelector("circle").setAttribute("cy", cy);
      tip.hidden = false;
      tip.innerHTML = `<b>${inr(vals[i])}</b><span>${i + 1} ${MONTHS[view.m].slice(0, 3)}</span>`;
      const tw = tip.offsetWidth;
      tip.style.left = Math.max(4, Math.min(W - tw - 4, cx - tw / 2)) + "px";
      tip.style.top = Math.max(0, cy - 58) + "px";
    };
    const hit = svg.querySelector(".thit");
    hit.addEventListener("pointermove", move);
    hit.addEventListener("pointerdown", move);
    hit.addEventListener("pointerleave", () => {
      hover.hidden = true;
      tip.hidden = true;
    });
  }

  /* ---------------- Budget overview ---------------- */
  function renderBudget() {
    const spent = monthData().reduce((s, e) => s + e.amount, 0);
    const budget = budgetValue();
    const mon = MONTHS[view.m];
    $("bud-title").textContent = `${mon} budget`;
    $("bud-spent").textContent = inr(spent);
    if (!budget) {
      $("bud-total").textContent = "Not set";
      $("bud-left").textContent = "–";
      return;
    }
    const pct = Math.min((spent / budget) * 100, 100);
    const fill = $("budget-bar-fill");
    fill.style.width = pct + "%";
    fill.className =
      "budget-fill" +
      (spent > budget ? " budget-over" : pct >= 80 ? " budget-warn" : "");
    const lbl = $("budget-bar-label");
    const rem = budget - spent;
    lbl.textContent =
      rem >= 0 ? `${Math.round(pct)}% used` : `${inr(-rem)} over`;
    $("bud-total").textContent = inr(budget);
    $("bud-left").textContent = rem >= 0 ? inr(rem) : "−" + inr(-rem);
    $("bud-left").className = "bud-num " + (rem >= 0 ? "pos" : "neg");
  }

  /* ---------------- KPI: biggest expense ---------------- */
  function renderKpi() {
    const data = monthData();
    const big = data.reduce(
      (m, e) => (!m || e.amount > m.amount ? e : m),
      null,
    );
    $("kpi-big").textContent = big ? inr(big.amount) : "–";
    $("kpi-big-sub").textContent = big ? big.desc : "Nothing logged yet";
  }

  let first = true;
  function renderAll(animate) {
    renderStepper();
    renderFlow(first || animate === true);
    renderBrief();
    renderTrend();
    renderBudget();
    renderKpi();
    first = false;
  }

  $("month-prev").addEventListener("click", () => step(-1));
  $("month-next").addEventListener("click", () => step(1));
  window.onDataChange = () => renderAll(false);

  let rz;
  window.addEventListener("resize", () => {
    clearTimeout(rz);
    rz = setTimeout(renderTrend, 120);
  });
  if (document.readyState !== "loading") renderAll(true);
  else document.addEventListener("DOMContentLoaded", () => renderAll(true));
})();

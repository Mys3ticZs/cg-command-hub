// Cg Command Hub v4 - Dynamic Frosted-Glass Bento Engine ($0 Local + Free Cloud Sync)

(function () {
  const STORAGE_KEY = "cg_hub_glass_v3";
  const GIST_CFG_KEY = "cg_gist_cfg_v1";

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // Live Pacific/Auckland date helpers (never hardcoded)
  function getTodayNZ() {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland" }).format(new Date());
    } catch (e) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function getHeroDateLabel() {
    try {
      const parts = new Intl.DateTimeFormat("en-NZ", {
        timeZone: "Pacific/Auckland",
        weekday: "long",
        month: "short",
        day: "numeric"
      }).formatToParts(new Date());
      const map = {};
      parts.forEach((p) => { map[p.type] = p.value; });
      return `${map.weekday || "Today"} · ${map.month || ""} ${map.day || ""}`.trim();
    } catch (e) {
      return getTodayNZ();
    }
  }

  function getTodayWeekdayIdxNZ() {
    const d = new Date(getTodayNZ() + "T12:00:00+13:00");
    return (d.getDay() + 6) % 7; // Mon=0 .. Sun=6
  }

  function loadGistCfg() {
    try {
      const raw = localStorage.getItem(GIST_CFG_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { token: "", gistId: "", autoSync: false, lastSynced: "" };
  }

  function saveGistCfg(cfg) {
    try { localStorage.setItem(GIST_CFG_KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!parsed.ui) parsed.ui = { scene: "photo" };
        if (!parsed.university.studyLogs) parsed.university.studyLogs = [];
        if (!parsed.health.workoutLogs) parsed.health.workoutLogs = [];
        if (window.CG_LIVE_CALENDAR && Array.isArray(window.CG_LIVE_CALENDAR)) {
          parsed.calendarEvents = window.CG_LIVE_CALENDAR;
        }
        return parsed;
      }
    } catch (e) {}
    const fresh = clone(window.CG_DEFAULT_DATA);
    if (window.CG_LIVE_CALENDAR && Array.isArray(window.CG_LIVE_CALENDAR)) {
      fresh.calendarEvents = window.CG_LIVE_CALENDAR;
    }
    return fresh;
  }

  let state = loadState();
  let gistCfg = loadGistCfg();
  let activeTab = "overview";
  let taskFilter = "All";

  const todayInit = getTodayNZ().split("-").map(Number);
  let calYear = todayInit[0];
  let calMonth = todayInit[1] - 1;
  let selectedDate = "";
  let selectedLiftId = state.health.lifts[0] ? state.health.lifts[0].id : "";
  let modalMode = "study";
  let showAddCourse = false;
  let editingCourseId = "";
  let showAddRole = false;
  let showAddLift = false;
  let showAddFood = false;
  let showAddWorkout = false;
  let showAddGoal = false;

  // Focus timer state (25m / 50m)
  let focusPresetMins = 25;
  let focusRemaining = focusPresetMins * 60;
  let focusTimer = null;
  let toastTimer = null;
  let syncDebounce = null;

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
    if (gistCfg.autoSync && gistCfg.token && gistCfg.gistId) {
      if (syncDebounce) clearTimeout(syncDebounce);
      syncDebounce = setTimeout(() => { pushToGist(true); }, 1800);
    }
  }

  function showToast(msg) {
    const el = document.getElementById("toastEl");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function uid(p) {
    return p + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function fmtMoney(n) {
    const val = Number(n || 0);
    const sign = val < 0 ? "-" : "";
    return sign + "$" + Math.abs(val).toLocaleString("en-NZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function daysUntil(dateStr) {
    const now = new Date(getTodayNZ() + "T00:00:00+13:00");
    const target = new Date(dateStr + "T00:00:00+13:00");
    if (isNaN(target)) return 0;
    return Math.ceil((target - now) / (1000 * 60 * 60 * 24));
  }

  function applyScene() {
    const scene = (state.ui && state.ui.scene) || "photo";
    document.body.setAttribute("data-scene", scene);
    const img = document.getElementById("bgPhoto");
    if (img && !img.getAttribute("src")) {
      img.setAttribute("src", window.CG_BACKDROP_DATA_URI || "backdrop.jpg");
    }
  }

  // ---------------- LIVE CASCADING COMPUTATIONS ----------------

  function getProjectedGpa() {
    const basePts = Math.max(1, Number(state.university.degreePointsCompleted || 210));
    const baseGpa = Number(state.profile.currentGpa || 4.55);
    let addedPts = 0;
    let addedWeighted = 0;
    state.university.courses.forEach((c) => {
      const pts = Number(c.points || 15);
      const gr = Number(c.simGrade ?? 6);
      addedPts += pts;
      addedWeighted += pts * gr;
    });
    const proj = (basePts * baseGpa + addedWeighted) / Math.max(1, basePts + addedPts);
    return { proj, addedPts, addedWeighted };
  }

  function getGpaTimeline() {
    const hist = state.university.gpaHistory.map((g) => ({ label: g.term, val: Number(g.gpa) }));
    const { proj } = getProjectedGpa();
    const baseGpa = Number(state.profile.currentGpa || 4.55);
    const ssCourses = state.university.courses.filter((c) => /summer/i.test(c.term));
    const nonSsCourses = state.university.courses.filter((c) => !/summer/i.test(c.term));
    const ssPts = ssCourses.reduce((s, c) => s + Number(c.points || 15), 0);
    const basePts = Math.max(1, Number(state.university.degreePointsCompleted || 210));

    // Only append intermediate SS 27* point when BOTH SS and non-SS courses exist
    if (ssPts > 0 && nonSsCourses.length > 0) {
      const ssW = ssCourses.reduce((s, c) => s + Number(c.points || 15) * Number(c.simGrade ?? 6), 0);
      const afterSS = (basePts * baseGpa + ssW) / (basePts + ssPts);
      hist.push({ label: "SS 27*", val: Number(afterSS.toFixed(2)) });
    }
    if (state.university.courses.length > 0) {
      hist.push({ label: "2027 Proj*", val: Number(proj.toFixed(2)) });
    }
    return hist;
  }

  function getNavHours() {
    return state.extracurriculars.activityLogs.reduce((s, x) => s + Number(x.hours || 0), 0);
  }

  function getProteinTarget() {
    return Math.round(Number(state.health.today.weightKg || 75) * 2);
  }

  function getMacros() {
    let kcal = 0, protein = 0;
    const ids = state.health.today.eatenIds || [];
    state.health.stapleFoods.forEach((f) => {
      if (ids.includes(f.id)) {
        kcal += Number(f.kcal || 0);
        protein += Number(f.protein || 0);
      }
    });
    return { kcal, protein };
  }

  function getRolling7DayCutoff() {
    const d = new Date(getTodayNZ() + "T00:00:00+13:00");
    d.setDate(d.getDate() - 6);
    return d;
  }

  function getFinanceSummary() {
    const fin = state.finance;
    const cutoff = getRolling7DayCutoff();
    const totalShiftHours = fin.shifts.reduce((s, sh) => s + Number(sh.hours || 0), 0);
    const weekShiftHours = fin.shifts
      .filter((sh) => new Date(sh.date + "T00:00:00+13:00") >= cutoff)
      .reduce((s, sh) => s + Number(sh.hours || 0), 0);
    const grossShiftPay = fin.shifts.reduce((s, sh) => s + Number(sh.gross || 0), 0);
    const deductPct = (Number(fin.taxRatePct || 0) + Number(fin.kiwiSaverPct || 0)) / 100;
    const netShiftPay = grossShiftPay * (1 - deductPct);

    let extraIncome = 0, expenses = 0, savings = 0;
    fin.transactions.forEach((tx) => {
      const amt = Number(tx.amount || 0);
      if (tx.type === "income") extraIncome += amt;
      else if (tx.type === "expense") expenses += amt;
      else if (tx.type === "savings") savings += amt;
    });

    const netCashFlow = Number(fin.startingBalance || 0) + netShiftPay + extraIncome - expenses;
    return { totalShiftHours, weekShiftHours, grossShiftPay, netShiftPay, extraIncome, expenses, savings, netCashFlow };
  }

  function getReadinessScore() {
    const macros = getMacros();
    const pTarget = Math.max(80, getProteinTarget());
    const waterPct = Math.min(1, Number(state.health.today.waterLiters) / Math.max(1, Number(state.health.today.waterGoal)));
    const protPct = Math.min(1, macros.protein / pTarget);
    const sleepPct = Math.min(1, Number(state.health.today.sleepHours) / 8);
    const creatBonus = state.health.today.creatineTaken ? 0.1 : 0;
    const workoutBonus = getWeeklyActiveMins() > 0 ? 0.05 : 0;
    return Math.min(100, Math.round((waterPct * 0.25 + protPct * 0.30 + sleepPct * 0.30 + creatBonus + workoutBonus) * 100));
  }

  function getNextEvent() {
    const today = getTodayNZ();
    const upcoming = [...state.calendarEvents]
      .filter((e) => e.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date));
    return { next: upcoming[0] || null, upcoming };
  }

  function getWeeklyActiveMins() {
    const cutoff = getRolling7DayCutoff();
    return state.health.workoutLogs
      .filter((w) => new Date(w.date + "T00:00:00+13:00") >= cutoff)
      .reduce((s, w) => s + Number(w.mins || 0), 0);
  }

  function syncGoalPercentFromSteps(goal) {
    if (goal && goal.unit === "%" && goal.steps && goal.steps.length > 0) {
      const done = goal.steps.filter((s) => s.done).length;
      goal.current = Math.round((done / goal.steps.length) * 100);
    }
  }

  // ---------------- CLOUD SYNC (PRIVATE GITHUB GIST, $0) ----------------

  async function pushToGist(silent) {
    if (!gistCfg.token) {
      if (!silent) showToast("Add a GitHub Gist token first");
      return;
    }
    const payload = {
      description: "Cg Command Hub private state backup",
      public: false,
      files: {
        "cg-command-hub-state.json": {
          content: JSON.stringify(state, null, 2)
        }
      }
    };
    try {
      const url = gistCfg.gistId
        ? `https://api.github.com/gists/${encodeURIComponent(gistCfg.gistId)}`
        : "https://api.github.com/gists";
      const res = await fetch(url, {
        method: gistCfg.gistId ? "PATCH" : "POST",
        headers: {
          "Authorization": `Bearer ${gistCfg.token}`,
          "Accept": "application/vnd.github+json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      gistCfg.gistId = data.id;
      gistCfg.lastSynced = new Date().toLocaleTimeString("en-NZ", { hour: "2-digit", minute: "2-digit" });
      saveGistCfg(gistCfg);
      if (!silent) {
        showToast("Synced to private GitHub Gist");
        renderSyncModal();
      }
    } catch (err) {
      if (!silent) showToast("Sync failed: " + err.message);
    }
  }

  async function pullFromGist() {
    if (!gistCfg.token || !gistCfg.gistId) {
      showToast("Need both Token and Gist ID to pull");
      return;
    }
    try {
      const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistCfg.gistId)}`, {
        headers: {
          "Authorization": `Bearer ${gistCfg.token}`,
          "Accept": "application/vnd.github+json"
        }
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      const file = data.files && data.files["cg-command-hub-state.json"];
      if (!file || !file.content) throw new Error("State file missing in Gist");
      state = JSON.parse(file.content);
      saveState();
      gistCfg.lastSynced = new Date().toLocaleTimeString("en-NZ", { hour: "2-digit", minute: "2-digit" });
      saveGistCfg(gistCfg);
      render();
      renderSyncModal();
      showToast("Pulled latest data from Gist");
    } catch (err) {
      showToast("Pull failed: " + err.message);
    }
  }

  // ---------------- GLASS SVG VISUALIZATIONS ----------------

  function renderRingSVG(pct, bigText, subText) {
    const clamped = Math.max(0, Math.min(100, pct));
    const r = 54;
    const c = 2 * Math.PI * r;
    const offset = c - (clamped / 100) * c;
    return `
      <svg viewBox="0 0 140 140" width="152" height="152" style="display:block;margin:2px auto;">
        <circle cx="70" cy="70" r="${r}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="8"></circle>
        <circle cx="70" cy="70" r="${r}" fill="none" stroke="#ffffff" stroke-width="8"
          stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
          transform="rotate(-90 70 70)"></circle>
        <text x="70" y="68" text-anchor="middle" fill="#ffffff" font-size="29" font-weight="300">${esc(bigText)}</text>
        <text x="70" y="87" text-anchor="middle" fill="rgba(255,255,255,0.55)" font-size="9.5" letter-spacing="1.2" font-weight="600">${esc(subText)}</text>
      </svg>
    `;
  }

  function renderPillBarsSVG(items, maxVal) {
    const w = 280, h = 128, padB = 22, padT = 10;
    const plotH = h - padB - padT;
    const mx = Math.max(maxVal || 1, ...items.map((i) => Number(i.val || 0)));
    const slot = w / Math.max(1, items.length);
    const bw = Math.min(20, slot * 0.56);

    const bars = items.map((it, idx) => {
      const v = Number(it.val || 0);
      const ratio = v > 0 ? Math.max(0.08, v / mx) : 0.04;
      const bh = ratio * plotH;
      const x = idx * slot + (slot - bw) / 2;
      const y = padT + plotH - bh;
      const fill = v > 0 ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.18)";
      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="${(bw / 2).toFixed(1)}" fill="${fill}">
            <title>${esc(it.label)}: ${v}</title>
          </rect>
          <text x="${(x + bw / 2).toFixed(1)}" y="${h - 4}" text-anchor="middle" fill="rgba(255,255,255,0.52)" font-size="10.5" font-weight="600">${esc(it.label)}</text>
        </g>
      `;
    }).join("");

    return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}">${bars}</svg>`;
  }

  function renderHoverLineChart(chartId, points, opts) {
    const safePts = points.length >= 2 ? points : (points.length === 1 ? [points[0], { ...points[0], label: "Now" }] : [{ label: "Start", val: 0 }, { label: "Now", val: 0 }]);
    const w = 360, h = opts.height || 138, padL = 10, padR = 10, padT = 18, padB = 22;
    const vals = safePts.map((p) => Number(p.val || 0));
    const minV = opts.min !== undefined ? opts.min : Math.min(...vals) * 0.9;
    const maxV = opts.max !== undefined ? opts.max : Math.max(1, Math.max(...vals) * 1.08);
    const rng = Math.max(0.1, maxV - minV);
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const coords = safePts.map((p, i) => ({
      ...p,
      val: Number(p.val || 0),
      x: padL + (i / (safePts.length - 1)) * plotW,
      y: padT + plotH - ((Number(p.val || 0) - minV) / rng) * plotH
    }));

    const lineD = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
    const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

    let goalLine = "";
    if (opts.goal !== undefined) {
      const gy = padT + plotH - ((opts.goal - minV) / rng) * plotH;
      goalLine = `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${w - padR}" y2="${gy.toFixed(1)}" stroke="rgba(94,234,212,0.5)" stroke-dasharray="3 4" stroke-width="1.2"/>`;
    }

    const hitZones = coords.map((c, idx) => `
      <g class="hover-pt" data-chart="${chartId}" data-label="${esc(c.label)}" data-val="${esc(opts.prefix || "")}${c.val.toFixed(opts.dec ?? 1)}${esc(opts.suffix || "")}" data-x="${c.x.toFixed(1)}">
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="12" fill="transparent" style="cursor:pointer;"></circle>
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${idx === coords.length - 1 ? 3.6 : 2.5}" fill="#ffffff" opacity="${idx === coords.length - 1 ? 1 : 0.72}"></circle>
      </g>
    `).join("");

    return `
      <div class="chart-wrap">
        <div class="chart-tooltip" id="tip_${chartId}"></div>
        <svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}">
          <defs>
            <linearGradient id="g_${chartId}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#ffffff" stop-opacity="0.20"/>
              <stop offset="100%" stop-color="#ffffff" stop-opacity="0.0"/>
            </linearGradient>
          </defs>
          ${goalLine}
          <path d="${areaD}" fill="url(#g_${chartId})"></path>
          <path d="${lineD}" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>
          <line id="cross_${chartId}" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="rgba(255,255,255,0.45)" stroke-dasharray="3 3" stroke-width="1" opacity="0"></line>
          ${hitZones}
          <text x="${padL}" y="${h - 4}" fill="rgba(255,255,255,0.5)" font-size="10">${esc(safePts[0].label)}</text>
          <text x="${w - padR}" y="${h - 4}" text-anchor="end" fill="rgba(255,255,255,0.5)" font-size="10">${esc(safePts[safePts.length - 1].label)}</text>
        </svg>
      </div>
    `;
  }

  function renderWorkoutScatterSVG(logs) {
    const w = 280, h = 148;
    const recent = [...logs].slice(0, 14).reverse();
    if (recent.length === 0) {
      return `<div class="metric-sub" style="padding:36px 0;text-align:center;">No activities logged yet.</div>`;
    }
    const dots = recent.map((l, i) => {
      const cx = 20 + (recent.length === 1 ? 120 : (i / (recent.length - 1)) * (w - 40));
      const inten = Math.max(20, Math.min(100, Number(l.intensity || 65)));
      const cy = 122 - ((inten - 20) / 80) * 96;
      const color = inten >= 78 ? "#f28b66" : inten >= 60 ? "#56ccf2" : "#7b8cff";
      const r = inten >= 78 ? 9.5 : inten >= 60 ? 8 : 6.5;
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${color}" opacity="0.88"><title>${esc(l.date)} · ${esc(l.name)} (${l.mins}m · ${inten}/100)</title></circle>`;
    }).join("");
    return `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}">
        ${dots}
        <text x="10" y="${h - 4}" fill="rgba(255,255,255,0.48)" font-size="10">Oldest</text>
        <text x="${w / 2}" y="${h - 4}" text-anchor="middle" fill="rgba(255,255,255,0.52)" font-size="10">low · steady · peak</text>
        <text x="${w - 10}" y="${h - 4}" text-anchor="end" fill="rgba(255,255,255,0.48)" font-size="10">Latest</text>
      </svg>
    `;
  }

  // ---------------- SCENE SWITCHER, FOCUS GROUP & HERO ----------------

  function renderSceneSwitcher() {
    const cur = (state.ui && state.ui.scene) || "photo";
    const opts = [["photo", "Mount Maunganui"], ["mist", "Ocean Mist"], ["dusk", "Deep Dusk"]];
    return `
      <div class="scene-pills" title="Change background scene">
        ${opts.map(([k, lbl]) => `<button class="scene-btn ${cur === k ? "active" : ""}" data-scene-set="${k}">${lbl}</button>`).join("")}
      </div>
    `;
  }

  function renderFocusGroup() {
    const timerStr = String(Math.floor(focusRemaining / 60)).padStart(2, "0") + ":" + String(focusRemaining % 60).padStart(2, "0");
    return `
      <div class="focus-group" title="Deep Focus Timer">
        <button class="pill-btn focus-main" data-hero-action="toggleFocus">${focusTimer ? "Pause" : "Focus"} ${timerStr}</button>
        <button class="pill-btn" data-hero-action="switchFocusMode">${focusPresetMins}m</button>
        <button class="pill-btn" data-hero-action="resetFocus" title="Reset timer">↺</button>
      </div>
    `;
  }

  function renderHero() {
    const fin = getFinanceSummary();
    const macros = getMacros();
    const pTarget = getProteinTarget();
    const readiness = getReadinessScore();
    const navHrs = getNavHours();
    const { proj } = getProjectedGpa();
    const { next } = getNextEvent();
    const m102Days = Math.max(0, daysUntil("2027-01-06"));
    const dateLbl = getHeroDateLabel();

    const configs = {
      overview: {
        kicker: `${dateLbl} · Auckland CBD`,
        title: `Momentum is <span class="hero-dim">on track.</span><br>Readiness is ${readiness}.`,
        meta: `GPA ${Number(state.profile.currentGpa).toFixed(2)} -> ${proj.toFixed(2)} proj  <span class="hero-sep">/</span>  ${state.university.courses.length} active courses  <span class="hero-sep">/</span>  ${m102Days}d to MATHS 102  <span class="hero-sep">/</span>  Giraffe ${fmtMoney(fin.grossShiftPay)}`,
        priBtn: "+ Quick Log", priAct: "openModal:study"
      },
      health: {
        kicker: `Health & Hiwa Recreation Centre · ${dateLbl}`,
        title: `Your body is <span class="hero-dim">adapting.</span>`,
        meta: `${state.health.today.weightKg} kg · 173 cm  <span class="hero-sep">/</span>  Protein ${macros.protein}g / ${pTarget}g  <span class="hero-sep">/</span>  Water ${state.health.today.waterLiters.toFixed(2)}L  <span class="hero-sep">/</span>  ${getWeeklyActiveMins()} active mins (7d)`,
        priBtn: "+ Log Workout", priAct: "openModal:workout"
      },
      university: {
        kicker: `University of Auckland · BCom/BProp`,
        title: `GPA climb is <span class="hero-dim">${proj >= 5.0 ? "above 5.0." : "underway."}</span>`,
        meta: `Current ${Number(state.profile.currentGpa).toFixed(2)}  <span class="hero-sep">/</span>  Projected ${proj.toFixed(2)}  <span class="hero-sep">/</span>  ${state.university.degreePointsCompleted} of ${state.university.degreePointsTotal} pts  <span class="hero-sep">/</span>  ${state.university.courses.length} courses`,
        priBtn: "+ Add Course", priAct: "toggleAddCourse"
      },
      finance: {
        kicker: "Finance & Giraffe Viaduct Shifts · Clean $0 Start",
        title: `Cash flow is <span class="hero-dim">${fin.grossShiftPay > 0 || fin.extraIncome > 0 ? "building." : "ready at $0."}</span>`,
        meta: `7d Hours ${fin.weekShiftHours.toFixed(1)}h  <span class="hero-sep">/</span>  Gross ${fmtMoney(fin.grossShiftPay)}  <span class="hero-sep">/</span>  Est. Net ${fmtMoney(fin.netShiftPay)}  <span class="hero-sep">/</span>  Balance ${fmtMoney(fin.netCashFlow)}`,
        priBtn: "+ Log Shift", priAct: "openModal:shift"
      },
      extracurriculars: {
        kicker: "Business Navigators Cohort · 2027 Leadership",
        title: `Leadership is <span class="hero-dim">compounding.</span>`,
        meta: `Navigators ${navHrs} / 60 hrs  <span class="hero-sep">/</span>  ${state.extracurriculars.roles.length} active roles`,
        priBtn: "+ Add Role", priAct: "toggleAddRole"
      },
      calendar: {
        kicker: "Google Calendar & Tasks · Pacific/Auckland",
        title: `Schedule is <span class="hero-dim">synced.</span>`,
        meta: `Next: ${next ? esc(next.title) : "All clear"}  <span class="hero-sep">/</span>  ${state.calendarEvents.length} events  <span class="hero-sep">/</span>  ${state.tasks.filter(t => !t.done).length} open tasks`,
        priBtn: "+ Event / Task", priAct: "openModal:event"
      },
      goals: {
        kicker: "2027 Roadmap · Long-Term Compounding",
        title: `2027 vision is <span class="hero-dim">locked in.</span>`,
        meta: `${state.goals.length} active goals  <span class="hero-sep">/</span>  Sliders & sub-steps stay synced`,
        priBtn: "+ Add Goal", priAct: "toggleAddGoal"
      }
    };

    const c = configs[activeTab];
    document.getElementById("heroHeader").innerHTML = `
      <div style="min-width:0;">
        <div class="hero-kicker">
          <span>${c.kicker}</span>
          ${renderSceneSwitcher()}
        </div>
        <h1 class="hero-title">${c.title}</h1>
        <div class="hero-meta">${c.meta}</div>
      </div>
      <div class="hero-actions">
        ${renderFocusGroup()}
        <button class="pill-btn" data-hero-action="openSync">Sync / Backup</button>
        <button class="pill-btn pill-btn-white" data-hero-action="${c.priAct}">${c.priBtn}</button>
      </div>
    `;
  }

  // ---------------- PAGE RENDERERS ----------------

  function renderOverview() {
    const readiness = getReadinessScore();
    const macros = getMacros();
    const pTarget = getProteinTarget();
    const fin = getFinanceSummary();
    const { proj } = getProjectedGpa();
    const gpaPts = getGpaTimeline();
    const { next, upcoming } = getNextEvent();
    const m102Days = Math.max(0, daysUntil("2027-01-06"));
    const studyTotal = state.university.weeklyStudyHours.reduce((s, x) => s + Number(x.hours || 0), 0);
    const openTasks = state.tasks.filter((t) => !t.done);
    const isCloudPublicSeed = window.CG_IS_PUBLIC_TEMPLATE && !localStorage.getItem(STORAGE_KEY);

    return `
      ${isCloudPublicSeed ? `
        <div class="sync-banner">
          <span><strong>Privacy Mode:</strong> This cloud site ships with a clean template (no personal info published). Import your local <code>cg-private-seed.json</code> or connect a free Private GitHub Gist to load your full data privately on this device.</span>
          <button class="pill-btn pill-btn-white pill-btn-sm" data-hero-action="openSync">Load / Sync Data</button>
        </div>
      ` : ""}

      <div class="bento-4">
        <div class="glass-card clickable" data-goto="health">
          <div class="card-top">
            <span class="card-kicker">READINESS</span>
            <span class="status-chip">${readiness >= 75 ? "Strong" : "Building"}</span>
          </div>
          ${renderRingSVG(readiness, String(readiness), "OF 100")}
          <div class="metric-sub" style="text-align:center;">Water ${state.health.today.waterLiters.toFixed(2)}L · ${macros.protein}/${pTarget}g P · ${state.health.today.sleepHours}h</div>
          <div class="card-foot">
            <button class="pill-btn pill-btn-sm" id="ovWaterBtn">+0.25L Water</button>
            <strong style="color:#fff;">${state.health.today.creatineTaken ? "Creatine ✓" : "5g Pending"}</strong>
          </div>
        </div>

        <div class="glass-card clickable" data-goto="university">
          <div class="card-top">
            <span class="card-kicker">WEEKLY STUDY</span>
            <span class="status-chip">${state.university.studyLogs.length} logs</span>
          </div>
          <div class="metric-huge">${studyTotal.toFixed(1)}<span class="metric-unit">hrs</span></div>
          <div class="metric-sub">Updates instantly when you log study blocks</div>
          <div style="margin-top:auto;padding-top:10px;">
            ${renderPillBarsSVG(state.university.weeklyStudyHours.map(d => ({ label: d.short, val: d.hours })), 6)}
          </div>
        </div>

        <div class="glass-card clickable" data-goto="university">
          <div class="card-top">
            <span class="card-kicker">GPA TRAJECTORY</span>
            <span class="status-chip">${proj >= 5.0 ? "Hits 5.0+" : "Proj " + proj.toFixed(2)}</span>
          </div>
          <div class="metric-huge">${Number(state.profile.currentGpa).toFixed(2)}<span class="metric-unit">-> ${proj.toFixed(2)}</span></div>
          <div class="metric-sub">Live from ${state.university.courses.length} active courses</div>
          <div style="margin-top:auto;padding-top:6px;">
            ${renderHoverLineChart("ov_gpa", gpaPts, { min: 4.0, max: 6.2, goal: 5.0, dec: 2, height: 118 })}
          </div>
        </div>

        <div class="glass-card clickable" data-goto="calendar">
          <div class="card-top">
            <span class="card-kicker">NEXT LAUNCH</span>
            <span class="status-chip">SS 2027</span>
          </div>
          <div class="metric-huge">${m102Days}<span class="metric-unit">days</span></div>
          <div class="metric-sub" style="color:#fff;font-weight:600;margin-top:10px;">MATHS 102 Summer School</div>
          <div class="metric-sub">${next ? "Next up: " + esc(next.title) : "No upcoming events"}</div>
          <div class="card-foot">
            <span><span class="dot-live"></span>AUFS MOU: ${Math.max(0, daysUntil("2027-01-11"))}d</span>
            <span>NZDT</span>
          </div>
        </div>
      </div>

      <div class="bento-3">
        <div class="glass-card clickable" data-goto="finance">
          <div class="card-top">
            <span class="card-kicker">GIRAFFE FINANCE</span>
            <span class="status-chip">${fin.grossShiftPay > 0 ? "Active" : "$0 Start"}</span>
          </div>
          <div class="metric-huge">${fmtMoney(fin.grossShiftPay)}</div>
          <div class="metric-sub">7d: ${fin.weekShiftHours.toFixed(1)}h · All-time: ${fin.totalShiftHours.toFixed(1)}h</div>
          <div class="card-foot">
            <span>Balance: <strong style="color:#fff;">${fmtMoney(fin.netCashFlow)}</strong></span>
            <span>Open Finance -></span>
          </div>
        </div>

        <div class="glass-card clickable" data-goto="health">
          <div class="card-top">
            <span class="card-kicker">BODY & HIWA</span>
            <span class="status-chip">${state.health.lifts.length} lifts</span>
          </div>
          <div class="metric-huge">${Number(state.health.today.weightKg).toFixed(1)}<span class="metric-unit">kg</span></div>
          <div class="metric-sub">${getWeeklyActiveMins()} active mins (7d) · Protein target ${pTarget}g</div>
          <div class="card-foot">
            <span><span class="dot-live"></span>${state.health.workoutLogs.length} logged activities</span>
            <span>Open Gym -></span>
          </div>
        </div>

        <div class="glass-card clickable" data-goto="calendar">
          <div class="card-top">
            <span class="card-kicker">TODAY'S RHYTHM & TASKS</span>
            <span class="status-chip">${openTasks.length} open</span>
          </div>
          <div class="rhythm-list">
            ${upcoming.slice(0, 2).map((ev, idx) => `
              <div class="rhythm-row ${idx === 0 ? "next" : ""}">
                <span class="rhythm-time">${idx === 0 ? "NEXT" : esc(ev.date.slice(5))}</span>
                <span class="rhythm-dot"></span>
                <span style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(ev.title)}</span>
              </div>
            `).join("")}
            ${openTasks.slice(0, 2).map((t) => `
              <label class="rhythm-row" style="cursor:pointer;background:rgba(12,20,32,0.4);">
                <input type="checkbox" data-task-toggle="${t.id}" ${t.done ? "checked" : ""} style="accent-color:#fff;" />
                <span style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(t.title)}</span>
              </label>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  }

  function renderUniversity() {
    const degPct = Math.min(100, Math.round((Number(state.university.degreePointsCompleted) / Math.max(1, Number(state.university.degreePointsTotal))) * 100));
    const { proj, addedPts } = getProjectedGpa();
    const gpaPts = getGpaTimeline();
    const gradeOpts = [[9,"A+ (9)"],[8,"A (8)"],[7,"A- (7)"],[6,"B+ (6)"],[5,"B (5)"],[4,"B- (4)"],[3,"C+ (3)"],[2,"C (2)"],[1,"C- (1)"]];
    const today = getTodayNZ();

    const addCourseDrawer = showAddCourse ? `
      <div class="glass-card drawer-card">
        <div class="card-top">
          <span class="card-kicker">ADD A NEW COURSE / PAPER</span>
          <button class="icon-x" id="closeAddCourseBtn">x</button>
        </div>
        <form id="addCourseForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
          <div>
            <label class="field-label">Course Code</label>
            <input class="g-input" name="code" placeholder="e.g. FINANCE 362" required style="width:100%;" />
          </div>
          <div>
            <label class="field-label">Course Title</label>
            <input class="g-input" name="title" placeholder="e.g. Risk Management" required style="width:100%;" />
          </div>
          <div>
            <label class="field-label">Term</label>
            <input class="g-input" name="term" value="Semester 2 2027" required style="width:100%;" />
          </div>
          <div>
            <label class="field-label">Points</label>
            <input class="g-input" type="number" name="points" value="15" min="5" max="60" required style="width:100%;" />
          </div>
          <div>
            <label class="field-label">Schedule</label>
            <input class="g-input" name="schedule" placeholder="Mon/Wed 10 AM" style="width:100%;" />
          </div>
          <div>
            <label class="field-label">Expected Grade</label>
            <select class="g-select" name="simGrade" style="width:100%;">
              ${gradeOpts.map(([v, t]) => `<option value="${v}" ${v === 7 ? "selected" : ""}>${t}</option>`).join("")}
            </select>
          </div>
          <div style="display:flex;align-items:flex-end;">
            <button class="pill-btn pill-btn-white" type="submit" style="width:100%;">Add Course to Hub</button>
          </div>
        </form>
      </div>
    ` : "";

    return `
      ${addCourseDrawer}

      <div class="bento-3">
        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">DEGREE & BASELINE GPA</span>
            <span class="status-chip">${degPct}%</span>
          </div>
          ${renderRingSVG(degPct, degPct + "%", state.university.degreePointsCompleted + " / " + state.university.degreePointsTotal + " PTS")}
          <form id="baselineForm" style="display:flex;gap:6px;margin-top:8px;align-items:center;">
            <input class="g-input" type="number" step="0.01" min="0" max="9" name="gpa" value="${state.profile.currentGpa}" title="Current GPA" style="width:74px;padding:5px 8px;font-size:12px;" />
            <input class="g-input" type="number" min="0" max="600" name="pts" value="${state.university.degreePointsCompleted}" title="Completed points" style="width:76px;padding:5px 8px;font-size:12px;" />
            <button class="pill-btn pill-btn-white pill-btn-sm" type="submit" style="flex:1;">Update Base</button>
          </form>
        </div>

        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">LIVE GPA SIMULATOR (${addedPts} pts)</span>
            <span class="status-chip">${proj >= 5.0 ? "Hits 5.0+" : "Below 5.0"}</span>
          </div>
          <div class="metric-huge" style="font-size:32px;margin-bottom:6px;">${proj.toFixed(2)}<span class="metric-unit">projected</span></div>
          <div style="max-height:175px;overflow-y:auto;">
            ${state.university.courses.length === 0 ? `<div class="metric-sub">Add a course to simulate your GPA.</div>` : ""}
            ${state.university.courses.map((c) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.08);font-size:12px;">
                <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(c.code)} (${c.points || 15}p)</span>
                <select class="g-select" data-course-grade="${c.id}" style="padding:3px 7px;font-size:11.5px;">
                  ${gradeOpts.map(([v, t]) => `<option value="${v}" ${Number(c.simGrade ?? 6) === v ? "selected" : ""}>${t}</option>`).join("")}
                </select>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">GPA TRAJECTORY (AUTO-LIVE)</span>
            <span class="status-chip">UoA 9-Pt</span>
          </div>
          ${renderHoverLineChart("uni_gpa", gpaPts, { min: 4.0, max: 6.2, goal: 5.0, dec: 2, height: 148 })}
          <div class="card-foot">
            <span>Recomputes on add/edit/delete</span>
            <span>Goal: 5.0+</span>
          </div>
        </div>
      </div>

      <div class="bento-2">
        ${state.university.courses.map((c) => {
          const totalM = c.modules.length;
          const doneM = c.modules.filter((m) => m.done).length;
          const pct = totalM ? Math.round((doneM / totalM) * 100) : 0;
          const isEditing = editingCourseId === c.id;
          return `
            <div class="glass-card">
              <div class="card-top" style="margin-bottom:6px;">
                <span class="card-kicker">${esc(c.term)} · ${c.points || 15} pts</span>
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="status-chip">${pct}%</span>
                  <button class="pill-btn pill-btn-sm" data-edit-course="${c.id}">${isEditing ? "Cancel" : "Edit"}</button>
                  <button class="icon-x" data-del-course="${c.id}" title="Delete course">x</button>
                </div>
              </div>
              ${isEditing ? `
                <form data-save-course="${c.id}" style="display:flex;flex-direction:column;gap:7px;margin-bottom:10px;">
                  <div style="display:flex;gap:6px;">
                    <input class="g-input" name="code" value="${esc(c.code)}" required style="width:120px;" />
                    <input class="g-input" name="title" value="${esc(c.title)}" required style="flex:1;" />
                  </div>
                  <div style="display:flex;gap:6px;">
                    <input class="g-input" name="term" value="${esc(c.term)}" style="flex:1;" />
                    <input class="g-input" type="number" name="points" value="${c.points || 15}" min="5" max="60" style="width:68px;" />
                  </div>
                  <div style="display:flex;gap:6px;">
                    <input class="g-input" name="schedule" value="${esc(c.schedule || "")}" placeholder="Schedule" style="flex:1;" />
                    <button class="pill-btn pill-btn-white pill-btn-sm" type="submit">Save</button>
                  </div>
                </form>
              ` : `
                <div style="font-size:17px;font-weight:600;color:#fff;">${esc(c.code)}: ${esc(c.title)}</div>
                <div class="metric-sub">${esc(c.schedule || "Schedule not set")}</div>
              `}
              <div class="glass-progress"><div class="glass-progress-fill" style="width:${pct}%"></div></div>
              <div class="glass-list">
                ${c.modules.map((m) => `
                  <div class="glass-row ${m.done ? "done" : ""}">
                    <input type="checkbox" data-course-mod="${c.id}|${m.id}" ${m.done ? "checked" : ""} />
                    <div class="row-body"><div class="row-title" style="font-size:12.5px;">${esc(m.text)}</div></div>
                    <button class="icon-x" data-del-mod="${c.id}|${m.id}" title="Delete topic">x</button>
                  </div>
                `).join("")}
              </div>
              <form class="inline-form" data-add-mod="${c.id}">
                <input class="g-input" name="text" placeholder="Add topic, lecture or milestone..." required />
                <button class="pill-btn pill-btn-sm" type="submit">+ Topic</button>
              </form>
            </div>
          `;
        }).join("")}
      </div>

      <div class="bento-2">
        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">LOG STUDY SESSION</span>
            <span class="status-chip">${state.university.weeklyStudyHours.reduce((s, x) => s + Number(x.hours), 0).toFixed(1)}h wk</span>
          </div>
          <form id="addStudyLogForm" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
            <select class="g-select" name="course" style="flex:1;min-width:120px;">
              ${state.university.courses.map((c) => `<option value="${esc(c.code)}">${esc(c.code)}</option>`).join("")}
              <option value="General Study">General Study</option>
            </select>
            <select class="g-select" name="dayIdx">
              ${state.university.weeklyStudyHours.map((d, i) => `<option value="${i}" ${i === getTodayWeekdayIdxNZ() ? "selected" : ""}>${d.day}</option>`).join("")}
            </select>
            <input class="g-input" type="number" step="0.5" min="0.5" max="12" name="hours" value="1.5" style="width:74px;" required />
            <input class="g-input" name="note" placeholder="What did you study?" style="flex:1.4;min-width:130px;" />
            <button class="pill-btn pill-btn-white pill-btn-sm" type="submit">Log</button>
          </form>
          ${renderPillBarsSVG(state.university.weeklyStudyHours.map(d => ({ label: d.short, val: d.hours })), 6)}
          <div class="glass-list" style="margin-top:10px;max-height:170px;overflow-y:auto;">
            ${state.university.studyLogs.map((sl) => `
              <div class="glass-row">
                <div class="row-body">
                  <div class="row-title">${esc(sl.course)} · ${sl.hours}h</div>
                  <div class="row-sub">${esc(sl.date)} · ${esc(sl.note || "Focused session")}</div>
                </div>
                <button class="icon-x" data-del-study="${sl.id}">x</button>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">ASSESSMENTS & DEADLINES</span>
            <span class="status-chip">${state.university.assignments.filter(a => !a.done).length} open</span>
          </div>
          <div class="glass-list" style="margin-bottom:10px;max-height:240px;overflow-y:auto;">
            ${state.university.assignments.map((a) => `
              <div class="glass-row ${a.done ? "done" : ""}">
                <input type="checkbox" data-assign-toggle="${a.id}" ${a.done ? "checked" : ""} />
                <div class="row-body">
                  <div class="row-title">${esc(a.course)} · ${esc(a.title)}</div>
                  <div class="row-sub">Due ${esc(a.due)} (${daysUntil(a.due)}d) · ${esc(a.weight)}</div>
                </div>
                <button class="icon-x" data-del-assign="${a.id}">x</button>
              </div>
            `).join("")}
          </div>
          <form class="inline-form" id="addAssignForm">
            <input class="g-input" name="course" placeholder="Course" style="max-width:110px;" required />
            <input class="g-input" name="title" placeholder="Assessment title" required />
            <input class="g-input" type="date" name="due" value="${today}" style="max-width:136px;" required />
            <button class="pill-btn pill-btn-white pill-btn-sm" type="submit">+ Add</button>
          </form>
        </div>
      </div>
    `;
  }

  function renderHealth() {
    const macros = getMacros();
    const pTarget = getProteinTarget();
    const protPct = Math.min(100, Math.round((macros.protein / Math.max(1, pTarget)) * 100));
    const activeLift = state.health.lifts.find((l) => l.id === selectedLiftId) || state.health.lifts[0];
    const sleepAvg = (state.health.sleepNights.reduce((s, x) => s + Number(x.hrs), 0) / Math.max(1, state.health.sleepNights.length)).toFixed(1);
    const today = getTodayNZ();

    const workoutDrawer = showAddWorkout ? `
      <div class="glass-card drawer-card">
        <div class="card-top">
          <span class="card-kicker">LOG NEW WORKOUT / ACTIVITY</span>
          <button class="icon-x" id="closeAddWorkoutBtn">x</button>
        </div>
        <form id="addWorkoutForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;">
          <div><label class="field-label">Activity</label><input class="g-input" name="name" placeholder="e.g. Heavy Bag 8oz, Surf, Push" required style="width:100%;" /></div>
          <div><label class="field-label">Date</label><input class="g-input" type="date" name="date" value="${today}" required style="width:100%;" /></div>
          <div><label class="field-label">Duration (mins)</label><input class="g-input" type="number" min="5" name="mins" value="60" required style="width:100%;" /></div>
          <div><label class="field-label">Intensity (1-100)</label><input class="g-input" type="number" min="10" max="100" name="intensity" value="80" required style="width:100%;" /></div>
          <div style="display:flex;align-items:flex-end;"><button class="pill-btn pill-btn-white" type="submit" style="width:100%;">Log Activity</button></div>
        </form>
      </div>
    ` : "";

    return `
      ${workoutDrawer}

      <div class="bento-4">
        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">PROTEIN & DIET</span>
            <span class="status-chip">${protPct}%</span>
          </div>
          ${renderRingSVG(protPct, macros.protein + "g", macros.kcal + " KCAL")}
          <div class="card-foot">
            <span>Goal ${pTarget}g (2g/kg)</span>
            <button class="pill-btn pill-btn-sm" id="toggleCreatineCardBtn">${state.health.today.creatineTaken ? "Creatine ✓" : "Log 5g"}</button>
          </div>
        </div>

        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">LIFT PROGRESSION</span>
            <span class="status-chip">${activeLift ? esc(activeLift.group) : "None"}</span>
          </div>
          ${activeLift ? `
            <div class="metric-huge">${activeLift.weight}<span class="metric-unit">kg</span></div>
            <div class="metric-sub">${esc(activeLift.name)} (${esc(activeLift.setsReps)})</div>
            <div style="margin-top:6px;">
              ${renderHoverLineChart("lift_hov", activeLift.history.map((v, i) => ({ label: "S" + (i + 1), val: v })), { suffix: " kg", dec: 1, height: 112 })}
            </div>
          ` : `<div class="metric-sub">Add an exercise below to start graphing progress.</div>`}
        </div>

        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">TRAINING INTENSITY</span>
            <button class="pill-btn pill-btn-sm" id="openWorkoutDrawerBtn">+ Activity</button>
          </div>
          ${renderWorkoutScatterSVG(state.health.workoutLogs)}
          <div class="card-foot">
            <span><span class="dot-live"></span>${getWeeklyActiveMins()} mins (7d)</span>
            <span>${state.health.workoutLogs.length} total</span>
          </div>
        </div>

        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">SLEEP · 7 NIGHTS</span>
            <span class="status-chip">avg ${sleepAvg}h</span>
          </div>
          <div class="metric-huge">${state.health.today.sleepHours}<span class="metric-unit">hrs</span></div>
          ${renderPillBarsSVG(state.health.sleepNights.map(s => ({ label: s.short, val: s.hrs })), 9.5)}
          <form id="logSleepForm" style="display:flex;gap:6px;margin-top:6px;">
            <select class="g-select" name="idx" style="padding:4px 6px;font-size:11.5px;">
              ${state.health.sleepNights.map((s, i) => `<option value="${i}" ${i === getTodayWeekdayIdxNZ() ? "selected" : ""}>${s.day}</option>`).join("")}
            </select>
            <input class="g-input" type="number" step="0.1" min="1" max="14" name="hrs" value="${state.health.today.sleepHours}" style="width:62px;padding:4px 6px;font-size:11.5px;" />
            <button class="pill-btn pill-btn-white pill-btn-sm" type="submit" style="flex:1;">Log</button>
          </form>
        </div>
      </div>

      <div class="bento-2">
        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">HIWA WORKING SETS & EXERCISES</span>
            <div style="display:flex;gap:6px;">
              <select class="g-select" id="liftSelectDropdown" style="padding:4px 8px;font-size:11.5px;">
                ${state.health.lifts.map(l => `<option value="${l.id}" ${activeLift && l.id === activeLift.id ? "selected" : ""}>${esc(l.name)}</option>`).join("")}
              </select>
              <button class="pill-btn pill-btn-sm" id="toggleAddLiftBtn">+ Lift</button>
            </div>
          </div>
          ${showAddLift ? `
            <form id="addLiftForm" class="inline-form" style="margin-top:0;margin-bottom:10px;">
              <input class="g-input" name="name" placeholder="Exercise name" required />
              <input class="g-input" name="group" placeholder="Group (Push/Pull)" style="max-width:120px;" />
              <input class="g-input" type="number" step="0.5" name="weight" placeholder="kg" required style="max-width:74px;" />
              <input class="g-input" name="setsReps" value="3 x 10" style="max-width:78px;" />
              <button class="pill-btn pill-btn-white pill-btn-sm" type="submit">Add</button>
            </form>
          ` : ""}
          <div style="overflow-x:auto;">
            <table class="g-table">
              <thead><tr><th>Exercise</th><th>Wt</th><th>Log</th><th></th></tr></thead>
              <tbody>
                ${state.health.lifts.map(l => `
                  <tr>
                    <td><strong>${esc(l.name)}</strong><div class="row-sub">${esc(l.group)} · ${esc(l.setsReps)}</div></td>
                    <td>${l.weight} kg</td>
                    <td style="white-space:nowrap;">
                      <button class="pill-btn pill-btn-sm" data-lift-adj="${l.id}|-2">-2</button>
                      <button class="pill-btn pill-btn-white pill-btn-sm" data-lift-adj="${l.id}|2.5">+2.5</button>
                    </td>
                    <td><button class="icon-x" data-del-lift="${l.id}" title="Delete exercise">x</button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">MEALS, HYDRATION & BODYWEIGHT</span>
            <button class="pill-btn pill-btn-sm" id="toggleAddFoodBtn">+ Meal</button>
          </div>
          ${showAddFood ? `
            <form id="addFoodForm" class="inline-form" style="margin-top:0;margin-bottom:10px;">
              <input class="g-input" name="name" placeholder="Meal name" required />
              <input class="g-input" type="number" name="protein" placeholder="Prot (g)" required style="max-width:80px;" />
              <input class="g-input" type="number" name="kcal" placeholder="kcal" required style="max-width:80px;" />
              <button class="pill-btn pill-btn-white pill-btn-sm" type="submit">Add</button>
            </form>
          ` : ""}
          <div class="glass-list" style="margin-bottom:12px;max-height:210px;overflow-y:auto;">
            ${state.health.stapleFoods.map(f => {
              const chk = (state.health.today.eatenIds || []).includes(f.id);
              return `
                <div class="glass-row">
                  <input type="checkbox" data-food-toggle="${f.id}" ${chk ? "checked" : ""} />
                  <div class="row-body">
                    <div class="row-title">${esc(f.name)}</div>
                    <div class="row-sub">${f.protein}g protein · ${f.kcal} kcal</div>
                  </div>
                  <button class="icon-x" data-del-food="${f.id}" title="Delete meal">x</button>
                </div>
              `;
            }).join("")}
          </div>
          <div class="card-top" style="margin-bottom:6px;flex-wrap:wrap;">
            <span class="card-kicker">BODYWEIGHT (${state.health.today.weightKg} kg)</span>
            <div style="display:flex;gap:6px;align-items:center;">
              <button class="pill-btn pill-btn-sm" id="waterMinusBtn">-0.25L</button>
              <button class="pill-btn pill-btn-sm" id="waterPlusBtn">+0.25L</button>
              <form id="logWeightForm" style="display:flex;gap:4px;">
                <input class="g-input" type="number" step="0.1" name="kg" value="${state.health.today.weightKg}" style="width:66px;padding:4px 7px;font-size:11.5px;" />
                <button class="pill-btn pill-btn-white pill-btn-sm" type="submit">Log</button>
              </form>
            </div>
          </div>
          ${renderHoverLineChart("bw_hov", state.health.weightHistory.map(w => ({ label: w.label, val: w.kg })), { min: 70, max: 80, suffix: " kg", dec: 1, height: 105 })}
        </div>
      </div>

      <div class="glass-card">
        <div class="card-top">
          <span class="card-kicker">RECENT WORKOUTS & ACTIVITIES LOG</span>
          <span class="status-chip">${state.health.workoutLogs.length} entries</span>
        </div>
        <div class="glass-list">
          ${state.health.workoutLogs.map((wl) => `
            <div class="glass-row">
              <div class="row-body">
                <div class="row-title">${esc(wl.name)}</div>
                <div class="row-sub">${esc(wl.date)} · ${wl.mins} mins · Intensity ${wl.intensity}/100</div>
              </div>
              <button class="icon-x" data-del-workout="${wl.id}" title="Delete activity">x</button>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function renderFinance() {
    const fin = state.finance;
    const sum = getFinanceSummary();
    const today = getTodayNZ();
    const cutoff = getRolling7DayCutoff();
    const dayLabels = ["M", "T", "W", "T", "F", "S", "S"];
    const hoursByDay = [0, 0, 0, 0, 0, 0, 0];
    fin.shifts.forEach((sh) => {
      const d = new Date(sh.date + "T00:00:00+13:00");
      if (!isNaN(d) && d >= cutoff) {
        hoursByDay[(d.getDay() + 6) % 7] += Number(sh.hours || 0);
      }
    });

    const shiftPoints = fin.shifts.length > 0
      ? [...fin.shifts].reverse().slice(-8).map((s, i) => ({ label: s.date.slice(5) || ("S" + (i + 1)), val: Number(s.gross || 0) }))
      : [{ label: "Start", val: 0 }, { label: "Today", val: 0 }];

    const targetPct = Math.min(100, Math.round((sum.weekShiftHours / Math.max(1, Number(fin.weeklyHoursTarget || 14))) * 100));

    return `
      <div class="bento-4">
        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">GIRAFFE GROSS PAY</span>
            <span class="status-chip">Viaduct</span>
          </div>
          <div class="metric-huge">${fmtMoney(sum.grossShiftPay)}</div>
          <div class="metric-sub">Est. Take-Home: <strong style="color:#fff;">${fmtMoney(sum.netShiftPay)}</strong></div>
          <div class="card-foot">
            <span>Tax ${fin.taxRatePct}% + KS ${fin.kiwiSaverPct}%</span>
            <span>${fin.shifts.length} shifts</span>
          </div>
        </div>

        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">SHIFT HOURS (LAST 7D)</span>
            <span class="status-chip">${targetPct}% of ${fin.weeklyHoursTarget}h</span>
          </div>
          <div class="metric-huge">${sum.weekShiftHours.toFixed(1)}<span class="metric-unit">hrs</span></div>
          <div class="metric-sub">All-time logged: ${sum.totalShiftHours.toFixed(1)} hrs</div>
          <div style="margin-top:auto;padding-top:6px;">
            ${renderPillBarsSVG(dayLabels.map((l, i) => ({ label: l, val: Number(hoursByDay[i].toFixed(1)) })), 10)}
          </div>
        </div>

        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">NET CASH FLOW</span>
            <span class="status-chip">Clean $0 Start</span>
          </div>
          <div class="metric-huge">${fmtMoney(sum.netCashFlow)}</div>
          <div class="metric-sub">Exp: ${fmtMoney(sum.expenses)} · Saved: ${fmtMoney(sum.savings)}</div>
          <div class="card-foot">
            <span>Start: ${fmtMoney(fin.startingBalance)}</span>
            <span>Extra: ${fmtMoney(sum.extraIncome)}</span>
          </div>
        </div>

        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">PAY & TAX SETUP</span>
            <span class="status-chip">Editable</span>
          </div>
          <form id="finSettingsForm" style="display:flex;flex-direction:column;gap:7px;">
            <div style="display:flex;gap:6px;align-items:center;">
              <label style="font-size:11px;color:var(--text-muted);width:76px;">Rate ($/hr)</label>
              <input class="g-input" type="number" step="0.05" min="0" name="hourlyRate" value="${fin.hourlyRate}" style="flex:1;padding:5px 8px;" />
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <label style="font-size:11px;color:var(--text-muted);width:76px;">Start Bal</label>
              <input class="g-input" type="number" step="1" name="startingBalance" value="${fin.startingBalance}" style="flex:1;padding:5px 8px;" />
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <label style="font-size:11px;color:var(--text-muted);width:76px;">Tax / KS %</label>
              <input class="g-input" type="number" step="0.5" min="0" max="50" name="taxRatePct" value="${fin.taxRatePct}" style="width:58px;padding:5px 6px;" />
              <input class="g-input" type="number" step="1" min="0" max="15" name="kiwiSaverPct" value="${fin.kiwiSaverPct}" style="width:50px;padding:5px 6px;" />
              <button class="pill-btn pill-btn-white pill-btn-sm" type="submit">Save</button>
            </div>
          </form>
        </div>
      </div>

      <div class="bento-2">
        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">LOG GIRAFFE VIADUCT SHIFT</span>
            <div style="display:flex;gap:4px;">
              <button class="pill-btn pill-btn-sm" data-preset-hrs="4">4h</button>
              <button class="pill-btn pill-btn-sm" data-preset-hrs="6">6h</button>
              <button class="pill-btn pill-btn-sm" data-preset-hrs="8">8h</button>
            </div>
          </div>
          ${Number(fin.hourlyRate || 0) === 0 ? `<div class="hint-banner">Hourly rate is currently $0.00. Enter your rate below when logging a shift (it will auto-save as your default).</div>` : ""}
          <form id="addShiftForm" style="display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <input class="g-input" type="date" name="date" value="${today}" required style="flex:1;min-width:128px;" />
              <input class="g-input" type="number" step="0.25" min="0.5" name="hours" id="shiftHoursInput" placeholder="Hrs" value="8" required style="width:76px;" />
              <input class="g-input" type="number" step="0.05" min="0" name="rate" id="shiftRateInput" placeholder="$/hr" value="${fin.hourlyRate}" required style="width:86px;" />
              <select class="g-select" name="mult">
                <option value="1">1.0x</option>
                <option value="1.5">1.5x Hol</option>
                <option value="2">2.0x</option>
              </select>
            </div>
            <div style="display:flex;gap:8px;">
              <input class="g-input" name="note" value="Giraffe Viaduct Runner (7am-3pm)" style="flex:1;" />
              <button class="pill-btn pill-btn-white" type="submit">Log Shift</button>
            </div>
          </form>
          <div style="margin-top:14px;">
            <div class="card-kicker" style="margin-bottom:4px;">SHIFT EARNINGS CURVE (GROSS NZD)</div>
            ${renderHoverLineChart("shift_pay", shiftPoints, { prefix: "$", dec: 2, height: 118 })}
          </div>
          <div class="glass-list" style="margin-top:10px;max-height:200px;overflow-y:auto;">
            ${fin.shifts.length === 0 ? `<div class="metric-sub">Starts at $0.00. Log your first shift above to light up the charts.</div>` : ""}
            ${fin.shifts.map((sh) => `
              <div class="glass-row">
                <div class="row-body">
                  <div class="row-title">${esc(sh.note)} (${sh.hours}h @ ${fmtMoney(sh.rate)}/hr ${sh.mult > 1 ? "x" + sh.mult : ""})</div>
                  <div class="row-sub">${esc(sh.date)} · Gross <strong style="color:#fff;">${fmtMoney(sh.gross)}</strong></div>
                </div>
                <button class="icon-x" data-del-shift="${sh.id}">x</button>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">EXPENSES, BILLS & SAVINGS LEDGER</span>
            <button class="pill-btn pill-btn-sm" data-hero-action="exportFinanceCsv">Export CSV</button>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
            <button class="pill-btn pill-btn-sm" data-quick-tx="Google AI Pro Student|expense|10">Google AI Pro ($10)</button>
            <button class="pill-btn pill-btn-sm" data-quick-tx="Rent|expense|0">Rent</button>
            <button class="pill-btn pill-btn-sm" data-quick-tx="Power Bill|expense|0">Power</button>
            <button class="pill-btn pill-btn-sm" data-quick-tx="Sharesies Deposit|savings|0">Sharesies</button>
            <button class="pill-btn pill-btn-sm" data-quick-tx="Side Store Sale|income|0">Store Sale</button>
          </div>
          <form id="addTxForm" style="display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;gap:8px;">
              <input class="g-input" name="label" id="txLabelInput" placeholder="Item description" required style="flex:1;" />
              <input class="g-input" type="number" step="0.01" min="0" name="amount" id="txAmountInput" placeholder="Amount ($)" required style="width:110px;" />
            </div>
            <div style="display:flex;gap:8px;">
              <input class="g-input" type="date" name="date" value="${today}" style="flex:1;" />
              <select class="g-select" name="type" id="txTypeInput">
                <option value="expense">Expense (-)</option>
                <option value="income">Extra Income (+)</option>
                <option value="savings">Savings / Invest</option>
              </select>
              <button class="pill-btn pill-btn-white" type="submit">Add</button>
            </div>
          </form>
          <div class="glass-list" style="margin-top:12px;max-height:240px;overflow-y:auto;">
            ${fin.transactions.length === 0 ? `<div class="metric-sub">Clean $0 ledger ready for your real numbers.</div>` : ""}
            ${fin.transactions.map((tx) => `
              <div class="glass-row">
                <div class="row-body">
                  <div class="row-title">${esc(tx.label)}</div>
                  <div class="row-sub">${esc(tx.date)} · ${esc(tx.type)}</div>
                </div>
                <strong style="color:${tx.type === "expense" ? "#f28b66" : "#5eead4"};">${tx.type === "expense" ? "-" : "+"}${fmtMoney(tx.amount)}</strong>
                <button class="icon-x" data-del-tx="${tx.id}">x</button>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  }

  function renderExtracurriculars() {
    const hrs = getNavHours();
    const pct = Math.min(100, Math.round((hrs / 60) * 100));
    const today = getTodayNZ();
    const pillarBars = state.extracurriculars.pillars.map((p) => ({
      label: p.slice(0, 4),
      val: state.extracurriculars.activityLogs.filter((l) => l.pillar === p).reduce((s, x) => s + Number(x.hours || 0), 0)
    }));

    const roleDrawer = showAddRole ? `
      <div class="glass-card drawer-card">
        <div class="card-top">
          <span class="card-kicker">ADD NEW CLUB, VENTURE OR ROLE</span>
          <button class="icon-x" id="closeAddRoleBtn">x</button>
        </div>
        <form id="addRoleForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
          <input class="g-input" name="org" placeholder="Organisation" required />
          <input class="g-input" name="role" placeholder="Role title" required />
          <input class="g-input" name="badge" placeholder="Tag (e.g. Venture)" value="Active" />
          <input class="g-input" name="summary" placeholder="Short summary" />
          <button class="pill-btn pill-btn-white" type="submit">+ Add Role</button>
        </form>
      </div>
    ` : "";

    return `
      ${roleDrawer}

      <div class="bento-3">
        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">BUSINESS NAVIGATORS</span>
            <button class="pill-btn pill-btn-sm" data-hero-action="exportNavCsv">CSV</button>
          </div>
          ${renderRingSVG(pct, hrs + "h", "OF 60 HRS")}
          <div class="metric-sub" style="text-align:center;">Exportable to UoA Excel template CSV</div>
        </div>
        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">PILLAR HOURS</span>
            <span class="status-chip">Live</span>
          </div>
          <div style="margin-top:auto;">
            ${renderPillBarsSVG(pillarBars, 16)}
          </div>
        </div>
        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">LOG ACTIVITY HOURS</span>
            <span class="status-chip">Instant Sync</span>
          </div>
          <form id="addExtraLogForm" style="display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;gap:6px;">
              <input class="g-input" type="date" name="date" value="${today}" required style="flex:1;" />
              <input class="g-input" name="org" placeholder="Org" required style="flex:1;" />
            </div>
            <input class="g-input" name="description" placeholder="Activity description" required />
            <div style="display:flex;gap:6px;">
              <input class="g-input" type="number" step="0.5" min="0.5" name="hours" placeholder="Hrs" required style="width:74px;" />
              <select class="g-select" name="pillar" style="flex:1;">
                ${state.extracurriculars.pillars.map(p => `<option>${esc(p)}</option>`).join("")}
              </select>
              <button class="pill-btn pill-btn-white pill-btn-sm" type="submit">Log</button>
            </div>
          </form>
        </div>
      </div>

      <div class="bento-2">
        ${state.extracurriculars.roles.map((r) => {
          const done = r.milestones.filter((m) => m.done).length;
          const rPct = r.milestones.length ? Math.round((done / r.milestones.length) * 100) : 0;
          return `
            <div class="glass-card">
              <div class="card-top">
                <span class="card-kicker">${esc(r.badge)}</span>
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="status-chip">${rPct}%</span>
                  <button class="icon-x" data-del-role="${r.id}" title="Delete role">x</button>
                </div>
              </div>
              <div style="font-size:17px;font-weight:600;color:#fff;">${esc(r.org)}</div>
              <div class="metric-sub" style="color:#fff;opacity:0.86;">${esc(r.role)}</div>
              <div class="metric-sub">${esc(r.summary)}</div>
              <div class="glass-progress"><div class="glass-progress-fill" style="width:${rPct}%"></div></div>
              <div class="glass-list">
                ${r.milestones.map((m) => `
                  <div class="glass-row ${m.done ? "done" : ""}">
                    <input type="checkbox" data-role-ms="${r.id}|${m.id}" ${m.done ? "checked" : ""} />
                    <div class="row-body"><div class="row-title" style="font-size:12.5px;">${esc(m.text)}</div></div>
                    <button class="icon-x" data-del-role-ms="${r.id}|${m.id}">x</button>
                  </div>
                `).join("")}
              </div>
              <form class="inline-form" data-add-role-ms="${r.id}">
                <input class="g-input" name="text" placeholder="Add milestone..." required />
                <button class="pill-btn pill-btn-sm" type="submit">+ Add</button>
              </form>
            </div>
          `;
        }).join("")}
      </div>

      <div class="glass-card">
        <div class="card-top">
          <span class="card-kicker">LOGGED BUSINESS NAVIGATORS ENTRIES</span>
          <span class="status-chip">${hrs} hrs total</span>
        </div>
        <div class="glass-list">
          ${state.extracurriculars.activityLogs.map((l) => `
            <div class="glass-row">
              <div class="row-body">
                <div class="row-title">${esc(l.org)} · ${esc(l.description)}</div>
                <div class="row-sub">${esc(l.date)} · ${esc(l.pillar)} · <strong>${l.hours}h</strong></div>
              </div>
              <button class="icon-x" data-del-extralog="${l.id}">x</button>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function renderCalendarAndTasks() {
    const today = getTodayNZ();
    const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const ym = `${calYear}-${String(calMonth + 1).padStart(2, "0")}`;

    let cells = ["S","M","T","W","T","F","S"].map(d => `<div class="cal-dow">${d}</div>`).join("");
    for (let i = 0; i < firstDay; i++) cells += `<div class="cal-cell muted"></div>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${ym}-${String(d).padStart(2, "0")}`;
      const evs = state.calendarEvents.filter(e => e.date === ds);
      cells += `
        <div class="cal-cell ${ds === today ? "today" : ""} ${selectedDate === ds ? "selected" : ""}" data-cal-date="${ds}">
          <span class="cal-num">${d}</span>
          ${evs.slice(0, 2).map(e => `<span class="cal-tag">${esc(e.title)}</span>`).join("")}
        </div>
      `;
    }

    const filteredEvs = [...state.calendarEvents]
      .filter(e => selectedDate ? e.date === selectedDate : e.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date));

    const lists = ["All", "Urgent", "UoA", "Clubs", "Personal", "Finance"];
    const visTasks = state.tasks.filter(t => taskFilter === "All" || t.list === taskFilter);
    const doneT = state.tasks.filter(t => t.done).length;
    const tPct = state.tasks.length ? Math.round((doneT / state.tasks.length) * 100) : 0;

    return `
      <div class="bento-2">
        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">GOOGLE CALENDAR · ${months[calMonth].toUpperCase()} ${calYear}</span>
            <div style="display:flex;gap:6px;">
              <button class="pill-btn pill-btn-sm" id="calPrevBtn">&lt;</button>
              <button class="pill-btn pill-btn-sm" id="calClearBtn">${selectedDate ? "All" : "Today"}</button>
              <button class="pill-btn pill-btn-sm" id="calNextBtn">&gt;</button>
              <button class="pill-btn pill-btn-sm" data-hero-action="exportIcs">.ICS</button>
            </div>
          </div>
          <div class="cal-grid" style="margin-bottom:14px;">${cells}</div>
          <div class="glass-list" style="max-height:220px;overflow-y:auto;">
            ${filteredEvs.length === 0 ? `<div class="metric-sub">No events scheduled for this view.</div>` : ""}
            ${filteredEvs.map(e => `
              <div class="glass-row">
                <div class="row-body">
                  <div class="row-title">${esc(e.title)}</div>
                  <div class="row-sub">${esc(e.date)} · ${esc(e.time)} · ${esc(e.note || "")}</div>
                </div>
                <button class="icon-x" data-ev-del="${e.id}">x</button>
              </div>
            `).join("")}
          </div>
          <form class="inline-form" id="addEventForm">
            <input class="g-input" type="date" name="date" value="${selectedDate || today}" required style="max-width:138px;" />
            <input class="g-input" name="time" value="10:00" style="max-width:74px;" />
            <input class="g-input" name="title" placeholder="New calendar event..." required />
            <button class="pill-btn pill-btn-white pill-btn-sm" type="submit">Add</button>
          </form>
        </div>

        <div class="glass-card">
          <div class="card-top">
            <span class="card-kicker">GOOGLE TASKS WORKSPACE</span>
            <span class="status-chip">${tPct}% Done</span>
          </div>
          <div class="glass-progress"><div class="glass-progress-fill" style="width:${tPct}%"></div></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
            ${lists.map(l => `<button class="pill-btn pill-btn-sm ${taskFilter === l ? "pill-btn-white" : ""}" data-task-filter="${l}">${l}</button>`).join("")}
          </div>
          <form class="inline-form" id="addTaskForm" style="margin-top:0;margin-bottom:12px;">
            <input class="g-input" name="title" placeholder="Add a Google Task..." required />
            <select class="g-select" name="list">
              <option>Urgent</option><option>UoA</option><option>Clubs</option><option>Personal</option><option>Finance</option>
            </select>
            <input class="g-input" type="date" name="due" value="${today}" style="max-width:136px;" />
            <button class="pill-btn pill-btn-white pill-btn-sm" type="submit">+ Task</button>
          </form>
          <div class="glass-list">
            ${visTasks.map(t => `
              <div class="glass-row ${t.done ? "done" : ""}">
                <input type="checkbox" data-task-toggle="${t.id}" ${t.done ? "checked" : ""} />
                <div class="row-body">
                  <div class="row-title">${esc(t.title)}</div>
                  <div class="row-sub">${esc(t.list)} · Due ${esc(t.due)}</div>
                </div>
                <button class="icon-x" data-task-del="${t.id}">x</button>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  }

  function renderGoals() {
    const bars = state.goals.map(g => {
      const min = Number(g.min || 0);
      const pct = Math.max(0, Math.min(100, Math.round(((Number(g.current) - min) / Math.max(0.01, Number(g.target) - min)) * 100)));
      return { label: g.category.slice(0, 6), val: pct };
    });

    const goalDrawer = showAddGoal ? `
      <div class="glass-card drawer-card">
        <div class="card-top">
          <span class="card-kicker">ADD NEW GOAL</span>
          <button class="icon-x" id="closeAddGoalBtn">x</button>
        </div>
        <form id="addGoalForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;">
          <input class="g-input" name="title" placeholder="Goal title..." required />
          <input class="g-input" name="category" placeholder="Category" required />
          <input class="g-input" name="horizon" placeholder="Target date (e.g. Q3 2027)" required />
          <input class="g-input" type="number" step="any" name="target" value="100" required />
          <input class="g-input" name="unit" value="%" placeholder="Unit" />
          <button class="pill-btn pill-btn-white" type="submit">Create Goal</button>
        </form>
      </div>
    ` : "";

    return `
      ${goalDrawer}
      <div class="glass-card">
        <div class="card-top">
          <span class="card-kicker">2027 GOAL COMPLETION (%)</span>
          <span class="status-chip">${state.goals.length} Active Goals</span>
        </div>
        ${renderPillBarsSVG(bars.length ? bars : [{ label: "None", val: 0 }], 100)}
      </div>

      <div class="bento-2">
        ${state.goals.map(g => {
          const min = Number(g.min || 0);
          const pct = Math.max(0, Math.min(100, Math.round(((Number(g.current) - min) / Math.max(0.01, Number(g.target) - min)) * 100)));
          return `
            <div class="glass-card">
              <div class="card-top">
                <span class="card-kicker">${esc(g.category)} · ${esc(g.horizon)}</span>
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="status-chip" id="gchip_${g.id}">${pct}% (${g.current}/${g.target} ${esc(g.unit)})</span>
                  <button class="icon-x" data-del-goal="${g.id}" title="Delete goal">x</button>
                </div>
              </div>
              <div style="font-size:17px;font-weight:600;color:#fff;">${esc(g.title)}</div>
              <div class="glass-progress"><div class="glass-progress-fill" id="gbar_${g.id}" style="width:${pct}%"></div></div>
              <input type="range" min="${min}" max="${g.target}" step="${g.unit === "GPA" ? "0.05" : "1"}" value="${g.current}" data-goal-slider="${g.id}" style="width:100%;accent-color:#fff;margin-bottom:10px;" />
              <div class="glass-list">
                ${(g.steps || []).map(st => `
                  <div class="glass-row ${st.done ? "done" : ""}">
                    <input type="checkbox" data-goal-step="${g.id}|${st.id}" ${st.done ? "checked" : ""} />
                    <div class="row-body"><div class="row-title" style="font-size:12.5px;">${esc(st.text)}</div></div>
                    <button class="icon-x" data-del-goal-step="${g.id}|${st.id}">x</button>
                  </div>
                `).join("")}
              </div>
              <form class="inline-form" data-add-goal-step="${g.id}">
                <input class="g-input" name="text" placeholder="Add milestone step..." required />
                <button class="pill-btn pill-btn-sm" type="submit">+ Step</button>
              </form>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  // ---------------- UNIVERSAL + QUICK LOG MODAL ----------------

  function openModal(mode) {
    modalMode = mode || "study";
    renderModal();
    document.getElementById("quickModal").classList.add("open");
    const first = document.querySelector("#quickModalCard input, #quickModalCard select");
    if (first) setTimeout(() => first.focus(), 40);
  }

  function closeModal() {
    document.getElementById("quickModal").classList.remove("open");
  }

  function renderModal() {
    const today = getTodayNZ();
    const modes = [
      ["study", "Study"], ["workout", "Workout"], ["shift", "Shift"],
      ["tx", "Expense/Inc"], ["course", "Course"], ["task", "Task"],
      ["event", "Event"], ["club", "Club Hrs"]
    ];

    let formHtml = "";
    if (modalMode === "study") {
      formHtml = `
        <form id="qForm" data-qmode="study" style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;gap:8px;">
            <select class="g-select" name="course" style="flex:1;">${state.university.courses.map(c => `<option>${esc(c.code)}</option>`).join("")}<option>General</option></select>
            <select class="g-select" name="dayIdx">${state.university.weeklyStudyHours.map((d, i) => `<option value="${i}" ${i === getTodayWeekdayIdxNZ() ? "selected" : ""}>${d.day}</option>`).join("")}</select>
            <input class="g-input" type="number" step="0.5" min="0.5" name="hours" value="1.5" required style="width:76px;" />
          </div>
          <input class="g-input" name="note" placeholder="What did you work on?" />
          <button class="pill-btn pill-btn-white" type="submit">Log Study Block</button>
        </form>`;
    } else if (modalMode === "workout") {
      formHtml = `
        <form id="qForm" data-qmode="workout" style="display:flex;flex-direction:column;gap:10px;">
          <input class="g-input" name="name" placeholder="Activity (e.g. Push Day, Heavy Bag, Surf)" required />
          <div style="display:flex;gap:8px;">
            <input class="g-input" type="number" name="mins" value="60" placeholder="Mins" required style="flex:1;" />
            <input class="g-input" type="number" min="10" max="100" name="intensity" value="80" placeholder="Intensity 1-100" required style="flex:1;" />
          </div>
          <button class="pill-btn pill-btn-white" type="submit">Log Workout / Activity</button>
        </form>`;
    } else if (modalMode === "shift") {
      formHtml = `
        <form id="qForm" data-qmode="shift" style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input class="g-input" type="date" name="date" value="${today}" required style="flex:1;min-width:125px;" />
            <input class="g-input" type="number" step="0.25" name="hours" value="8" required style="width:74px;" />
            <input class="g-input" type="number" step="0.05" min="0" name="rate" value="${state.finance.hourlyRate}" placeholder="$/hr" required style="width:84px;" />
            <select class="g-select" name="mult"><option value="1">1.0x</option><option value="1.5">1.5x Hol</option></select>
          </div>
          <input class="g-input" name="note" value="Giraffe Viaduct Runner (7am-3pm)" />
          <button class="pill-btn pill-btn-white" type="submit">Log Giraffe Shift</button>
        </form>`;
    } else if (modalMode === "tx") {
      formHtml = `
        <form id="qForm" data-qmode="tx" style="display:flex;flex-direction:column;gap:10px;">
          <input class="g-input" name="label" placeholder="Item (e.g. Power, Sharesies, Store Sale)" required />
          <div style="display:flex;gap:8px;">
            <input class="g-input" type="number" step="0.01" name="amount" placeholder="Amount ($)" required style="flex:1;" />
            <select class="g-select" name="type"><option value="expense">Expense (-)</option><option value="income">Income (+)</option><option value="savings">Savings</option></select>
          </div>
          <button class="pill-btn pill-btn-white" type="submit">Add to Ledger</button>
        </form>`;
    } else if (modalMode === "course") {
      formHtml = `
        <form id="qForm" data-qmode="course" style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;gap:8px;">
            <input class="g-input" name="code" placeholder="Code (e.g. FINANCE 362)" required style="flex:1;" />
            <input class="g-input" type="number" name="points" value="15" style="width:76px;" />
          </div>
          <input class="g-input" name="title" placeholder="Course title" required />
          <input class="g-input" name="term" value="Semester 2 2027" />
          <button class="pill-btn pill-btn-white" type="submit">Add Course</button>
        </form>`;
    } else if (modalMode === "task") {
      formHtml = `
        <form id="qForm" data-qmode="task" style="display:flex;flex-direction:column;gap:10px;">
          <input class="g-input" name="title" placeholder="Google Task title..." required />
          <div style="display:flex;gap:8px;">
            <select class="g-select" name="list" style="flex:1;"><option>Urgent</option><option>UoA</option><option>Clubs</option><option>Personal</option><option>Finance</option></select>
            <input class="g-input" type="date" name="due" value="${today}" style="flex:1;" />
          </div>
          <button class="pill-btn pill-btn-white" type="submit">Add Task</button>
        </form>`;
    } else if (modalMode === "event") {
      formHtml = `
        <form id="qForm" data-qmode="event" style="display:flex;flex-direction:column;gap:10px;">
          <input class="g-input" name="title" placeholder="Event title..." required />
          <div style="display:flex;gap:8px;">
            <input class="g-input" type="date" name="date" value="${today}" required style="flex:1;" />
            <input class="g-input" name="time" value="10:00" style="width:90px;" />
          </div>
          <button class="pill-btn pill-btn-white" type="submit">Add Calendar Event</button>
        </form>`;
    } else if (modalMode === "club") {
      formHtml = `
        <form id="qForm" data-qmode="club" style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;gap:8px;">
            <input class="g-input" name="org" placeholder="Org" required style="flex:1;" />
            <input class="g-input" type="number" step="0.5" min="0.5" name="hours" value="2" required style="width:76px;" />
          </div>
          <input class="g-input" name="description" placeholder="What you did" required />
          <select class="g-select" name="pillar">${state.extracurriculars.pillars.map(p => `<option>${esc(p)}</option>`).join("")}</select>
          <button class="pill-btn pill-btn-white" type="submit">Log Navigators Hours</button>
        </form>`;
    }

    document.getElementById("quickModalCard").innerHTML = `
      <div class="card-top" style="margin-bottom:4px;">
        <span class="card-kicker">+ QUICK LOG / ADD ANYTHING</span>
        <button class="icon-x" id="closeModalBtn">x</button>
      </div>
      <div class="modal-tabs">
        ${modes.map(([k, lbl]) => `<button class="pill-btn pill-btn-sm ${modalMode === k ? "pill-btn-white" : ""}" data-qtab="${k}">${lbl}</button>`).join("")}
      </div>
      ${formHtml}
    `;

    document.getElementById("closeModalBtn").onclick = closeModal;
    document.querySelectorAll("[data-qtab]").forEach(b => b.onclick = () => { modalMode = b.dataset.qtab; renderModal(); });
    document.getElementById("qForm").onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const m = e.target.dataset.qmode;
      if (m === "study") {
        const hrs = Number(fd.get("hours")), idx = Number(fd.get("dayIdx"));
        state.university.weeklyStudyHours[idx].hours = Number((state.university.weeklyStudyHours[idx].hours + hrs).toFixed(1));
        state.university.studyLogs.unshift({ id: uid("sl"), date: today, course: fd.get("course"), dayIdx: idx, hours: hrs, note: fd.get("note") || "Focused study" });
        showToast(`Logged ${hrs}h study for ${fd.get("course")}`);
      } else if (m === "workout") {
        state.health.workoutLogs.unshift({ id: uid("wl"), date: today, name: fd.get("name"), mins: Number(fd.get("mins")), intensity: Number(fd.get("intensity")) });
        showToast(`Logged ${fd.get("name")}`);
      } else if (m === "shift") {
        const hrs = Number(fd.get("hours")), mult = Number(fd.get("mult")), rate = Number(fd.get("rate") || state.finance.hourlyRate || 0);
        if (Number(state.finance.hourlyRate || 0) === 0 && rate > 0) state.finance.hourlyRate = rate;
        state.finance.shifts.unshift({ id: uid("sh"), date: fd.get("date"), hours: hrs, rate, mult, gross: Number((hrs * rate * mult).toFixed(2)), note: fd.get("note") });
        showToast(`Logged ${hrs}h shift (${fmtMoney(hrs * rate * mult)})`);
      } else if (m === "tx") {
        state.finance.transactions.unshift({ id: uid("tx"), date: today, label: fd.get("label"), type: fd.get("type"), amount: Number(fd.get("amount")) });
        showToast(`Added ${fd.get("label")}`);
      } else if (m === "course") {
        state.university.courses.push({
          id: uid("c"), code: fd.get("code"), title: fd.get("title"), term: fd.get("term") || "Semester 2 2027",
          points: Number(fd.get("points") || 15), simGrade: 7, schedule: "TBA", targetGrade: "A-",
          modules: [{ id: uid("m"), text: "Enrolment confirmed", done: true }]
        });
        showToast(`Added course ${fd.get("code")}`);
      } else if (m === "task") {
        state.tasks.unshift({ id: uid("t"), title: fd.get("title"), list: fd.get("list"), due: fd.get("due"), priority: "Medium", done: false });
        showToast("Task added");
      } else if (m === "event") {
        state.calendarEvents.push({ id: uid("ev"), date: fd.get("date"), time: fd.get("time") || "10:00", title: fd.get("title"), category: "Personal", note: "Added via Hub" });
        showToast("Calendar event added");
      } else if (m === "club") {
        state.extracurriculars.activityLogs.unshift({ id: uid("ec"), date: today, org: fd.get("org"), description: fd.get("description"), distinction: "Logged via Hub", hours: Number(fd.get("hours")), pillar: fd.get("pillar") });
        showToast(`Logged ${fd.get("hours")}h for ${fd.get("org")}`);
      }
      saveState();
      closeModal();
      render();
    };
  }

  // ---------------- CLOUD SYNC & BACKUP MODAL ----------------

  function openSyncModal() {
    renderSyncModal();
    document.getElementById("syncModal").classList.add("open");
  }

  function closeSyncModal() {
    document.getElementById("syncModal").classList.remove("open");
  }

  function renderSyncModal() {
    const card = document.getElementById("syncModalCard");
    if (!card) return;
    card.innerHTML = `
      <div class="card-top" style="margin-bottom:8px;">
        <span class="card-kicker">CLOUD SYNC & BACKUP ($0 FREE)</span>
        <button class="icon-x" id="closeSyncBtn">x</button>
      </div>
      <div class="metric-sub" style="margin-bottom:12px;">
        Your personal data stays strictly private. Import/export JSON anytime, or connect a <strong>Secret GitHub Gist</strong> so your laptop, MacBook, tablet, and phone sync for $0.
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
        <button class="pill-btn pill-btn-white pill-btn-sm" id="modalExportBtn">Export JSON Backup</button>
        <button class="pill-btn pill-btn-sm" id="modalImportBtn">Import JSON Backup</button>
        <button class="pill-btn pill-btn-danger pill-btn-sm" id="modalResetBtn">Reset Defaults</button>
      </div>

      <div style="border-top:1px solid rgba(255,255,255,0.12);padding-top:14px;">
        <div class="card-kicker" style="margin-bottom:8px;">OPTIONAL: PRIVATE GITHUB GIST SYNC ${gistCfg.lastSynced ? "· Last " + esc(gistCfg.lastSynced) : ""}</div>
        <form id="gistCfgForm" style="display:flex;flex-direction:column;gap:8px;">
          <input class="g-input" type="password" name="token" placeholder="GitHub Token (classic, 'gist' scope only)" value="${esc(gistCfg.token)}" />
          <input class="g-input" name="gistId" placeholder="Gist ID (leave blank to auto-create private Gist)" value="${esc(gistCfg.gistId)}" />
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-soft);cursor:pointer;">
            <input type="checkbox" name="autoSync" ${gistCfg.autoSync ? "checked" : ""} /> Auto-push to private Gist after edits
          </label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="pill-btn pill-btn-sm" type="submit">Save Settings</button>
            <button class="pill-btn pill-btn-white pill-btn-sm" type="button" id="gistPushBtn">Push to Cloud</button>
            <button class="pill-btn pill-btn-sm" type="button" id="gistPullBtn">Pull from Cloud</button>
          </div>
        </form>
        <div class="row-sub" style="margin-top:8px;">Token is stored ONLY inside this browser's localStorage and never sent anywhere except api.github.com.</div>
      </div>
    `;

    document.getElementById("closeSyncBtn").onclick = closeSyncModal;
    document.getElementById("modalExportBtn").onclick = () => { downloadBlob(JSON.stringify(state, null, 2), "cg_command_hub_backup.json", "application/json"); showToast("Backup JSON exported"); };
    document.getElementById("modalImportBtn").onclick = () => document.getElementById("importJsonInput").click();
    document.getElementById("modalResetBtn").onclick = () => {
      if (confirm("Reset dashboard back to initial defaults?")) {
        localStorage.removeItem(STORAGE_KEY);
        state = loadState();
        closeSyncModal();
        render();
        showToast("Dashboard reset to defaults");
      }
    };
    document.getElementById("gistCfgForm").onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      gistCfg.token = String(fd.get("token") || "").trim();
      gistCfg.gistId = String(fd.get("gistId") || "").trim();
      gistCfg.autoSync = Boolean(fd.get("autoSync"));
      saveGistCfg(gistCfg);
      showToast("Gist settings saved locally");
    };
    document.getElementById("gistPushBtn").onclick = () => pushToGist(false);
    document.getElementById("gistPullBtn").onclick = () => pullFromGist();
  }

  // ---------------- MAIN RENDER & EVENTS ----------------

  function render() {
    applyScene();
    document.querySelectorAll(".rail-btn[data-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === activeTab);
    });
    renderHero();
    const container = document.getElementById("viewContainer");
    if (activeTab === "overview") container.innerHTML = renderOverview();
    else if (activeTab === "health") container.innerHTML = renderHealth();
    else if (activeTab === "university") container.innerHTML = renderUniversity();
    else if (activeTab === "finance") container.innerHTML = renderFinance();
    else if (activeTab === "extracurriculars") container.innerHTML = renderExtracurriculars();
    else if (activeTab === "calendar") container.innerHTML = renderCalendarAndTasks();
    else if (activeTab === "goals") container.innerHTML = renderGoals();
    bindEvents();
  }

  function bindEvents() {
    // Hover tooltips
    document.querySelectorAll(".hover-pt").forEach((g) => {
      const cid = g.dataset.chart;
      const tip = document.getElementById("tip_" + cid);
      const cross = document.getElementById("cross_" + cid);
      g.addEventListener("mouseenter", () => {
        if (tip) { tip.innerHTML = `<strong>${esc(g.dataset.label)}</strong><span>${esc(g.dataset.val)}</span>`; tip.classList.add("show"); }
        if (cross) { cross.setAttribute("x1", g.dataset.x); cross.setAttribute("x2", g.dataset.x); cross.setAttribute("opacity", "1"); }
      });
      g.addEventListener("mouseleave", () => {
        if (tip) tip.classList.remove("show");
        if (cross) cross.setAttribute("opacity", "0");
      });
    });

    bindHeroOnly();

    // Guarded Overview card navigation (ignores interactive controls)
    document.querySelectorAll("[data-goto]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("button, input, select, label, .hover-pt, a")) return;
        activeTab = el.dataset.goto;
        render();
      });
    });

    // Overview quick water button
    const ovWaterBtn = document.getElementById("ovWaterBtn");
    if (ovWaterBtn) {
      ovWaterBtn.onclick = (e) => {
        e.stopPropagation();
        state.health.today.waterLiters = Number((state.health.today.waterLiters + 0.25).toFixed(2));
        saveState(); render(); showToast("+0.25L water logged");
      };
    }

    // University CRUD
    const closeC = document.getElementById("closeAddCourseBtn");
    if (closeC) closeC.onclick = () => { showAddCourse = false; render(); };

    const addCourseForm = document.getElementById("addCourseForm");
    if (addCourseForm) {
      addCourseForm.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(addCourseForm);
        state.university.courses.push({
          id: uid("c"), code: fd.get("code"), title: fd.get("title"),
          term: fd.get("term"), points: Number(fd.get("points") || 15),
          simGrade: Number(fd.get("simGrade") || 7), schedule: fd.get("schedule") || "TBA",
          targetGrade: "A-", modules: [{ id: uid("m"), text: "Course added & enrolled", done: true }]
        });
        showAddCourse = false;
        saveState(); render(); showToast(`Added ${fd.get("code")}`);
      };
    }

    document.querySelectorAll("[data-edit-course]").forEach(b => {
      b.onclick = () => {
        editingCourseId = editingCourseId === b.dataset.editCourse ? "" : b.dataset.editCourse;
        render();
      };
    });

    document.querySelectorAll("[data-save-course]").forEach(f => {
      f.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        const c = state.university.courses.find(x => x.id === f.dataset.saveCourse);
        if (c) {
          c.code = fd.get("code");
          c.title = fd.get("title");
          c.term = fd.get("term");
          c.points = Number(fd.get("points") || 15);
          c.schedule = fd.get("schedule") || "TBA";
          editingCourseId = "";
          saveState(); render(); showToast(`Updated ${c.code}`);
        }
      };
    });

    const baselineForm = document.getElementById("baselineForm");
    if (baselineForm) {
      baselineForm.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(baselineForm);
        state.profile.currentGpa = Number(fd.get("gpa"));
        state.university.degreePointsCompleted = Number(fd.get("pts"));
        saveState(); render(); showToast("Baseline GPA & points updated");
      };
    }

    document.querySelectorAll("[data-course-grade]").forEach(s => {
      s.onchange = () => {
        const c = state.university.courses.find(x => x.id === s.dataset.courseGrade);
        if (c) { c.simGrade = Number(s.value); saveState(); render(); showToast(`${c.code} simulated grade updated`); }
      };
    });

    document.querySelectorAll("[data-del-course]").forEach(b => {
      b.onclick = () => {
        const c = state.university.courses.find(x => x.id === b.dataset.delCourse);
        state.university.courses = state.university.courses.filter(x => x.id !== b.dataset.delCourse);
        if (editingCourseId === b.dataset.delCourse) editingCourseId = "";
        saveState(); render(); showToast(`Deleted ${c ? c.code : "course"}`);
      };
    });

    document.querySelectorAll("[data-course-mod]").forEach(cb => {
      cb.onchange = () => {
        const [cid, mid] = cb.dataset.courseMod.split("|");
        const c = state.university.courses.find(x => x.id === cid);
        if (c) { const m = c.modules.find(y => y.id === mid); if (m) m.done = cb.checked; saveState(); render(); }
      };
    });

    document.querySelectorAll("[data-del-mod]").forEach(b => {
      b.onclick = () => {
        const [cid, mid] = b.dataset.delMod.split("|");
        const c = state.university.courses.find(x => x.id === cid);
        if (c) { c.modules = c.modules.filter(y => y.id !== mid); saveState(); render(); }
      };
    });

    document.querySelectorAll("[data-add-mod]").forEach(f => {
      f.onsubmit = (e) => {
        e.preventDefault();
        const c = state.university.courses.find(x => x.id === f.dataset.addMod);
        if (c) { c.modules.push({ id: uid("m"), text: new FormData(f).get("text"), done: false }); saveState(); render(); showToast(`Added topic to ${c.code}`); }
      };
    });

    const studyForm = document.getElementById("addStudyLogForm");
    if (studyForm) {
      studyForm.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(studyForm);
        const hrs = Number(fd.get("hours")), idx = Number(fd.get("dayIdx"));
        state.university.weeklyStudyHours[idx].hours = Number((state.university.weeklyStudyHours[idx].hours + hrs).toFixed(1));
        state.university.studyLogs.unshift({ id: uid("sl"), date: getTodayNZ(), course: fd.get("course"), dayIdx: idx, hours: hrs, note: fd.get("note") || "Focused session" });
        saveState(); render(); showToast(`Logged ${hrs}h study`);
      };
    }

    document.querySelectorAll("[data-del-study]").forEach(b => {
      b.onclick = () => {
        const sl = state.university.studyLogs.find(x => x.id === b.dataset.delStudy);
        if (sl && state.university.weeklyStudyHours[sl.dayIdx]) {
          state.university.weeklyStudyHours[sl.dayIdx].hours = Math.max(0, Number((state.university.weeklyStudyHours[sl.dayIdx].hours - sl.hours).toFixed(1)));
        }
        state.university.studyLogs = state.university.studyLogs.filter(x => x.id !== b.dataset.delStudy);
        saveState(); render(); showToast("Removed study log");
      };
    });

    document.querySelectorAll("[data-assign-toggle]").forEach(cb => cb.onchange = () => {
      const a = state.university.assignments.find(x => x.id === cb.dataset.assignToggle);
      if (a) { a.done = cb.checked; saveState(); render(); }
    });
    document.querySelectorAll("[data-del-assign]").forEach(b => b.onclick = () => {
      state.university.assignments = state.university.assignments.filter(x => x.id !== b.dataset.delAssign);
      saveState(); render();
    });
    const addAssign = document.getElementById("addAssignForm");
    if (addAssign) addAssign.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(addAssign);
      state.university.assignments.push({ id: uid("a"), course: fd.get("course"), title: fd.get("title"), due: fd.get("due"), weight: "Task", done: false });
      saveState(); render(); showToast("Assessment added");
    };

    // Health CRUD
    const owBtn = document.getElementById("openWorkoutDrawerBtn");
    if (owBtn) owBtn.onclick = () => { showAddWorkout = !showAddWorkout; render(); };
    const cwBtn = document.getElementById("closeAddWorkoutBtn");
    if (cwBtn) cwBtn.onclick = () => { showAddWorkout = false; render(); };
    const wLogForm = document.getElementById("addWorkoutForm");
    if (wLogForm) wLogForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(wLogForm);
      state.health.workoutLogs.unshift({ id: uid("wl"), date: fd.get("date"), name: fd.get("name"), mins: Number(fd.get("mins")), intensity: Number(fd.get("intensity")) });
      showAddWorkout = false; saveState(); render(); showToast(`Logged ${fd.get("name")}`);
    };
    document.querySelectorAll("[data-del-workout]").forEach(b => b.onclick = () => {
      state.health.workoutLogs = state.health.workoutLogs.filter(x => x.id !== b.dataset.delWorkout);
      saveState(); render(); showToast("Removed activity");
    });

    const sleepForm = document.getElementById("logSleepForm");
    if (sleepForm) sleepForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(sleepForm);
      const hrs = Number(fd.get("hrs")), idx = Number(fd.get("idx"));
      state.health.sleepNights[idx].hrs = hrs;
      state.health.today.sleepHours = hrs;
      saveState(); render(); showToast(`Sleep logged: ${hrs}h`);
    };

    const creatBtn = document.getElementById("toggleCreatineCardBtn");
    if (creatBtn) creatBtn.onclick = () => { state.health.today.creatineTaken = !state.health.today.creatineTaken; saveState(); render(); showToast(state.health.today.creatineTaken ? "Creatine 5g logged" : "Creatine cleared"); };
    const wm = document.getElementById("waterMinusBtn"), wp = document.getElementById("waterPlusBtn");
    if (wm) wm.onclick = () => { state.health.today.waterLiters = Math.max(0, Number((state.health.today.waterLiters - 0.25).toFixed(2))); saveState(); render(); };
    if (wp) wp.onclick = () => { state.health.today.waterLiters = Number((state.health.today.waterLiters + 0.25).toFixed(2)); saveState(); render(); };

    const lSel = document.getElementById("liftSelectDropdown");
    if (lSel) lSel.onchange = () => { selectedLiftId = lSel.value; render(); };
    const tlBtn = document.getElementById("toggleAddLiftBtn");
    if (tlBtn) tlBtn.onclick = () => { showAddLift = !showAddLift; render(); };
    const addLiftForm = document.getElementById("addLiftForm");
    if (addLiftForm) addLiftForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(addLiftForm);
      const wt = Number(fd.get("weight"));
      const id = uid("l");
      state.health.lifts.push({ id, name: fd.get("name"), group: fd.get("group") || "Strength", weight: wt, setsReps: fd.get("setsReps") || "3 x 10", history: [wt] });
      selectedLiftId = id; showAddLift = false; saveState(); render(); showToast(`Added ${fd.get("name")}`);
    };
    document.querySelectorAll("[data-del-lift]").forEach(b => b.onclick = () => {
      state.health.lifts = state.health.lifts.filter(x => x.id !== b.dataset.delLift);
      if (selectedLiftId === b.dataset.delLift) selectedLiftId = state.health.lifts[0] ? state.health.lifts[0].id : "";
      saveState(); render(); showToast("Removed exercise");
    });
    document.querySelectorAll("[data-lift-adj]").forEach(b => b.onclick = () => {
      const [lid, d] = b.dataset.liftAdj.split("|");
      const l = state.health.lifts.find(x => x.id === lid);
      if (l) { l.weight = Math.max(1, Number((l.weight + Number(d)).toFixed(1))); l.history.push(l.weight); if (l.history.length > 8) l.history.shift(); selectedLiftId = lid; saveState(); render(); showToast(`${l.name}: ${l.weight} kg`); }
    });

    const tfBtn = document.getElementById("toggleAddFoodBtn");
    if (tfBtn) tfBtn.onclick = () => { showAddFood = !showAddFood; render(); };
    const addFoodForm = document.getElementById("addFoodForm");
    if (addFoodForm) addFoodForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(addFoodForm);
      const id = uid("f");
      state.health.stapleFoods.unshift({ id, name: fd.get("name"), protein: Number(fd.get("protein")), kcal: Number(fd.get("kcal")) });
      state.health.today.eatenIds.push(id);
      showAddFood = false; saveState(); render(); showToast(`Added & checked ${fd.get("name")}`);
    };
    document.querySelectorAll("[data-del-food]").forEach(b => b.onclick = () => {
      state.health.stapleFoods = state.health.stapleFoods.filter(x => x.id !== b.dataset.delFood);
      state.health.today.eatenIds = state.health.today.eatenIds.filter(id => id !== b.dataset.delFood);
      saveState(); render();
    });
    document.querySelectorAll("[data-food-toggle]").forEach(cb => cb.onchange = () => {
      const set = new Set(state.health.today.eatenIds || []);
      if (cb.checked) set.add(cb.dataset.foodToggle); else set.delete(cb.dataset.foodToggle);
      state.health.today.eatenIds = Array.from(set);
      saveState(); render();
    });
    const wForm = document.getElementById("logWeightForm");
    if (wForm) wForm.onsubmit = (e) => {
      e.preventDefault();
      const kg = Number(new FormData(wForm).get("kg"));
      if (kg > 30 && kg < 200) {
        state.health.today.weightKg = kg;
        state.health.weightHistory.push({ label: getTodayNZ().slice(5), kg });
        if (state.health.weightHistory.length > 8) state.health.weightHistory.shift();
        saveState(); render(); showToast(`Bodyweight logged: ${kg} kg`);
      }
    };

    // Finance CRUD
    document.querySelectorAll("[data-preset-hrs]").forEach(b => b.onclick = () => {
      const inp = document.getElementById("shiftHoursInput");
      if (inp) inp.value = b.dataset.presetHrs;
    });
    const finSet = document.getElementById("finSettingsForm");
    if (finSet) finSet.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(finSet);
      state.finance.hourlyRate = Number(fd.get("hourlyRate") || 0);
      state.finance.startingBalance = Number(fd.get("startingBalance") || 0);
      state.finance.taxRatePct = Number(fd.get("taxRatePct") || 0);
      state.finance.kiwiSaverPct = Number(fd.get("kiwiSaverPct") || 0);
      state.finance.shifts.forEach(sh => { if (sh.rate === 0 && state.finance.hourlyRate > 0) { sh.rate = state.finance.hourlyRate; sh.gross = Number((sh.hours * sh.rate * sh.mult).toFixed(2)); } });
      saveState(); render(); showToast("Finance settings saved");
    };
    const addShift = document.getElementById("addShiftForm");
    if (addShift) addShift.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(addShift);
      const hrs = Number(fd.get("hours")), mult = Number(fd.get("mult")), rate = Number(fd.get("rate") || state.finance.hourlyRate || 0);
      if (Number(state.finance.hourlyRate || 0) === 0 && rate > 0) state.finance.hourlyRate = rate;
      const gross = Number((hrs * rate * mult).toFixed(2));
      state.finance.shifts.unshift({ id: uid("sh"), date: fd.get("date"), hours: hrs, rate, mult, gross, note: fd.get("note") || "Giraffe Viaduct Shift" });
      saveState(); render(); showToast(`Logged ${hrs}h shift (${fmtMoney(gross)})`);
    };
    document.querySelectorAll("[data-del-shift]").forEach(b => b.onclick = () => { state.finance.shifts = state.finance.shifts.filter(x => x.id !== b.dataset.delShift); saveState(); render(); showToast("Shift removed"); });
    document.querySelectorAll("[data-quick-tx]").forEach(b => b.onclick = () => {
      const [lbl, type, amt] = b.dataset.quickTx.split("|");
      const li = document.getElementById("txLabelInput"), ti = document.getElementById("txTypeInput"), ai = document.getElementById("txAmountInput");
      if (li) li.value = lbl; if (ti) ti.value = type; if (ai) { ai.value = amt === "0" ? "" : amt; ai.focus(); }
    });
    const addTx = document.getElementById("addTxForm");
    if (addTx) addTx.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(addTx);
      state.finance.transactions.unshift({ id: uid("tx"), date: fd.get("date"), label: fd.get("label"), type: fd.get("type"), amount: Number(fd.get("amount") || 0) });
      saveState(); render(); showToast(`Added ${fd.get("label")}`);
    };
    document.querySelectorAll("[data-del-tx]").forEach(b => b.onclick = () => { state.finance.transactions = state.finance.transactions.filter(x => x.id !== b.dataset.delTx); saveState(); render(); showToast("Entry removed"); });

    // Extracurriculars CRUD
    const crBtn = document.getElementById("closeAddRoleBtn");
    if (crBtn) crBtn.onclick = () => { showAddRole = false; render(); };
    const roleForm = document.getElementById("addRoleForm");
    if (roleForm) roleForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(roleForm);
      state.extracurriculars.roles.unshift({ id: uid("r"), org: fd.get("org"), role: fd.get("role"), badge: fd.get("badge") || "Active", summary: fd.get("summary") || "", milestones: [] });
      showAddRole = false; saveState(); render(); showToast(`Added ${fd.get("org")}`);
    };
    document.querySelectorAll("[data-del-role]").forEach(b => b.onclick = () => { state.extracurriculars.roles = state.extracurriculars.roles.filter(x => x.id !== b.dataset.delRole); saveState(); render(); showToast("Role removed"); });
    const extraForm = document.getElementById("addExtraLogForm");
    if (extraForm) extraForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(extraForm);
      state.extracurriculars.activityLogs.unshift({ id: uid("ec"), date: fd.get("date"), org: fd.get("org"), description: fd.get("description"), distinction: "Logged via Hub", hours: Number(fd.get("hours")), pillar: fd.get("pillar") });
      saveState(); render(); showToast(`Logged ${fd.get("hours")}h`);
    };
    document.querySelectorAll("[data-del-extralog]").forEach(b => b.onclick = () => { state.extracurriculars.activityLogs = state.extracurriculars.activityLogs.filter(x => x.id !== b.dataset.delExtralog); saveState(); render(); });
    document.querySelectorAll("[data-role-ms]").forEach(cb => cb.onchange = () => {
      const [rid, mid] = cb.dataset.roleMs.split("|");
      const r = state.extracurriculars.roles.find(x => x.id === rid);
      if (r) { const m = r.milestones.find(y => y.id === mid); if (m) m.done = cb.checked; saveState(); render(); }
    });
    document.querySelectorAll("[data-del-role-ms]").forEach(b => b.onclick = () => {
      const [rid, mid] = b.dataset.delRoleMs.split("|");
      const r = state.extracurriculars.roles.find(x => x.id === rid);
      if (r) { r.milestones = r.milestones.filter(y => y.id !== mid); saveState(); render(); }
    });
    document.querySelectorAll("[data-add-role-ms]").forEach(f => f.onsubmit = (e) => {
      e.preventDefault();
      const r = state.extracurriculars.roles.find(x => x.id === f.dataset.addRoleMs);
      if (r) { r.milestones.push({ id: uid("ms"), text: new FormData(f).get("text"), done: false }); saveState(); render(); }
    });

    // Calendar & Tasks CRUD
    const prev = document.getElementById("calPrevBtn"), next = document.getElementById("calNextBtn"), clr = document.getElementById("calClearBtn");
    if (prev) prev.onclick = () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } selectedDate = ""; render(); };
    if (next) next.onclick = () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } selectedDate = ""; render(); };
    if (clr) clr.onclick = () => {
      if (selectedDate) selectedDate = "";
      else { const td = getTodayNZ().split("-").map(Number); calYear = td[0]; calMonth = td[1] - 1; }
      render();
    };
    document.querySelectorAll("[data-cal-date]").forEach(c => c.onclick = () => { selectedDate = selectedDate === c.dataset.calDate ? "" : c.dataset.calDate; render(); });
    document.querySelectorAll("[data-ev-del]").forEach(b => b.onclick = () => { state.calendarEvents = state.calendarEvents.filter(x => x.id !== b.dataset.evDel); saveState(); render(); showToast("Event deleted"); });
    const evForm = document.getElementById("addEventForm");
    if (evForm) evForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(evForm);
      state.calendarEvents.push({ id: uid("ev"), date: fd.get("date"), time: fd.get("time") || "10:00", title: fd.get("title"), category: "Personal", note: "Added locally" });
      saveState(); render(); showToast("Event added");
    };
    document.querySelectorAll("[data-task-filter]").forEach(b => b.onclick = () => { taskFilter = b.dataset.taskFilter; render(); });
    document.querySelectorAll("[data-task-toggle]").forEach(cb => cb.onchange = () => { const t = state.tasks.find(x => x.id === cb.dataset.taskToggle); if (t) { t.done = cb.checked; saveState(); render(); } });
    document.querySelectorAll("[data-task-del]").forEach(b => b.onclick = () => { state.tasks = state.tasks.filter(x => x.id !== b.dataset.taskDel); saveState(); render(); });
    const tForm = document.getElementById("addTaskForm");
    if (tForm) tForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(tForm);
      state.tasks.unshift({ id: uid("t"), title: fd.get("title"), list: fd.get("list"), due: fd.get("due"), priority: "Medium", done: false });
      saveState(); render(); showToast("Task added");
    };

    // Goals CRUD (smooth live slider + auto-synced sub-steps)
    const cgBtn = document.getElementById("closeAddGoalBtn");
    if (cgBtn) cgBtn.onclick = () => { showAddGoal = false; render(); };
    const gForm = document.getElementById("addGoalForm");
    if (gForm) gForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(gForm);
      state.goals.push({ id: uid("g"), title: fd.get("title"), category: fd.get("category"), horizon: fd.get("horizon"), current: 0, target: Number(fd.get("target")), min: 0, unit: fd.get("unit") || "%", steps: [] });
      showAddGoal = false; saveState(); render(); showToast("Goal created");
    };
    document.querySelectorAll("[data-del-goal]").forEach(b => b.onclick = () => { state.goals = state.goals.filter(x => x.id !== b.dataset.delGoal); saveState(); render(); showToast("Goal removed"); });
    document.querySelectorAll("[data-goal-slider]").forEach(s => {
      s.oninput = () => {
        const g = state.goals.find(x => x.id === s.dataset.goalSlider);
        if (!g) return;
        const val = Number(s.value);
        const min = Number(g.min || 0);
        const pct = Math.max(0, Math.min(100, Math.round(((val - min) / Math.max(0.01, Number(g.target) - min)) * 100)));
        const chip = document.getElementById("gchip_" + g.id);
        const bar = document.getElementById("gbar_" + g.id);
        if (chip) chip.textContent = `${pct}% (${val}/${g.target} ${g.unit})`;
        if (bar) bar.style.width = `${pct}%`;
      };
      s.onchange = () => {
        const g = state.goals.find(x => x.id === s.dataset.goalSlider);
        if (g) { g.current = Number(s.value); saveState(); render(); }
      };
    });
    document.querySelectorAll("[data-goal-step]").forEach(cb => cb.onchange = () => {
      const [gid, sid] = cb.dataset.goalStep.split("|");
      const g = state.goals.find(x => x.id === gid);
      if (g) {
        const st = g.steps.find(y => y.id === sid);
        if (st) st.done = cb.checked;
        syncGoalPercentFromSteps(g);
        saveState(); render();
      }
    });
    document.querySelectorAll("[data-del-goal-step]").forEach(b => b.onclick = () => {
      const [gid, sid] = b.dataset.delGoalStep.split("|");
      const g = state.goals.find(x => x.id === gid);
      if (g) {
        g.steps = g.steps.filter(y => y.id !== sid);
        syncGoalPercentFromSteps(g);
        saveState(); render();
      }
    });
    document.querySelectorAll("[data-add-goal-step]").forEach(f => f.onsubmit = (e) => {
      e.preventDefault();
      const g = state.goals.find(x => x.id === f.dataset.addGoalStep);
      if (g) {
        g.steps.push({ id: uid("gs"), text: new FormData(f).get("text"), done: false });
        syncGoalPercentFromSteps(g);
        saveState(); render();
      }
    });
  }

  function bindHeroOnly() {
    document.querySelectorAll("[data-scene-set]").forEach(b => {
      b.onclick = () => {
        state.ui.scene = b.dataset.sceneSet;
        saveState(); applyScene(); renderHero(); bindHeroOnly();
        showToast(`Scene: ${b.textContent}`);
      };
    });
    document.querySelectorAll("[data-hero-action]").forEach((btn) => {
      btn.onclick = () => {
        const act = btn.dataset.heroAction;
        if (act.startsWith("goto:")) { activeTab = act.split(":")[1]; render(); }
        else if (act.startsWith("openModal:")) { openModal(act.split(":")[1]); }
        else if (act === "openSync") { openSyncModal(); }
        else if (act === "toggleAddCourse") { showAddCourse = !showAddCourse; render(); }
        else if (act === "toggleAddRole") { showAddRole = !showAddRole; render(); }
        else if (act === "toggleAddGoal") { showAddGoal = !showAddGoal; render(); }
        else if (act === "toggleFocus") {
          if (focusTimer) { clearInterval(focusTimer); focusTimer = null; }
          else {
            focusTimer = setInterval(() => {
              if (focusRemaining > 0) { focusRemaining--; renderHero(); bindHeroOnly(); }
              else { clearInterval(focusTimer); focusTimer = null; focusRemaining = focusPresetMins * 60; showToast("Focus sprint finished!"); renderHero(); bindHeroOnly(); }
            }, 1000);
          }
          renderHero(); bindHeroOnly();
        }
        else if (act === "switchFocusMode") {
          if (focusTimer) { clearInterval(focusTimer); focusTimer = null; }
          focusPresetMins = focusPresetMins === 25 ? 50 : 25;
          focusRemaining = focusPresetMins * 60;
          renderHero(); bindHeroOnly();
          showToast(`Focus timer set to ${focusPresetMins}m`);
        }
        else if (act === "resetFocus") {
          if (focusTimer) { clearInterval(focusTimer); focusTimer = null; }
          focusRemaining = focusPresetMins * 60;
          renderHero(); bindHeroOnly();
          showToast("Focus timer reset");
        }
        else if (act === "exportNavCsv") exportNavCsv();
        else if (act === "exportFinanceCsv") exportFinanceCsv();
        else if (act === "exportIcs") exportIcs();
      };
    });
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  function exportNavCsv() {
    const rows = [["Date", "Org", "Description", "Distinction", "Hours", "Pillar"]];
    state.extracurriculars.activityLogs.forEach(l => rows.push([l.date, l.org, l.description, l.distinction, String(l.hours), l.pillar]));
    downloadBlob(rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"), "Cg_Business_Navigators_2027.csv", "text/csv");
    showToast("Exported Business Navigators CSV");
  }

  function exportFinanceCsv() {
    const rows = [["Date", "Type", "Description", "Hours", "Rate", "Amount"]];
    state.finance.shifts.forEach(s => rows.push([s.date, "Shift (Gross)", s.note, String(s.hours), String(s.rate), String(s.gross)]));
    state.finance.transactions.forEach(t => rows.push([t.date, t.type, t.label, "", "", String(t.amount)]));
    downloadBlob(rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"), "Cg_Giraffe_Finance_Log.csv", "text/csv");
    showToast("Exported Finance CSV");
  }

  function exportIcs() {
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Cg Command Hub//EN"];
    state.calendarEvents.forEach(ev => lines.push("BEGIN:VEVENT", `UID:${ev.id}@cghub`, `DTSTART;VALUE=DATE:${ev.date.replace(/-/g, "")}`, `SUMMARY:${ev.title}`, "END:VEVENT"));
    lines.push("END:VCALENDAR");
    downloadBlob(lines.join("\r\n"), "cg_schedule.ics", "text/calendar");
    showToast("Exported .ICS calendar");
  }

  // Rail, modal, keyboard & JSON import listeners
  document.querySelectorAll(".rail-btn[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => { activeTab = btn.dataset.tab; render(); });
  });
  document.getElementById("quickLogOpenBtn").addEventListener("click", () => openModal(activeTab === "finance" ? "shift" : activeTab === "health" ? "workout" : activeTab === "calendar" ? "event" : activeTab === "extracurriculars" ? "club" : "study"));
  document.getElementById("syncOpenBtn").addEventListener("click", openSyncModal);
  document.getElementById("quickModal").addEventListener("click", (e) => { if (e.target.id === "quickModal") closeModal(); });
  document.getElementById("syncModal").addEventListener("click", (e) => { if (e.target.id === "syncModal") closeSyncModal(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeModal(); closeSyncModal(); }
  });
  document.getElementById("importJsonInput").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed.university || !parsed.health || !parsed.finance) throw new Error("Invalid backup structure");
        state = parsed;
        saveState();
        closeSyncModal();
        render();
        showToast("Imported personal backup!");
      } catch (err) {
        showToast("Import failed: " + err.message);
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  });
  document.getElementById("resetDataBtn").addEventListener("click", () => {
    if (confirm("Reset dashboard back to initial defaults?")) {
      localStorage.removeItem(STORAGE_KEY);
      state = loadState();
      render();
      showToast("Dashboard reset to defaults");
    }
  });

  render();
})();

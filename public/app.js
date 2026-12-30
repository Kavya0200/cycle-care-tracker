"use strict";

(() => {
  const FOOD_GUIDE = {
    heavy: {
      label: "Heavy Flow",
      title: "Iron, vitamin C & hydration",
      intro: "Choose nourishing foods and pair plant-based iron with vitamin C when you can.",
      groups: [
        { heading: "Iron-rich foods", items: "Spinach (palak), beetroot, dates (khajoor), jaggery (bellam/gud), ragi, lentils (dal/pappu) and roasted chana." },
        { heading: "Vitamin C pairings", items: "Amla, lemon water, orange or guava alongside iron-rich meals." }
      ],
      avoid: "Limit excess caffeine or tea right after meals, and very salty or packaged snacks."
    },
    medium: {
      label: "Light / Medium Flow",
      title: "Comfort & steady energy",
      intro: "Simple, familiar meals can be comforting while keeping food varied and nourishing.",
      groups: [
        { heading: "Warm home-cooked choices", items: "Khichdi, moong dal soup, ginger or jeera water, and turmeric milk." },
        { heading: "Magnesium & healthy fats", items: "Banana, soaked almonds, pumpkin seeds and peanuts." }
      ],
      avoid: "There are no specific foods everyone needs to avoid. Keep caffeine moderate and limit foods that make you feel less comfortable."
    },
    late: {
      label: "Late Period",
      title: "Gentle support & balanced routines",
      intro: "These foods support general nourishment and wellbeing; they are not a way to trigger or bring on a period.",
      groups: [
        { heading: "Warm, nutrient-dense foods", items: "Ginger tea, sesame seeds (til/nuvvullu) in small amounts, papaya, fenugreek (methi) water, jaggery and whole grains." },
        { heading: "Everyday care", items: "Drink water, try light walking, keep regular meal times and make time to rest." }
      ],
      avoid: "Avoid relying on foods or herbal drinks to induce a period. Food does not replace medical evaluation if a period is consistently late or missed."
    },
    short: {
      label: "Short / Frequent Cycle",
      title: "Replenish iron, protein & fluids",
      intro: "When cycles are frequently short, focus on regular meals and staying hydrated.",
      groups: [
        { heading: "Everyday replenishment", items: "Dal, eggs or paneer, leafy greens, coconut water and buttermilk." }
      ],
      avoid: "No specific food prevents short cycles. Avoid extreme restrictive diets and aim for regular, balanced meals.",
      note: "If your cycles are regularly under 21 days, consider checking in with a gynecologist."
    }
  };

  const PHASE_GUIDE = {
    menstrual: {
      label: "Menstrual phase",
      title: "Warmth, iron & gentle movement",
      groups: [
        { heading: "Budget-friendly plates", items: "Dal with spinach, ragi porridge, chana, eggs, or khichdi with leafy greens; add lemon or guava for vitamin C." },
        { heading: "Comfort care", items: "A warm compress, water, rest, and a short gentle walk if it feels good." }
      ],
      avoid: "No foods are universally off-limits. Limit tea or coffee right with iron-rich meals if iron intake is a concern."
    },
    follicular: {
      label: "Follicular phase",
      title: "Build steady energy",
      groups: [
        { heading: "Simple nourishment", items: "Eggs or paneer, dal, seasonal vegetables, curd, peanuts, and whole grains such as millet or roti." },
        { heading: "Everyday care", items: "Return to movement gradually, drink regularly, and keep meals balanced." }
      ],
      avoid: "There is no required phase-specific restriction; choose foods that suit your appetite and budget."
    },
    ovulation: {
      label: "Ovulation window",
      title: "Colorful food & hydration",
      groups: [
        { heading: "Easy combinations", items: "Seasonal fruit, cucumber, sprouts or chana, dal, and a handful of seeds or peanuts." },
        { heading: "Everyday care", items: "Keep water nearby and choose comfortable movement." }
      ],
      avoid: "No specific foods need to be avoided based on the estimated ovulation date."
    },
    luteal: {
      label: "Luteal phase",
      title: "Regular meals & steady comfort",
      groups: [
        { heading: "Satisfying snacks", items: "Banana with peanuts, roasted chana, curd, oats, or a small portion of dark chocolate." },
        { heading: "Simple meals", items: "Vegetable khichdi, dal and rice, or eggs/paneer with seasonal vegetables." }
      ],
      avoid: "Limit foods that personally worsen bloating or discomfort; there is no one-size-fits-all list."
    }
  };
  const SELF_CARE_ITEMS = [
    { id: "hydration", label: "Drink water through the day" },
    { id: "iron-rich-meal", label: "Add an iron-rich food to a meal" },
    { id: "light-walk", label: "Take a light walk or stretch" },
    { id: "heat-pad", label: "Use a heat pad if it feels soothing" },
    { id: "rest", label: "Make time for rest" }
  ];

  const state = {
    user: null,
    cycles: [],
    expenses: [],
    dailyLogs: [],
    selfCare: [],
    analytics: { monthlyTotals: [], categoryTotals: [] },
    averageCycleLength: 20,
    defaultCycleLength: 20,
    defaultPeriodDuration: 5,
    nextExpectedPeriodDate: null,
    shortCycleAlert: false,
    irregularCycleAlert: false,
    totalSpentThisMonth: 0,
    selectedMonthTotal: 0,
    monthlyBudget: 1000,
    preferredCurrency: "₹",
    selectedMonth: localDateValue().slice(0, 7),
    calendarMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    selectedDate: localDateValue(),
    theme: "light",
    foodCondition: "medium",
    foodPhase: null,
    foodConditionManual: false,
    foodPhaseManual: false,
    expenseCategoryFilter: "",
    expenseKeyword: ""
  };

  const byId = (id) => document.getElementById(id);
  const authScreen = byId("auth-screen");
  const landingPage = byId("landing-page");
  const trackerApp = byId("tracker-app");
  const trackerContent = byId("tracker-content");
  const loadingState = byId("loading-state");
  const authForm = byId("auth-form");
  const authMessage = byId("auth-message");
  const authName = byId("auth-name");
  const authEmail = byId("auth-email");
  const authPassword = byId("auth-password");
  const rememberMe = byId("remember-me");
  const recoveryQuestionForm = byId("recovery-question-form");
  const resetPasswordForm = byId("reset-password-form");
  const accountRecoveryForm = byId("account-recovery-form");
  const periodForm = byId("period-form");
  const expenseForm = byId("expense-form");
  let authMode = "login";
  let recoveryEmail = "";
  let authReturnFocus = null;
  let recoverySettingsLoaded = false;
  let toastTimer;

  function localDateValue(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function parseDate(value) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function dayNumber(value) {
    const date = parseDate(value);
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
  }

  function formatDate(value, options = { year: "numeric", month: "short", day: "numeric" }) {
    return parseDate(value).toLocaleDateString(undefined, options);
  }

  function formatRupees(amount) {
    return `${state.preferredCurrency}${Number(amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  async function api(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    if (!response.ok) {
      let message = `Request failed (${response.status}).`;
      try {
        const result = await response.json();
        if (result.error) message = result.error;
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }
      throw new Error(message);
    }
    return response.status === 204 ? null : response.json();
  }

  function showToast(message, type = "success") {
    const region = byId("toast-region");
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.setAttribute("role", type === "error" ? "alert" : "status");
    toast.textContent = message;
    region.replaceChildren(toast);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.remove(), 3500);
  }

  function setBusy(button, busy, label) {
    if (!button.dataset.defaultLabel) button.dataset.defaultLabel = button.textContent;
    button.disabled = busy;
    button.textContent = busy ? label : button.dataset.defaultLabel;
  }

  function showAuthMessage(message, type = "error") {
    authMessage.textContent = message;
    authMessage.className = `app-message${type === "success" ? " success" : ""}`;
    authMessage.hidden = false;
  }

  function setAuthMode(mode) {
    authMode = mode;
    const isRegister = mode === "register";
    byId("login-mode").setAttribute("aria-pressed", String(!isRegister));
    byId("register-mode").setAttribute("aria-pressed", String(isRegister));
    byId("login-mode").hidden = !isRegister;
    byId("register-mode").hidden = isRegister;
    byId("auth-mode-prompt").textContent = isRegister ? "Already have an account?" : "Need an account?";
    byId("auth-name-field").hidden = !isRegister;
    byId("recovery-fields").hidden = !isRegister;
    byId("forgot-password-link").hidden = isRegister;
    authName.required = isRegister;
    byId("auth-main").hidden = false;
    byId("reset-password-view").hidden = true;
    byId("auth-title").textContent = isRegister ? "Create an account" : "Log in";
    byId("auth-card-copy").textContent = isRegister
      ? "Start a private space for your cycle and everyday care."
      : "Welcome back. Your private tracker is ready.";
    byId("auth-submit").textContent = isRegister ? "CREATE ACCOUNT" : "LOG IN";
    byId("auth-submit").dataset.defaultLabel = byId("auth-submit").textContent;
    byId("password-hint").hidden = !isRegister;
    authPassword.autocomplete = isRegister ? "new-password" : "current-password";
    authPassword.minLength = isRegister ? 8 : 1;
    setPasswordVisibility(false);
    authMessage.hidden = true;
  }

  function showResetPasswordView() {
    authMessage.hidden = true;
    byId("auth-main").hidden = true;
    byId("reset-password-view").hidden = false;
    byId("auth-title").textContent = "Reset password";
    byId("auth-card-copy").textContent = "Recover access with the security question saved on your account.";
    recoveryEmail = authEmail.value.trim();
    byId("recovery-email").value = recoveryEmail;
    byId("recovery-question-message").hidden = true;
    byId("reset-password-message").hidden = true;
    recoveryQuestionForm.hidden = false;
    resetPasswordForm.hidden = true;
    recoveryQuestionForm.reset();
    byId("recovery-email").value = recoveryEmail;
    resetPasswordForm.reset();
  }

  function showRecoveryMessage(element, message, type = "error") {
    element.textContent = message;
    element.className = `app-message${type === "success" ? " success" : ""}`;
    element.hidden = false;
  }

  function setPasswordVisibility(visible) {
    authPassword.type = visible ? "text" : "password";
    byId("password-toggle").setAttribute("aria-pressed", String(visible));
    byId("password-toggle").setAttribute("aria-label", visible ? "Hide password" : "Show password");
    byId("password-toggle").title = visible ? "Hide password" : "Show password";
    byId("password-toggle").querySelector(".eye-open").hidden = visible;
    byId("password-toggle").querySelector(".eye-closed").hidden = !visible;
  }

  function restoreRememberedEmail() {
    try {
      const email = window.localStorage.getItem("periodTrackerRememberedEmail");
      if (email) {
        authEmail.value = email;
        rememberMe.checked = true;
      }
    } catch (error) {
      console.error("Could not read the remembered email:", error);
    }
  }

  function saveRememberedEmail(email) {
    try {
      if (rememberMe.checked) window.localStorage.setItem("periodTrackerRememberedEmail", email);
      else window.localStorage.removeItem("periodTrackerRememberedEmail");
    } catch (error) {
      console.error("Could not save the remembered email:", error);
    }
  }

  function setTheme(theme) {
    state.theme = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = state.theme;
    const nextTheme = state.theme === "dark" ? "light" : "dark";
    byId("theme-toggle").textContent = `${nextTheme[0].toUpperCase()}${nextTheme.slice(1)} mode`;
    byId("theme-toggle").setAttribute("aria-label", `Switch to ${nextTheme} mode`);
  }

  function switchView(name) {
    document.querySelectorAll(".view").forEach((view) => {
      const active = view.dataset.view === name;
      view.hidden = !active;
      view.classList.toggle("active", active);
    });
    document.querySelectorAll(".nav-item").forEach((button) => {
      const active = button.dataset.view === name;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function refreshExpenses() {
    const result = await api(`/api/expenses?month=${encodeURIComponent(state.selectedMonth)}`);
    state.expenses = result.expenses;
    state.totalSpentThisMonth = result.totalSpentThisMonth;
    state.selectedMonthTotal = result.selectedMonthTotal;
  }

  async function refreshData() {
    const [cyclesResult, settings, dailyResult, analytics, careResult] = await Promise.all([
      api("/api/cycles"),
      api("/api/settings"),
      api("/api/daily-logs"),
      api("/api/analytics"),
      api(`/api/self-care?date=${encodeURIComponent(state.selectedDate)}`)
    ]);
    state.cycles = cyclesResult.cycles;
    state.averageCycleLength = cyclesResult.averageCycleLength;
    state.nextExpectedPeriodDate = cyclesResult.nextExpectedPeriodDate;
    state.shortCycleAlert = cyclesResult.shortCycleAlert;
    state.irregularCycleAlert = cyclesResult.irregularCycleAlert;
    state.monthlyBudget = settings.monthlyBudget;
    state.defaultCycleLength = settings.defaultCycleLength;
    state.defaultPeriodDuration = settings.defaultPeriodDuration;
    state.preferredCurrency = settings.preferredCurrency;
    state.dailyLogs = dailyResult.logs;
    state.analytics = analytics;
    state.selfCare = careResult.checklist;
    setTheme(settings.theme);
    byId("monthly-budget").value = String(state.monthlyBudget);
    byId("expense-month").value = state.selectedMonth;
    byId("settings-cycle-length").value = String(state.defaultCycleLength);
    byId("settings-period-duration").value = String(state.defaultPeriodDuration);
    byId("settings-currency").value = state.preferredCurrency;
    await refreshExpenses();
    render();
  }

  async function openTracker(user) {
    state.user = user;
    recoverySettingsLoaded = false;
    byId("current-recovery-question").textContent = "Recovery settings not loaded.";
    byId("account-recovery-question").value = "";
    byId("account-recovery-answer").value = "";
    byId("account-recovery-message").hidden = true;
    if (byId("account-recovery-panel").open) loadAccountRecoverySettings();
    document.body.classList.remove("auth-visible");
    authScreen.hidden = true;
    landingPage.hidden = true;
    trackerApp.hidden = false;
    trackerContent.hidden = true;
    loadingState.hidden = false;
    byId("user-name").textContent = user.name;
    try {
      await refreshData();
    } catch (error) {
      showToast(`Could not load saved data: ${error.message}`, "error");
    } finally {
      loadingState.hidden = true;
      trackerContent.hidden = false;
    }
  }

  function showAuthScreen(message = "") {
    document.body.classList.add("auth-visible");
    trackerApp.hidden = true;
    landingPage.hidden = false;
    authScreen.hidden = false;
    byId("auth-email").focus();
    if (message) showAuthMessage(message);
  }

  function openAuthScreen(mode, trigger = document.activeElement) {
    authReturnFocus = trigger;
    setAuthMode(mode);
    document.body.classList.add("auth-visible");
    authScreen.hidden = false;
    byId(mode === "register" ? "auth-name" : "auth-email").focus();
  }

  function closeAuthScreen() {
    authScreen.hidden = true;
    document.body.classList.remove("auth-visible");
    if (authReturnFocus && authReturnFocus.isConnected) authReturnFocus.focus();
    authReturnFocus = null;
  }

  function render() {
    renderCycleSummary();
    renderCycleHistory();
    renderDashboard();
    renderCalendar();
    renderInsights();
    renderFoodGuide();
    renderSelfCare();
    renderBudget();
    renderDoctorSummary();
  }

  function renderCycleSummary() {
    const latest = state.cycles[0];
    const today = localDateValue();
    const daysUntil = state.nextExpectedPeriodDate
      ? dayNumber(state.nextExpectedPeriodDate) - dayNumber(today)
      : null;
    const cycleDay = latest ? Math.max(1, dayNumber(today) - dayNumber(latest.startDate) + 1) : null;
    let status = "Tracking normally";
    let countdown = "Add a period start date to see your estimate.";

    if (latest) {
      countdown = daysUntil > 1 ? `Your next period may start in ${daysUntil} days.`
        : daysUntil === 1 ? "Your next period may start tomorrow."
          : daysUntil === 0 ? "Your next period may start today."
            : `Your period is about ${Math.abs(daysUntil)} ${Math.abs(daysUntil) === 1 ? "day" : "days"} later than expected.`;
      if (state.shortCycleAlert || (state.cycles.length > 1 && state.averageCycleLength < 21)) {
        status = "Short cycle pattern";
      } else if (daysUntil < 0) {
        status = "Period may be late";
      } else if (daysUntil <= 5) {
        status = "Period expected soon";
      }
      countdown += ` Current cycle day: ${cycleDay}.`;
    }

    byId("cycle-status").textContent = status;
    byId("cycle-countdown").textContent = countdown;
    byId("average-cycle").textContent = `${state.averageCycleLength} days`;
    byId("next-period-date").textContent = state.nextExpectedPeriodDate
      ? formatDate(state.nextExpectedPeriodDate, { month: "short", day: "numeric", year: "numeric" })
      : "Not available";
    byId("last-period").textContent = latest ? formatDate(latest.startDate) : "Not logged";
  }

  function getCurrentPhase() {
    const latest = state.cycles[0];
    if (!latest) return { phase: "follicular", day: null };
    const day = Math.max(1, dayNumber(localDateValue()) - dayNumber(latest.startDate) + 1);
    const ovulationDay = Math.max(1, state.averageCycleLength - 14);
    if (day <= state.defaultPeriodDuration) return { phase: "menstrual", day };
    if (day >= ovulationDay - 1 && day <= ovulationDay + 1) return { phase: "ovulation", day };
    if (day > ovulationDay + 1) return { phase: "luteal", day };
    return { phase: "follicular", day };
  }

  function renderDashboard() {
    const today = localDateValue();
    const nextDate = state.nextExpectedPeriodDate;
    const daysUntil = nextDate ? dayNumber(nextDate) - dayNumber(today) : null;
    const phase = getCurrentPhase();
    const tips = {
      menstrual: "Take it gently: warmth, hydration, and rest can support comfort.",
      follicular: "A good time for steady meals and movement that feels comfortable.",
      ovulation: "Keep water nearby and notice how your energy and body feel.",
      luteal: "Regular meals, rest, and gentle movement can support everyday comfort."
    };
    byId("dashboard-today").textContent = formatDate(today);
    byId("dashboard-countdown").textContent = !state.cycles.length
      ? "Log a period to see your estimate"
      : daysUntil < 0
        ? `Your period may be ${Math.abs(daysUntil)} ${Math.abs(daysUntil) === 1 ? "day" : "days"} late`
        : daysUntil === 0
          ? "Next period estimated today"
          : `Next period estimated in ${daysUntil} ${daysUntil === 1 ? "day" : "days"}`;
    byId("phase-badge").textContent = `${phase.phase[0].toUpperCase()}${phase.phase.slice(1)} phase${phase.day ? ` · Day ${phase.day}` : ""}`;
    byId("phase-tip").textContent = tips[phase.phase];
    byId("dashboard-average-cycle").textContent = `${state.averageCycleLength} days`;
    const durations = state.cycles.map((cycle) => {
      if (cycle.endDate) return dayNumber(cycle.endDate) - dayNumber(cycle.startDate) + 1;
      return Number(cycle.durationDays) || 0;
    }).filter((duration) => duration > 0);
    const averageDuration = durations.length
      ? Math.round(durations.reduce((sum, duration) => sum + duration, 0) / durations.length)
      : state.defaultPeriodDuration;
    byId("dashboard-average-period").textContent = durations.length ? `${averageDuration} days` : `~${averageDuration} days`;
    const regularity = daysUntil < 0 ? "Late"
      : state.irregularCycleAlert || state.shortCycleAlert ? "Irregular"
        : "Regular";
    byId("dashboard-regularity").textContent = state.cycles.length > 1 ? regularity : "Building history";
    const banner = byId("reminder-banner");
    const reminders = [];
    if (nextDate && daysUntil >= 0 && daysUntil <= 5) reminders.push(`Your next period is estimated ${daysUntil === 0 ? "today" : `in ${daysUntil} days`}.`);
    if (nextDate && daysUntil < 0) reminders.push(`Your period estimate was ${Math.abs(daysUntil)} days ago. Predictions can vary.`);
    const lastSupplies = state.expenses.find((expense) => /sanitary pads|menstrual cup/i.test(expense.category));
    if (nextDate && daysUntil >= 0 && daysUntil <= 7 &&
        (!lastSupplies || dayNumber(today) - dayNumber(lastSupplies.expenseDate) > 25)) {
      reminders.push("Check your period supplies; your estimate is coming up.");
    }
    banner.textContent = reminders.join(" ");
    banner.hidden = reminders.length === 0;
  }

  function cycleEndDay(cycle) {
    if (cycle.endDate) return dayNumber(cycle.endDate);
    const duration = Number(cycle.durationDays) || state.defaultPeriodDuration;
    return dayNumber(cycle.startDate) + Math.max(1, duration) - 1;
  }

  function renderCalendar() {
    const monthStart = new Date(state.calendarMonth.getFullYear(), state.calendarMonth.getMonth(), 1);
    byId("calendar-month-label").textContent = monthStart.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const firstCell = new Date(monthStart);
    firstCell.setDate(1 - monthStart.getDay());
    const today = localDateValue();
    const logByDate = new Map(state.dailyLogs.map((log) => [log.logDate, log]));
    const predictedStarts = state.nextExpectedPeriodDate ? [state.nextExpectedPeriodDate] : [];
    const container = byId("cycle-calendar");
    container.replaceChildren();
    for (let index = 0; index < 42; index += 1) {
      const date = new Date(firstCell);
      date.setDate(firstCell.getDate() + index);
      const value = localDateValue(date);
      const dayIndex = dayNumber(value);
      const inMonth = date.getMonth() === monthStart.getMonth();
      const cycle = state.cycles.find((item) => dayIndex >= dayNumber(item.startDate) && dayIndex <= cycleEndDay(item));
      const log = logByDate.get(value);
      const predicted = predictedStarts.some((start) => {
        const distance = dayIndex - dayNumber(start);
        return distance >= 0 && distance < state.defaultPeriodDuration;
      });
      const fertile = predictedStarts.some((start) => {
        const ovulation = dayNumber(start) - 14;
        return dayIndex >= ovulation - 4 && dayIndex <= ovulation;
      });
      const cell = document.createElement("button");
      cell.type = "button";
      cell.dataset.date = value;
      cell.className = `calendar-day${inMonth ? "" : " outside-month"}${value === today ? " today" : ""}${value === state.selectedDate ? " selected" : ""}${cycle || (log && log.flowIntensity) ? " has-flow" : ""}${predicted ? " is-predicted" : ""}${fertile ? " is-fertile" : ""}${log && (log.symptoms.length || log.mood) ? " has-symptom" : ""}`;
      cell.setAttribute("role", "gridcell");
      const labelBits = [formatDate(value), cycle ? "logged period" : "", log && log.flowIntensity ? `${log.flowIntensity} flow` : "", predicted ? "predicted period" : "", fertile ? "estimated fertile window" : "", log && log.symptoms.length ? "symptoms logged" : ""].filter(Boolean);
      cell.setAttribute("aria-label", labelBits.join(", "));
      const number = document.createElement("span");
      number.className = "calendar-day-number";
      number.textContent = String(date.getDate());
      cell.appendChild(number);
      if (cycle || (log && log.flowIntensity)) {
        const dot = document.createElement("i");
        dot.className = `flow-dot flow-${String(log && log.flowIntensity || cycle.flow).toLowerCase()}`;
        dot.setAttribute("aria-hidden", "true");
        cell.appendChild(dot);
      }
      if (log && (log.symptoms.length || log.mood)) {
        const symptomDot = document.createElement("i");
        symptomDot.className = "symptom-dot";
        symptomDot.setAttribute("aria-hidden", "true");
        cell.appendChild(symptomDot);
      }
      container.appendChild(cell);
    }
  }

  function renderInsights() {
    const symptoms = new Map();
    state.dailyLogs.forEach((log) => log.symptoms.forEach((symptom) => symptoms.set(symptom, (symptoms.get(symptom) || 0) + 1)));
    const symptomSummary = [...symptoms.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    const painLogs = state.dailyLogs.filter((log) => Number.isFinite(log.painLevel));
    const averagePain = painLogs.length
      ? (painLogs.reduce((sum, log) => sum + log.painLevel, 0) / painLogs.length).toFixed(1)
      : "—";
    const moods = new Map();
    state.dailyLogs.forEach((log) => { if (log.mood) moods.set(log.mood, (moods.get(log.mood) || 0) + 1); });
    const commonMood = [...moods.entries()].sort((a, b) => b[1] - a[1])[0];
    const stats = [
      ["Most common symptoms", symptomSummary.length ? symptomSummary.map(([name, count]) => `${name} (${count})`).join(", ") : "Add daily logs to discover patterns"],
      ["Average pain", painLogs.length ? `${averagePain} / 5` : "No pain logs yet"],
      ["Most logged mood", commonMood ? commonMood[0] : "No mood logs yet"]
    ];
    const container = byId("cycle-insights");
    container.replaceChildren();
    stats.forEach(([label, value]) => {
      const item = document.createElement("div");
      item.className = "insight-item";
      const name = document.createElement("span");
      name.className = "subtle";
      name.textContent = label;
      const detail = document.createElement("strong");
      detail.textContent = value;
      item.append(name, detail);
      container.appendChild(item);
    });
  }

  function createActionButton(label, action, id, extraClass = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `text-button${extraClass ? ` ${extraClass}` : ""}`;
    button.dataset.action = action;
    button.dataset.id = String(id);
    button.textContent = label;
    return button;
  }

  function renderCycleHistory() {
    const container = byId("cycle-history");
    container.replaceChildren();
    if (!state.cycles.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Your saved period dates will appear here.";
      container.appendChild(empty);
      return;
    }

    state.cycles.forEach((cycle) => {
      const row = document.createElement("article");
      row.className = "entry-row";
      const details = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = formatDate(cycle.startDate);
      const description = document.createElement("p");
      description.className = "subtle";
      description.textContent = `${cycle.flow} flow${cycle.durationDays ? ` · ${cycle.durationDays} days` : ""}${cycle.notes ? ` · ${cycle.notes}` : ""}`;
      details.append(title, description);
      const actions = document.createElement("div");
      actions.className = "entry-actions";
      actions.append(
        createActionButton("Edit", "edit-cycle", cycle.id),
        createActionButton("Delete", "delete-cycle", cycle.id, "danger-text")
      );
      row.append(details, actions);
      container.appendChild(row);
    });
  }

  function getAutomaticFoodCondition() {
    if (state.nextExpectedPeriodDate && state.nextExpectedPeriodDate < localDateValue()) return "late";
    if (state.cycles.length > 1 && state.averageCycleLength < 21) return "short";
    const recentLog = state.dailyLogs.find((log) => log.logDate === localDateValue());
    if (recentLog && recentLog.symptoms.some((symptom) => ["Cramps", "Fatigue", "Headache"].includes(symptom))) return "heavy";
    if (recentLog && recentLog.symptoms.some((symptom) => ["Bloating", "Mood Swings"].includes(symptom))) return "medium";
    return state.cycles[0] && state.cycles[0].flow === "Heavy" ? "heavy" : "medium";
  }

  function renderFoodGuide() {
    const automatic = getAutomaticFoodCondition();
    const selectedCondition = state.foodConditionManual && FOOD_GUIDE[state.foodCondition] ? state.foodCondition : automatic;
    const selectedPhase = state.foodPhaseManual && PHASE_GUIDE[state.foodPhase] ? state.foodPhase : getCurrentPhase().phase;
    const showPhaseGuide = state.foodPhaseManual || (!state.foodConditionManual && automatic === "medium");
    const matchReason = automatic === "late" ? "a late estimate"
      : automatic === "short" ? "your shorter cycle pattern"
        : state.dailyLogs.find((log) => log.logDate === localDateValue())?.symptoms.length ? "today's symptoms"
          : "your latest flow";
    byId("food-current-match").textContent = `Suggested support based on ${matchReason}. Current phase: ${PHASE_GUIDE[getCurrentPhase().phase].label}.`;
    document.querySelectorAll("[data-food-condition], [data-food-phase]").forEach((button) => {
      const active = button.dataset.foodCondition
        ? !showPhaseGuide && button.dataset.foodCondition === selectedCondition
        : showPhaseGuide && button.dataset.foodPhase === selectedPhase;
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
    });

    const guide = showPhaseGuide ? PHASE_GUIDE[selectedPhase] : FOOD_GUIDE[selectedCondition];
    const container = byId("food-guide-content");
    container.replaceChildren();
    const panel = document.createElement("section");
    panel.className = "food-guide-panel";
    const heading = document.createElement("h2");
    heading.textContent = guide.title;
    panel.appendChild(heading);
    if (guide.intro) {
      const intro = document.createElement("p");
      intro.className = "subtle";
      intro.textContent = guide.intro;
      panel.appendChild(intro);
    }
    guide.groups.forEach((group) => {
      const groupElement = document.createElement("section");
      groupElement.className = "food-group";
      const groupHeading = document.createElement("h3");
      groupHeading.textContent = group.heading;
      const text = document.createElement("p");
      text.textContent = group.items;
      groupElement.append(groupHeading, text);
      panel.appendChild(groupElement);
    });
    if (guide.note) {
      const note = document.createElement("p");
      note.className = "food-note";
      note.textContent = guide.note;
      panel.appendChild(note);
    }
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "text-button food-avoid-toggle";
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = "Foods to avoid / limit";
    const avoid = document.createElement("p");
    avoid.className = "food-avoid-panel";
    avoid.hidden = true;
    avoid.textContent = guide.avoid;
    toggle.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(expanded));
      toggle.textContent = expanded ? "Hide foods to avoid / limit" : "Foods to avoid / limit";
      avoid.hidden = !expanded;
    });
    panel.append(toggle, avoid);
    container.appendChild(panel);
  }

  function renderSelfCare() {
    byId("self-care-date-label").textContent = formatDate(state.selectedDate);
    const container = byId("self-care-checklist");
    container.replaceChildren();
    SELF_CARE_ITEMS.forEach((item) => {
      const label = document.createElement("label");
      label.className = "checkbox-line";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = item.id;
      checkbox.checked = state.selfCare.includes(item.id);
      checkbox.addEventListener("change", saveSelfCare);
      const text = document.createElement("span");
      text.textContent = item.label;
      label.append(checkbox, text);
      container.appendChild(label);
    });
  }

  function renderBudget() {
    const total = state.selectedMonthTotal;
    const budget = state.monthlyBudget;
    const ratio = budget > 0 ? total / budget : (total > 0 ? 1 : 0);
    const percent = Math.round(ratio * 100);
    const monthDate = parseDate(`${state.selectedMonth}-01`);
    byId("budget-month-title").textContent = monthDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    document.querySelector('label[for="monthly-budget"]').textContent = `Monthly budget (${state.preferredCurrency})`;
    document.querySelector('label[for="amount"]').textContent = `Amount (${state.preferredCurrency})`;
    byId("monthly-spent").textContent = formatRupees(total);
    byId("budget-progress").setAttribute("aria-valuenow", String(Math.min(percent, 100)));
    byId("budget-progress").setAttribute("aria-valuetext", `${formatRupees(total)} spent of ${formatRupees(budget)} budget`);
    byId("budget-fill").style.width = `${Math.min(percent, 100)}%`;
    byId("budget-fill").className = `budget-fill${ratio >= 1 ? " over" : ratio >= 0.8 ? " near" : ""}`;
    byId("budget-message").textContent = budget === 0
      ? total ? "No monthly budget is set." : "Set a budget to track your spending."
        : ratio >= 1 ? `Over budget by ${formatRupees(total - budget)}.`
          : ratio >= 0.8 ? `${formatRupees(budget - total)} remaining. You're nearing your monthly budget.`
          : `${formatRupees(budget - total)} remaining this month.`;

    const container = byId("expense-history");
    container.replaceChildren();
    const expenses = state.expenses.filter((expense) => expense.expenseDate.slice(0, 7) === state.selectedMonth)
      .filter((expense) => !state.expenseCategoryFilter || expense.category === state.expenseCategoryFilter)
      .filter((expense) => !state.expenseKeyword ||
        `${expense.category} ${expense.notes}`.toLowerCase().includes(state.expenseKeyword.toLowerCase()));
    if (!expenses.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No costs recorded for this month.";
      container.appendChild(empty);
      renderAnalytics();
      return;
    }
    expenses.forEach((expense) => {
      const row = document.createElement("article");
      row.className = "entry-row";
      const details = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = expense.category;
      const description = document.createElement("p");
      description.className = "subtle";
      description.textContent = `${formatDate(expense.expenseDate)}${expense.notes ? ` · ${expense.notes}` : ""}`;
      details.append(title, description);
      const actions = document.createElement("div");
      actions.className = "entry-actions";
      const amount = document.createElement("strong");
      amount.className = "expense-amount";
      amount.textContent = formatRupees(expense.amount);
      actions.append(
        amount,
        createActionButton("Edit", "edit-expense", expense.id),
        createActionButton("Delete", "delete-expense", expense.id, "danger-text")
      );
      row.append(details, actions);
      container.appendChild(row);
    });
    renderAnalytics();
  }

  function renderAnalytics() {
    const bars = byId("monthly-spending-chart");
    bars.replaceChildren();
    const max = Math.max(1, ...state.analytics.monthlyTotals.map((item) => item.amount));
    const chart = document.createElement("div");
    chart.className = "monthly-bars";
    state.analytics.monthlyTotals.forEach((item) => {
      const column = document.createElement("div");
      column.className = "month-bar-column";
      const value = document.createElement("span");
      value.className = "chart-value";
      value.textContent = item.amount ? formatRupees(item.amount) : "—";
      const track = document.createElement("div");
      track.className = "month-bar-track";
      const fill = document.createElement("i");
      fill.style.height = `${item.amount ? Math.max(5, item.amount / max * 100) : 0}%`;
      fill.title = `${item.month}: ${formatRupees(item.amount)}`;
      track.appendChild(fill);
      const label = document.createElement("span");
      label.textContent = parseDate(`${item.month}-01`).toLocaleDateString(undefined, { month: "short" });
      column.append(value, track, label);
      chart.appendChild(column);
    });
    bars.appendChild(chart);
    const categories = byId("category-breakdown-chart");
    categories.replaceChildren();
    if (!state.analytics.categoryTotals.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "Add expenses to see your category breakdown.";
      categories.appendChild(empty);
      return;
    }
    const total = state.analytics.categoryTotals.reduce((sum, item) => sum + item.amount, 0);
    const list = document.createElement("div");
    list.className = "category-bars";
    state.analytics.categoryTotals.slice(0, 6).forEach((item) => {
      const row = document.createElement("div");
      row.className = "category-bar-row";
      const label = document.createElement("span");
      label.textContent = item.category;
      const amount = document.createElement("strong");
      amount.textContent = formatRupees(item.amount);
      const track = document.createElement("div");
      track.className = "category-track";
      const fill = document.createElement("i");
      fill.style.width = `${item.amount / total * 100}%`;
      track.appendChild(fill);
      row.append(label, amount, track);
      list.appendChild(row);
    });
    categories.appendChild(list);
  }

  function renderDoctorSummary() {
    byId("report-owner").textContent = `Prepared for ${state.user.name} · ${formatDate(localDateValue())}`;
    const cycleGaps = [];
    const chronological = state.cycles.slice().reverse();
    for (let index = 1; index < chronological.length; index += 1) {
      cycleGaps.push(dayNumber(chronological[index].startDate) - dayNumber(chronological[index - 1].startDate));
    }
    const range = cycleGaps.length ? `${Math.min(...cycleGaps)}–${Math.max(...cycleGaps)} days` : "not enough history";
    const heavyFlag = state.cycles.some((cycle) => cycle.flow === "Heavy") ? "Heavy flow logged" : "No heavy flow flagged";
    const lateFlag = state.nextExpectedPeriodDate && state.nextExpectedPeriodDate < localDateValue() ? "Period estimate is late" : "No late estimate";
    byId("report-cycle-overview").textContent =
      `Average cycle length: ${state.averageCycleLength} days (observed range: ${range}). ` +
      `Next expected period: ${state.nextExpectedPeriodDate ? formatDate(state.nextExpectedPeriodDate) : "not available"}. ` +
      `${heavyFlag}; ${lateFlag}.`;
    const cycleList = byId("doctor-cycle-list");
    cycleList.replaceChildren();
    if (!state.cycles.length) {
      cycleList.textContent = "No period starts have been logged.";
    } else {
      const table = document.createElement("table");
      table.className = "doctor-table";
      const head = document.createElement("thead");
      const headerRow = document.createElement("tr");
      ["Start date", "End date", "Duration", "Flow"].forEach((label) => {
        const cell = document.createElement("th");
        cell.textContent = label;
        headerRow.appendChild(cell);
      });
      head.appendChild(headerRow);
      const body = document.createElement("tbody");
      state.cycles.slice(0, 6).forEach((cycle) => {
        const row = document.createElement("tr");
        const values = [
          formatDate(cycle.startDate),
          cycle.endDate ? formatDate(cycle.endDate) : "Not logged",
          cycle.durationDays ? `${cycle.durationDays} days` : "Not logged",
          cycle.flow
        ];
        values.forEach((value) => {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.appendChild(cell);
        });
        body.appendChild(row);
      });
      table.append(head, body);
      cycleList.appendChild(table);
    }
    const symptomCounts = new Map();
    state.dailyLogs.forEach((log) => log.symptoms.forEach((symptom) =>
      symptomCounts.set(symptom, (symptomCounts.get(symptom) || 0) + 1)));
    const symptomsLine = document.createElement("p");
    const commonSymptoms = [...symptomCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    symptomsLine.textContent = `Symptom summary: ${commonSymptoms.length
      ? commonSymptoms.map(([symptom, count]) => `${symptom} (${count})`).join(", ")
      : "no daily symptoms recorded"}.`;
    cycleList.appendChild(symptomsLine);
    byId("report-expense-total").textContent = `Spending this month: ${formatRupees(state.totalSpentThisMonth)}.`;
    const expenseList = byId("doctor-expense-list");
    expenseList.replaceChildren();
    if (!state.expenses.length) {
      expenseList.textContent = "No period-related expenses have been logged.";
    } else {
      state.expenses.forEach((expense) => {
        const line = document.createElement("p");
        line.textContent = `${formatDate(expense.expenseDate)} · ${expense.category} · ${formatRupees(expense.amount)}${expense.notes ? ` · ${expense.notes}` : ""}`;
        expenseList.appendChild(line);
      });
    }
  }

  function resetPeriodForm() {
    periodForm.reset();
    byId("period-id").value = "";
    byId("period-date").value = localDateValue();
    byId("period-end-date").value = "";
    byId("period-form-title").textContent = "Log a period";
    byId("period-submit").textContent = "Save period";
    byId("period-cancel").hidden = true;
  }

  function editCycle(id) {
    const cycle = state.cycles.find((item) => item.id === id);
    if (!cycle) return;
    switchView("periods");
    byId("period-id").value = String(cycle.id);
    byId("period-date").value = cycle.startDate;
    byId("period-end-date").value = cycle.endDate || "";
    byId("flow").value = cycle.flow;
    byId("period-notes").value = cycle.notes || "";
    byId("period-form-title").textContent = "Edit period";
    byId("period-submit").textContent = "Update period";
    byId("period-cancel").hidden = false;
    byId("period-form").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function savePeriod(event) {
    event.preventDefault();
    if (!periodForm.reportValidity()) return;
    const id = byId("period-id").value;
    const existing = state.cycles.find((cycle) => String(cycle.id) === id);
    const body = {
      startDate: byId("period-date").value,
      endDate: byId("period-end-date").value || null,
      flow: byId("flow").value,
      notes: byId("period-notes").value.trim(),
      durationDays: existing ? existing.durationDays : null,
      painLevel: existing ? existing.painLevel : "None",
      symptoms: existing ? existing.symptoms : []
    };
    const button = byId("period-submit");
    setBusy(button, true, "Saving…");
    try {
      await api(id ? `/api/cycles/${id}` : "/api/cycles", {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(body)
      });
      resetPeriodForm();
      await refreshData();
      showToast(id ? "Period updated." : "Period saved.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setBusy(button, false, id ? "Update period" : "Save period");
    }
  }

  async function saveExpense(event) {
    event.preventDefault();
    if (!expenseForm.reportValidity()) return;
    const id = byId("expense-id").value;
    const body = {
      expenseDate: byId("expense-date").value,
      category: byId("category").value,
      amount: Number(byId("amount").value),
      notes: byId("expense-note").value.trim()
    };
    const button = byId("expense-submit");
    setBusy(button, true, "Saving…");
    try {
      await api(id ? `/api/expenses/${id}` : "/api/expenses", {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(body)
      });
      state.selectedMonth = body.expenseDate.slice(0, 7);
      byId("expense-month").value = state.selectedMonth;
      resetExpenseForm();
      await refreshData();
      showToast(id ? "Expense updated." : "Expense saved.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setBusy(button, false, id ? "Update expense" : "Save expense");
    }
  }

  function resetExpenseForm() {
    expenseForm.reset();
    byId("expense-id").value = "";
    byId("expense-date").value = localDateValue();
    byId("expense-form-title").textContent = "Add expense";
    byId("expense-submit").textContent = "Save expense";
    byId("cancel-expense-edit").hidden = true;
  }

  function editExpense(id) {
    const expense = state.expenses.find((item) => item.id === id);
    if (!expense) return;
    switchView("budget");
    byId("expense-id").value = String(expense.id);
    byId("expense-date").value = expense.expenseDate;
    byId("category").value = expense.category;
    byId("amount").value = String(expense.amount);
    byId("expense-note").value = expense.notes || "";
    byId("expense-form-title").textContent = "Edit expense";
    byId("expense-submit").textContent = "Update expense";
    byId("cancel-expense-edit").hidden = false;
    expenseForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function deleteEntry(endpoint, label) {
    if (!window.confirm(`Delete ${label}? This can't be undone.`)) return;
    try {
      await api(endpoint, { method: "DELETE" });
      await refreshData();
      showToast(`${label[0].toUpperCase()}${label.slice(1)} deleted.`);
    } catch (error) {
      showToast(error.message, "error");
    }
  }

  async function saveMonthlyBudget() {
    const amount = Number(byId("monthly-budget").value);
    if (!Number.isFinite(amount) || amount < 0) {
      showToast("Enter a zero or positive monthly budget.", "error");
      byId("monthly-budget").value = String(state.monthlyBudget);
      return;
    }
    try {
      const settings = await api("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ monthlyBudget: amount })
      });
      state.monthlyBudget = settings.monthlyBudget;
      renderBudget();
      showToast("Monthly budget saved.");
    } catch (error) {
      byId("monthly-budget").value = String(state.monthlyBudget);
      showToast(error.message, "error");
    }
  }

  async function loadSelectedDate(date) {
    state.selectedDate = date;
    byId("daily-log-date").value = date;
    byId("daily-entry-title").textContent = date === localDateValue() ? "Today's check-in" : `Check-in · ${formatDate(date)}`;
    const existing = state.dailyLogs.find((log) => log.logDate === date);
    byId("daily-flow").value = existing?.flowIntensity || "";
    byId("daily-period-end").value = existing?.periodEndDate || "";
    byId("daily-mood").value = existing?.mood || "";
    byId("daily-energy").value = existing?.energyLevel ?? "";
    byId("daily-pain").value = String(existing?.painLevel ?? 0);
    byId("daily-water").value = String(existing?.waterGlasses ?? 0);
    byId("daily-sleep").value = existing?.sleepHours ?? "";
    byId("daily-medication").checked = Boolean(existing?.medicationTaken);
    byId("daily-notes").value = existing?.notes || "";
    document.querySelectorAll('input[name="daily-symptom"]').forEach((checkbox) => {
      checkbox.checked = Boolean(existing?.symptoms.includes(checkbox.value));
    });
    const care = await api(`/api/self-care?date=${encodeURIComponent(date)}`);
    state.selfCare = care.checklist;
    renderSelfCare();
    renderCalendar();
  }

  async function saveDailyLog(event) {
    event.preventDefault();
    const date = byId("daily-log-date").value;
    const body = {
      mood: byId("daily-mood").value,
      energyLevel: byId("daily-energy").value ? Number(byId("daily-energy").value) : null,
      painLevel: Number(byId("daily-pain").value),
      waterGlasses: Number(byId("daily-water").value),
      sleepHours: byId("daily-sleep").value ? Number(byId("daily-sleep").value) : null,
      symptoms: [...document.querySelectorAll('input[name="daily-symptom"]:checked')].map((checkbox) => checkbox.value),
      medicationTaken: byId("daily-medication").checked,
      notes: byId("daily-notes").value.trim(),
      flowIntensity: byId("daily-flow").value,
      periodEndDate: byId("daily-period-end").value || null
    };
    const button = byId("daily-log-submit");
    setBusy(button, true, "Saving…");
    try {
      await api(`/api/daily-logs/${encodeURIComponent(date)}`, { method: "PUT", body: JSON.stringify(body) });
      if (body.flowIntensity || body.periodEndDate) {
        const cycleForDate = state.cycles.find((cycle) =>
          dayNumber(date) >= dayNumber(cycle.startDate) &&
          dayNumber(date) <= (cycle.endDate ? dayNumber(cycle.endDate) : dayNumber(cycle.startDate) + 14)
        );
        if (cycleForDate) {
          await api(`/api/cycles/${cycleForDate.id}`, {
            method: "PUT",
            body: JSON.stringify({
              startDate: cycleForDate.startDate,
              endDate: body.periodEndDate || cycleForDate.endDate || null,
              flow: body.flowIntensity
                ? (body.flowIntensity === "Spotting" ? "Light" : body.flowIntensity)
                : cycleForDate.flow,
              notes: cycleForDate.notes || "",
              durationDays: cycleForDate.durationDays,
              painLevel: cycleForDate.painLevel || "None",
              symptoms: cycleForDate.symptoms || []
            })
          });
        } else if (body.flowIntensity) {
          await api("/api/cycles", {
            method: "POST",
            body: JSON.stringify({
              startDate: date,
              endDate: body.periodEndDate,
              flow: body.flowIntensity === "Spotting" ? "Light" : body.flowIntensity,
              notes: "",
              painLevel: "None",
              symptoms: []
            })
          });
        }
      }
      await refreshData();
      await loadSelectedDate(date);
      renderDashboard();
      renderCalendar();
      renderInsights();
      showToast("Daily check-in saved.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setBusy(button, false, "Save daily log");
    }
  }

  async function saveSelfCare() {
    const checklist = [...byId("self-care-checklist").querySelectorAll('input[type="checkbox"]:checked')]
      .map((checkbox) => checkbox.value);
    try {
      const saved = await api("/api/self-care", {
        method: "PUT",
        body: JSON.stringify({ logDate: state.selectedDate, checklist })
      });
      state.selfCare = saved.checklist;
      showToast("Self-care checklist saved.");
    } catch (error) {
      showToast(error.message, "error");
      renderSelfCare();
    }
  }

  function downloadBlob(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  function csvCell(value) {
    const text = String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
  }

  function exportExpenseCsv() {
    const lines = [["Date", "Category", "Amount", "Notes"].map(csvCell).join(",")];
    state.expenses.filter((expense) => expense.expenseDate.slice(0, 7) === state.selectedMonth)
      .filter((expense) => !state.expenseCategoryFilter || expense.category === state.expenseCategoryFilter)
      .filter((expense) => !state.expenseKeyword ||
        `${expense.category} ${expense.notes}`.toLowerCase().includes(state.expenseKeyword.toLowerCase()))
      .forEach((expense) => lines.push([expense.expenseDate, expense.category, expense.amount, expense.notes].map(csvCell).join(",")));
    downloadBlob("cycle-care-expenses.csv", `\uFEFF${lines.join("\r\n")}`, "text/csv;charset=utf-8");
  }

  async function exportFullCsv() {
    let backup;
    try {
      backup = await api("/api/export/json");
    } catch (error) {
      showToast(error.message, "error");
      return;
    }
    const lines = [["Record type", "Date", "Details", "Value", "Notes"].map(csvCell).join(",")];
    backup.cycles.forEach((cycle) => lines.push([
      "Period", cycle.startDate, `${cycle.flow} flow${cycle.endDate ? `; ended ${cycle.endDate}` : ""}`,
      cycle.durationDays || "", cycle.notes
    ].map(csvCell).join(",")));
    backup.expenses.forEach((expense) => lines.push([
      "Expense", expense.expenseDate, expense.category, expense.amount, expense.notes
    ].map(csvCell).join(",")));
    backup.dailyLogs.forEach((log) => lines.push([
      "Daily health", log.logDate,
      `Mood: ${log.mood}; Energy: ${log.energyLevel ?? ""}; Pain: ${log.painLevel}; Water: ${log.waterGlasses}; Sleep: ${log.sleepHours ?? ""}; Flow: ${log.flowIntensity}; Medication: ${log.medicationTaken}`,
      log.symptoms.join("; "), log.notes
    ].map(csvCell).join(",")));
    backup.selfCare.forEach((item) => lines.push([
      "Self-care", item.logDate, item.checklist.join("; "), "", ""
    ].map(csvCell).join(",")));
    lines.push(["Settings", "", `Cycle ${backup.settings.defaultCycleLength} days; period ${backup.settings.defaultPeriodDuration} days; budget ${backup.settings.monthlyBudget} ${backup.settings.preferredCurrency}`, "", ""].map(csvCell).join(","));
    downloadBlob("cycle-care-full-export.csv", `\uFEFF${lines.join("\r\n")}`, "text/csv;charset=utf-8");
  }

  async function exportFullJson() {
    try {
      const response = await fetch("/api/export/json");
      if (!response.ok) throw new Error(`Backup request failed (${response.status}).`);
      downloadBlob("cycle-care-backup.json", await response.text(), "application/json;charset=utf-8");
    } catch (error) {
      showToast(error.message, "error");
    }
  }

  async function saveTrackerSettings(event) {
    event.preventDefault();
    const body = {
      defaultCycleLength: Number(byId("settings-cycle-length").value),
      defaultPeriodDuration: Number(byId("settings-period-duration").value),
      preferredCurrency: byId("settings-currency").value.trim()
    };
    try {
      const settings = await api("/api/settings", { method: "PUT", body: JSON.stringify(body) });
      state.defaultCycleLength = settings.defaultCycleLength;
      state.defaultPeriodDuration = settings.defaultPeriodDuration;
      state.preferredCurrency = settings.preferredCurrency;
      if (state.cycles.length < 2) state.averageCycleLength = settings.defaultCycleLength;
      render();
      showToast("Cycle settings saved.");
    } catch (error) {
      showToast(error.message, "error");
    }
  }

  async function loadAccountRecoverySettings() {
    try {
      const result = await api("/api/auth/recovery-question");
      const questionSelect = byId("account-recovery-question");
      questionSelect.value = result.recoveryQuestion || "";
      byId("current-recovery-question").textContent = result.recoveryQuestion
        ? `Current question: ${result.recoveryQuestion}`
        : "No recovery question is set for this account yet.";
      recoverySettingsLoaded = true;
    } catch (error) {
      byId("current-recovery-question").textContent = error.message;
      recoverySettingsLoaded = false;
    }
  }

  async function saveAccountRecoverySettings(event) {
    event.preventDefault();
    if (!accountRecoveryForm.reportValidity()) return;
    const answer = byId("account-recovery-answer").value.trim();
    if (!answer) {
      showRecoveryMessage(byId("account-recovery-message"), "Enter a non-empty security answer.");
      return;
    }
    const button = byId("account-recovery-submit");
    setBusy(button, true, "Saving…");
    try {
      const result = await api("/api/auth/recovery-question", {
        method: "PUT",
        body: JSON.stringify({
          recoveryQuestion: byId("account-recovery-question").value,
          recoveryAnswer: answer
        })
      });
      accountRecoveryForm.reset();
      byId("account-recovery-question").value = result.recoveryQuestion;
      byId("current-recovery-question").textContent = `Current question: ${result.recoveryQuestion}`;
      recoverySettingsLoaded = true;
      showRecoveryMessage(byId("account-recovery-message"), "Recovery details saved.", "success");
    } catch (error) {
      showRecoveryMessage(byId("account-recovery-message"), error.message);
    } finally {
      setBusy(button, false, "Save recovery details");
    }
  }

  byId("login-mode").addEventListener("click", () => setAuthMode("login"));
  byId("register-mode").addEventListener("click", () => setAuthMode("register"));
  byId("password-toggle").addEventListener("click", () => {
    setPasswordVisibility(authPassword.type === "password");
  });
  rememberMe.addEventListener("change", () => {
    if (!rememberMe.checked) saveRememberedEmail("");
  });
  const authSubmit = byId("auth-submit");
  const bounceAuthSubmit = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    authSubmit.classList.remove("auth-bounce");
    void authSubmit.offsetWidth;
    authSubmit.classList.add("auth-bounce");
  };
  authSubmit.addEventListener("pointerup", bounceAuthSubmit);
  authSubmit.addEventListener("click", (event) => {
    if (event.detail === 0) bounceAuthSubmit();
  });
  authSubmit.addEventListener("animationend", () => authSubmit.classList.remove("auth-bounce"));
  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!authForm.reportValidity()) return;
    authMessage.hidden = true;
    const recoveryQuestion = byId("register-recovery-question").value;
    const recoveryAnswer = byId("register-recovery-answer").value.trim();
    if (authMode === "register" && Boolean(recoveryQuestion) !== Boolean(recoveryAnswer)) {
      showAuthMessage("Choose both a security question and answer, or leave both blank.");
      return;
    }
    const button = byId("auth-submit");
    setBusy(button, true, authMode === "register" ? "CREATING ACCOUNT…" : "SIGNING IN…");
    const body = { email: authEmail.value.trim(), password: authPassword.value };
    if (authMode === "register") {
      body.name = authName.value.trim();
      body.recoveryQuestion = recoveryQuestion;
      body.recoveryAnswer = recoveryAnswer;
    }
    try {
      const result = await api(`/api/auth/${authMode}`, { method: "POST", body: JSON.stringify(body) });
      saveRememberedEmail(body.email);
      authForm.reset();
      await openTracker(result.user);
    } catch (error) {
      showAuthMessage(error.message);
    } finally {
      setBusy(button, false, authMode === "register" ? "CREATE ACCOUNT" : "LOG IN");
    }
  });

  byId("forgot-password-link").addEventListener("click", (event) => {
    event.preventDefault();
    showResetPasswordView();
  });
  byId("reset-back").addEventListener("click", () => {
    recoveryQuestionForm.reset();
    resetPasswordForm.reset();
    setAuthMode("login");
  });
  recoveryQuestionForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!recoveryQuestionForm.reportValidity()) return;
    const email = byId("recovery-email").value.trim();
    const button = byId("recovery-question-submit");
    setBusy(button, true, "LOOKING UP…");
    byId("recovery-question-message").hidden = true;
    try {
      const result = await api("/api/auth/recovery-question", {
        method: "POST",
        body: JSON.stringify({ email })
      });
      recoveryEmail = email;
      byId("recovery-question-text").textContent = result.question;
      byId("recovery-question-message").hidden = true;
      recoveryQuestionForm.hidden = true;
      resetPasswordForm.hidden = false;
      byId("recovery-answer").focus();
    } catch (error) {
      showRecoveryMessage(byId("recovery-question-message"), error.message);
    } finally {
      setBusy(button, false, "SHOW SECURITY QUESTION");
    }
  });
  resetPasswordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!resetPasswordForm.reportValidity()) return;
    const button = byId("reset-password-submit");
    setBusy(button, true, "UPDATING PASSWORD…");
    byId("reset-password-message").hidden = true;
    try {
      const result = await api("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          email: recoveryEmail,
          securityAnswer: byId("recovery-answer").value,
          newPassword: byId("new-password").value
        })
      });
      const email = recoveryEmail;
      recoveryQuestionForm.reset();
      resetPasswordForm.reset();
      setAuthMode("login");
      authEmail.value = email;
      authPassword.value = "";
      showAuthMessage(result.message, "success");
    } catch (error) {
      showRecoveryMessage(byId("reset-password-message"), error.message);
    } finally {
      setBusy(button, false, "SAVE NEW PASSWORD");
    }
  });

  const helpDialog = byId("help-support-dialog");
  document.querySelectorAll("[data-auth-open]").forEach((button) => {
    button.addEventListener("click", () => openAuthScreen(button.dataset.authOpen, button));
  });
  document.querySelectorAll("[data-auth-close]").forEach((link) => {
    link.addEventListener("click", () => closeAuthScreen());
  });
  byId("auth-modal-close").addEventListener("click", closeAuthScreen);
  authScreen.addEventListener("click", (event) => {
    if (event.target === authScreen) closeAuthScreen();
  });
  authScreen.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeAuthScreen();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...authScreen.querySelectorAll(
      'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])'
    )].filter((element) => !element.closest("[hidden]") && element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  byId("help-support-open").addEventListener("click", () => {
    if (!helpDialog.open) helpDialog.showModal();
  });
  byId("help-support-close").addEventListener("click", () => helpDialog.close());
  helpDialog.addEventListener("click", (event) => {
    if (event.target === helpDialog) helpDialog.close();
  });

  byId("account-recovery-panel").addEventListener("toggle", () => {
    if (byId("account-recovery-panel").open && !recoverySettingsLoaded) {
      loadAccountRecoverySettings();
    }
  });
  accountRecoveryForm.addEventListener("submit", saveAccountRecoverySettings);
  byId("tracker-settings-form").addEventListener("submit", saveTrackerSettings);
  byId("export-json").addEventListener("click", exportFullJson);
  byId("export-full-csv").addEventListener("click", exportFullCsv);
  byId("export-expenses-csv").addEventListener("click", exportExpenseCsv);
  byId("settings-print-button").addEventListener("click", () => byId("print-button").click());
  byId("daily-log-form").addEventListener("submit", saveDailyLog);
  byId("daily-entry-close").addEventListener("click", () => {
    byId("daily-entry-card").classList.remove("entry-open");
  });
  byId("cycle-calendar").addEventListener("click", async (event) => {
    const button = event.target.closest(".calendar-day");
    if (!button) return;
    state.selectedDate = button.dataset.date;
    try {
      await loadSelectedDate(state.selectedDate);
      byId("daily-entry-card").classList.add("entry-open");
      byId("daily-entry-card").scrollIntoView({ behavior: "smooth", block: "start" });
      renderCalendar();
    } catch (error) {
      showToast(error.message, "error");
    }
  });
  byId("calendar-previous").addEventListener("click", () => {
    state.calendarMonth = new Date(state.calendarMonth.getFullYear(), state.calendarMonth.getMonth() - 1, 1);
    renderCalendar();
  });
  byId("calendar-next").addEventListener("click", () => {
    state.calendarMonth = new Date(state.calendarMonth.getFullYear(), state.calendarMonth.getMonth() + 1, 1);
    renderCalendar();
  });
  byId("calendar-today").addEventListener("click", async () => {
    state.calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    try {
      await loadSelectedDate(localDateValue());
      renderCalendar();
    } catch (error) {
      showToast(error.message, "error");
    }
  });
  document.querySelectorAll("[data-quick-action]").forEach((button) => {
    button.addEventListener("click", async () => {
      const action = button.dataset.quickAction;
      if (action === "expense") {
        switchView("budget");
        resetExpenseForm();
        byId("expense-form").scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      try {
        await loadSelectedDate(localDateValue());
        byId("daily-entry-card").classList.add("entry-open");
        byId("daily-entry-card").scrollIntoView({ behavior: "smooth", block: "start" });
        if (action === "flow") byId("daily-flow").focus();
        else document.querySelector('input[name="daily-symptom"]').focus();
      } catch (error) {
        showToast(error.message, "error");
      }
    });
  });

  periodForm.addEventListener("submit", savePeriod);
  byId("period-cancel").addEventListener("click", resetPeriodForm);
  byId("cycle-history").addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const id = Number(button.dataset.id);
    if (button.dataset.action === "edit-cycle") editCycle(id);
    else if (button.dataset.action === "delete-cycle") deleteEntry(`/api/cycles/${id}`, "period entry");
  });

  expenseForm.addEventListener("submit", saveExpense);
  byId("cancel-expense-edit").addEventListener("click", resetExpenseForm);
  byId("expense-history").addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const id = Number(button.dataset.id);
    if (button.dataset.action === "edit-expense") editExpense(id);
    else if (button.dataset.action === "delete-expense") deleteEntry(`/api/expenses/${id}`, "expense");
  });

  byId("expense-month").addEventListener("change", async (event) => {
    if (!event.currentTarget.value) return;
    state.selectedMonth = event.currentTarget.value;
    try {
      await refreshExpenses();
      renderBudget();
      renderDoctorSummary();
    } catch (error) {
      showToast(error.message, "error");
    }
  });
  byId("expense-filter-category").addEventListener("change", (event) => {
    state.expenseCategoryFilter = event.currentTarget.value;
    renderBudget();
  });
  byId("expense-search").addEventListener("input", (event) => {
    state.expenseKeyword = event.currentTarget.value.trim();
    renderBudget();
  });
  byId("save-budget").addEventListener("click", saveMonthlyBudget);
  byId("theme-toggle").addEventListener("click", async () => {
    const previous = state.theme;
    const next = previous === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      const settings = await api("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ theme: next })
      });
      setTheme(settings.theme);
      showToast(`${next === "dark" ? "Dark" : "Light"} mode enabled.`);
    } catch (error) {
      setTheme(previous);
      showToast(error.message, "error");
    }
  });
  byId("logout-button").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    setBusy(button, true, "Logging out…");
    try {
      await api("/api/auth/logout", { method: "POST", body: "{}" });
      authForm.reset();
      restoreRememberedEmail();
      setAuthMode("login");
      showAuthScreen("You are logged out.");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setBusy(button, false, "Logout");
    }
  });

  document.querySelectorAll(".nav-item").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });
  document.querySelector("[data-view-link]").addEventListener("click", (event) => {
    event.preventDefault();
    switchView(event.currentTarget.dataset.viewLink);
  });
  document.querySelectorAll("[data-food-condition], [data-food-phase]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.foodPhase) {
        state.foodPhase = button.dataset.foodPhase;
        state.foodPhaseManual = true;
        state.foodConditionManual = false;
      } else {
        state.foodCondition = button.dataset.foodCondition;
        state.foodConditionManual = true;
        state.foodPhaseManual = false;
      }
      renderFoodGuide();
    });
  });
  document.querySelector(".food-condition-tabs").addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const tabs = [...document.querySelectorAll("[data-food-condition], [data-food-phase]")];
    const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    const offset = event.key === "ArrowRight" ? 1 : -1;
    const next = tabs[(index + offset + tabs.length) % tabs.length];
    next.focus();
    next.click();
  });
  byId("print-button").addEventListener("click", () => {
    document.body.classList.add("printing-report");
    const cleanup = () => document.body.classList.remove("printing-report");
    window.addEventListener("afterprint", cleanup, { once: true });
    window.setTimeout(() => {
      window.print();
      cleanup();
    }, 60);
  });

  byId("auth-name-field").hidden = true;
  setAuthMode("login");
  restoreRememberedEmail();
  byId("period-date").value = localDateValue();
  byId("expense-date").value = localDateValue();
  byId("expense-month").value = state.selectedMonth;

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((registration) => {
        registration.unregister().catch((error) => console.error("Could not unregister an old service worker:", error));
      });
    }).catch((error) => console.error("Could not check for old service workers:", error));
  }
  if ("caches" in window) {
    window.caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith("period-tracker-")).map((key) => window.caches.delete(key))
    )).catch((error) => console.error("Could not remove the old app cache:", error));
  }

  api("/api/auth/me").then(({ user }) => openTracker(user)).catch((error) => {
    if (error.message !== "Not logged in.") showAuthMessage(`Could not check your login: ${error.message}`);
  });
})();

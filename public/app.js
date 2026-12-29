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

  const state = {
    user: null,
    cycles: [],
    expenses: [],
    averageCycleLength: 20,
    nextExpectedPeriodDate: null,
    shortCycleAlert: false,
    totalSpentThisMonth: 0,
    selectedMonthTotal: 0,
    monthlyBudget: 1000,
    selectedMonth: localDateValue().slice(0, 7),
    theme: "light",
    foodCondition: "medium",
    foodConditionManual: false
  };

  const byId = (id) => document.getElementById(id);
  const authScreen = byId("auth-screen");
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
    return `₹${Number(amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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
    byId("auth-name-field").hidden = !isRegister;
    byId("recovery-fields").hidden = !isRegister;
    byId("forgot-password-link").hidden = isRegister;
    authName.required = isRegister;
    byId("auth-main").hidden = false;
    byId("reset-password-view").hidden = true;
    byId("auth-title").textContent = isRegister ? "CREATE ACCOUNT" : "LOGIN";
    byId("auth-card-copy").textContent = isRegister
      ? "Create an account to keep your cycle journal private."
      : "Sign in to continue to your tracker.";
    byId("auth-submit").textContent = isRegister ? "CREATE ACCOUNT" : "SIGN IN";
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
    byId("auth-title").textContent = "RESET PASSWORD";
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
    const [cyclesResult, settings] = await Promise.all([
      api("/api/cycles"),
      api("/api/settings")
    ]);
    state.cycles = cyclesResult.cycles;
    state.averageCycleLength = cyclesResult.averageCycleLength;
    state.nextExpectedPeriodDate = cyclesResult.nextExpectedPeriodDate;
    state.shortCycleAlert = cyclesResult.shortCycleAlert;
    state.monthlyBudget = settings.monthlyBudget;
    setTheme(settings.theme);
    byId("monthly-budget").value = String(state.monthlyBudget);
    byId("expense-month").value = state.selectedMonth;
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
    authScreen.hidden = false;
    if (message) showAuthMessage(message);
  }

  function render() {
    renderCycleSummary();
    renderCycleHistory();
    renderFoodGuide();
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
      description.textContent = `${cycle.flow} flow${cycle.notes ? ` · ${cycle.notes}` : ""}`;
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
    return state.cycles[0] && state.cycles[0].flow === "Heavy" ? "heavy" : "medium";
  }

  function renderFoodGuide() {
    const automatic = getAutomaticFoodCondition();
    if (!state.foodConditionManual) state.foodCondition = automatic;
    const selected = FOOD_GUIDE[state.foodCondition] ? state.foodCondition : automatic;
    byId("food-current-match").textContent = `Suggested for you now: ${FOOD_GUIDE[automatic].label}. You can browse all four topics below.`;
    document.querySelectorAll("[data-food-condition]").forEach((button) => {
      const active = button.dataset.foodCondition === selected;
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
    });

    const guide = FOOD_GUIDE[selected];
    const container = byId("food-guide-content");
    container.replaceChildren();
    const panel = document.createElement("section");
    panel.className = "food-guide-panel";
    const heading = document.createElement("h2");
    heading.textContent = guide.title;
    const intro = document.createElement("p");
    intro.className = "subtle";
    intro.textContent = guide.intro;
    panel.append(heading, intro);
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

  function renderBudget() {
    const total = state.selectedMonthTotal;
    const budget = state.monthlyBudget;
    const ratio = budget > 0 ? total / budget : (total > 0 ? 1 : 0);
    const percent = Math.round(ratio * 100);
    const monthDate = parseDate(`${state.selectedMonth}-01`);
    byId("budget-month-title").textContent = monthDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    byId("monthly-spent").textContent = formatRupees(total);
    byId("budget-progress").setAttribute("aria-valuenow", String(Math.min(percent, 100)));
    byId("budget-progress").setAttribute("aria-valuetext", `${formatRupees(total)} spent of ${formatRupees(budget)} budget`);
    byId("budget-fill").style.width = `${Math.min(percent, 100)}%`;
    byId("budget-fill").className = `budget-fill${ratio >= 1 ? " over" : ratio >= 0.75 ? " near" : ""}`;
    byId("budget-message").textContent = budget === 0
      ? total ? "No monthly budget is set." : "Set a budget to track your spending."
        : ratio >= 1 ? `Over budget by ${formatRupees(total - budget)}.`
          : `${formatRupees(budget - total)} remaining this month.`;

    const container = byId("expense-history");
    container.replaceChildren();
    const expenses = state.expenses.filter((expense) => expense.expenseDate.slice(0, 7) === state.selectedMonth);
    if (!expenses.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No costs recorded for this month.";
      container.appendChild(empty);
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
  }

  function renderDoctorSummary() {
    byId("report-owner").textContent = `Prepared for ${state.user.name} · ${formatDate(localDateValue())}`;
    byId("report-cycle-overview").textContent = `Average cycle length: ${state.averageCycleLength} days. Next expected period: ${state.nextExpectedPeriodDate ? formatDate(state.nextExpectedPeriodDate) : "not available"}.`;
    const cycleList = byId("doctor-cycle-list");
    cycleList.replaceChildren();
    if (!state.cycles.length) {
      cycleList.textContent = "No period starts have been logged.";
    } else {
      state.cycles.forEach((cycle) => {
        const line = document.createElement("p");
        line.textContent = `${formatDate(cycle.startDate)} · ${cycle.flow} flow${cycle.notes ? ` · ${cycle.notes}` : ""}`;
        cycleList.appendChild(line);
      });
    }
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
      setBusy(button, false, authMode === "register" ? "CREATE ACCOUNT" : "SIGN IN");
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
    switchView("periods");
  });
  document.querySelectorAll("[data-food-condition]").forEach((button) => {
    button.addEventListener("click", () => {
      state.foodCondition = button.dataset.foodCondition;
      state.foodConditionManual = true;
      renderFoodGuide();
    });
  });
  document.querySelector(".food-condition-tabs").addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const tabs = [...document.querySelectorAll("[data-food-condition]")];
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

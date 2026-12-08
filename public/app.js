const API_URL = "/api/registrations";
const POLL_INTERVAL_MS = 15_000;

const GENDERS = ["ชาย", "หญิง", "เพศทางเลือก"];

const SPORTS = [
  {
    id: "tug-of-war",
    number: 1,
    name: "กระชากสายฟ้า พันธนาการมนต์ตรา (ชักเย่อ)",
    shortName: "ชักเย่อ",
    accent: "#2563EB",
    soft: "#EFF6FF",
    badgeClass: "sport-badge-1",
    image: "/assets/sport-1.webp",
  },
  {
    id: "eating-relay",
    number: 2,
    name: "กลืนกินคำสาป ปราบพ่อมดมืด (กินวิบาก)",
    shortName: "กินวิบาก",
    accent: "#16A34A",
    soft: "#F0FDF4",
    badgeClass: "sport-badge-2",
    image: "/assets/sport-2.webp",
  },
  {
    id: "three-legged",
    number: 3,
    name: "มนต์ตราขัดขา (วิ่งสามขา)",
    shortName: "วิ่งสามขา",
    accent: "#DC2626",
    soft: "#FEF2F2",
    badgeClass: "sport-badge-3",
    image: "/assets/sport-3.webp",
  },
  {
    id: "eggplant-golf",
    number: 4,
    name: "มนต์ตราเอวเด้ง (มะเขือตีกอล์ฟ)",
    shortName: "มะเขือตีกอล์ฟ",
    accent: "#D97706",
    soft: "#FFFBEB",
    badgeClass: "sport-badge-4",
    image: "/assets/sport-4.webp",
  },
];

const SPORT_BY_NAME = new Map(SPORTS.map((s) => [s.name, s]));

const state = {
  activeTab: "register",
  mode: "live",
  configured: true,
  updatedAt: "-",
  registrations: [],
  summary: {
    totalAthletes: 0,
    totalSportEntries: 0,
    totalDepartments: 0,
    topSport: null,
    topSportCount: 0,
    sportCounts: Object.fromEntries(SPORTS.map((s) => [s.name, 0])),
    genderCounts: Object.fromEntries(GENDERS.map((g) => [g, 0])),
    topDepartments: [],
  },
  filterSport: "",
  filterGender: "",
  searchQuery: "",
  highlightedId: null,
  isFetching: false,
  pollTimer: null,
  sportsChart: null,
  genderChart: null,
};

// DOM References
const el = {
  demoBanner: document.getElementById("demo-banner"),
  navCountBadge: document.getElementById("nav-count-badge"),
  tabCountBadge: document.getElementById("tab-count-badge"),
  heroAthletes: document.getElementById("hero-athletes"),
  heroEntries: document.getElementById("hero-entries"),
  heroDepts: document.getElementById("hero-depts"),

  tabRegister: document.getElementById("tab-register"),
  tabDashboard: document.getElementById("tab-dashboard"),
  panelRegister: document.getElementById("panel-register"),
  panelDashboard: document.getElementById("panel-dashboard"),

  form: document.getElementById("registration-form"),
  fullName: document.getElementById("fullName"),
  department: document.getElementById("department"),
  phone: document.getElementById("phone"),
  website: document.getElementById("website"),
  sportsSelector: document.getElementById("sports-selector"),
  selectedSummary: document.getElementById("selected-sports-summary"),
  submitSportsSummary: document.getElementById("submit-sports-summary"),
  scrollToInfoBtn: document.getElementById("scroll-to-info-btn"),
  chosenSportsBanner: document.getElementById("chosen-sports-banner"),
  stepInfo: document.getElementById("step-info"),
  formGlobalError: document.getElementById("form-global-error"),
  submitBtn: document.getElementById("submit-btn"),

  liveDot: document.getElementById("live-dot"),
  liveStatusText: document.getElementById("live-status-text"),
  lastUpdated: document.getElementById("last-updated"),
  refreshBtn: document.getElementById("refresh-btn"),

  kpiAthletes: document.getElementById("kpi-athletes"),
  kpiEntries: document.getElementById("kpi-entries"),
  kpiTopSport: document.getElementById("kpi-top-sport"),
  kpiTopSportCount: document.getElementById("kpi-top-sport-count"),
  kpiDepartments: document.getElementById("kpi-departments"),

  sportsChartCanvas: document.getElementById("sports-chart"),
  sportsChartFallback: document.getElementById("sports-chart-fallback"),
  genderChartCanvas: document.getElementById("gender-chart"),
  genderChartFallback: document.getElementById("gender-chart-fallback"),
  deptBars: document.getElementById("dept-bars"),

  filteredCount: document.getElementById("filtered-count"),
  totalCount: document.getElementById("total-count"),
  searchInput: document.getElementById("search-input"),
  genderFilter: document.getElementById("gender-filter"),
  sportFilterChips: document.getElementById("sport-filter-chips"),
  tbody: document.getElementById("registrations-tbody"),

  successModal: document.getElementById("success-modal"),
  successSubtitle: document.getElementById("success-modal-subtitle"),
  successSummaryBox: document.getElementById("success-summary-box"),
  modalGoDashboard: document.getElementById("modal-go-dashboard"),
  modalRegisterAnother: document.getElementById("modal-register-another"),

  openBannerModal: document.getElementById("open-banner-modal"),
  bannerModal: document.getElementById("banner-modal"),
  closeBannerModal: document.getElementById("close-banner-modal"),
  toast: document.getElementById("toast"),
};

// ============================================================================
// Initialization
// ============================================================================
function init() {
  renderSportSelectorCards();
  renderSportFilterChips();
  bindEvents();
  if (window.location.hash === "#dashboard") {
    switchTab("dashboard", { scrollIntoView: false });
  }
  fetchDashboardData({ fresh: false });
  startPolling();
}

function bindEvents() {
  // Navigation & Tab switching
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const target = btn.getAttribute("data-nav");
      if (target === "home") return;
      e.preventDefault();
      switchTab(target, { scrollIntoView: true });
    });
  });

  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchTab(btn.getAttribute("data-tab"), { scrollIntoView: false });
    });
  });

  // Phone input formatting helper (digits & dashes only)
  el.phone.addEventListener("input", () => {
    const digits = el.phone.value.replace(/[^\d]/g, "").slice(0, 10);
    if (digits.length > 6) {
      el.phone.value = `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
    } else if (digits.length > 3) {
      el.phone.value = `${digits.slice(0, 3)}-${digits.slice(3)}`;
    } else {
      el.phone.value = digits;
    }
    clearFieldError("phone");
  });

  el.fullName.addEventListener("input", () => clearFieldError("fullName"));
  el.department.addEventListener("input", () => clearFieldError("department"));
  el.form.querySelectorAll('input[name="gender"]').forEach((radio) => {
    radio.addEventListener("change", () => clearFieldError("gender"));
  });

  // Quick jump from Step 1 (sports) -> Step 2 (athlete details)
  if (el.scrollToInfoBtn) {
    el.scrollToInfoBtn.addEventListener("click", () => {
      el.stepInfo.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => el.fullName.focus(), 350);
    });
  }

  // Form submission
  el.form.addEventListener("submit", handleFormSubmit);

  // Dashboard filters & refresh
  el.refreshBtn.addEventListener("click", () => {
    fetchDashboardData({ fresh: true, showToastOnDone: true });
  });

  el.searchInput.addEventListener("input", () => {
    state.searchQuery = el.searchInput.value.trim().toLowerCase();
    renderTable();
  });

  el.genderFilter.addEventListener("change", () => {
    state.filterGender = el.genderFilter.value;
    renderTable();
  });

  // Modals
  el.modalGoDashboard.addEventListener("click", () => {
    closeSuccessModal();
    switchTab("dashboard", { scrollIntoView: true });
  });

  el.modalRegisterAnother.addEventListener("click", () => {
    closeSuccessModal();
    el.fullName.focus();
  });

  el.successModal.addEventListener("click", (e) => {
    if (e.target === el.successModal) closeSuccessModal();
  });

  el.openBannerModal.addEventListener("click", () => {
    el.bannerModal.classList.remove("hidden");
  });

  el.closeBannerModal.addEventListener("click", () => {
    el.bannerModal.classList.add("hidden");
  });

  el.bannerModal.addEventListener("click", (e) => {
    if (e.target === el.bannerModal) el.bannerModal.classList.add("hidden");
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeSuccessModal();
      el.bannerModal.classList.add("hidden");
    }
  });

  // Pause polling when tab is hidden to save mobile data & Sheets API quota
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      fetchDashboardData({ fresh: false });
      startPolling();
    } else {
      stopPolling();
    }
  });
}

function switchTab(tabName, { scrollIntoView = false } = {}) {
  state.activeTab = tabName === "dashboard" ? "dashboard" : "register";

  const isRegister = state.activeTab === "register";
  el.tabRegister.classList.toggle("is-active", isRegister);
  el.tabRegister.setAttribute("aria-selected", String(isRegister));
  el.panelRegister.classList.toggle("is-active", isRegister);

  el.tabDashboard.classList.toggle("is-active", !isRegister);
  el.tabDashboard.setAttribute("aria-selected", String(!isRegister));
  el.panelDashboard.classList.toggle("is-active", !isRegister);

  document.querySelectorAll(".topbar-nav .nav-pill").forEach((pill) => {
    pill.classList.toggle("is-active", pill.getAttribute("data-nav") === state.activeTab);
  });

  if (!isRegister) {
    // Render & resize charts once dashboard panel is visible
    requestAnimationFrame(() => {
      renderCharts();
      state.sportsChart?.resize();
      state.genderChart?.resize();
    });
  }

  if (scrollIntoView) {
    const targetPanel = isRegister ? el.tabRegister : el.tabDashboard;
    targetPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// ============================================================================
// Registration Form & Sport Cards
// ============================================================================
function renderSportSelectorCards() {
  el.sportsSelector.textContent = "";

  for (const sport of SPORTS) {
    const label = document.createElement("label");
    label.className = "sport-card";
    label.style.setProperty("--sport-accent", sport.accent);
    label.style.setProperty("--sport-soft", sport.soft);
    label.dataset.sportName = sport.name;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "sports";
    checkbox.value = sport.name;

    checkbox.addEventListener("change", () => {
      label.classList.toggle("is-selected", checkbox.checked);
      updateSelectedSportsSummary();
      clearFieldError("sports");
    });

    const media = document.createElement("div");
    media.className = "sport-card-media";

    const img = document.createElement("img");
    img.src = sport.image;
    img.alt = sport.name;
    img.loading = "lazy";
    img.width = 420;
    img.height = 698;

    const checkBadge = document.createElement("span");
    checkBadge.className = "sport-check-badge";
    checkBadge.setAttribute("aria-hidden", "true");
    checkBadge.textContent = "✓";

    media.append(img, checkBadge);

    const body = document.createElement("div");
    body.className = "sport-card-body";

    const title = document.createElement("div");
    title.className = "sport-card-title";
    title.textContent = `${sport.number}. ${sport.name}`;

    const meta = document.createElement("div");
    meta.className = "sport-card-meta";

    const shortPill = document.createElement("span");
    shortPill.className = "sport-short-pill";
    shortPill.textContent = sport.shortName;

    const countSpan = document.createElement("span");
    countSpan.className = "sport-live-count";
    countSpan.dataset.sportId = sport.id;
    countSpan.textContent = "สมัครแล้ว 0 คน";

    meta.append(shortPill, countSpan);
    body.append(title, meta);
    label.append(checkbox, media, body);

    el.sportsSelector.appendChild(label);
  }
}

function getSelectedSports() {
  return [...el.sportsSelector.querySelectorAll('input[name="sports"]:checked')].map(
    (input) => input.value,
  );
}

function updateSelectedSportsSummary() {
  const selected = getSelectedSports();
  if (selected.length === 0) {
    el.selectedSummary.textContent = "ยังไม่ได้เลือกชนิดกีฬา (เลือกอย่างน้อย 1 รายการ)";
    if (el.submitSportsSummary) {
      el.submitSportsSummary.textContent = "กรุณาเลือกกีฬาด้านบนอย่างน้อย 1 ชนิดและกรอกข้อมูลให้ครบ";
    }
    if (el.scrollToInfoBtn) el.scrollToInfoBtn.classList.add("hidden");
    if (el.chosenSportsBanner) {
      el.chosenSportsBanner.classList.remove("is-ready");
      el.chosenSportsBanner.textContent =
        "👆 เลือกชนิดกีฬาด้านบนอย่างน้อย 1 รายการ แล้วกรอกข้อมูลของคุณด้านล่างได้เลยครับ";
    }
    return;
  }

  const shortNames = selected.map((name) => SPORT_BY_NAME.get(name)?.shortName || name);
  el.selectedSummary.textContent = "";
  const strong = document.createElement("strong");
  strong.textContent = `เลือกแล้ว ${selected.length} กีฬา: `;
  el.selectedSummary.append(strong, document.createTextNode(shortNames.join(" • ")));

  if (el.submitSportsSummary) {
    el.submitSportsSummary.textContent = "";
    const s2 = document.createElement("strong");
    s2.textContent = `พร้อมลงแข่ง ${selected.length} กีฬา: `;
    el.submitSportsSummary.append(s2, document.createTextNode(shortNames.join(" • ")));
  }

  if (el.scrollToInfoBtn) el.scrollToInfoBtn.classList.remove("hidden");

  if (el.chosenSportsBanner) {
    el.chosenSportsBanner.classList.add("is-ready");
    el.chosenSportsBanner.textContent = "";
    const label = document.createElement("strong");
    label.textContent = `กีฬาที่คุณเลือก (${selected.length} รายการ): `;
    el.chosenSportsBanner.appendChild(label);
    const wrap = document.createElement("span");
    wrap.className = "sport-badges";
    for (const spName of selected) {
      const info = SPORT_BY_NAME.get(spName);
      const pill = document.createElement("span");
      pill.className = `sport-badge ${info ? info.badgeClass : "sport-badge-3"}`;
      pill.textContent = info ? info.shortName : spName;
      wrap.appendChild(pill);
    }
    el.chosenSportsBanner.appendChild(wrap);
  }
}

function setFieldError(fieldName, message) {
  const errEl = document.getElementById(`err-${fieldName}`);
  if (errEl) errEl.textContent = message || "";
  const input = document.getElementById(fieldName);
  if (input) input.classList.toggle("is-invalid", Boolean(message));
}

function clearFieldError(fieldName) {
  setFieldError(fieldName, "");
  el.formGlobalError.classList.add("hidden");
}

function validateClientForm() {
  const errors = {};
  const sports = getSelectedSports();
  const fullName = el.fullName.value.trim();
  const department = el.department.value.trim();
  const genderEl = el.form.querySelector('input[name="gender"]:checked');
  const gender = genderEl ? genderEl.value : "";
  const phoneDigits = el.phone.value.replace(/[^\d]/g, "");

  if (sports.length === 0) {
    errors.sports = "กรุณาเลือกชนิดกีฬาที่ต้องการสมัครอย่างน้อย 1 รายการก่อนครับ";
  }
  if (fullName.length < 2) {
    errors.fullName = "กรุณากรอกชื่อ - สกุล (อย่างน้อย 2 ตัวอักษร)";
  }
  if (department.length < 1) {
    errors.department = "กรุณากรอกแผนก / หน่วยงาน";
  }
  if (!GENDERS.includes(gender)) {
    errors.gender = "กรุณาเลือกเพศ (ชาย / หญิง / เพศทางเลือก)";
  }
  if (!/^0\d{8,9}$/.test(phoneDigits)) {
    errors.phone = "กรุณากรอกเบอร์โทรศัพท์ที่ถูกต้อง (9–10 หลัก ขึ้นต้นด้วย 0)";
  }

  ["sports", "fullName", "department", "gender", "phone"].forEach((key) => {
    setFieldError(key, errors[key] || "");
  });

  if (Object.keys(errors).length > 0) {
    const firstKey = Object.keys(errors)[0];
    const focusTarget =
      firstKey === "sports"
        ? el.sportsSelector
        : firstKey === "gender"
          ? el.form.querySelector('input[name="gender"]')
          : document.getElementById(firstKey);
    if (focusTarget) {
      focusTarget.scrollIntoView({ behavior: "smooth", block: "center" });
      if (typeof focusTarget.focus === "function") focusTarget.focus();
    }
    return null;
  }

  return {
    fullName,
    department,
    gender,
    phone: phoneDigits,
    sports,
    website: el.website.value,
  };
}

function setSubmitting(isLoading) {
  el.submitBtn.disabled = isLoading;
  el.submitBtn.querySelector(".submit-text").textContent = isLoading
    ? "กำลังบันทึกข้อมูล..."
    : "ยืนยันการสมัครแข่ง 🔥";
  el.submitBtn.querySelector(".submit-spinner").classList.toggle("hidden", !isLoading);
}

async function handleFormSubmit(e) {
  e.preventDefault();
  el.formGlobalError.classList.add("hidden");

  const payload = validateClientForm();
  if (!payload) return;

  setSubmitting(true);
  try {
    const resp = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await resp.json().catch(() => ({}));

    if (!resp.ok || !data.ok) {
      if (data.errors && typeof data.errors === "object") {
        Object.entries(data.errors).forEach(([k, msg]) => setFieldError(k, msg));
      }
      el.formGlobalError.textContent =
        data.error || "ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง";
      el.formGlobalError.classList.remove("hidden");
      return;
    }

    const saved = data.registration;
    state.highlightedId = saved?.id || null;

    // Instant UI update before server re-fetch completes
    if (Array.isArray(data.registrations) && data.summary) {
      applyServerData(data);
    } else if (saved) {
      state.registrations = [saved, ...state.registrations];
      recomputeSummaryLocally();
      renderAllDashboardViews();
      // Pull authoritative fresh state right behind it
      fetchDashboardData({ fresh: true });
    }

    resetForm();
    openSuccessModal(saved, data.mode);
  } catch {
    el.formGlobalError.textContent =
      "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่";
    el.formGlobalError.classList.remove("hidden");
  } finally {
    setSubmitting(false);
  }
}

function resetForm() {
  el.form.reset();
  el.sportsSelector.querySelectorAll(".sport-card").forEach((card) => {
    card.classList.remove("is-selected");
  });
  updateSelectedSportsSummary();
  ["fullName", "department", "gender", "phone", "sports"].forEach((key) =>
    clearFieldError(key),
  );
}

function openSuccessModal(record, mode) {
  el.successSubtitle.textContent =
    mode === "demo"
      ? "บันทึกในโหมดทดสอบเรียบร้อยแล้ว (ยังไม่ได้เชื่อมต่อ Google Sheet จริง)"
      : "บันทึกข้อมูลลง Google Sheet เรียบร้อยแล้ว ยินดีต้อนรับสู่ทัพ Moonfire Empire 🔥";

  el.successSummaryBox.textContent = "";
  const rows = [
    ["ชื่อ - สกุล", record.fullName],
    ["แผนก", record.department],
    ["เพศ", record.gender],
    ["เบอร์โทร (แสดงแบบซ่อน)", record.maskedPhone],
    [
      "กีฬาที่สมัคร",
      record.sports.map((s) => SPORT_BY_NAME.get(s)?.shortName || s).join(", "),
    ],
  ];

  for (const [k, v] of rows) {
    const line = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = `${k}: `;
    line.append(strong, document.createTextNode(v));
    el.successSummaryBox.appendChild(line);
  }

  el.successModal.classList.remove("hidden");
}

function closeSuccessModal() {
  el.successModal.classList.add("hidden");
}

// ============================================================================
// Realtime Data Fetching & Polling
// ============================================================================
function startPolling() {
  stopPolling();
  state.pollTimer = setInterval(() => {
    if (document.visibilityState === "visible") {
      fetchDashboardData({ fresh: false });
    }
  }, POLL_INTERVAL_MS);
}

function stopPolling() {
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
}

async function fetchDashboardData({ fresh = false, showToastOnDone = false } = {}) {
  if (state.isFetching) return;
  state.isFetching = true;
  if (fresh) el.refreshBtn.disabled = true;

  try {
    const url = fresh ? `${API_URL}?fresh=1` : API_URL;
    const resp = await fetch(url, { cache: fresh ? "no-store" : "default" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    if (!data.ok) throw new Error(data.error || "API error");

    applyServerData(data);
    el.liveDot.classList.remove("is-error");
    el.liveStatusText.textContent =
      data.mode === "demo"
        ? "โหมดทดสอบ (Demo Realtime)"
        : "เชื่อมต่อ Google Sheet แบบ Realtime";

    if (showToastOnDone) showToast("อัปเดตข้อมูลล่าสุดเรียบร้อยแล้ว ✨");
  } catch {
    el.liveDot.classList.add("is-error");
    el.liveStatusText.textContent = "ไม่สามารถอัปเดตข้อมูลชั่วคราว (จะลองใหม่ให้อัตโนมัติ)";
    if (showToastOnDone) showToast("ไม่สามารถรีเฟรชข้อมูลได้ในขณะนี้");
  } finally {
    state.isFetching = false;
    el.refreshBtn.disabled = false;
  }
}

function applyServerData(data) {
  state.mode = data.mode || "live";
  state.configured = Boolean(data.configured);
  state.updatedAt = data.updatedAt || "-";
  state.registrations = Array.isArray(data.registrations) ? data.registrations : [];
  if (data.summary) {
    state.summary = data.summary;
  } else {
    recomputeSummaryLocally();
  }

  el.demoBanner.classList.toggle("hidden", state.configured);
  renderAllDashboardViews();
}

function recomputeSummaryLocally() {
  const sportCounts = Object.fromEntries(SPORTS.map((s) => [s.name, 0]));
  const genderCounts = Object.fromEntries(GENDERS.map((g) => [g, 0]));
  const deptMap = new Map();
  let totalSportEntries = 0;

  for (const reg of state.registrations) {
    for (const sport of reg.sports || []) {
      if (sport in sportCounts) {
        sportCounts[sport] += 1;
        totalSportEntries += 1;
      }
    }
    if (reg.gender in genderCounts) {
      genderCounts[reg.gender] += 1;
    }
    if (reg.department) {
      deptMap.set(reg.department, (deptMap.get(reg.department) || 0) + 1);
    }
  }

  let topSport = null;
  let topSportCount = 0;
  for (const [name, count] of Object.entries(sportCounts)) {
    if (count > topSportCount) {
      topSport = name;
      topSportCount = count;
    }
  }

  state.summary = {
    totalAthletes: state.registrations.length,
    totalSportEntries,
    totalDepartments: deptMap.size,
    topSport,
    topSportCount,
    sportCounts,
    genderCounts,
    topDepartments: [...deptMap.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
  };
}

// ============================================================================
// Dashboard Rendering (KPIs, Charts, Dept Ranking, Filterable Table)
// ============================================================================
function renderAllDashboardViews() {
  const s = state.summary;

  // Counters across nav, hero, and KPIs
  el.navCountBadge.textContent = String(s.totalAthletes);
  el.tabCountBadge.textContent = String(s.totalAthletes);
  el.heroAthletes.textContent = String(s.totalAthletes);
  el.heroEntries.textContent = String(s.totalSportEntries);
  el.heroDepts.textContent = String(s.totalDepartments);

  el.kpiAthletes.textContent = String(s.totalAthletes);
  el.kpiEntries.textContent = String(s.totalSportEntries);
  el.kpiDepartments.textContent = String(s.totalDepartments);

  if (s.topSport) {
    const info = SPORT_BY_NAME.get(s.topSport);
    el.kpiTopSport.textContent = info ? info.shortName : s.topSport;
    el.kpiTopSportCount.textContent = `${s.topSportCount} คน`;
  } else {
    el.kpiTopSport.textContent = "-";
    el.kpiTopSportCount.textContent = "ยังไม่มีผู้สมัคร";
  }

  el.lastUpdated.textContent = state.updatedAt;

  // Live sport counters inside registration cards
  for (const sport of SPORTS) {
    const count = s.sportCounts[sport.name] || 0;
    const badge = el.sportsSelector.querySelector(`[data-sport-id="${sport.id}"]`);
    if (badge) badge.textContent = `สมัครแล้ว ${count} คน`;
  }

  renderSportFilterChips();
  renderCharts();
  renderDepartmentRanking();
  renderTable();
}

function renderCharts() {
  if (state.activeTab !== "dashboard") return;

  const s = state.summary;
  const sportLabels = SPORTS.map((sp) => sp.shortName);
  const sportData = SPORTS.map((sp) => s.sportCounts[sp.name] || 0);
  const sportColors = SPORTS.map((sp) => sp.accent);

  const genderLabels = GENDERS;
  const genderData = GENDERS.map((g) => s.genderCounts[g] || 0);
  const genderColors = ["#3B82F6", "#EC4899", "#8B5CF6"];

  if (typeof window.Chart !== "function") {
    // Graceful pure-DOM fallback if CDN is unavailable
    renderFallbackBars(
      el.sportsChartCanvas,
      el.sportsChartFallback,
      SPORTS.map((sp, i) => ({ label: sp.shortName, value: sportData[i], color: sp.accent })),
    );
    renderFallbackBars(
      el.genderChartCanvas,
      el.genderChartFallback,
      genderLabels.map((g, i) => ({ label: g, value: genderData[i], color: genderColors[i] })),
    );
    return;
  }

  el.sportsChartCanvas.classList.remove("hidden");
  el.sportsChartFallback.classList.add("hidden");
  el.genderChartCanvas.classList.remove("hidden");
  el.genderChartFallback.classList.add("hidden");

  // 1. Sports Bar Chart
  if (state.sportsChart) {
    state.sportsChart.data.datasets[0].data = sportData;
    state.sportsChart.update("none");
  } else {
    state.sportsChart = new window.Chart(el.sportsChartCanvas, {
      type: "bar",
      data: {
        labels: sportLabels,
        datasets: [
          {
            label: "จำนวนผู้สมัคร (คน)",
            data: sportData,
            backgroundColor: sportColors,
            borderRadius: 12,
            borderSkipped: false,
            maxBarThickness: 58,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#2B181C",
            titleFont: { family: "Prompt", size: 13 },
            bodyFont: { family: "Prompt", size: 13 },
            callbacks: {
              title(items) {
                const idx = items[0]?.dataIndex ?? 0;
                return SPORTS[idx]?.name || "";
              },
              label(ctx) {
                return ` ผู้สมัคร: ${ctx.parsed.y} คน`;
              },
            },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              stepSize: 1,
              precision: 0,
              font: { family: "Prompt", size: 12 },
              color: "#6E5358",
            },
            grid: { color: "rgba(240, 220, 210, 0.7)" },
          },
          x: {
            ticks: {
              font: { family: "Mali", size: 13, weight: "600" },
              color: "#2B181C",
            },
            grid: { display: false },
          },
        },
      },
    });
  }

  // 2. Gender Doughnut Chart
  if (state.genderChart) {
    state.genderChart.data.datasets[0].data = genderData;
    state.genderChart.update("none");
  } else {
    state.genderChart = new window.Chart(el.genderChartCanvas, {
      type: "doughnut",
      data: {
        labels: genderLabels,
        datasets: [
          {
            data: genderData,
            backgroundColor: genderColors,
            borderColor: "#FFFFFF",
            borderWidth: 3,
            hoverOffset: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "62%",
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              usePointStyle: true,
              padding: 14,
              font: { family: "Prompt", size: 12 },
              color: "#2B181C",
            },
          },
          tooltip: {
            backgroundColor: "#2B181C",
            bodyFont: { family: "Prompt", size: 13 },
            callbacks: {
              label(ctx) {
                const total = genderData.reduce((a, b) => a + b, 0) || 1;
                const pct = Math.round((ctx.parsed / total) * 100);
                return ` ${ctx.label}: ${ctx.parsed} คน (${pct}%)`;
              },
            },
          },
        },
      },
    });
  }
}

function renderFallbackBars(canvasEl, containerEl, items) {
  canvasEl.classList.add("hidden");
  containerEl.classList.remove("hidden");
  containerEl.textContent = "";

  const maxVal = Math.max(1, ...items.map((it) => it.value));
  for (const item of items) {
    const row = document.createElement("div");
    row.className = "fb-row";

    const head = document.createElement("div");
    head.className = "fb-row-head";
    const lbl = document.createElement("span");
    lbl.textContent = item.label;
    const val = document.createElement("strong");
    val.textContent = `${item.value} คน`;
    head.append(lbl, val);

    const track = document.createElement("div");
    track.className = "fb-track";
    const fill = document.createElement("div");
    fill.className = "fb-fill";
    fill.style.width = `${Math.round((item.value / maxVal) * 100)}%`;
    fill.style.background = item.color;
    track.appendChild(fill);

    row.append(head, track);
    containerEl.appendChild(row);
  }
}

function renderDepartmentRanking() {
  el.deptBars.textContent = "";
  const list = state.summary.topDepartments || [];

  if (list.length === 0) {
    const empty = document.createElement("p");
    empty.className = "card-sub";
    empty.textContent = "ยังไม่มีข้อมูลแผนก";
    el.deptBars.appendChild(empty);
    return;
  }

  const maxCount = Math.max(1, list[0].count);
  for (const item of list.slice(0, 5)) {
    const row = document.createElement("div");
    row.className = "dept-bar-item";

    const top = document.createElement("div");
    top.className = "dept-bar-top";

    const name = document.createElement("span");
    name.className = "dept-bar-name";
    name.textContent = item.name;
    name.title = item.name;

    const count = document.createElement("span");
    count.className = "dept-bar-count";
    count.textContent = `${item.count} คน`;

    top.append(name, count);

    const track = document.createElement("div");
    track.className = "dept-bar-track";
    const fill = document.createElement("div");
    fill.className = "dept-bar-fill";
    fill.style.width = `${Math.round((item.count / maxCount) * 100)}%`;
    track.appendChild(fill);

    row.append(top, track);
    el.deptBars.appendChild(row);
  }
}

function renderSportFilterChips() {
  el.sportFilterChips.textContent = "";

  const chips = [
    { label: "ทั้งหมด", value: "", count: state.registrations.length },
    ...SPORTS.map((sp) => ({
      label: sp.shortName,
      value: sp.name,
      count: state.summary.sportCounts[sp.name] || 0,
    })),
  ];

  for (const chip of chips) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `filter-chip${state.filterSport === chip.value ? " is-active" : ""}`;
    btn.append(document.createTextNode(chip.label + " "));

    const countSpan = document.createElement("span");
    countSpan.className = "filter-chip-count";
    countSpan.textContent = `(${chip.count})`;
    btn.appendChild(countSpan);

    btn.addEventListener("click", () => {
      state.filterSport = chip.value;
      renderSportFilterChips();
      renderTable();
    });

    el.sportFilterChips.appendChild(btn);
  }
}

function renderTable() {
  const q = state.searchQuery;
  const filtered = state.registrations.filter((reg) => {
    if (state.filterSport && !(reg.sports || []).includes(state.filterSport)) {
      return false;
    }
    if (state.filterGender && reg.gender !== state.filterGender) {
      return false;
    }
    if (q) {
      const hay = `${reg.fullName} ${reg.department} ${(reg.sports || []).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  el.totalCount.textContent = String(state.registrations.length);
  el.filteredCount.textContent = String(filtered.length);
  el.tbody.textContent = "";

  if (filtered.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 7;
    td.className = "empty-cell";
    td.textContent =
      state.registrations.length === 0
        ? "ยังไม่มีผู้สมัครในขณะนี้ — มาเป็นคนแรกของทีมสีแดงกันเลย! 🔥"
        : "ไม่พบรายชื่อที่ตรงกับเงื่อนไขการค้นหา";
    tr.appendChild(td);
    el.tbody.appendChild(tr);
    return;
  }

  filtered.forEach((reg, index) => {
    const tr = document.createElement("tr");
    const isNew = state.highlightedId && reg.id === state.highlightedId;
    if (isNew) tr.className = "row-highlight";

    // #
    const tdNum = document.createElement("td");
    tdNum.dataset.label = "ลำดับ";
    tdNum.textContent = String(filtered.length - index);

    // Name
    const tdName = document.createElement("td");
    tdName.dataset.label = "ชื่อ - สกุล";
    const nameSpan = document.createElement("span");
    nameSpan.className = "athlete-name";
    nameSpan.textContent = reg.fullName;
    tdName.appendChild(nameSpan);
    if (isNew) {
      const badge = document.createElement("span");
      badge.className = "new-badge";
      badge.textContent = "ใหม่!";
      tdName.appendChild(badge);
    }

    // Department
    const tdDept = document.createElement("td");
    tdDept.dataset.label = "แผนก";
    tdDept.textContent = reg.department;

    // Gender
    const tdGender = document.createElement("td");
    tdGender.dataset.label = "เพศ";
    const gSpan = document.createElement("span");
    gSpan.className = `gender-tag ${
      reg.gender === "ชาย"
        ? "gender-male"
        : reg.gender === "หญิง"
          ? "gender-female"
          : "gender-alt"
    }`;
    gSpan.textContent = reg.gender;
    tdGender.appendChild(gSpan);

    // Masked Phone
    const tdPhone = document.createElement("td");
    tdPhone.dataset.label = "เบอร์โทร";
    const pSpan = document.createElement("span");
    pSpan.className = "phone-masked";
    pSpan.textContent = reg.maskedPhone || "-";
    tdPhone.appendChild(pSpan);

    // Sports
    const tdSports = document.createElement("td");
    tdSports.dataset.label = "กีฬาที่สมัคร";
    const badgesWrap = document.createElement("div");
    badgesWrap.className = "sport-badges";
    for (const spName of reg.sports || []) {
      const info = SPORT_BY_NAME.get(spName);
      const spBadge = document.createElement("span");
      spBadge.className = `sport-badge ${info ? info.badgeClass : "sport-badge-3"}`;
      spBadge.textContent = info ? info.shortName : spName;
      spBadge.title = spName;
      badgesWrap.appendChild(spBadge);
    }
    tdSports.appendChild(badgesWrap);

    // Timestamp
    const tdTime = document.createElement("td");
    tdTime.dataset.label = "เวลาที่สมัคร";
    tdTime.className = "time-cell";
    tdTime.textContent = formatShortTime(reg.timestamp);

    tr.append(tdNum, tdName, tdDept, tdGender, tdPhone, tdSports, tdTime);
    el.tbody.appendChild(tr);
  });
}

function formatShortTime(ts) {
  if (!ts) return "-";
  // Keep readable YYYY-MM-DD HH:mm format
  const match = String(ts).match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/);
  if (match) return `${match[1]} ${match[2]}`;
  return String(ts);
}

let toastTimer = null;
function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.add("hidden");
  }, 2600);
}

document.addEventListener("DOMContentLoaded", init);

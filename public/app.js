const API_URL = "/api/registrations";
const POLL_INTERVAL_MS = 15_000;

const GENDERS = ["ชาย", "หญิง"];
const PLAYER_ROLES = ["main", "reserve"];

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

const DEFAULT_QUOTAS = {
  "tug-of-war": {
    sportId: "tug-of-war",
    mode: "by_gender",
    limits: { ชาย: 5, หญิง: 10 },
    reserveLimits: { ชาย: 3, หญิง: 3 },
    totalLimit: 15,
    totalReserve: 6,
    allowedGenders: ["ชาย", "หญิง"],
  },
  "eating-relay": {
    sportId: "eating-relay",
    mode: "combined",
    limits: { ชาย: 3, หญิง: 2 },
    reserveLimits: { ชาย: 2, หญิง: 1 },
    totalLimit: 5,
    totalReserve: 3,
    allowedGenders: ["ชาย", "หญิง"],
  },
  "three-legged": {
    sportId: "three-legged",
    mode: "combined",
    limits: { ชาย: 5, หญิง: 5 },
    reserveLimits: { ชาย: 2, หญิง: 2 },
    totalLimit: 10,
    totalReserve: 4,
    allowedGenders: ["ชาย", "หญิง"],
  },
  "eggplant-golf": {
    sportId: "eggplant-golf",
    mode: "by_gender",
    limits: { ชาย: 3, หญิง: 3 },
    reserveLimits: { ชาย: 2, หญิง: 2 },
    totalLimit: 6,
    totalReserve: 4,
    allowedGenders: ["ชาย", "หญิง"],
  },
};

const SPORT_BY_NAME = new Map(SPORTS.map((s) => [s.name, s]));
const SPORT_BY_ID = new Map(SPORTS.map((s) => [s.id, s]));

const state = {
  activeTab: "register",
  mode: "live",
  configured: true,
  updatedAt: "-",
  registrations: [],
  quotas: structuredClone(DEFAULT_QUOTAS),
  quotaStatus: {},
  selectedSports: new Set(),
  selectedSportRoles: {},
  lastAutoDeselectWarning: "",
  isStepInfoInView: false,
  summary: {
    totalAthletes: 0,
    totalSportEntries: 0,
    totalDepartments: 0,
    topSport: null,
    topSportCount: 0,
    sportCounts: Object.fromEntries(SPORTS.map((s) => [s.name, 0])),
    sportGenderCounts: Object.fromEntries(
      SPORTS.map((s) => [s.name, Object.fromEntries(GENDERS.map((g) => [g, 0]))]),
    ),
    genderCounts: Object.fromEntries(GENDERS.map((g) => [g, 0])),
    topDepartments: [],
  },
  filterSport: "",
  filterGender: "",
  filterRole: "",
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
  heroAthletes: document.getElementById("hero-athletes"),
  heroEntries: document.getElementById("hero-entries"),
  heroDepts: document.getElementById("hero-depts"),
  heroQuotaPills: document.getElementById("hero-quota-pills"),

  workspace: document.getElementById("workspace"),
  panelRegister: document.getElementById("panel-register"),
  panelDashboard: document.getElementById("panel-dashboard"),

  form: document.getElementById("registration-form"),
  fullName: document.getElementById("fullName"),
  department: document.getElementById("department"),
  phone: document.getElementById("phone"),
  website: document.getElementById("website"),
  sportsSelector: document.getElementById("sports-selector"),
  quotaGenderNotice: document.getElementById("quota-gender-notice"),
  roleQuotaHint: document.getElementById("role-quota-hint"),
  perSportRolesContainer: document.getElementById("per-sport-roles-container"),
  roleQuickActions: document.getElementById("role-quick-actions"),
  selectedSummary: document.getElementById("selected-sports-summary"),
  submitSportsSummary: document.getElementById("submit-sports-summary"),
  scrollToInfoBtn: document.getElementById("scroll-to-info-btn"),
  floatingNextBar: document.getElementById("floating-next-bar"),
  floatingNextCount: document.getElementById("floating-next-count"),
  floatingNextNames: document.getElementById("floating-next-names"),
  floatingNextBtn: document.getElementById("floating-next-btn"),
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
  roleFilter: document.getElementById("role-filter"),
  sportFilterChips: document.getElementById("sport-filter-chips"),
  sportRostersContainer: document.getElementById("sport-rosters-container"),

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
// Quota Calculation Helpers (mirrors backend logic for instant UI updates)
// ============================================================================
function normalizeSportRole(raw) {
  if (!raw) return null;
  const text = String(raw).trim().toLowerCase();
  if (text === "main" || text === "ตัวจริง") return "main";
  if (text === "reserve" || text === "ตัวสำรอง" || text === "สำรอง") return "reserve";
  return null;
}

function annotateRegistrationsLocally(registrations = state.registrations, quotas = state.quotas) {
  const running = {};
  for (const sp of SPORTS) {
    running[sp.id] = {
      mainTotal: 0,
      reserveTotal: 0,
      mainByGender: Object.fromEntries(GENDERS.map((g) => [g, 0])),
      reserveByGender: Object.fromEntries(GENDERS.map((g) => [g, 0])),
    };
  }

  const annotated = new Array(registrations.length);
  for (let i = registrations.length - 1; i >= 0; i -= 1) {
    const reg = registrations[i];
    const gender = reg?.gender;
    const sportRoles = {};
    const sportChoices = {};

    for (const spName of reg?.sports || []) {
      const sp = SPORT_BY_NAME.get(spName);
      if (!sp) continue;
      const q = quotas?.[sp.id] || DEFAULT_QUOTAS[sp.id];
      const tracker = running[sp.id];
      const isGenderMode = q.mode === "by_gender" && gender && gender in tracker.mainByGender;
      const mainCap = isGenderMode ? q.limits?.[gender] || 0 : q.totalLimit || 0;
      const reserveCap = isGenderMode ? q.reserveLimits?.[gender] || 0 : q.totalReserve || 0;
      const curMain = isGenderMode ? tracker.mainByGender[gender] : tracker.mainTotal;

      const explicit = normalizeSportRole(reg?.sportChoices?.[spName] ?? reg?.sportRoles?.[spName]?.role);
      const effectiveRole = explicit || (curMain < mainCap ? "main" : "reserve");

      let slotNumber = 0;
      let tierCap = 0;
      if (effectiveRole === "reserve") {
        tracker.reserveTotal += 1;
        if (gender && gender in tracker.reserveByGender) tracker.reserveByGender[gender] += 1;
        slotNumber = isGenderMode ? tracker.reserveByGender[gender] : tracker.reserveTotal;
        tierCap = reserveCap;
      } else {
        tracker.mainTotal += 1;
        if (gender && gender in tracker.mainByGender) tracker.mainByGender[gender] += 1;
        slotNumber = isGenderMode ? tracker.mainByGender[gender] : tracker.mainTotal;
        tierCap = mainCap;
      }

      sportChoices[spName] = effectiveRole;
      sportRoles[spName] = {
        sportId: sp.id,
        role: effectiveRole,
        label: effectiveRole === "reserve" ? "ตัวสำรอง" : "ตัวจริง",
        slotNumber,
        isOverflow: slotNumber > tierCap,
      };
    }

    annotated[i] = { ...reg, sportChoices, sportRoles };
  }

  return annotated;
}

function computeQuotaStatusLocally(registrations = state.registrations, quotas = state.quotas) {
  const annotated = annotateRegistrationsLocally(registrations, quotas);
  const countsById = {};
  for (const sp of SPORTS) {
    countsById[sp.id] = {
      total: 0,
      mainTotal: 0,
      reserveTotal: 0,
      overflowTotal: 0,
      byGender: Object.fromEntries(GENDERS.map((g) => [g, 0])),
      mainByGender: Object.fromEntries(GENDERS.map((g) => [g, 0])),
      reserveByGender: Object.fromEntries(GENDERS.map((g) => [g, 0])),
    };
  }

  for (const reg of annotated) {
    for (const spName of reg.sports || []) {
      const sp = SPORT_BY_NAME.get(spName);
      if (!sp) continue;
      const bucket = countsById[sp.id];
      const roleInfo = reg.sportRoles?.[spName];
      bucket.total += 1;
      if (reg.gender && reg.gender in bucket.byGender) {
        bucket.byGender[reg.gender] += 1;
      }
      if (roleInfo?.role === "reserve") {
        bucket.reserveTotal += 1;
        if (reg.gender && reg.gender in bucket.reserveByGender) bucket.reserveByGender[reg.gender] += 1;
      } else {
        bucket.mainTotal += 1;
        if (reg.gender && reg.gender in bucket.mainByGender) bucket.mainByGender[reg.gender] += 1;
      }
      if (roleInfo?.isOverflow) bucket.overflowTotal += 1;
    }
  }

  const statusMap = {};
  for (const sp of SPORTS) {
    const q = quotas?.[sp.id] || DEFAULT_QUOTAS[sp.id];
    const counts = countsById[sp.id];
    const usedTotal = counts.total;
    const usedByGender = { ...counts.byGender };
    const mainUsedByGender = { ...counts.mainByGender };
    const reserveUsedByGender = { ...counts.reserveByGender };
    const totalLimitsByGender = {};
    const mainRemainingByGender = {};
    const reserveRemainingByGender = {};
    const remainingByGender = {};
    const mainStatusByGender = {};
    const reserveStatusByGender = {};
    const genderStatus = {};
    const nextRoleByGender = {};

    let mainCapacity = 0;
    let reserveCapacity = 0;
    let capacity = 0;
    const mainUsedTotal = counts.mainTotal;
    const reserveUsedTotal = counts.reserveTotal;
    let mainRemainingTotal = 0;
    let reserveRemainingTotal = 0;
    let remainingTotal = 0;
    let isFullOverall = true;

    if (q.mode === "by_gender") {
      mainCapacity = (q.limits?.["ชาย"] || 0) + (q.limits?.["หญิง"] || 0);
      reserveCapacity = (q.reserveLimits?.["ชาย"] || 0) + (q.reserveLimits?.["หญิง"] || 0);
      capacity = mainCapacity + reserveCapacity;

      for (const g of GENDERS) {
        const mainLim = q.limits?.[g] || 0;
        const resLim = q.reserveLimits?.[g] || 0;
        const capG = mainLim + resLim;
        const mainUsedG = mainUsedByGender[g] || 0;
        const resUsedG = reserveUsedByGender[g] || 0;
        const mainRemG = Math.max(0, mainLim - mainUsedG);
        const resRemG = Math.max(0, resLim - resUsedG);
        const remG = mainRemG + resRemG;

        totalLimitsByGender[g] = capG;
        mainRemainingByGender[g] = mainRemG;
        reserveRemainingByGender[g] = resRemG;
        remainingByGender[g] = remG;

        mainRemainingTotal += mainRemG;
        reserveRemainingTotal += resRemG;
        remainingTotal += remG;

        mainStatusByGender[g] = mainLim <= 0 ? "closed" : mainUsedG >= mainLim ? "full" : "open";
        reserveStatusByGender[g] = resLim <= 0 ? "closed" : resUsedG >= resLim ? "full" : "open";

        if (mainStatusByGender[g] === "open" || reserveStatusByGender[g] === "open") {
          genderStatus[g] = "open";
          nextRoleByGender[g] = mainStatusByGender[g] === "open" ? "main" : "reserve";
          isFullOverall = false;
        } else if (capG <= 0) {
          genderStatus[g] = "closed";
          nextRoleByGender[g] = "closed";
        } else {
          genderStatus[g] = "full";
          nextRoleByGender[g] = "full";
        }
      }
    } else {
      const allowed = Array.isArray(q.allowedGenders) ? q.allowedGenders : GENDERS;
      mainCapacity = q.totalLimit || 0;
      reserveCapacity = q.totalReserve || 0;
      capacity = mainCapacity + reserveCapacity;
      const hasAllowed = allowed.length > 0;

      mainRemainingTotal = hasAllowed ? Math.max(0, mainCapacity - mainUsedTotal) : 0;
      reserveRemainingTotal = hasAllowed ? Math.max(0, reserveCapacity - reserveUsedTotal) : 0;
      remainingTotal = mainRemainingTotal + reserveRemainingTotal;

      const mainPoolStatus =
        !hasAllowed || mainCapacity <= 0 ? "closed" : mainUsedTotal >= mainCapacity ? "full" : "open";
      const reservePoolStatus =
        !hasAllowed || reserveCapacity <= 0
          ? "closed"
          : reserveUsedTotal >= reserveCapacity
            ? "full"
            : "open";
      const poolOpen = mainPoolStatus === "open" || reservePoolStatus === "open";
      isFullOverall = !poolOpen;

      for (const g of GENDERS) {
        totalLimitsByGender[g] = allowed.includes(g) ? capacity : 0;
        if (!allowed.includes(g)) {
          mainRemainingByGender[g] = 0;
          reserveRemainingByGender[g] = 0;
          remainingByGender[g] = 0;
          mainStatusByGender[g] = "closed";
          reserveStatusByGender[g] = "closed";
          genderStatus[g] = "closed";
          nextRoleByGender[g] = "closed";
        } else {
          mainRemainingByGender[g] = mainRemainingTotal;
          reserveRemainingByGender[g] = reserveRemainingTotal;
          remainingByGender[g] = remainingTotal;
          mainStatusByGender[g] = mainPoolStatus;
          reserveStatusByGender[g] = reservePoolStatus;
          if (poolOpen) {
            genderStatus[g] = "open";
            nextRoleByGender[g] = mainPoolStatus === "open" ? "main" : "reserve";
          } else if (capacity <= 0) {
            genderStatus[g] = "closed";
            nextRoleByGender[g] = "closed";
          } else {
            genderStatus[g] = "full";
            nextRoleByGender[g] = "full";
          }
        }
      }
    }

    const allowedList = Array.isArray(q.allowedGenders) ? q.allowedGenders : GENDERS;
    const mainStatusOverall =
      allowedList.length === 0 || mainCapacity <= 0
        ? "closed"
        : mainRemainingTotal > 0
          ? "open"
          : "full";
    const reserveStatusOverall =
      allowedList.length === 0 || reserveCapacity <= 0
        ? "closed"
        : reserveRemainingTotal > 0
          ? "open"
          : "full";
    const isReserveOnlyOverall =
      !isFullOverall && mainRemainingTotal === 0 && reserveRemainingTotal > 0;
    const isMainOnlyOverall =
      !isFullOverall && reserveRemainingTotal === 0 && mainRemainingTotal > 0;

    statusMap[sp.id] = {
      sportId: sp.id,
      sportName: sp.name,
      shortName: sp.shortName,
      mode: q.mode,
      limits: { ...(q.limits || {}) },
      reserveLimits: { ...(q.reserveLimits || {}) },
      totalLimitsByGender,
      totalLimit: q.totalLimit || 0,
      totalReserve: q.totalReserve || 0,
      mainCapacity,
      reserveCapacity,
      capacity,
      allowedGenders: [...allowedList],
      usedTotal,
      usedByGender,
      mainUsedTotal,
      reserveUsedTotal,
      overflowUsedTotal: counts.overflowTotal,
      mainUsedByGender,
      reserveUsedByGender,
      mainRemainingTotal,
      reserveRemainingTotal,
      remainingTotal,
      mainRemainingByGender,
      reserveRemainingByGender,
      remainingByGender,
      mainStatusByGender,
      reserveStatusByGender,
      mainStatusOverall,
      reserveStatusOverall,
      genderStatus,
      nextRoleByGender,
      isReserveOnlyOverall,
      isMainOnlyOverall,
      isFullOverall,
    };
  }
  return statusMap;
}

function getRoleAvailability(status, selectedGender, role) {
  if (!status) {
    return { open: true, status: "open", remaining: 0 };
  }
  if (selectedGender) {
    const tierSt =
      role === "reserve"
        ? status.reserveStatusByGender?.[selectedGender]
        : status.mainStatusByGender?.[selectedGender];
    const rem =
      role === "reserve"
        ? status.reserveRemainingByGender?.[selectedGender]
        : status.mainRemainingByGender?.[selectedGender];
    return { open: tierSt === "open", status: tierSt || "closed", remaining: rem || 0 };
  }
  const tierSt = role === "reserve" ? status.reserveStatusOverall : status.mainStatusOverall;
  const rem = role === "reserve" ? status.reserveRemainingTotal : status.mainRemainingTotal;
  return { open: tierSt === "open", status: tierSt || "closed", remaining: rem || 0 };
}

function getSelectedGender() {
  const radio = el.form.querySelector('input[name="gender"]:checked');
  return radio ? radio.value : "";
}

function getSelectedRoleForSport(sportName) {
  const role = state.selectedSportRoles[sportName];
  return PLAYER_ROLES.includes(role) ? role : "";
}

function formatRoleChoiceLabel(role) {
  if (role === "reserve") return "ลงตัวสำรอง";
  if (role === "main") return "ลงตัวจริง";
  return "";
}

function formatRoleShortLabel(role) {
  if (role === "reserve") return "ตัวสำรอง";
  if (role === "main") return "ตัวจริง";
  return "";
}

function shortGenderLabel(gender) {
  return gender;
}

function formatAllowedGendersLabel(allowedGenders) {
  if (!allowedGenders || allowedGenders.length === 0) return "ปิดรับชั่วคราว";
  if (allowedGenders.length === GENDERS.length) return "ชายหรือหญิง (ช/ญ)";
  return `เฉพาะ ${allowedGenders.join("-")}`;
}

function getCardAvailability(status, selectedGender) {
  if (!status) {
    return { selectable: true, isReserveOnly: false, reserveLabel: "", stateClass: "", stampText: "", stampSub: "" };
  }

  if (status.isFullOverall) {
    return {
      selectable: false,
      isReserveOnly: false,
      reserveLabel: "",
      stateClass: "is-full",
      stampText: status.capacity > 0 ? "เต็มแล้ว" : "ปิดรับ",
      stampSub:
        status.capacity > 0
          ? status.reserveCapacity > 0
            ? `ครบตัวจริง+สำรอง ${status.usedTotal}/${status.capacity} คน`
            : `ครบจำนวน ${status.usedTotal}/${status.capacity} คน`
          : "ปิดรับสมัครชั่วคราว",
    };
  }

  if (selectedGender) {
    const gState = status.genderStatus?.[selectedGender];
    const nextRole = status.nextRoleByGender?.[selectedGender];
    if (gState === "full") {
      const capG = status.totalLimitsByGender?.[selectedGender] || status.capacity;
      const hasReserve =
        status.mode === "by_gender"
          ? (status.reserveLimits?.[selectedGender] || 0) > 0
          : (status.reserveCapacity || 0) > 0;
      return {
        selectable: false,
        isReserveOnly: false,
        reserveLabel: "",
        stateClass: "is-full",
        stampText: "เต็มแล้ว",
        stampSub:
          status.mode === "by_gender"
            ? hasReserve
              ? `เพศ${selectedGender}เต็มทั้งตัวจริง+สำรอง (${status.usedByGender[selectedGender]}/${capG})`
              : `โควต้าเพศ${selectedGender}เต็ม (${status.usedByGender[selectedGender]}/${capG})`
            : hasReserve
              ? `เต็มทั้งตัวจริง+สำรองแล้ว (${status.usedTotal}/${status.capacity})`
              : `โควต้ารวมเต็มแล้ว (${status.usedTotal}/${status.capacity})`,
      };
    }
    if (gState === "closed") {
      const openList = (status.allowedGenders || []).map(shortGenderLabel).join(" • ");
      return {
        selectable: false,
        isReserveOnly: false,
        reserveLabel: "",
        stateClass: "is-full is-gender-closed",
        stampText: "ไม่เปิดรับ",
        stampSub: openList ? `เปิดเฉพาะ ${openList}` : "ปิดรับสมัครชั่วคราว",
      };
    }
    if (nextRole === "reserve") {
      const resRem = status.reserveRemainingByGender?.[selectedGender] ?? status.reserveRemainingTotal;
      return {
        selectable: true,
        isReserveOnly: true,
        reserveLabel: `ตัวจริงเต็ม • รับสำรอง (ว่าง ${resRem})`,
        stateClass: "is-reserve-only",
        stampText: "",
        stampSub: "",
      };
    }
  } else if (status.isReserveOnlyOverall) {
    return {
      selectable: true,
      isReserveOnly: true,
      reserveLabel: `ตัวจริงเต็ม • รับสำรอง (ว่าง ${status.reserveRemainingTotal})`,
      stateClass: "is-reserve-only",
      stampText: "",
      stampSub: "",
    };
  }

  return { selectable: true, isReserveOnly: false, reserveLabel: "", stateClass: "", stampText: "", stampSub: "" };
}

function initStepInfoObserver() {
  if (!el.stepInfo || typeof window.IntersectionObserver !== "function") return;
  const observer = new window.IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      state.isStepInfoInView = Boolean(entry && entry.isIntersecting);
      updateFloatingNextBar();
    },
    { threshold: 0.12 },
  );
  observer.observe(el.stepInfo);
}

function scrollToApplicantInfo() {
  if (!el.stepInfo) return;
  el.stepInfo.scrollIntoView({ behavior: "smooth", block: "start" });
  setTimeout(() => {
    if (!el.fullName.value.trim()) {
      el.fullName.focus();
    } else if (!el.department.value.trim()) {
      el.department.focus();
    }
  }, 360);
}

// ============================================================================
// Initialization
// ============================================================================
function init() {
  state.quotaStatus = computeQuotaStatusLocally([], state.quotas);
  renderSportSelectorCards();
  updateSportCardQuotaUI({ autoDeselectUnavailable: false });
  renderHeroQuotaPills();
  renderSportFilterChips();
  bindEvents();
  initStepInfoObserver();
  if (window.location.hash === "#dashboard") {
    switchTab("dashboard", { scrollIntoView: false });
  }
  fetchDashboardData({ fresh: true });
  startPolling();
}

function bindEvents() {
  // Navigation switching (topbar pills & hero buttons)
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const target = btn.getAttribute("data-nav");
      if (target === "home") return;
      e.preventDefault();
      switchTab(target, { scrollIntoView: true });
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
    radio.addEventListener("change", () => {
      clearFieldError("gender");
      clearFieldError("sports");
      clearFieldError("playerRole");
      updateSportCardQuotaUI({ autoDeselectUnavailable: true, notifyOnDeselect: true });
    });
  });

  // Quick bulk-role buttons inside Step 2 when >= 2 sports are selected
  if (el.roleQuickActions) {
    el.roleQuickActions.querySelectorAll("[data-quick-role]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetRole = btn.getAttribute("data-quick-role");
        applyQuickRoleToSelectedSports(targetRole);
      });
    });
  }

  // Quick jump from Step 1 (sports) -> Step 2 (athlete details)
  if (el.scrollToInfoBtn) {
    el.scrollToInfoBtn.addEventListener("click", scrollToApplicantInfo);
  }
  if (el.floatingNextBtn) {
    el.floatingNextBtn.addEventListener("click", scrollToApplicantInfo);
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

  if (el.roleFilter) {
    el.roleFilter.addEventListener("change", () => {
      state.filterRole = el.roleFilter.value;
      renderTable();
    });
  }

  // Modals
  el.modalGoDashboard.addEventListener("click", () => {
    closeSuccessModal();
    switchTab("dashboard", { scrollIntoView: true });
  });

  el.modalRegisterAnother.addEventListener("click", () => {
    closeSuccessModal();
    el.sportsSelector.scrollIntoView({ behavior: "smooth", block: "center" });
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
      fetchDashboardData({ fresh: true });
      startPolling();
    } else {
      stopPolling();
    }
  });
}

function switchTab(tabName, { scrollIntoView = false } = {}) {
  state.activeTab = tabName === "dashboard" ? "dashboard" : "register";

  const isRegister = state.activeTab === "register";
  el.panelRegister.classList.toggle("is-active", isRegister);
  el.panelDashboard.classList.toggle("is-active", !isRegister);

  document.querySelectorAll(".topbar-nav .nav-pill").forEach((pill) => {
    pill.classList.toggle("is-active", pill.getAttribute("data-nav") === state.activeTab);
  });

  if (!isRegister) {
    requestAnimationFrame(() => {
      renderCharts();
      state.sportsChart?.resize();
      state.genderChart?.resize();
    });
  }

  updateFloatingNextBar();

  if (scrollIntoView) {
    const targetPanel = isRegister ? el.panelRegister : el.panelDashboard;
    targetPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// ============================================================================
// Registration Form, Sport Cards & Per-Sport Main/Reserve Role Selector
// ============================================================================
function toggleSportSelection(sport) {
  const card = el.sportsSelector.querySelector(`.sport-card[data-sport-id="${sport.id}"]`);
  if (!card || card.classList.contains("is-full")) return;

  state.lastAutoDeselectWarning = "";
  if (state.selectedSports.has(sport.name)) {
    state.selectedSports.delete(sport.name);
    delete state.selectedSportRoles[sport.name];
  } else {
    state.selectedSports.add(sport.name);
  }

  syncSportCardSelectionUI(card, sport);
  renderPerSportRoleSelectors();
  updateSelectedSportsSummary();
  updateRoleQuotaHint();
  clearFieldError("sports");
  clearFieldError("playerRole");
}

function applyQuickRoleToSelectedSports(targetRole) {
  if (!PLAYER_ROLES.includes(targetRole)) return;
  const selected = getSelectedSports();
  const selectedGender = getSelectedGender();
  const skipped = [];

  for (const spName of selected) {
    const sp = SPORT_BY_NAME.get(spName);
    const st = sp ? state.quotaStatus?.[sp.id] : null;
    const avail = getRoleAvailability(st, selectedGender, targetRole);
    if (avail.open) {
      state.selectedSportRoles[spName] = targetRole;
    } else if (sp) {
      skipped.push(sp.shortName);
    }
  }

  for (const sp of SPORTS) {
    const card = el.sportsSelector.querySelector(`.sport-card[data-sport-id="${sp.id}"]`);
    syncSportCardSelectionUI(card, sp);
  }
  renderPerSportRoleSelectors();
  updateSelectedSportsSummary();
  updateRoleQuotaHint();
  clearFieldError("playerRole");

  if (skipped.length > 0) {
    showToast(`${skipped.join(", ")} ไม่มีที่ว่างสำหรับ${formatRoleChoiceLabel(targetRole)}`);
  }
}

function renderPerSportRoleSelectors() {
  if (!el.perSportRolesContainer) return;
  const selected = getSelectedSports();
  const selectedGender = getSelectedGender();

  el.perSportRolesContainer.textContent = "";

  if (el.roleQuickActions) {
    el.roleQuickActions.classList.toggle("hidden", selected.length < 2);
  }

  if (selected.length === 0) {
    const empty = document.createElement("div");
    empty.className = "role-empty-placeholder";
    empty.textContent =
      "👆 กรุณาเลือกชนิดกีฬาด้านบนอย่างน้อย 1 รายการ เพื่อเลือก ลงตัวจริง หรือ ลงตัวสำรอง แยกตามแต่ละกีฬาครับ";
    el.perSportRolesContainer.appendChild(empty);
    return;
  }

  for (const spName of selected) {
    const sport = SPORT_BY_NAME.get(spName);
    if (!sport) continue;
    const status = state.quotaStatus?.[sport.id];
    const mainAvail = getRoleAvailability(status, selectedGender, "main");
    const resAvail = getRoleAvailability(status, selectedGender, "reserve");
    const chosenRole = getSelectedRoleForSport(sport.name);

    const row = document.createElement("div");
    row.className = `role-per-sport-row${chosenRole ? " is-chosen" : ""}${chosenRole === "reserve" ? " is-reserve" : ""}`;
    row.dataset.roleSportId = sport.id;

    const rowHead = document.createElement("div");
    rowHead.className = "role-per-sport-head";

    const sportPill = document.createElement("span");
    sportPill.className = `sport-badge ${sport.badgeClass}`;
    sportPill.textContent = `${sport.number}. ${sport.shortName}`;

    const meta = document.createElement("span");
    meta.className = "role-per-sport-meta";
    const mainTxt = mainAvail.open
      ? `จริงว่าง ${mainAvail.remaining}`
      : mainAvail.status === "closed"
        ? "ปิดรับตัวจริง"
        : "ตัวจริงเต็ม";
    const resTxt = resAvail.open
      ? `สำรองว่าง ${resAvail.remaining}`
      : resAvail.status === "closed"
        ? "ปิดรับสำรอง"
        : "สำรองเต็ม";
    meta.textContent = `${mainTxt} • ${resTxt}`;

    rowHead.append(sportPill, meta);

    const pills = document.createElement("div");
    pills.className = "gender-pills choice-pills role-pills";
    pills.setAttribute("role", "radiogroup");
    pills.setAttribute("aria-label", `ตำแหน่งที่ต้องการลงสมัครสำหรับ ${sport.shortName}`);

    const options = [
      {
        value: "main",
        icon: "🏅",
        title: "ลงตัวจริง",
        avail: mainAvail,
        cls: "choice-pill-main",
      },
      {
        value: "reserve",
        icon: "🛡️",
        title: "ลงตัวสำรอง",
        avail: resAvail,
        cls: "choice-pill-reserve",
      },
    ];

    for (const opt of options) {
      const label = document.createElement("label");
      label.className = `gender-pill choice-pill ${opt.cls}${!opt.avail.open ? " is-disabled" : ""}`;

      const input = document.createElement("input");
      input.type = "radio";
      input.name = `sportRole__${sport.id}`;
      input.value = opt.value;
      input.checked = chosenRole === opt.value;
      input.disabled = !opt.avail.open;
      input.addEventListener("change", () => {
        if (!input.checked) return;
        state.selectedSportRoles[sport.name] = opt.value;
        row.classList.remove("is-missing-role");
        row.classList.add("is-chosen");
        row.classList.toggle("is-reserve", opt.value === "reserve");
        clearFieldError("playerRole");
        clearFieldError("sports");
        const card = el.sportsSelector.querySelector(`.sport-card[data-sport-id="${sport.id}"]`);
        syncSportCardSelectionUI(card, sport);
        updateSelectedSportsSummary();
        updateRoleQuotaHint();
      });

      const box = document.createElement("span");
      box.className = "gender-pill-box choice-pill-box choice-pill-stacked";

      const topLine = document.createElement("span");
      topLine.className = "choice-pill-main-line";
      const iconSpan = document.createElement("span");
      iconSpan.setAttribute("aria-hidden", "true");
      iconSpan.textContent = opt.icon;
      topLine.append(iconSpan, document.createTextNode(` ${opt.title}`));

      const subLine = document.createElement("small");
      subLine.className = "choice-pill-sub";
      subLine.textContent = opt.avail.open
        ? `ว่าง ${opt.avail.remaining} ที่`
        : opt.avail.status === "closed"
          ? "ปิดรับ"
          : "เต็มแล้ว";

      box.append(topLine, subLine);
      label.append(input, box);
      pills.appendChild(label);
    }

    row.append(rowHead, pills);
    el.perSportRolesContainer.appendChild(row);
  }
}

function renderSportSelectorCards() {
  el.sportsSelector.textContent = "";

  SPORTS.forEach((sport, idx) => {
    const card = document.createElement("div");
    card.className = "sport-card";
    card.setAttribute("role", "checkbox");
    card.setAttribute("tabindex", "0");
    card.setAttribute("aria-checked", "false");
    card.setAttribute("aria-label", sport.name);
    card.style.setProperty("--sport-accent", sport.accent);
    card.style.setProperty("--sport-soft", sport.soft);
    card.style.setProperty("--card-stagger", `${idx * 70}ms`);
    card.dataset.sportId = sport.id;
    card.dataset.sportName = sport.name;

    card.addEventListener("click", () => toggleSportSelection(sport));
    card.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        toggleSportSelection(sport);
      }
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

    // Reserve-phase notice tag when main quota is full and reserve slots are open
    const reserveTag = document.createElement("span");
    reserveTag.className = "sport-reserve-tag";
    reserveTag.setAttribute("aria-hidden", "true");
    reserveTag.textContent = "ตัวจริงเต็ม • รับสำรอง";

    // Greyed-out diagonal "เต็มแล้ว" / "ไม่เปิดรับ" stamp overlay
    const fullOverlay = document.createElement("div");
    fullOverlay.className = "sport-full-overlay";
    fullOverlay.setAttribute("aria-hidden", "true");

    const ribbon = document.createElement("div");
    ribbon.className = "sport-full-ribbon";

    const stampText = document.createElement("span");
    stampText.className = "sport-full-stamp-text";
    stampText.textContent = "เต็มแล้ว";

    const stampSub = document.createElement("span");
    stampSub.className = "sport-full-stamp-sub";
    stampSub.textContent = "โควต้าเต็มครบแล้ว";

    ribbon.append(stampText, stampSub);
    fullOverlay.appendChild(ribbon);

    media.append(img, reserveTag, checkBadge, fullOverlay);

    const body = document.createElement("div");
    body.className = "sport-card-body";

    const topBar = document.createElement("div");
    topBar.className = "sport-card-top";

    const shortPill = document.createElement("span");
    shortPill.className = "sport-short-pill";
    shortPill.textContent = sport.shortName;

    const selectPill = document.createElement("span");
    selectPill.className = "sport-select-pill";
    selectPill.setAttribute("aria-hidden", "true");
    selectPill.textContent = "+ เลือก";

    topBar.append(shortPill, selectPill);

    const title = document.createElement("div");
    title.className = "sport-card-title";
    title.textContent = `${sport.number}. ${sport.name}`;

    // Quota progress & per-gender breakdown box
    const quotaBox = document.createElement("div");
    quotaBox.className = "sport-quota-box";
    quotaBox.dataset.quotaBox = sport.id;

    const quotaHead = document.createElement("div");
    quotaHead.className = "sport-quota-head";

    const countSpan = document.createElement("span");
    countSpan.className = "sport-live-count";
    countSpan.dataset.sportId = sport.id;
    countSpan.textContent = "0/0 คน";

    quotaHead.append(countSpan);

    const barTrack = document.createElement("div");
    barTrack.className = "sport-quota-track";
    const barFill = document.createElement("div");
    barFill.className = "sport-quota-fill";
    barFill.dataset.quotaFill = sport.id;
    barTrack.appendChild(barFill);

    const pillsWrap = document.createElement("div");
    pillsWrap.className = "sport-quota-pills";
    pillsWrap.dataset.quotaPills = sport.id;

    quotaBox.append(quotaHead, barTrack, pillsWrap);

    const statusNote = document.createElement("div");
    statusNote.className = "sport-card-note hidden";
    statusNote.dataset.sportNote = sport.id;

    body.append(topBar, title, quotaBox, statusNote);
    card.append(media, body);

    el.sportsSelector.appendChild(card);
  });
}

function syncSportCardSelectionUI(card, sport) {
  if (!card || !sport) return;
  const chosenRole = getSelectedRoleForSport(sport.name);
  const isSelected = state.selectedSports.has(sport.name);
  const isFull = card.classList.contains("is-full");

  card.classList.toggle("is-selected", isSelected);
  card.classList.toggle("is-selected-main", isSelected && chosenRole === "main");
  card.classList.toggle("is-selected-reserve", isSelected && chosenRole === "reserve");
  card.setAttribute("aria-checked", String(isSelected));

  const checkBadge = card.querySelector(".sport-check-badge");
  if (checkBadge) {
    if (!isSelected) {
      checkBadge.textContent = "✓";
    } else if (chosenRole === "main") {
      checkBadge.textContent = "✓ ตัวจริง";
    } else if (chosenRole === "reserve") {
      checkBadge.textContent = "✓ ตัวสำรอง";
    } else {
      checkBadge.textContent = "✓ เลือกแล้ว";
    }
  }

  const selectPill = card.querySelector(".sport-select-pill");
  if (selectPill) {
    if (isFull) {
      selectPill.className = "sport-select-pill is-unavailable";
      selectPill.textContent = card.dataset.unavailableLabel || "เต็มแล้ว";
    } else if (isSelected) {
      selectPill.className = `sport-select-pill is-selected${chosenRole === "reserve" ? " is-reserve" : ""}`;
      selectPill.textContent =
        chosenRole === "reserve"
          ? "✓ ตัวสำรอง"
          : chosenRole === "main"
            ? "✓ ตัวจริง"
            : "✓ เลือกแล้ว";
    } else {
      selectPill.className = "sport-select-pill";
      selectPill.textContent = "+ เลือก";
    }
  }
}

function updateRoleQuotaHint() {
  if (!el.roleQuotaHint) return;
  const selected = getSelectedSports();

  if (selected.length === 0) {
    el.roleQuotaHint.textContent =
      "✨ คุณสามารถเลือกผสม ลงตัวจริง และ ลงตัวสำรอง ต่างชนิดกีฬาได้ในการสมัครครั้งเดียว";
    return;
  }

  const missing = selected.filter((name) => !getSelectedRoleForSport(name));
  if (missing.length === 0) {
    const mainCnt = selected.filter((n) => getSelectedRoleForSport(n) === "main").length;
    const resCnt = selected.filter((n) => getSelectedRoleForSport(n) === "reserve").length;
    const parts = [];
    if (mainCnt > 0) parts.push(`ตัวจริง ${mainCnt} กีฬา`);
    if (resCnt > 0) parts.push(`ตัวสำรอง ${resCnt} กีฬา`);
    el.roleQuotaHint.textContent = `✅ เลือกตำแหน่งครบทั้ง ${selected.length} กีฬาแล้ว (${parts.join(" • ")})`;
  } else {
    el.roleQuotaHint.textContent = `👆 กรุณาเลือก ลงตัวจริง หรือ ลงตัวสำรอง ให้ครบอีก ${missing.length} กีฬาด้านบน (เลือกผสมต่างกีฬากันได้ในครั้งเดียว)`;
  }
}

function updateSportCardQuotaUI({ autoDeselectUnavailable = true, notifyOnDeselect = false } = {}) {
  const selectedGender = getSelectedGender();
  const deselectedReasons = [];

  for (const sport of SPORTS) {
    const status = state.quotaStatus?.[sport.id];
    const card = el.sportsSelector.querySelector(`.sport-card[data-sport-id="${sport.id}"]`);
    if (!card || !status) continue;

    const countSpan = card.querySelector(`[data-sport-id="${sport.id}"].sport-live-count`);
    const barFill = card.querySelector(`[data-quota-fill="${sport.id}"]`);
    const pillsWrap = card.querySelector(`[data-quota-pills="${sport.id}"]`);
    const reserveTag = card.querySelector(".sport-reserve-tag");
    const stampText = card.querySelector(".sport-full-stamp-text");
    const stampSub = card.querySelector(".sport-full-stamp-sub");
    const statusNote = card.querySelector(`[data-sport-note="${sport.id}"]`);

    const avail = getCardAvailability(status, selectedGender);

    // 1. Update summary count & progress bar
    const ratio = status.capacity > 0 ? Math.min(100, Math.round((status.usedTotal / status.capacity) * 100)) : 100;
    if (countSpan) {
      if (status.isFullOverall) {
        countSpan.textContent = `เต็ม ${status.usedTotal}/${status.capacity} คน`;
      } else if (status.reserveCapacity > 0) {
        countSpan.textContent = `จริง ${status.mainUsedTotal}/${status.mainCapacity} • สำรอง ${status.reserveUsedTotal}/${status.reserveCapacity}`;
      } else {
        countSpan.textContent = `สมัคร ${status.usedTotal}/${status.capacity} คน`;
      }
    }
    if (barFill) {
      barFill.style.width = `${ratio}%`;
      barFill.classList.toggle("is-reserve", !status.isFullOverall && (avail.isReserveOnly || status.isReserveOnlyOverall));
      barFill.classList.toggle("is-almost", !status.isFullOverall && !avail.isReserveOnly && !status.isReserveOnlyOverall && ratio >= 80);
      barFill.classList.toggle("is-full", status.isFullOverall || !avail.selectable);
    }

    // 2. Render per-gender / mode breakdown pills (Main + Reserve)
    if (pillsWrap) {
      pillsWrap.textContent = "";
      if (status.mode === "by_gender") {
        const visibleGenders = GENDERS.filter(
          (g) =>
            (status.limits?.[g] || 0) + (status.reserveLimits?.[g] || 0) > 0 ||
            (status.usedByGender?.[g] || 0) > 0,
        );
        if (visibleGenders.length === 0) {
          const closedTag = document.createElement("span");
          closedTag.className = "q-pill q-pill-full";
          closedTag.textContent = "ปิดรับชั่วคราว";
          pillsWrap.appendChild(closedTag);
        } else {
          for (const g of visibleGenders) {
            const mainLim = status.limits?.[g] || 0;
            const resLim = status.reserveLimits?.[g] || 0;
            const capG = mainLim + resLim;
            const usedG = status.usedByGender?.[g] || 0;
            const mainUsedG = status.mainUsedByGender?.[g] ?? Math.min(usedG, mainLim);
            const resUsedG = status.reserveUsedByGender?.[g] ?? Math.max(0, Math.min(usedG - mainLim, resLim));
            const gState = status.genderStatus?.[g];
            const nextRole = status.nextRoleByGender?.[g];

            const pill = document.createElement("span");
            const pillStateClass =
              gState === "full" || gState === "closed"
                ? " q-pill-full"
                : nextRole === "reserve"
                  ? " q-pill-reserve"
                  : "";
            pill.className = `q-pill${pillStateClass}${selectedGender === g ? " q-pill-mine" : ""}`;

            if (gState === "full") {
              pill.textContent = `${shortGenderLabel(g)} เต็ม (${usedG}/${capG})`;
            } else if (nextRole === "reserve") {
              pill.textContent = `${shortGenderLabel(g)} จริงเต็ม • สำรอง ${resUsedG}/${resLim}`;
            } else if (resLim > 0) {
              pill.textContent = `${shortGenderLabel(g)} จริง ${mainUsedG}/${mainLim} • สำรอง ${resUsedG}/${resLim}`;
            } else {
              pill.textContent = `${shortGenderLabel(g)} จริง ${mainUsedG}/${mainLim}`;
            }
            pillsWrap.appendChild(pill);
          }
        }
      } else {
        const ruleLabel = formatAllowedGendersLabel(status.allowedGenders);
        if (status.isFullOverall) {
          const fullPill = document.createElement("span");
          fullPill.className = "q-pill q-pill-full";
          fullPill.textContent = `${ruleLabel} • เต็มแล้ว (${status.usedTotal}/${status.capacity})`;
          pillsWrap.appendChild(fullPill);
        } else {
          const rulePill = document.createElement("span");
          rulePill.className = "q-pill";
          rulePill.textContent = ruleLabel;
          pillsWrap.appendChild(rulePill);

          const mainPill = document.createElement("span");
          mainPill.className = `q-pill ${status.mainRemainingTotal === 0 ? "q-pill-full" : "q-pill-open"}`;
          mainPill.textContent =
            status.mainRemainingTotal === 0
              ? `ตัวจริง เต็ม (${status.mainUsedTotal}/${status.mainCapacity})`
              : `ตัวจริง ${status.mainUsedTotal}/${status.mainCapacity}`;
          pillsWrap.appendChild(mainPill);

          if (status.reserveCapacity > 0) {
            const resPill = document.createElement("span");
            resPill.className = `q-pill ${
              status.reserveRemainingTotal === 0
                ? "q-pill-full"
                : status.mainRemainingTotal === 0
                  ? "q-pill-reserve"
                  : ""
            }`;
            resPill.textContent = `สำรอง ${status.reserveUsedTotal}/${status.reserveCapacity}`;
            pillsWrap.appendChild(resPill);
          }
        }
      }
    }

    // 3. Apply greyed-out + "เต็มแล้ว" / "ไม่เปิดรับ" or reserve-only styling
    card.classList.toggle("is-full", !avail.selectable);
    card.classList.toggle("is-gender-closed", avail.stateClass.includes("is-gender-closed"));
    card.classList.toggle("is-reserve-only", avail.selectable && avail.isReserveOnly);
    card.dataset.unavailableLabel = avail.stampText || "เต็มแล้ว";

    if (reserveTag) {
      reserveTag.textContent = avail.reserveLabel || "ตัวจริงเต็ม • รับสำรอง";
    }
    if (stampText) stampText.textContent = avail.stampText || "เต็มแล้ว";
    if (stampSub) stampSub.textContent = avail.stampSub || "โควต้าเต็มครบแล้ว";

    if (statusNote) {
      if (!avail.selectable && avail.stampSub) {
        statusNote.className = "sport-card-note is-unavailable";
        statusNote.textContent = `${avail.stampText}: ${avail.stampSub}`;
      } else if (avail.selectable && avail.isReserveOnly) {
        statusNote.className = "sport-card-note is-reserve";
        statusNote.textContent = avail.reserveLabel || "ตัวจริงเต็ม • รับสำรอง";
      } else {
        statusNote.className = "sport-card-note hidden";
        statusNote.textContent = "";
      }
    }

    const wasSelected = state.selectedSports.has(sport.name);
    if (!avail.selectable) {
      if (wasSelected && autoDeselectUnavailable) {
        state.selectedSports.delete(sport.name);
        delete state.selectedSportRoles[sport.name];
        deselectedReasons.push(`${sport.shortName} (${avail.stampSub || avail.stampText})`);
      }
      card.setAttribute("aria-disabled", "true");
      card.setAttribute("tabindex", "-1");
    } else {
      card.removeAttribute("aria-disabled");
      card.setAttribute("tabindex", "0");
      const chosenRole = getSelectedRoleForSport(sport.name);
      if (wasSelected && chosenRole && autoDeselectUnavailable) {
        const chosenAvail = getRoleAvailability(status, selectedGender, chosenRole);
        if (!chosenAvail.open) {
          delete state.selectedSportRoles[sport.name];
          const altRole = chosenRole === "reserve" ? "main" : "reserve";
          const altAvail = getRoleAvailability(status, selectedGender, altRole);
          const hint = altAvail.open
            ? ` — กรุณาเลือก "${formatRoleChoiceLabel(altRole)}" แทนได้`
            : "";
          deselectedReasons.push(
            `${sport.shortName} (${formatRoleShortLabel(chosenRole)}เต็ม/ปิดรับ${hint})`,
          );
        }
      }
    }
    syncSportCardSelectionUI(card, sport);
  }

  const contextLabel = selectedGender ? `เพศ${selectedGender}` : "";

  if (deselectedReasons.length > 0) {
    state.lastAutoDeselectWarning = `⚠️ ปรับรายการอัตโนมัติ${contextLabel ? ` (${contextLabel})` : ""}: ${deselectedReasons.join(" • ")}`;
  } else if (notifyOnDeselect) {
    state.lastAutoDeselectWarning = "";
  }

  // Update helpful quota notice banner above sports grid
  if (el.quotaGenderNotice) {
    if (deselectedReasons.length > 0) {
      el.quotaGenderNotice.className = "quota-notice-bar is-warn";
      el.quotaGenderNotice.textContent = state.lastAutoDeselectWarning;
    } else if (selectedGender) {
      const availList = SPORTS.map((sp) =>
        getCardAvailability(state.quotaStatus?.[sp.id], selectedGender),
      );
      const openCount = availList.filter((a) => a.selectable).length;
      const reserveOnlyCount = availList.filter((a) => a.selectable && a.isReserveOnly).length;
      const mainOpenCount = openCount - reserveOnlyCount;

      el.quotaGenderNotice.className = "quota-notice-bar is-info";
      if (openCount === 0) {
        el.quotaGenderNotice.textContent = `⛔ ขณะนี้ไม่มีกีฬาที่เปิดรับสำหรับ${contextLabel}`;
      } else if (reserveOnlyCount > 0) {
        el.quotaGenderNotice.textContent = `✨ แสดงโควต้าสำหรับ${contextLabel} — เปิดรับ ${openCount} กีฬา (ว่างตัวจริง ${mainOpenCount} • รับเฉพาะตัวสำรอง ${reserveOnlyCount})`;
      } else {
        el.quotaGenderNotice.textContent = `✨ แสดงโควต้าสำหรับ${contextLabel} — เปิดรับอยู่ ${openCount} ชนิดกีฬา (การ์ดสีเทาคือเต็มแล้วหรือไม่เปิดรับ)`;
      }
    } else {
      el.quotaGenderNotice.className = "quota-notice-bar hidden";
      el.quotaGenderNotice.textContent = "";
    }
  }

  if (notifyOnDeselect && deselectedReasons.length > 0) {
    showToast(`อัปเดตรายการกีฬาที่ไม่ว่างสำหรับ${contextLabel || "เงื่อนไขที่เลือก"}แล้ว`);
  }

  renderPerSportRoleSelectors();
  updateSelectedSportsSummary();
  updateRoleQuotaHint();
}

function renderHeroQuotaPills() {
  if (!el.heroQuotaPills) return;
  el.heroQuotaPills.textContent = "";

  for (const sport of SPORTS) {
    const st = state.quotaStatus?.[sport.id];
    const pill = document.createElement("span");
    const isFull = Boolean(st?.isFullOverall);
    const isReserveOnly = Boolean(st?.isReserveOnlyOverall);
    pill.className = `hero-q-pill${isFull ? " is-full" : isReserveOnly ? " is-reserve" : ""}`;

    const dot = document.createElement("span");
    dot.className = "hero-q-dot";
    dot.style.background = isFull ? "#9CA3AF" : isReserveOnly ? "#D97706" : sport.accent;

    const text = document.createElement("span");
    if (!st) {
      text.textContent = sport.shortName;
    } else if (isFull) {
      text.textContent = `${sport.shortName}: เต็มแล้ว`;
    } else if (isReserveOnly) {
      text.textContent = `${sport.shortName}: รับสำรอง ${st.reserveRemainingTotal}/${st.reserveCapacity}`;
    } else if (st.reserveCapacity > 0) {
      text.textContent = `${sport.shortName}: จริงว่าง ${st.mainRemainingTotal}/${st.mainCapacity} • สำรอง ${st.reserveRemainingTotal}/${st.reserveCapacity}`;
    } else {
      text.textContent = `${sport.shortName}: ว่าง ${st.remainingTotal}/${st.capacity}`;
    }

    pill.append(dot, text);
    el.heroQuotaPills.appendChild(pill);
  }
}

function getSelectedSports() {
  return SPORTS.map((sp) => sp.name).filter((name) => state.selectedSports.has(name));
}

function getSelectedSportChoices() {
  const result = {};
  for (const sp of SPORTS) {
    if (state.selectedSports.has(sp.name)) {
      const role = getSelectedRoleForSport(sp.name);
      if (role) result[sp.name] = role;
    }
  }
  return result;
}

function updateFloatingNextBar() {
  if (!el.floatingNextBar) return;
  const selected = getSelectedSports();
  const shouldShow =
    state.activeTab === "register" && selected.length > 0 && !state.isStepInfoInView;
  el.floatingNextBar.classList.toggle("hidden", !shouldShow);
  document.body.classList.toggle("has-floating-next", shouldShow);

  if (shouldShow) {
    if (el.floatingNextCount) {
      el.floatingNextCount.textContent = `🏅 เลือกแล้ว ${selected.length} กีฬา`;
    }
    if (el.floatingNextNames) {
      el.floatingNextNames.textContent = selected
        .map((name) => SPORT_BY_NAME.get(name)?.shortName || name)
        .join(" • ");
    }
  }
}

function updateSelectedSportsSummary() {
  const selected = getSelectedSports();

  if (selected.length === 0) {
    el.selectedSummary.textContent = "ยังไม่ได้เลือกชนิดกีฬา (แตะเลือกอย่างน้อย 1 รายการ)";
    if (el.submitSportsSummary) {
      el.submitSportsSummary.textContent = "กรุณาเลือกกีฬาด้านบนอย่างน้อย 1 ชนิดและกรอกข้อมูลให้ครบทุกช่อง";
    }
    if (el.scrollToInfoBtn) el.scrollToInfoBtn.classList.add("hidden");
    if (el.chosenSportsBanner) {
      el.chosenSportsBanner.classList.remove("is-ready");
      el.chosenSportsBanner.classList.toggle("is-warn", Boolean(state.lastAutoDeselectWarning));
      el.chosenSportsBanner.textContent =
        state.lastAutoDeselectWarning ||
        "👆 แตะเลือกชนิดกีฬาด้านบนอย่างน้อย 1 รายการ แล้วกรอกข้อมูลของคุณด้านล่างได้เลยครับ";
    }
    updateFloatingNextBar();
    return;
  }

  const formattedNames = selected.map((name) => {
    const info = SPORT_BY_NAME.get(name);
    const short = info?.shortName || name;
    const roleShort = formatRoleShortLabel(getSelectedRoleForSport(name));
    return roleShort ? `${short} (${roleShort})` : short;
  });
  el.selectedSummary.textContent = "";
  const strong = document.createElement("strong");
  strong.textContent = `เลือกแล้ว ${selected.length} กีฬา: `;
  el.selectedSummary.append(strong, document.createTextNode(formattedNames.join(" • ")));

  if (el.submitSportsSummary) {
    el.submitSportsSummary.textContent = "";
    const s2 = document.createElement("strong");
    s2.textContent = `พร้อมลงแข่ง ${selected.length} กีฬา: `;
    el.submitSportsSummary.append(s2, document.createTextNode(formattedNames.join(" • ")));
  }

  if (el.scrollToInfoBtn) {
    el.scrollToInfoBtn.classList.remove("hidden");
    const lbl = el.scrollToInfoBtn.querySelector(".next-step-label");
    if (lbl) lbl.textContent = `ถัดไป: กรอกข้อมูลผู้สมัคร (${selected.length} กีฬา)`;
  }

  if (el.chosenSportsBanner) {
    el.chosenSportsBanner.classList.remove("is-warn");
    el.chosenSportsBanner.classList.add("is-ready");
    el.chosenSportsBanner.textContent = "";
    const label = document.createElement("strong");
    label.textContent = `กีฬาที่คุณเลือก (${selected.length} รายการ): `;
    el.chosenSportsBanner.appendChild(label);
    const wrap = document.createElement("span");
    wrap.className = "sport-badges";
    for (const spName of selected) {
      const info = SPORT_BY_NAME.get(spName);
      const role = getSelectedRoleForSport(spName);
      const roleShort = formatRoleShortLabel(role);
      const isReserve = role === "reserve";
      const pill = document.createElement("span");
      pill.className = `sport-badge ${info ? info.badgeClass : "sport-badge-3"}${isReserve ? " is-reserve-badge" : ""}`;
      pill.textContent = info
        ? roleShort
          ? `${info.shortName} • ${roleShort}`
          : info.shortName
        : spName;
      wrap.appendChild(pill);
    }
    el.chosenSportsBanner.appendChild(wrap);
    if (state.lastAutoDeselectWarning) {
      const warnNote = document.createElement("div");
      warnNote.className = "chosen-banner-warn";
      warnNote.textContent = state.lastAutoDeselectWarning;
      el.chosenSportsBanner.appendChild(warnNote);
    }
  }

  updateFloatingNextBar();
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
  const gender = getSelectedGender();
  const phoneDigits = el.phone.value.replace(/[^\d]/g, "");

  if (sports.length === 0) {
    errors.sports = "กรุณาเลือกชนิดกีฬาที่ต้องการสมัครอย่างน้อย 1 รายการที่ยังเปิดรับครับ";
  }
  if (fullName.length < 2) {
    errors.fullName = "กรุณากรอกชื่อ - สกุล (อย่างน้อย 2 ตัวอักษร)";
  }
  if (department.length < 1) {
    errors.department = "กรุณากรอกแผนก / หน่วยงาน";
  }
  if (!GENDERS.includes(gender)) {
    errors.gender = "กรุณาเลือกเพศ (ชาย / หญิง)";
  }

  // Check every selected sport has an explicit main/reserve role chosen
  const missingRoleNames = [];
  if (el.perSportRolesContainer) {
    el.perSportRolesContainer.querySelectorAll(".role-per-sport-row").forEach((r) => {
      r.classList.remove("is-missing-role");
    });
  }
  for (const spName of sports) {
    const sp = SPORT_BY_NAME.get(spName);
    const chosenRole = getSelectedRoleForSport(spName);
    if (!chosenRole) {
      missingRoleNames.push(sp ? sp.shortName : spName);
      if (sp && el.perSportRolesContainer) {
        const row = el.perSportRolesContainer.querySelector(`[data-role-sport-id="${sp.id}"]`);
        if (row) row.classList.add("is-missing-role");
      }
    }
  }
  if (sports.length > 0 && missingRoleNames.length > 0) {
    errors.playerRole = `กรุณาเลือกตำแหน่ง (ลงตัวจริง / ลงตัวสำรอง) ให้ครบ: ${missingRoleNames.join(", ")}`;
  }

  if (!/^0\d{8,9}$/.test(phoneDigits)) {
    errors.phone = "กรุณากรอกเบอร์โทรศัพท์ที่ถูกต้อง (9–10 หลัก ขึ้นต้นด้วย 0)";
  }

  // Client-side quota check against current gender & per-sport chosen role
  const sportChoices = getSelectedSportChoices();
  if (!errors.sports && !errors.gender && !errors.playerRole) {
    const quotaProblems = [];
    for (const spName of sports) {
      const sp = SPORT_BY_NAME.get(spName);
      const status = sp ? state.quotaStatus?.[sp.id] : null;
      const chosenRole = sportChoices[spName];
      const roleAvail = getRoleAvailability(status, gender, chosenRole);
      if (!roleAvail.open) {
        const roleLabel = formatRoleShortLabel(chosenRole);
        const altRole = chosenRole === "reserve" ? "main" : "reserve";
        const altAvail = getRoleAvailability(status, gender, altRole);
        const altHint = altAvail.open
          ? ` (เลือก "${formatRoleChoiceLabel(altRole)}" แทนได้ ว่าง ${altAvail.remaining} ที่)`
          : "";
        quotaProblems.push(
          `${sp.shortName} (${roleLabel}): ${roleAvail.status === "closed" ? "ไม่เปิดรับ" : "เต็มแล้ว"}${altHint}`,
        );
      }
    }
    if (quotaProblems.length > 0) {
      errors.playerRole = `ไม่สามารถสมัครได้ (${quotaProblems.join(" • ")})`;
    }
  }

  ["sports", "fullName", "department", "gender", "playerRole", "phone"].forEach((key) => {
    setFieldError(key, errors[key] || "");
  });

  if (Object.keys(errors).length > 0) {
    const firstKey = Object.keys(errors)[0];
    const focusTarget =
      firstKey === "sports"
        ? el.sportsSelector
        : firstKey === "gender"
          ? el.form.querySelector('input[name="gender"]')
          : firstKey === "playerRole"
            ? el.perSportRolesContainer?.querySelector(".is-missing-role input:not(:disabled)") ||
              el.perSportRolesContainer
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
    sportChoices,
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
      // If quota filled up while user was filling the form, refresh card states immediately
      if (resp.status === 409 && (data.quotaStatus || data.quotas)) {
        if (data.quotas) state.quotas = data.quotas;
        if (Array.isArray(data.registrations)) state.registrations = data.registrations;
        if (data.summary) state.summary = data.summary;
        state.quotaStatus =
          data.quotaStatus || computeQuotaStatusLocally(state.registrations, state.quotas);
        renderAllDashboardViews();
        updateSportCardQuotaUI({ autoDeselectUnavailable: true, notifyOnDeselect: false });
      }
      if (data.errors && typeof data.errors === "object") {
        Object.entries(data.errors).forEach(([k, msg]) => setFieldError(k, msg));
      }
      el.formGlobalError.textContent =
        data.error || "ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง";
      el.formGlobalError.classList.remove("hidden");
      if (resp.status === 409) {
        el.sportsSelector.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    const saved = data.registration;
    state.highlightedId = saved?.id || null;

    if (data.quotas) state.quotas = data.quotas;

    // Instant UI update before server re-fetch completes
    if (Array.isArray(data.registrations) && data.summary) {
      applyServerData(data);
    } else if (saved) {
      state.registrations = annotateRegistrationsLocally([saved, ...state.registrations], state.quotas);
      if (data.summary) {
        state.summary = data.summary;
      } else {
        recomputeSummaryLocally();
      }
      state.quotaStatus =
        data.quotaStatus || computeQuotaStatusLocally(state.registrations, state.quotas);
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
  state.selectedSports.clear();
  state.selectedSportRoles = {};
  state.lastAutoDeselectWarning = "";
  el.sportsSelector.querySelectorAll(".sport-card").forEach((card) => {
    card.classList.remove("is-selected", "is-selected-main", "is-selected-reserve");
    card.setAttribute("aria-checked", "false");
  });
  updateSportCardQuotaUI({ autoDeselectUnavailable: false });
  ["fullName", "department", "gender", "playerRole", "phone", "sports"].forEach((key) =>
    clearFieldError(key),
  );
}

function formatSportRoleSuffix(roleInfo) {
  if (!roleInfo) return "";
  if (roleInfo.role === "reserve") return ` (ตัวสำรอง #${roleInfo.slotNumber})`;
  if (roleInfo.role === "overflow") return " (เกินโควต้า)";
  return ` (ตัวจริง #${roleInfo.slotNumber})`;
}

function openSuccessModal(record, mode) {
  el.successSubtitle.textContent =
    mode === "demo"
      ? "บันทึกในโหมดทดสอบเรียบร้อยแล้ว (ยังไม่ได้เชื่อมต่อระบบฐานข้อมูลจริง)"
      : "บันทึกข้อมูลของคุณเรียบร้อยแล้ว ยินดีต้อนรับสู่ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง 🔥";

  el.successSummaryBox.textContent = "";
  const rows = [
    ["ชื่อ - สกุล", record.fullName],
    ["แผนก", record.department],
    ["เพศ", record.gender],
    ["เบอร์โทร (แสดงแบบซ่อน)", record.maskedPhone],
    [
      "กีฬาที่สมัคร",
      record.sports
        .map((s) => `${SPORT_BY_NAME.get(s)?.shortName || s}${formatSportRoleSuffix(record.sportRoles?.[s])}`)
        .join(", "),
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
        : "เชื่อมต่อข้อมูลแบบ Realtime";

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
  if (data.quotas && typeof data.quotas === "object") {
    state.quotas = data.quotas;
  }
  const rawRegs = Array.isArray(data.registrations) ? data.registrations : [];
  state.registrations =
    rawRegs.length > 0 && rawRegs[0]?.sportRoles
      ? rawRegs
      : annotateRegistrationsLocally(rawRegs, state.quotas);
  if (data.summary) {
    state.summary = data.summary;
  } else {
    recomputeSummaryLocally();
  }
  state.quotaStatus =
    data.quotaStatus || computeQuotaStatusLocally(state.registrations, state.quotas);

  el.demoBanner.classList.toggle("hidden", state.configured);
  renderAllDashboardViews();
}

function recomputeSummaryLocally() {
  const sportCounts = Object.fromEntries(SPORTS.map((s) => [s.name, 0]));
  const sportGenderCounts = Object.fromEntries(
    SPORTS.map((s) => [s.name, Object.fromEntries(GENDERS.map((g) => [g, 0]))]),
  );
  const genderCounts = Object.fromEntries(GENDERS.map((g) => [g, 0]));
  const deptMap = new Map();
  let totalSportEntries = 0;

  for (const reg of state.registrations) {
    for (const sport of reg.sports || []) {
      if (sport in sportCounts) {
        sportCounts[sport] += 1;
        totalSportEntries += 1;
        if (reg.gender && reg.gender in sportGenderCounts[sport]) {
          sportGenderCounts[sport][reg.gender] += 1;
        }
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
    sportGenderCounts,
    genderCounts,
    topDepartments: [...deptMap.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
  };
}

function setAnimatedStat(node, value) {
  if (!node) return;
  const next = String(value);
  if (node.textContent !== next) {
    node.textContent = next;
    node.classList.remove("is-stat-pop");
    void node.offsetWidth;
    node.classList.add("is-stat-pop");
  }
}

// ============================================================================
// Dashboard Rendering (KPIs, Charts, Dept Ranking, Filterable Table)
// ============================================================================
function renderAllDashboardViews() {
  const s = state.summary;

  // Counters across nav, hero, and KPIs
  el.navCountBadge.textContent = String(s.totalAthletes);
  setAnimatedStat(el.heroAthletes, s.totalAthletes);
  setAnimatedStat(el.heroEntries, s.totalSportEntries);
  setAnimatedStat(el.heroDepts, s.totalDepartments);

  setAnimatedStat(el.kpiAthletes, s.totalAthletes);
  setAnimatedStat(el.kpiEntries, s.totalSportEntries);
  setAnimatedStat(el.kpiDepartments, s.totalDepartments);

  if (s.topSport) {
    const info = SPORT_BY_NAME.get(s.topSport);
    el.kpiTopSport.textContent = info ? info.shortName : s.topSport;
    el.kpiTopSportCount.textContent = `${s.topSportCount} คน`;
  } else {
    el.kpiTopSport.textContent = "-";
    el.kpiTopSportCount.textContent = "ยังไม่มีผู้สมัคร";
  }

  el.lastUpdated.textContent = state.updatedAt;

  // Live sport quotas inside hero card & registration cards
  renderHeroQuotaPills();
  updateSportCardQuotaUI({ autoDeselectUnavailable: true, notifyOnDeselect: false });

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
  const mainData = SPORTS.map((sp, i) => state.quotaStatus?.[sp.id]?.mainUsedTotal ?? sportData[i]);
  const reserveData = SPORTS.map((sp) => state.quotaStatus?.[sp.id]?.reserveUsedTotal ?? 0);
  const sportColors = SPORTS.map((sp) => sp.accent);

  const genderLabels = GENDERS;
  const genderData = GENDERS.map((g) => s.genderCounts[g] || 0);
  const genderColors = ["#3B82F6", "#EC4899"];

  if (typeof window.Chart !== "function") {
    renderFallbackBars(
      el.sportsChartCanvas,
      el.sportsChartFallback,
      SPORTS.map((sp, i) => ({
        label: `${sp.shortName} (จริง ${mainData[i]} • สำรอง ${reserveData[i]})`,
        value: sportData[i],
        color: sp.accent,
      })),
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

  // 1. Sports Stacked Bar Chart (Main vs Reserve)
  if (state.sportsChart) {
    state.sportsChart.data.datasets[0].data = mainData;
    state.sportsChart.data.datasets[1].data = reserveData;
    state.sportsChart.update("none");
  } else {
    state.sportsChart = new window.Chart(el.sportsChartCanvas, {
      type: "bar",
      data: {
        labels: sportLabels,
        datasets: [
          {
            label: "ตัวจริง (คน)",
            data: mainData,
            backgroundColor: sportColors,
            borderRadius: 10,
            borderSkipped: false,
            maxBarThickness: 58,
          },
          {
            label: "ตัวสำรอง (คน)",
            data: reserveData,
            backgroundColor: "#F59E0B",
            borderRadius: 10,
            borderSkipped: false,
            maxBarThickness: 58,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            position: "top",
            align: "end",
            labels: {
              usePointStyle: true,
              boxWidth: 10,
              font: { family: "Prompt", size: 12 },
              color: "#2B181C",
            },
          },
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
                const sp = SPORTS[ctx.dataIndex];
                const st = sp ? state.quotaStatus?.[sp.id] : null;
                if (ctx.datasetIndex === 0) {
                  return st
                    ? ` ตัวจริง: ${st.mainUsedTotal}/${st.mainCapacity} คน`
                    : ` ตัวจริง: ${ctx.parsed.y} คน`;
                }
                return st
                  ? ` ตัวสำรอง: ${st.reserveUsedTotal}/${st.reserveCapacity} คน`
                  : ` ตัวสำรอง: ${ctx.parsed.y} คน`;
              },
              afterBody(items) {
                const idx = items[0]?.dataIndex ?? 0;
                const sp = SPORTS[idx];
                const st = sp ? state.quotaStatus?.[sp.id] : null;
                if (st && st.capacity > 0) {
                  return ` รวมทั้งหมด: ${st.usedTotal}/${st.capacity} คน (ว่าง ${st.remainingTotal} ที่)`;
                }
                return "";
              },
            },
          },
        },
        scales: {
          y: {
            stacked: true,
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
            stacked: true,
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

function matchesRoleFilter(roleInfo, filterRole) {
  if (!filterRole) return true;
  if (!roleInfo) return filterRole === "main";
  if (filterRole === "main") return roleInfo.role === "main";
  if (filterRole === "reserve") return roleInfo.role === "reserve" || roleInfo.role === "overflow";
  return true;
}

function createRosterStatBox(label, valueText, subText, toneClass = "") {
  const box = document.createElement("div");
  box.className = `roster-stat-box${toneClass ? ` ${toneClass}` : ""}`;
  const lbl = document.createElement("span");
  lbl.className = "roster-stat-label";
  lbl.textContent = label;
  const val = document.createElement("strong");
  val.className = "roster-stat-val";
  val.textContent = valueText;
  const sub = document.createElement("small");
  sub.className = "roster-stat-sub";
  sub.textContent = subText;
  box.append(lbl, val, sub);
  return box;
}

function renderTable() {
  if (!el.sportRostersContainer) return;
  const q = state.searchQuery;
  // Chronological order: earliest applicant first (#1 top) -> latest applicant last (bottom)
  const chronological = [...state.registrations].reverse();
  const visibleSports = state.filterSport
    ? SPORTS.filter((sp) => sp.name === state.filterSport)
    : SPORTS;

  let totalMatchedEntries = 0;
  el.sportRostersContainer.textContent = "";

  for (const sport of visibleSports) {
    const st = state.quotaStatus?.[sport.id] || {
      mode: "combined",
      usedTotal: 0,
      capacity: 0,
      mainUsedTotal: 0,
      mainCapacity: 0,
      mainRemainingTotal: 0,
      reserveUsedTotal: 0,
      reserveCapacity: 0,
      reserveRemainingTotal: 0,
      remainingTotal: 0,
      limits: { ชาย: 0, หญิง: 0 },
      reserveLimits: { ชาย: 0, หญิง: 0 },
      mainUsedByGender: { ชาย: 0, หญิง: 0 },
      reserveUsedByGender: { ชาย: 0, หญิง: 0 },
      isFullOverall: false,
      isReserveOnlyOverall: false,
    };

    const sportRegs = chronological.filter((reg) => {
      if (!(reg.sports || []).includes(sport.name)) return false;
      if (state.filterGender && reg.gender !== state.filterGender) return false;
      if (!matchesRoleFilter(reg.sportRoles?.[sport.name], state.filterRole)) return false;
      if (q) {
        const hay = `${reg.fullName} ${reg.department} ${sport.name} ${sport.shortName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    totalMatchedEntries += sportRegs.length;

    const section = document.createElement("section");
    section.className = "sport-roster-card";
    section.dataset.rosterSportId = sport.id;
    section.style.setProperty("--sport-accent", sport.accent);
    section.style.setProperty("--sport-soft", sport.soft);

    // Header
    const head = document.createElement("div");
    head.className = "sport-roster-head";

    const titleWrap = document.createElement("div");
    titleWrap.className = "sport-roster-title-wrap";

    const numBadge = document.createElement("span");
    numBadge.className = "sport-roster-num";
    numBadge.textContent = String(sport.number);

    const titleBlock = document.createElement("div");
    const h4 = document.createElement("h4");
    h4.className = "sport-roster-title";
    h4.textContent = sport.name;
    const subMeta = document.createElement("p");
    subMeta.className = "sport-roster-meta";
    subMeta.textContent =
      st.mode === "by_gender"
        ? `แยกโควต้าชาย/หญิง • เรียงลำดับสมัครก่อนอยู่บน → สมัครล่าสุดอยู่ล่าง`
        : `${formatAllowedGendersLabel(st.allowedGenders)} • เรียงลำดับสมัครก่อนอยู่บน → สมัครล่าสุดอยู่ล่าง`;
    titleBlock.append(h4, subMeta);
    titleWrap.append(numBadge, titleBlock);

    const statusBadge = document.createElement("span");
    statusBadge.className = `quota-status-pill ${
      st.isFullOverall ? "is-full" : st.isReserveOnlyOverall ? "is-reserve" : "is-open"
    }`;
    statusBadge.textContent = st.isFullOverall
      ? "เต็มแล้ว"
      : st.isReserveOnlyOverall
        ? `รับสำรอง (ว่าง ${st.reserveRemainingTotal})`
        : `เปิดรับ (เหลือ ${st.remainingTotal} ที่)`;

    head.append(titleWrap, statusBadge);

    // Stats strip: Total Registered | Main | Reserve | Remaining
    const statsGrid = document.createElement("div");
    statsGrid.className = "roster-stats-grid";

    const mainGenderSub =
      st.mode === "by_gender"
        ? `ว่าง ${st.mainRemainingTotal} • ช ${st.mainUsedByGender?.["ชาย"] || 0}/${st.limits?.["ชาย"] || 0} • ญ ${st.mainUsedByGender?.["หญิง"] || 0}/${st.limits?.["หญิง"] || 0}`
        : `ยังเหลือว่าง ${st.mainRemainingTotal} ที่`;
    const resGenderSub =
      st.mode === "by_gender"
        ? `ว่าง ${st.reserveRemainingTotal} • ช ${st.reserveUsedByGender?.["ชาย"] || 0}/${st.reserveLimits?.["ชาย"] || 0} • ญ ${st.reserveUsedByGender?.["หญิง"] || 0}/${st.reserveLimits?.["หญิง"] || 0}`
        : `ยังเหลือว่าง ${st.reserveRemainingTotal} ที่`;

    statsGrid.append(
      createRosterStatBox(
        "ลงทะเบียนแล้ว",
        `${st.usedTotal} / ${st.capacity} คน`,
        `แสดงตามตัวกรอง ${sportRegs.length} คน`,
        "is-total",
      ),
      createRosterStatBox(
        "ตัวจริง",
        `${st.mainUsedTotal} / ${st.mainCapacity} คน`,
        mainGenderSub,
        "is-main",
      ),
      createRosterStatBox(
        "ตัวสำรอง",
        `${st.reserveUsedTotal} / ${st.reserveCapacity} คน`,
        resGenderSub,
        "is-reserve",
      ),
      createRosterStatBox(
        "ยังเหลือทั้งหมด",
        `${st.remainingTotal} ที่`,
        `ตัวจริง ${st.mainRemainingTotal} • สำรอง ${st.reserveRemainingTotal}`,
        st.remainingTotal === 0 ? "is-full" : "is-remaining",
      ),
    );

    // Progress Bar
    const ratio = st.capacity > 0 ? Math.min(100, Math.round((st.usedTotal / st.capacity) * 100)) : 100;
    const track = document.createElement("div");
    track.className = "sport-quota-track roster-progress-track";
    const fill = document.createElement("div");
    fill.className = `sport-quota-fill${st.isFullOverall ? " is-full" : st.isReserveOnlyOverall ? " is-reserve" : ""}`;
    fill.style.width = `${ratio}%`;
    track.appendChild(fill);

    // Table
    const tableWrap = document.createElement("div");
    tableWrap.className = "table-responsive";

    const table = document.createElement("table");
    table.className = "data-table";

    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    for (const col of ["#", "ชื่อ - สกุล", "แผนก", "เพศ", "เบอร์โทร", "ตำแหน่ง", "เวลาที่สมัคร"]) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = col;
      hr.appendChild(th);
    }
    thead.appendChild(hr);

    const tbody = document.createElement("tbody");

    if (sportRegs.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 7;
      td.className = "empty-cell";
      td.textContent =
        q || state.filterGender || state.filterRole
          ? `ไม่พบผู้สมัครในกีฬา ${sport.shortName} ที่ตรงกับเงื่อนไขตัวกรอง`
          : `ยังไม่มีผู้ลงทะเบียนในกีฬา ${sport.shortName} — ยังว่างตัวจริง ${st.mainRemainingTotal} ที่ • ตัวสำรอง ${st.reserveRemainingTotal} ที่`;
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      sportRegs.forEach((reg, idx) => {
        const tr = document.createElement("tr");
        const isNew = state.highlightedId && reg.id === state.highlightedId;
        if (isNew) tr.className = "row-highlight";

        const tdNum = document.createElement("td");
        tdNum.dataset.label = "ลำดับ";
        tdNum.textContent = String(idx + 1);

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

        const tdDept = document.createElement("td");
        tdDept.dataset.label = "แผนก";
        tdDept.textContent = reg.department;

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

        const tdPhone = document.createElement("td");
        tdPhone.dataset.label = "เบอร์โทร";
        const pSpan = document.createElement("span");
        pSpan.className = "phone-masked";
        pSpan.textContent = reg.maskedPhone || "-";
        tdPhone.appendChild(pSpan);

        const tdRole = document.createElement("td");
        tdRole.dataset.label = "ตำแหน่ง";
        const roleInfo = reg.sportRoles?.[sport.name];
        const roleBadge = document.createElement("span");
        const isReserve = roleInfo?.role === "reserve";
        const isOverflow = roleInfo?.role === "overflow";
        roleBadge.className = `sport-badge ${sport.badgeClass}${
          isReserve ? " is-reserve-badge" : isOverflow ? " is-overflow-badge" : ""
        }`;
        if (isReserve) {
          roleBadge.textContent = `ตัวสำรอง #${roleInfo.slotNumber}`;
        } else if (isOverflow) {
          roleBadge.textContent = "เกินโควต้า";
        } else {
          roleBadge.textContent = roleInfo?.slotNumber ? `ตัวจริง #${roleInfo.slotNumber}` : "ตัวจริง";
        }
        tdRole.appendChild(roleBadge);

        const tdTime = document.createElement("td");
        tdTime.dataset.label = "เวลาที่สมัคร";
        tdTime.className = "time-cell";
        tdTime.textContent = formatShortTime(reg.timestamp);

        tr.append(tdNum, tdName, tdDept, tdGender, tdPhone, tdRole, tdTime);
        tbody.appendChild(tr);
      });
    }

    table.append(thead, tbody);
    tableWrap.appendChild(table);

    section.append(head, statsGrid, track, tableWrap);
    el.sportRostersContainer.appendChild(section);
  }

  el.totalCount.textContent = String(state.registrations.length);
  el.filteredCount.textContent = String(totalMatchedEntries);
}

function formatShortTime(ts) {
  if (!ts) return "-";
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

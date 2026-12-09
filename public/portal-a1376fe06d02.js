const PORTAL_API_URL = "/api/portal-a1376fe06d02";
const TOKEN_STORAGE_KEY = "moonfire_staff_session_v1";

const GENDERS = ["ชาย", "หญิง"];

const SPORTS = [
  {
    id: "tug-of-war",
    name: "กระชากสายฟ้า พันธนาการมนต์ตรา (ชักเย่อ)",
    shortName: "ชักเย่อ",
    accent: "#2563EB",
    badgeClass: "sport-badge-1",
  },
  {
    id: "eating-relay",
    name: "กลืนกินคำสาป ปราบพ่อมดมืด (กินวิบาก)",
    shortName: "กินวิบาก",
    accent: "#16A34A",
    badgeClass: "sport-badge-2",
  },
  {
    id: "three-legged",
    name: "มนต์ตราขัดขา (วิ่งสามขา)",
    shortName: "วิ่งสามขา",
    accent: "#DC2626",
    badgeClass: "sport-badge-3",
  },
  {
    id: "eggplant-golf",
    name: "มนต์ตราเอวเด้ง (มะเขือตีกอล์ฟ)",
    shortName: "มะเขือตีกอล์ฟ",
    accent: "#D97706",
    badgeClass: "sport-badge-4",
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

const state = {
  token: sessionStorage.getItem(TOKEN_STORAGE_KEY) || "",
  registrations: [],
  quotas: structuredClone(DEFAULT_QUOTAS),
  draftQuotas: structuredClone(DEFAULT_QUOTAS),
  quotaStatus: {},
  summary: {
    totalAthletes: 0,
    totalSportEntries: 0,
    totalDepartments: 0,
    topSport: null,
    topSportCount: 0,
    sportCounts: {},
  },
  filterSport: "",
  filterGender: "",
  filterRole: "",
  searchQuery: "",
  editingRecord: null,
  deletingRecord: null,
  crudSportChoices: {},
};

const el = {
  loginView: document.getElementById("admin-login-view"),
  dashboardView: document.getElementById("admin-dashboard-view"),
  loginForm: document.getElementById("admin-login-form"),
  passwordInput: document.getElementById("admin-password"),
  togglePassBtn: document.getElementById("toggle-pass-btn"),
  loginBtn: document.getElementById("login-btn"),
  loginError: document.getElementById("login-error"),
  logoutBtn: document.getElementById("logout-btn"),

  demoBanner: document.getElementById("admin-demo-banner"),
  statusText: document.getElementById("admin-status-text"),
  updated: document.getElementById("admin-updated"),
  addBtn: document.getElementById("admin-add-btn"),
  refreshBtn: document.getElementById("admin-refresh-btn"),
  exportPdfBtn: document.getElementById("export-pdf-btn"),
  exportXlsxBtn: document.getElementById("export-xlsx-btn"),
  exportCsvBtn: document.getElementById("export-csv-btn"),
  printReport: document.getElementById("print-report"),

  kpiAthletes: document.getElementById("admin-kpi-athletes"),
  kpiEntries: document.getElementById("admin-kpi-entries"),
  kpiTopSport: document.getElementById("admin-kpi-top-sport"),
  kpiTopCount: document.getElementById("admin-kpi-top-count"),
  kpiDepts: document.getElementById("admin-kpi-depts"),

  quotaGrid: document.getElementById("quota-grid"),
  quotaSaveBtn: document.getElementById("quota-save-btn"),
  quotaResetBtn: document.getElementById("quota-reset-btn"),
  quotaError: document.getElementById("quota-error"),

  filteredCount: document.getElementById("admin-filtered-count"),
  totalCount: document.getElementById("admin-total-count"),
  searchInput: document.getElementById("admin-search"),
  genderFilter: document.getElementById("admin-gender-filter"),
  roleFilter: document.getElementById("admin-role-filter"),
  sportChips: document.getElementById("admin-sport-chips"),
  tbody: document.getElementById("admin-tbody"),

  editModal: document.getElementById("admin-edit-modal"),
  editTitle: document.getElementById("admin-edit-title"),
  editSubtitle: document.getElementById("admin-edit-subtitle"),
  closeEditModal: document.getElementById("close-edit-modal"),
  cancelEditModal: document.getElementById("cancel-edit-modal"),
  crudForm: document.getElementById("admin-crud-form"),
  crudSportsWrap: document.getElementById("admin-form-sports"),
  crudFullName: document.getElementById("crud-fullName"),
  crudDepartment: document.getElementById("crud-department"),
  crudPhone: document.getElementById("crud-phone"),
  crudError: document.getElementById("crud-error"),
  crudSubmitBtn: document.getElementById("crud-submit-btn"),

  deleteModal: document.getElementById("admin-delete-modal"),
  deleteSummary: document.getElementById("admin-delete-summary"),
  deleteError: document.getElementById("delete-error"),
  cancelDeleteModal: document.getElementById("cancel-delete-modal"),
  confirmDeleteBtn: document.getElementById("confirm-delete-btn"),

  toast: document.getElementById("admin-toast"),
};

function init() {
  renderCrudSportCheckboxes();
  bindEvents();
  if (state.token) {
    loadPortalData({ silentUnauthorized: true });
  } else {
    showLoginView();
  }
}

function syncCrudSportRowUI(row, spName) {
  const chosen = state.crudSportChoices[spName] || null;
  row.classList.toggle("is-selected", Boolean(chosen));
  row.classList.toggle("is-reserve", chosen === "reserve");
  row.querySelectorAll(".admin-role-opt").forEach((btn) => {
    const active = btn.dataset.role === chosen;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

function renderCrudSportCheckboxes() {
  el.crudSportsWrap.textContent = "";
  for (const sp of SPORTS) {
    const row = document.createElement("div");
    row.className = "admin-sport-role-row";
    row.dataset.sportName = sp.name;

    const nameBox = document.createElement("span");
    nameBox.className = `admin-sport-role-name ${sp.badgeClass}`;
    nameBox.textContent = sp.name;

    const btnGroup = document.createElement("div");
    btnGroup.className = "admin-sport-role-btns";

    for (const [roleVal, roleLabel] of [
      ["main", "ตัวจริง"],
      ["reserve", "ตัวสำรอง"],
    ]) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `admin-role-opt admin-role-${roleVal}`;
      btn.dataset.role = roleVal;
      btn.setAttribute("aria-pressed", "false");
      btn.textContent = roleLabel;
      btn.addEventListener("click", () => {
        if (state.crudSportChoices[sp.name] === roleVal) {
          delete state.crudSportChoices[sp.name];
        } else {
          state.crudSportChoices[sp.name] = roleVal;
        }
        syncCrudSportRowUI(row, sp.name);
      });
      btnGroup.appendChild(btn);
    }

    row.append(nameBox, btnGroup);
    el.crudSportsWrap.appendChild(row);
  }
}

function bindEvents() {
  el.togglePassBtn.addEventListener("click", () => {
    const isPass = el.passwordInput.type === "password";
    el.passwordInput.type = isPass ? "text" : "password";
    el.togglePassBtn.textContent = isPass ? "🙈" : "👁️";
  });

  el.loginForm.addEventListener("submit", handleLogin);
  el.logoutBtn.addEventListener("click", handleLogout);
  el.refreshBtn.addEventListener("click", () => loadPortalData({ showToastOnDone: true }));
  el.exportPdfBtn.addEventListener("click", exportFilteredPdf);
  el.exportXlsxBtn.addEventListener("click", exportFilteredXlsx);
  el.exportCsvBtn.addEventListener("click", exportFilteredCsv);
  el.addBtn.addEventListener("click", () => openEditModal(null));

  el.quotaSaveBtn.addEventListener("click", handleSaveQuotas);
  el.quotaResetBtn.addEventListener("click", () => {
    state.draftQuotas = structuredClone(DEFAULT_QUOTAS);
    el.quotaError.classList.add("hidden");
    renderQuotaManager();
    showToast("โหลดค่าโควต้าเริ่มต้นแล้ว — กด 'บันทึกทั้งหมด' หรือปุ่มบันทึกในแต่ละกีฬาเพื่อยืนยัน");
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

  el.crudPhone.addEventListener("input", () => {
    const digits = el.crudPhone.value.replace(/[^\d]/g, "").slice(0, 10);
    if (digits.length > 6) {
      el.crudPhone.value = `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
    } else if (digits.length > 3) {
      el.crudPhone.value = `${digits.slice(0, 3)}-${digits.slice(3)}`;
    } else {
      el.crudPhone.value = digits;
    }
  });

  el.closeEditModal.addEventListener("click", closeEditModal);
  el.cancelEditModal.addEventListener("click", closeEditModal);
  el.editModal.addEventListener("click", (e) => {
    if (e.target === el.editModal) closeEditModal();
  });
  el.crudForm.addEventListener("submit", handleCrudSubmit);

  el.cancelDeleteModal.addEventListener("click", closeDeleteModal);
  el.deleteModal.addEventListener("click", (e) => {
    if (e.target === el.deleteModal) closeDeleteModal();
  });
  el.confirmDeleteBtn.addEventListener("click", handleConfirmDelete);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeEditModal();
      closeDeleteModal();
    }
  });
}

function showLoginView(errorMessage = "") {
  el.loginView.classList.remove("hidden");
  el.dashboardView.classList.add("hidden");
  el.logoutBtn.classList.add("hidden");
  if (errorMessage) {
    el.loginError.textContent = errorMessage;
    el.loginError.classList.remove("hidden");
  } else {
    el.loginError.classList.add("hidden");
  }
  el.passwordInput.focus();
}

function showDashboardView() {
  el.loginView.classList.add("hidden");
  el.dashboardView.classList.remove("hidden");
  el.logoutBtn.classList.remove("hidden");
}

function applyPortalPayload(data, { preserveOtherDraftsForSportId = null } = {}) {
  state.registrations = Array.isArray(data.registrations) ? data.registrations : [];
  state.summary = data.summary || state.summary;
  if (data.quotas && typeof data.quotas === "object") {
    state.quotas = structuredClone(data.quotas);
    if (preserveOtherDraftsForSportId && state.draftQuotas) {
      // Only overwrite the saved sport's draft so unsaved edits on other sport cards stay intact
      if (data.quotas[preserveOtherDraftsForSportId]) {
        state.draftQuotas[preserveOtherDraftsForSportId] = structuredClone(
          data.quotas[preserveOtherDraftsForSportId],
        );
      }
    } else {
      state.draftQuotas = structuredClone(data.quotas);
    }
  }
  if (data.quotaStatus && typeof data.quotaStatus === "object") {
    state.quotaStatus = data.quotaStatus;
  }

  el.demoBanner.classList.toggle("hidden", Boolean(data.configured));
  el.statusText.textContent = data.configured
    ? "โหมดผู้ดูแลระบบ — ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง (ตัวจริง/สำรอง + เบอร์โทรเต็ม)"
    : "โหมดตัวอย่าง — ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง (ตัวจริง/สำรอง + เพิ่ม/แก้ไข/ลบ)";
  el.updated.textContent = data.updatedAt || "-";

  renderSummary();
  renderQuotaManager();
  renderSportChips();
  renderTable();
}

async function handleLogin(e) {
  e.preventDefault();
  el.loginError.classList.add("hidden");

  const password = el.passwordInput.value.trim();
  if (!password) {
    el.loginError.textContent = "กรุณากรอกรหัสผ่านผู้ดูแลระบบ";
    el.loginError.classList.remove("hidden");
    return;
  }

  el.loginBtn.disabled = true;
  el.loginBtn.textContent = "กำลังตรวจสอบสิทธิ์...";

  try {
    const resp = await fetch(PORTAL_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = await resp.json().catch(() => ({}));

    if (!resp.ok || !data.ok || !data.token) {
      el.loginError.textContent = data.error || "ไม่สามารถเข้าสู่ระบบได้";
      el.loginError.classList.remove("hidden");
      return;
    }

    state.token = data.token;
    sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    el.passwordInput.value = "";
    await loadPortalData();
  } catch {
    el.loginError.textContent = "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง";
    el.loginError.classList.remove("hidden");
  } finally {
    el.loginBtn.disabled = false;
    el.loginBtn.textContent = "เข้าสู่ระบบจัดการ 🔐";
  }
}

function handleLogout() {
  state.token = "";
  state.registrations = [];
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  closeEditModal();
  closeDeleteModal();
  showLoginView();
  showToast("ออกจากระบบเรียบร้อยแล้ว");
}

function handleUnauthorized(silent = false) {
  state.token = "";
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  closeEditModal();
  closeDeleteModal();
  showLoginView(silent ? "" : "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง");
}

async function loadPortalData({ silentUnauthorized = false, showToastOnDone = false } = {}) {
  el.refreshBtn.disabled = true;
  try {
    const resp = await fetch(PORTAL_API_URL, {
      headers: { Authorization: `Bearer ${state.token}` },
      cache: "no-store",
    });

    if (resp.status === 401) {
      handleUnauthorized(silentUnauthorized);
      return;
    }

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      showLoginView(data.error || "ไม่สามารถโหลดข้อมูลผู้ดูแลระบบได้");
      return;
    }

    showDashboardView();
    applyPortalPayload(data);

    if (showToastOnDone) showToast("รีเฟรชข้อมูลล่าสุดเรียบร้อยแล้ว ✨");
  } catch {
    showToast("เกิดข้อผิดพลาดในการโหลดข้อมูล");
  } finally {
    el.refreshBtn.disabled = false;
  }
}

// ============================================================================
// Sport Quota Manager UI (Dynamic per-sport gender / combined quotas)
// ============================================================================
function clampQuotaInt(val) {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n) || n < 0) return 0;
  if (n > 9999) return 9999;
  return n;
}

function isSportDraftDirty(sportId) {
  const saved = state.quotas?.[sportId];
  const draft = state.draftQuotas?.[sportId];
  if (!saved || !draft) return false;
  if (saved.mode !== draft.mode) return true;
  if (draft.mode === "by_gender") {
    return GENDERS.some(
      (g) =>
        (saved.limits?.[g] || 0) !== (draft.limits?.[g] || 0) ||
        (saved.reserveLimits?.[g] || 0) !== (draft.reserveLimits?.[g] || 0),
    );
  }
  if ((saved.totalLimit || 0) !== (draft.totalLimit || 0)) return true;
  if ((saved.totalReserve || 0) !== (draft.totalReserve || 0)) return true;
  const sAllowed = (saved.allowedGenders || []).join(",");
  const dAllowed = (draft.allowedGenders || []).join(",");
  return sAllowed !== dAllowed;
}

function updateGlobalSaveButtonLabel() {
  const dirtyCount = SPORTS.filter((sp) => isSportDraftDirty(sp.id)).length;
  el.quotaSaveBtn.textContent =
    dirtyCount > 0 ? `💾 บันทึกทั้งหมด (${dirtyCount})` : "💾 บันทึกทั้งหมด";
}

function createStepperControl(value, onChange, onEnterSave) {
  const wrap = document.createElement("div");
  wrap.className = "quota-stepper";

  const minusBtn = document.createElement("button");
  minusBtn.type = "button";
  minusBtn.className = "quota-step-btn";
  minusBtn.textContent = "−";
  minusBtn.title = "ลด 1";

  const input = document.createElement("input");
  input.type = "number";
  input.min = "0";
  input.max = "9999";
  input.step = "1";
  input.className = "quota-num-input";
  input.value = String(value);

  const plusBtn = document.createElement("button");
  plusBtn.type = "button";
  plusBtn.className = "quota-step-btn";
  plusBtn.textContent = "+";
  plusBtn.title = "เพิ่ม 1";

  const plus5Btn = document.createElement("button");
  plus5Btn.type = "button";
  plus5Btn.className = "quota-step-btn quota-step-plus5";
  plus5Btn.textContent = "+5";
  plus5Btn.title = "เพิ่ม 5 คน";

  const applyVal = (next) => {
    const clean = clampQuotaInt(next);
    input.value = String(clean);
    onChange(clean);
  };

  minusBtn.addEventListener("click", () => applyVal(Number(input.value || 0) - 1));
  plusBtn.addEventListener("click", () => applyVal(Number(input.value || 0) + 1));
  plus5Btn.addEventListener("click", () => applyVal(Number(input.value || 0) + 5));
  input.addEventListener("change", () => applyVal(input.value === "" ? 0 : input.value));
  input.addEventListener("input", () => {
    onChange(input.value === "" ? 0 : clampQuotaInt(input.value));
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyVal(input.value === "" ? 0 : input.value);
      if (typeof onEnterSave === "function") onEnterSave();
    }
  });

  wrap.append(minusBtn, input, plusBtn, plus5Btn);
  return wrap;
}

function createRoleLabelNode(dotClass, text) {
  const span = document.createElement("span");
  span.className = "quota-role-title";
  const dot = document.createElement("span");
  dot.className = `role-dot ${dotClass}`;
  dot.setAttribute("aria-hidden", "true");
  span.append(dot, document.createTextNode(` ${text}`));
  return span;
}

function calcDraftMetrics(draftObj, liveCounts) {
  const { usedTotal, mainUsedTotal, reserveUsedTotal, mainUsedByGender, reserveUsedByGender } =
    liveCounts;

  if (draftObj.mode === "by_gender") {
    const mMale = draftObj.limits?.["ชาย"] || 0;
    const mFemale = draftObj.limits?.["หญิง"] || 0;
    const rMale = draftObj.reserveLimits?.["ชาย"] || 0;
    const rFemale = draftObj.reserveLimits?.["หญิง"] || 0;
    const mainCap = mMale + mFemale;
    const reserveCap = rMale + rFemale;
    const cap = mainCap + reserveCap;

    const mainUsedByG = {
      ชาย: mainUsedByGender["ชาย"] || 0,
      หญิง: mainUsedByGender["หญิง"] || 0,
    };
    const resUsedByG = {
      ชาย: reserveUsedByGender["ชาย"] || 0,
      หญิง: reserveUsedByGender["หญิง"] || 0,
    };
    const mainUsed = mainUsedByG["ชาย"] + mainUsedByG["หญิง"];
    const reserveUsed = resUsedByG["ชาย"] + resUsedByG["หญิง"];
    const mainRem =
      Math.max(0, mMale - mainUsedByG["ชาย"]) + Math.max(0, mFemale - mainUsedByG["หญิง"]);
    const resRem =
      Math.max(0, rMale - resUsedByG["ชาย"]) + Math.max(0, rFemale - resUsedByG["หญิง"]);
    const isFull = mainRem === 0 && resRem === 0;
    const isReserveOnly = !isFull && mainRem === 0 && resRem > 0;
    return {
      mainCap,
      reserveCap,
      cap,
      mainUsed,
      reserveUsed,
      mainRem,
      resRem,
      mainUsedByG,
      resUsedByG,
      isFull,
      isReserveOnly,
    };
  }

  const mainCap = draftObj.totalLimit || 0;
  const reserveCap = draftObj.totalReserve || 0;
  const cap = mainCap + reserveCap;
  const allowed = draftObj.allowedGenders || [];
  const hasAllowed = allowed.length > 0;
  const mainRem = hasAllowed ? Math.max(0, mainCap - mainUsedTotal) : 0;
  const resRem = hasAllowed ? Math.max(0, reserveCap - reserveUsedTotal) : 0;
  const isFull = !hasAllowed || (mainRem === 0 && resRem === 0);
  const isReserveOnly = !isFull && mainRem === 0 && resRem > 0;
  return {
    mainCap,
    reserveCap,
    cap,
    mainUsed: mainUsedTotal,
    reserveUsed: reserveUsedTotal,
    mainRem,
    resRem,
    mainUsedByG: null,
    resUsedByG: null,
    isFull,
    isReserveOnly,
    usedTotal,
  };
}

function renderQuotaManager() {
  el.quotaGrid.textContent = "";

  for (const sport of SPORTS) {
    const rawDraft = state.draftQuotas[sport.id] || structuredClone(DEFAULT_QUOTAS[sport.id]);
    const draft = {
      ...rawDraft,
      limits: { ชาย: 0, หญิง: 0, ...(rawDraft.limits || {}) },
      reserveLimits: { ชาย: 0, หญิง: 0, ...(rawDraft.reserveLimits || {}) },
      totalLimit: rawDraft.totalLimit ?? 0,
      totalReserve: rawDraft.totalReserve ?? 0,
      allowedGenders: Array.isArray(rawDraft.allowedGenders) ? [...rawDraft.allowedGenders] : [...GENDERS],
    };
    state.draftQuotas[sport.id] = draft;

    const liveSt = state.quotaStatus?.[sport.id];
    const usedTotal = liveSt?.usedTotal ?? 0;
    const usedByGender = liveSt?.usedByGender || { ชาย: 0, หญิง: 0 };
    const mainUsedTotal = liveSt?.mainUsedTotal ?? 0;
    const reserveUsedTotal = liveSt?.reserveUsedTotal ?? 0;
    const mainUsedByGender = liveSt?.mainUsedByGender || { ชาย: 0, หญิง: 0 };
    const reserveUsedByGender = liveSt?.reserveUsedByGender || { ชาย: 0, หญิง: 0 };
    const liveCounts = {
      usedTotal,
      mainUsedTotal,
      reserveUsedTotal,
      mainUsedByGender,
      reserveUsedByGender,
    };

    const card = document.createElement("div");
    card.className = "quota-sport-card";
    card.dataset.quotaSportId = sport.id;

    // Header row
    const top = document.createElement("div");
    top.className = "quota-sport-top";

    const nameEl = document.createElement("div");
    nameEl.className = "quota-sport-name";
    nameEl.textContent = sport.name;

    const statusPill = document.createElement("span");
    top.append(nameEl, statusPill);

    // Live usage bar
    const usage = document.createElement("div");
    usage.className = "quota-usage-summary";

    const usageLine = document.createElement("div");
    usageLine.className = "quota-usage-line";
    const totalTxt = document.createElement("strong");
    const breakdownTxt = document.createElement("span");
    usageLine.append(totalTxt, breakdownTxt);

    const track = document.createElement("div");
    track.className = "sport-quota-track";
    const fill = document.createElement("div");
    fill.className = "sport-quota-fill";
    track.appendChild(fill);
    usage.append(usageLine, track);

    const updateCardSummaryUI = () => {
      const m = calcDraftMetrics(draft, liveCounts);
      statusPill.className = `quota-status-pill ${
        m.isFull ? "is-full" : m.isReserveOnly ? "is-reserve" : "is-open"
      }`;
      if (m.isFull) {
        statusPill.textContent = "เต็มแล้ว";
      } else if (m.isReserveOnly) {
        statusPill.textContent = `รับสำรอง ${m.resRem}/${m.reserveCap}`;
      } else if (m.reserveCap > 0) {
        statusPill.textContent = `ว่างจริง ${m.mainRem} • สำรอง ${m.resRem}`;
      } else {
        statusPill.textContent = `ว่าง ${m.mainRem} / ${m.cap}`;
      }

      totalTxt.textContent = `ตัวจริง ${m.mainUsed}/${m.mainCap} • สำรอง ${m.reserveUsed}/${m.reserveCap} (รวม ${usedTotal}/${m.cap} คน)`;
      breakdownTxt.textContent = `ชาย ${usedByGender["ชาย"] || 0} • หญิง ${usedByGender["หญิง"] || 0}`;

      fill.className = `sport-quota-fill${m.isFull ? " is-full" : m.isReserveOnly ? " is-reserve" : ""}`;
      fill.style.background = m.isFull ? "#9ca3af" : m.isReserveOnly ? "#f59e0b" : sport.accent;
      fill.style.width = `${m.cap > 0 ? Math.min(100, Math.round((usedTotal / m.cap) * 100)) : 100}%`;
    };
    updateCardSummaryUI();

    // Per-card footer: dirty indicator + individual Save button
    const cardFooter = document.createElement("div");
    cardFooter.className = "quota-card-footer";

    const dirtyBadge = document.createElement("span");
    dirtyBadge.className = "quota-save-state";

    const saveSportBtn = document.createElement("button");
    saveSportBtn.type = "button";
    saveSportBtn.className = "btn btn-sm quota-sport-save-btn";
    saveSportBtn.dataset.saveSportId = sport.id;

    const syncCardDirtyUI = () => {
      const dirty = isSportDraftDirty(sport.id);
      card.classList.toggle("is-dirty", dirty);
      dirtyBadge.className = `quota-save-state ${dirty ? "is-dirty" : "is-saved"}`;
      dirtyBadge.textContent = dirty ? "🟠 ยังไม่บันทึก" : "✅ บันทึกแล้ว";
      saveSportBtn.className = `btn btn-sm quota-sport-save-btn ${dirty ? "btn-primary" : "btn-outline"}`;
      saveSportBtn.textContent = `💾 บันทึก${sport.shortName}`;
      updateGlobalSaveButtonLabel();
    };

    const triggerSingleSave = () => handleSaveSingleSportQuota(sport, saveSportBtn);
    saveSportBtn.addEventListener("click", triggerSingleSave);
    cardFooter.append(dirtyBadge, saveSportBtn);

    // Mode toggle
    const modeWrap = document.createElement("div");
    modeWrap.className = "quota-mode-toggle";

    const btnByGender = document.createElement("button");
    btnByGender.type = "button";
    btnByGender.className = `quota-mode-btn${draft.mode === "by_gender" ? " is-active" : ""}`;
    btnByGender.textContent = "แยกโควต้าตามเพศ";
    btnByGender.addEventListener("click", () => {
      draft.mode = "by_gender";
      draft.totalLimit = (draft.limits["ชาย"] || 0) + (draft.limits["หญิง"] || 0);
      draft.totalReserve = (draft.reserveLimits["ชาย"] || 0) + (draft.reserveLimits["หญิง"] || 0);
      draft.allowedGenders = GENDERS.filter(
        (g) => (draft.limits[g] || 0) + (draft.reserveLimits[g] || 0) > 0,
      );
      state.draftQuotas[sport.id] = draft;
      renderQuotaManager();
    });

    const btnCombined = document.createElement("button");
    btnCombined.type = "button";
    btnCombined.className = `quota-mode-btn${draft.mode === "combined" ? " is-active" : ""}`;
    btnCombined.textContent = "โควต้ารวม (คละเพศ)";
    btnCombined.addEventListener("click", () => {
      draft.mode = "combined";
      if (!draft.totalLimit || draft.totalLimit < 0) {
        draft.totalLimit = (draft.limits["ชาย"] || 0) + (draft.limits["หญิง"] || 0);
      }
      if (draft.totalReserve === undefined || draft.totalReserve < 0) {
        draft.totalReserve = (draft.reserveLimits["ชาย"] || 0) + (draft.reserveLimits["หญิง"] || 0);
      }
      if (!Array.isArray(draft.allowedGenders) || draft.allowedGenders.length === 0) {
        const fromLimits = GENDERS.filter(
          (g) => (draft.limits[g] || 0) + (draft.reserveLimits[g] || 0) > 0,
        );
        draft.allowedGenders = fromLimits.length > 0 ? fromLimits : [...GENDERS];
      }
      state.draftQuotas[sport.id] = draft;
      renderQuotaManager();
    });

    modeWrap.append(btnByGender, btnCombined);

    // Inputs Area (Main + Reserve)
    const inputsList = document.createElement("div");
    inputsList.className = "quota-inputs-list";

    if (draft.mode === "by_gender") {
      for (const g of GENDERS) {
        const usedG = usedByGender[g] || 0;
        const groupBox = document.createElement("div");
        groupBox.className = "quota-gender-group";

        const groupHead = document.createElement("div");
        groupHead.className = "quota-gender-group-head";
        const gTitle = document.createElement("strong");
        gTitle.textContent = `เพศ${g}`;
        const gLiveSummary = document.createElement("small");
        groupHead.append(gTitle, gLiveSummary);

        const mainSub = document.createElement("small");
        const resSub = document.createElement("small");

        const syncGenderLabels = () => {
          const mLim = draft.limits[g] || 0;
          const rLim = draft.reserveLimits[g] || 0;
          const capG = mLim + rLim;
          const mUsed = mainUsedByGender[g] || 0;
          const rUsed = reserveUsedByGender[g] || 0;

          gLiveSummary.textContent =
            capG === 0
              ? `ปิดรับ (สมัครแล้ว ${usedG})`
              : `รวม ${usedG}/${capG} • จริง ${mUsed}/${mLim} • สำรอง ${rUsed}/${rLim}`;

          mainSub.textContent =
            mLim === 0
              ? `ปิดรับตัวจริง${mUsed > 0 ? ` (มีอยู่ ${mUsed})` : ""}`
              : mUsed >= mLim
                ? `เต็มตัวจริง (${mUsed}/${mLim})`
                : `สมัคร ${mUsed}/${mLim} (ว่าง ${mLim - mUsed})`;

          resSub.textContent =
            rLim === 0
              ? `ไม่มีโควต้าสำรอง${rUsed > 0 ? ` (มีอยู่ ${rUsed})` : ""}`
              : rUsed >= rLim
                ? `เต็มสำรอง (${rUsed}/${rLim})`
                : `สำรอง ${rUsed}/${rLim} (ว่าง ${rLim - rUsed})`;
        };
        syncGenderLabels();

        // Main row
        const mainRow = document.createElement("div");
        mainRow.className = "quota-input-row quota-input-subrow";
        const mainLbl = document.createElement("div");
        mainLbl.className = "quota-input-label";
        mainLbl.append(createRoleLabelNode("role-dot-main", "ตัวจริง"), mainSub);

        const mainStepper = createStepperControl(
          draft.limits[g] || 0,
          (nextVal) => {
            draft.limits[g] = nextVal;
            draft.totalLimit = (draft.limits["ชาย"] || 0) + (draft.limits["หญิง"] || 0);
            draft.allowedGenders = GENDERS.filter(
              (item) => (draft.limits[item] || 0) + (draft.reserveLimits[item] || 0) > 0,
            );
            state.draftQuotas[sport.id] = draft;
            syncGenderLabels();
            updateCardSummaryUI();
            syncCardDirtyUI();
          },
          triggerSingleSave,
        );
        mainRow.append(mainLbl, mainStepper);

        // Reserve row
        const resRow = document.createElement("div");
        resRow.className = "quota-input-row quota-input-subrow is-reserve-row";
        const resLbl = document.createElement("div");
        resLbl.className = "quota-input-label";
        resLbl.append(createRoleLabelNode("role-dot-reserve", "ตัวสำรอง"), resSub);

        const resStepper = createStepperControl(
          draft.reserveLimits[g] || 0,
          (nextVal) => {
            draft.reserveLimits[g] = nextVal;
            draft.totalReserve = (draft.reserveLimits["ชาย"] || 0) + (draft.reserveLimits["หญิง"] || 0);
            draft.allowedGenders = GENDERS.filter(
              (item) => (draft.limits[item] || 0) + (draft.reserveLimits[item] || 0) > 0,
            );
            state.draftQuotas[sport.id] = draft;
            syncGenderLabels();
            updateCardSummaryUI();
            syncCardDirtyUI();
          },
          triggerSingleSave,
        );
        resRow.append(resLbl, resStepper);

        groupBox.append(groupHead, mainRow, resRow);
        inputsList.appendChild(groupBox);
      }
    } else {
      const mainSub = document.createElement("small");
      const resSub = document.createElement("small");

      const syncCombinedLabels = () => {
        const mLim = draft.totalLimit || 0;
        const rLim = draft.totalReserve || 0;
        const mUsed = mainUsedTotal;
        const rUsed = reserveUsedTotal;

        mainSub.textContent =
          mLim === 0
            ? `ปิดรับตัวจริง${mUsed > 0 ? ` (มีอยู่ ${mUsed})` : " (ใส่เลขเพื่อเปิดรับ)"}`
            : mUsed >= mLim
              ? `เต็มตัวจริง (${mUsed}/${mLim})`
              : `ตัวจริง ${mUsed}/${mLim} (ว่าง ${mLim - mUsed})`;

        resSub.textContent =
          rLim === 0
            ? `ไม่มีโควต้าสำรอง${rUsed > 0 ? ` (มีอยู่ ${rUsed})` : " (ใส่เลขเพื่อเปิดรับ)"}`
            : rUsed >= rLim
              ? `เต็มตัวสำรอง (${rUsed}/${rLim})`
              : `ตัวสำรอง ${rUsed}/${rLim} (ว่าง ${rLim - rUsed})`;
      };
      syncCombinedLabels();

      // Main combined row
      const mainRow = document.createElement("div");
      mainRow.className = "quota-input-row";
      const mainLbl = document.createElement("div");
      mainLbl.className = "quota-input-label";
      mainLbl.append(createRoleLabelNode("role-dot-main", "ตัวจริงรวม ช/ญ (คน)"), mainSub);

      const mainStepper = createStepperControl(
        draft.totalLimit || 0,
        (nextVal) => {
          draft.totalLimit = nextVal;
          state.draftQuotas[sport.id] = draft;
          syncCombinedLabels();
          updateCardSummaryUI();
          syncCardDirtyUI();
        },
        triggerSingleSave,
      );
      mainRow.append(mainLbl, mainStepper);
      inputsList.appendChild(mainRow);

      // Reserve combined row
      const resRow = document.createElement("div");
      resRow.className = "quota-input-row is-reserve-row";
      const resLbl = document.createElement("div");
      resLbl.className = "quota-input-label";
      resLbl.append(createRoleLabelNode("role-dot-reserve", "ตัวสำรองรวม ช/ญ (คน)"), resSub);

      const resStepper = createStepperControl(
        draft.totalReserve || 0,
        (nextVal) => {
          draft.totalReserve = nextVal;
          state.draftQuotas[sport.id] = draft;
          syncCombinedLabels();
          updateCardSummaryUI();
          syncCardDirtyUI();
        },
        triggerSingleSave,
      );
      resRow.append(resLbl, resStepper);
      inputsList.appendChild(resRow);

      // Allowed genders row
      const genderRow = document.createElement("div");
      genderRow.className = "quota-input-row";
      const gLbl = document.createElement("div");
      gLbl.className = "quota-input-label";
      gLbl.textContent = "เปิดรับเพศ";

      const checksWrap = document.createElement("div");
      checksWrap.className = "quota-gender-checks";

      for (const g of GENDERS) {
        const gLabel = document.createElement("label");
        gLabel.className = "quota-g-check";

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = (draft.allowedGenders || []).includes(g);
        cb.addEventListener("change", () => {
          const set = new Set(draft.allowedGenders || []);
          if (cb.checked) set.add(g);
          else set.delete(g);
          draft.allowedGenders = GENDERS.filter((item) => set.has(item));
          state.draftQuotas[sport.id] = draft;
          renderQuotaManager();
        });

        const span = document.createElement("span");
        span.textContent = g;

        gLabel.append(cb, span);
        checksWrap.appendChild(gLabel);
      }

      genderRow.append(gLbl, checksWrap);
      inputsList.appendChild(genderRow);
    }

    syncCardDirtyUI();
    card.append(top, usage, modeWrap, inputsList, cardFooter);
    el.quotaGrid.appendChild(card);
  }

  updateGlobalSaveButtonLabel();
}

async function handleSaveSingleSportQuota(sport, btnEl) {
  el.quotaError.classList.add("hidden");
  const draft = state.draftQuotas[sport.id];
  if (!draft) return;

  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = "กำลังบันทึก...";
  }

  try {
    const resp = await fetch(PORTAL_API_URL, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.token}`,
      },
      body: JSON.stringify({
        action: "updateQuotas",
        sportId: sport.id,
        quota: draft,
      }),
    });

    if (resp.status === 401) {
      handleUnauthorized();
      return;
    }

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      el.quotaError.textContent = data.error || `ไม่สามารถบันทึกโควต้า ${sport.shortName} ได้`;
      el.quotaError.classList.remove("hidden");
      return;
    }

    applyPortalPayload(data, { preserveOtherDraftsForSportId: sport.id });
    showToast(data.message || `บันทึกโควต้า “${sport.shortName}” เรียบร้อยแล้ว ✅`);
  } catch {
    el.quotaError.textContent = "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง";
    el.quotaError.classList.remove("hidden");
  } finally {
    if (btnEl && btnEl.isConnected) {
      btnEl.disabled = false;
      btnEl.textContent = `💾 บันทึก${sport.shortName}`;
    }
  }
}

async function handleSaveQuotas() {
  el.quotaError.classList.add("hidden");
  el.quotaSaveBtn.disabled = true;
  el.quotaSaveBtn.textContent = "กำลังบันทึกทั้งหมด...";

  try {
    const resp = await fetch(PORTAL_API_URL, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.token}`,
      },
      body: JSON.stringify({
        action: "updateQuotas",
        quotas: state.draftQuotas,
      }),
    });

    if (resp.status === 401) {
      handleUnauthorized();
      return;
    }

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      el.quotaError.textContent = data.error || "ไม่สามารถบันทึกโควต้าได้";
      el.quotaError.classList.remove("hidden");
      return;
    }

    applyPortalPayload(data);
    showToast(data.message || "บันทึกโควต้ากีฬาทั้งหมดเรียบร้อยแล้ว ✅");
  } catch {
    el.quotaError.textContent = "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง";
    el.quotaError.classList.remove("hidden");
  } finally {
    el.quotaSaveBtn.disabled = false;
    updateGlobalSaveButtonLabel();
  }
}

// ============================================================================
// CRUD Modals (Add / Edit / Delete Athlete)
// ============================================================================
function openEditModal(record) {
  state.editingRecord = record;
  el.crudError.classList.add("hidden");
  el.crudForm.reset();

  const isEdit = Boolean(record);
  el.editTitle.textContent = isEdit ? "แก้ไขข้อมูลนักกีฬา ✏️" : "เพิ่มรายชื่อนักกีฬาใหม่ ➕";
  el.editSubtitle.textContent = isEdit
    ? `กำลังแก้ไขข้อมูลของ ${record.fullName}`
    : "กรอกข้อมูลให้ครบทุกช่องและเลือกชนิดกีฬาอย่างน้อย 1 รายการ";
  el.crudSubmitBtn.textContent = isEdit ? "บันทึกการแก้ไข" : "เพิ่มรายชื่อนักกีฬา";

  state.crudSportChoices = {};
  if (isEdit) {
    el.crudFullName.value = record.fullName || "";
    el.crudDepartment.value = record.department === "-" ? "" : record.department || "";
    el.crudPhone.value = record.phone === "-" ? "" : record.phone || "";

    const genderRadio = el.crudForm.querySelector(
      `input[name="crud-gender"][value="${record.gender}"]`,
    );
    if (genderRadio) genderRadio.checked = true;

    for (const spName of record.sports || []) {
      const role =
        record.sportChoices?.[spName] ||
        (record.sportRoles?.[spName]?.role === "reserve" ? "reserve" : "main");
      state.crudSportChoices[spName] = role;
    }
  }

  el.crudSportsWrap.querySelectorAll(".admin-sport-role-row").forEach((row) => {
    syncCrudSportRowUI(row, row.dataset.sportName);
  });

  el.editModal.classList.remove("hidden");
  el.crudFullName.focus();
}

function closeEditModal() {
  state.editingRecord = null;
  state.crudSportChoices = {};
  el.editModal.classList.add("hidden");
}

async function handleCrudSubmit(e) {
  e.preventDefault();
  el.crudError.classList.add("hidden");

  const fullName = el.crudFullName.value.trim();
  const department = el.crudDepartment.value.trim();
  const genderEl = el.crudForm.querySelector('input[name="crud-gender"]:checked');
  const gender = genderEl ? genderEl.value : "";
  const phone = el.crudPhone.value.replace(/[^\d]/g, "");
  const sports = SPORTS.map((s) => s.name).filter((name) => Boolean(state.crudSportChoices[name]));
  const sportChoices = Object.fromEntries(sports.map((name) => [name, state.crudSportChoices[name]]));

  if (sports.length === 0) {
    return showCrudError("กรุณาเลือกชนิดกีฬาและตำแหน่ง (ตัวจริง / ตัวสำรอง) อย่างน้อย 1 รายการ");
  }
  if (fullName.length < 2) {
    return showCrudError("กรุณากรอกชื่อ - สกุล (อย่างน้อย 2 ตัวอักษร)");
  }
  if (!department) {
    return showCrudError("กรุณากรอกแผนก / หน่วยงาน");
  }
  if (!GENDERS.includes(gender)) {
    return showCrudError("กรุณาเลือกเพศ (ชาย / หญิง)");
  }
  if (!/^0\d{8,9}$/.test(phone)) {
    return showCrudError("กรุณากรอกเบอร์โทรศัพท์ที่ถูกต้อง (9–10 หลัก ขึ้นต้นด้วย 0)");
  }

  const isEdit = Boolean(state.editingRecord);
  el.crudSubmitBtn.disabled = true;
  el.crudSubmitBtn.textContent = "กำลังบันทึก...";

  try {
    const payload = isEdit
      ? {
          rowNumber: state.editingRecord.rowNumber,
          expectedTimestamp: state.editingRecord.timestamp,
          expectedFullName: state.editingRecord.fullName,
          fullName,
          department,
          gender,
          phone,
          sports,
          sportChoices,
        }
      : {
          action: "create",
          fullName,
          department,
          gender,
          phone,
          sports,
          sportChoices,
        };

    const resp = await fetch(PORTAL_API_URL, {
      method: isEdit ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.token}`,
      },
      body: JSON.stringify(payload),
    });

    if (resp.status === 401) {
      handleUnauthorized();
      return;
    }

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      showCrudError(data.error || "ไม่สามารถบันทึกข้อมูลได้");
      return;
    }

    applyPortalPayload(data);
    closeEditModal();
    showToast(data.message || (isEdit ? "แก้ไขข้อมูลเรียบร้อยแล้ว ✅" : "เพิ่มรายชื่อเรียบร้อยแล้ว ✅"));
  } catch {
    showCrudError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่");
  } finally {
    el.crudSubmitBtn.disabled = false;
    el.crudSubmitBtn.textContent = isEdit ? "บันทึกการแก้ไข" : "เพิ่มรายชื่อนักกีฬา";
  }
}

function showCrudError(msg) {
  el.crudError.textContent = msg;
  el.crudError.classList.remove("hidden");
}

function openDeleteModal(record) {
  state.deletingRecord = record;
  el.deleteError.classList.add("hidden");
  el.deleteSummary.textContent = "";

  const rows = [
    ["ชื่อ - สกุล", record.fullName],
    ["แผนก", record.department],
    ["เบอร์โทร", record.phone],
    ["กีฬาที่สมัคร", (record.sports || []).map((s) => SPORT_BY_NAME.get(s)?.shortName || s).join(", ")],
  ];
  for (const [k, v] of rows) {
    const div = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = `${k}: `;
    div.append(strong, document.createTextNode(v || "-"));
    el.deleteSummary.appendChild(div);
  }

  el.deleteModal.classList.remove("hidden");
}

function closeDeleteModal() {
  state.deletingRecord = null;
  el.deleteModal.classList.add("hidden");
}

async function handleConfirmDelete() {
  const rec = state.deletingRecord;
  if (!rec) return;

  el.deleteError.classList.add("hidden");
  el.confirmDeleteBtn.disabled = true;
  el.confirmDeleteBtn.textContent = "กำลังลบข้อมูล...";

  try {
    const resp = await fetch(PORTAL_API_URL, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.token}`,
      },
      body: JSON.stringify({
        rowNumber: rec.rowNumber,
        expectedTimestamp: rec.timestamp,
        expectedFullName: rec.fullName,
      }),
    });

    if (resp.status === 401) {
      handleUnauthorized();
      return;
    }

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      el.deleteError.textContent = data.error || "ไม่สามารถลบข้อมูลได้";
      el.deleteError.classList.remove("hidden");
      return;
    }

    applyPortalPayload(data);
    closeDeleteModal();
    showToast(data.message || "ลบรายชื่อเรียบร้อยแล้ว 🗑️");
  } catch {
    el.deleteError.textContent = "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่";
    el.deleteError.classList.remove("hidden");
  } finally {
    el.confirmDeleteBtn.disabled = false;
    el.confirmDeleteBtn.textContent = "🗑️ ยืนยันลบรายชื่อ";
  }
}

// ============================================================================
// Rendering Summary, Chips, Table & Export (PDF / XLSX / CSV)
// ============================================================================
function renderSummary() {
  const s = state.summary;
  el.kpiAthletes.textContent = String(s.totalAthletes || 0);
  el.kpiEntries.textContent = String(s.totalSportEntries || 0);
  el.kpiDepts.textContent = String(s.totalDepartments || 0);

  if (s.topSport) {
    const info = SPORT_BY_NAME.get(s.topSport);
    el.kpiTopSport.textContent = info ? info.shortName : s.topSport;
    el.kpiTopCount.textContent = `${s.topSportCount} คน`;
  } else {
    el.kpiTopSport.textContent = "-";
    el.kpiTopCount.textContent = "ยังไม่มีผู้สมัคร";
  }
}

function renderSportChips() {
  el.sportChips.textContent = "";
  const counts = state.summary.sportCounts || {};
  const chips = [
    { label: "ทั้งหมด", value: "", count: state.registrations.length },
    ...SPORTS.map((sp) => ({
      label: sp.shortName,
      value: sp.name,
      count: counts[sp.name] || 0,
    })),
  ];

  for (const chip of chips) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `filter-chip${state.filterSport === chip.value ? " is-active" : ""}`;
    btn.append(document.createTextNode(`${chip.label} `));
    const countSpan = document.createElement("span");
    countSpan.className = "filter-chip-count";
    countSpan.textContent = `(${chip.count})`;
    btn.appendChild(countSpan);

    btn.addEventListener("click", () => {
      state.filterSport = chip.value;
      renderSportChips();
      renderTable();
    });
    el.sportChips.appendChild(btn);
  }
}

function matchesRoleFilter(roleInfo, filterRole) {
  if (!filterRole) return true;
  if (!roleInfo) return filterRole === "main";
  if (filterRole === "main") return roleInfo.role === "main";
  if (filterRole === "reserve") return roleInfo.role === "reserve" || roleInfo.role === "overflow";
  return true;
}

function getFilteredRegistrations() {
  const q = state.searchQuery;
  return state.registrations.filter((reg) => {
    if (state.filterSport && !(reg.sports || []).includes(state.filterSport)) return false;
    if (state.filterGender && reg.gender !== state.filterGender) return false;
    if (state.filterRole) {
      if (state.filterSport) {
        if (!matchesRoleFilter(reg.sportRoles?.[state.filterSport], state.filterRole)) return false;
      } else {
        const anyMatch = (reg.sports || []).some((sp) =>
          matchesRoleFilter(reg.sportRoles?.[sp], state.filterRole),
        );
        if (!anyMatch) return false;
      }
    }
    if (q) {
      const hay = `${reg.fullName} ${reg.department} ${reg.phone} ${reg.phoneDigits} ${(reg.sports || []).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderTable() {
  const filtered = getFilteredRegistrations();
  el.totalCount.textContent = String(state.registrations.length);
  el.filteredCount.textContent = String(filtered.length);
  el.tbody.textContent = "";

  if (filtered.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 8;
    td.className = "empty-cell";
    td.textContent =
      state.registrations.length === 0
        ? "ยังไม่มีข้อมูลผู้สมัครในระบบ"
        : "ไม่พบข้อมูลที่ตรงกับเงื่อนไขการค้นหา";
    tr.appendChild(td);
    el.tbody.appendChild(tr);
    return;
  }

  filtered.forEach((reg, idx) => {
    const tr = document.createElement("tr");

    const tdNum = document.createElement("td");
    tdNum.dataset.label = "ลำดับ";
    tdNum.textContent = String(filtered.length - idx);

    const tdName = document.createElement("td");
    tdName.dataset.label = "ชื่อ - สกุล";
    const nameSpan = document.createElement("span");
    nameSpan.className = "athlete-name";
    nameSpan.textContent = reg.fullName;
    tdName.appendChild(nameSpan);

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
    tdPhone.dataset.label = "เบอร์โทรเต็ม";
    const phoneWrap = document.createElement("div");
    phoneWrap.className = "admin-phone-cell";

    const phoneLink = document.createElement("a");
    phoneLink.className = "admin-phone-link";
    phoneLink.href = reg.phoneDigits ? `tel:${reg.phoneDigits}` : "#";
    phoneLink.textContent = reg.phone || "-";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "copy-phone-btn";
    copyBtn.title = "คัดลอกเบอร์โทร";
    copyBtn.textContent = "📋";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(reg.phoneDigits || reg.phone || "");
        showToast(`คัดลอกเบอร์ ${reg.phone} แล้ว`);
      } catch {
        showToast("คัดลอกเบอร์ไม่สำเร็จ");
      }
    });

    const maskNote = document.createElement("small");
    maskNote.className = "admin-mask-note";
    maskNote.textContent = `สาธารณะ: ${reg.maskedPhone || "-"}`;

    const phoneTop = document.createElement("div");
    phoneTop.className = "admin-phone-top";
    phoneTop.append(phoneLink, copyBtn);
    phoneWrap.append(phoneTop, maskNote);
    tdPhone.appendChild(phoneWrap);

    const tdSports = document.createElement("td");
    tdSports.dataset.label = "กีฬาที่สมัคร";
    const badgesWrap = document.createElement("div");
    badgesWrap.className = "sport-badges";
    for (const spName of reg.sports || []) {
      const info = SPORT_BY_NAME.get(spName);
      const roleInfo = reg.sportRoles?.[spName];
      const spBadge = document.createElement("span");
      const roleClass =
        roleInfo?.role === "reserve"
          ? " is-reserve-badge"
          : roleInfo?.role === "overflow"
            ? " is-overflow-badge"
            : "";
      spBadge.className = `sport-badge ${info ? info.badgeClass : "sport-badge-3"}${roleClass}`;
      const baseText = info ? info.shortName : spName;
      if (roleInfo?.role === "reserve") {
        spBadge.textContent = `${baseText} • สำรอง #${roleInfo.slotNumber}`;
        spBadge.title = `${spName} — ตัวสำรอง ลำดับที่ ${roleInfo.slotNumber}`;
      } else if (roleInfo?.role === "overflow") {
        spBadge.textContent = `${baseText} • เกินโควต้า`;
        spBadge.title = `${spName} — เกินโควต้าที่ตั้งไว้`;
      } else if (roleInfo?.role === "main") {
        spBadge.textContent = `${baseText} • ตัวจริง`;
        spBadge.title = `${spName} — ตัวจริง ลำดับที่ ${roleInfo.slotNumber}`;
      } else {
        spBadge.textContent = baseText;
        spBadge.title = spName;
      }
      badgesWrap.appendChild(spBadge);
    }
    tdSports.appendChild(badgesWrap);

    const tdTime = document.createElement("td");
    tdTime.dataset.label = "เวลาที่สมัคร";
    tdTime.className = "time-cell";
    tdTime.textContent = reg.timestamp || "-";

    const tdActions = document.createElement("td");
    tdActions.dataset.label = "จัดการ";
    const actWrap = document.createElement("div");
    actWrap.className = "row-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "row-act-btn row-act-edit";
    editBtn.textContent = "✏️ แก้ไข";
    editBtn.addEventListener("click", () => openEditModal(reg));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "row-act-btn row-act-del";
    delBtn.textContent = "🗑️ ลบ";
    delBtn.addEventListener("click", () => openDeleteModal(reg));

    actWrap.append(editBtn, delBtn);
    tdActions.appendChild(actWrap);

    tr.append(tdNum, tdName, tdDept, tdGender, tdPhone, tdSports, tdTime, tdActions);
    el.tbody.appendChild(tr);
  });
}

function sanitizeSpreadsheetString(value) {
  const text = String(value ?? "").replace(/\r?\n/g, " ");
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function escapeCsvCell(value) {
  const text = sanitizeSpreadsheetString(value);
  if (/[",]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function getExportFileBase() {
  const dateTag = new Date().toISOString().slice(0, 10);
  const sportShort = state.filterSport ? SPORT_BY_NAME.get(state.filterSport)?.shortName || "" : "";
  return sportShort ? `moonfire-athletes-${sportShort}-${dateTag}` : `moonfire-athletes-${dateTag}`;
}

function formatExportSportWithRole(reg, spName, useShort = false) {
  const label = useShort ? SPORT_BY_NAME.get(spName)?.shortName || spName : spName;
  const roleInfo = reg?.sportRoles?.[spName];
  if (!roleInfo) return label;
  if (roleInfo.role === "reserve") return `${label} [ตัวสำรอง #${roleInfo.slotNumber}]`;
  if (roleInfo.role === "overflow") return `${label} [เกินโควต้า]`;
  return `${label} [ตัวจริง #${roleInfo.slotNumber}]`;
}

function buildExportRows(rows) {
  const header = [
    "ลำดับ",
    "เวลาที่สมัคร",
    "ชื่อ - สกุล",
    "แผนก",
    "เพศ",
    "เบอร์โทร",
    "กีฬาที่สมัคร (สถานะตัวจริง/ตัวสำรอง)",
    "จำนวนกีฬา",
  ];
  const body = rows.map((reg, idx) => [
    rows.length - idx,
    sanitizeSpreadsheetString(reg.timestamp || "-"),
    sanitizeSpreadsheetString(reg.fullName || "-"),
    sanitizeSpreadsheetString(reg.department || "-"),
    sanitizeSpreadsheetString(reg.gender || "-"),
    sanitizeSpreadsheetString(reg.phone || "-"),
    sanitizeSpreadsheetString(
      (reg.sports || []).map((sp) => formatExportSportWithRole(reg, sp, false)).join(" | "),
    ),
    (reg.sports || []).length,
  ]);
  return { header, body };
}

function exportFilteredCsv() {
  const rows = getFilteredRegistrations();
  if (rows.length === 0) {
    showToast("ไม่มีข้อมูลสำหรับดาวน์โหลด");
    return;
  }

  const { header, body } = buildExportRows(rows);
  const lines = [header.map(escapeCsvCell).join(",")];
  for (const line of body) {
    lines.push(line.map(escapeCsvCell).join(","));
  }

  const csvBlob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(csvBlob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${getExportFileBase()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`ดาวน์โหลด CSV (${rows.length} รายการ) เรียบร้อย 📊`);
}

function exportFilteredXlsx() {
  const rows = getFilteredRegistrations();
  if (rows.length === 0) {
    showToast("ไม่มีข้อมูลสำหรับดาวน์โหลด");
    return;
  }

  if (!window.XLSX) {
    showToast("กำลังโหลดตัวสร้างไฟล์ .xlsx กรุณาลองกดอีกครั้ง (หรือใช้ปุ่ม .csv)");
    return;
  }

  const { header, body } = buildExportRows(rows);
  const wb = window.XLSX.utils.book_new();

  const wsAthletes = window.XLSX.utils.aoa_to_sheet([header, ...body]);
  wsAthletes["!cols"] = [
    { wch: 8 },
    { wch: 20 },
    { wch: 28 },
    { wch: 28 },
    { wch: 14 },
    { wch: 16 },
    { wch: 52 },
    { wch: 12 },
  ];
  window.XLSX.utils.book_append_sheet(wb, wsAthletes, "รายชื่อนักกีฬา");

  const sportCounts = Object.fromEntries(SPORTS.map((s) => [s.name, 0]));
  const sportMainCounts = Object.fromEntries(SPORTS.map((s) => [s.name, 0]));
  const sportReserveCounts = Object.fromEntries(SPORTS.map((s) => [s.name, 0]));
  const genderCounts = Object.fromEntries(GENDERS.map((g) => [g, 0]));
  for (const r of rows) {
    for (const sp of r.sports || []) {
      if (sp in sportCounts) {
        sportCounts[sp] += 1;
        const role = r.sportRoles?.[sp]?.role;
        if (role === "reserve" || role === "overflow") sportReserveCounts[sp] += 1;
        else sportMainCounts[sp] += 1;
      }
    }
    if (r.gender in genderCounts) genderCounts[r.gender] += 1;
  }

  const summaryRows = [
    ["สรุปยอดนักกีฬา ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง (WUH)", "", "", ""],
    ["จำนวนผู้สมัครที่ส่งออก (คน)", rows.length, "", ""],
    ["จำนวนรายการลงแข่งรวม (รายการ)", Object.values(sportCounts).reduce((a, b) => a + b, 0), "", ""],
    ["", "", "", ""],
    ["ชนิดกีฬา", "ตัวจริง (สมัคร/โควต้า)", "ตัวสำรอง (สมัคร/โควต้า)", "รวมทั้งหมด (คน)"],
    ...SPORTS.map((s) => {
      const st = state.quotaStatus?.[s.id];
      const mainCap = st?.mainCapacity ?? 0;
      const resCap = st?.reserveCapacity ?? 0;
      return [
        s.name,
        `${sportMainCounts[s.name]}/${mainCap}`,
        `${sportReserveCounts[s.name]}/${resCap}`,
        sportCounts[s.name],
      ];
    }),
    ["", "", "", ""],
    ["เพศ", "จำนวนผู้สมัคร (คน)", "", ""],
    ...GENDERS.map((g) => [g, genderCounts[g], "", ""]),
  ];
  const wsSummary = window.XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 46 }, { wch: 24 }, { wch: 24 }, { wch: 18 }];
  window.XLSX.utils.book_append_sheet(wb, wsSummary, "สรุปยอดกีฬา");

  window.XLSX.writeFile(wb, `${getExportFileBase()}.xlsx`);
  showToast(`ดาวน์โหลด Excel .xlsx (${rows.length} รายการ) เรียบร้อย 📗`);
}

function exportFilteredPdf() {
  const rows = getFilteredRegistrations();
  if (rows.length === 0) {
    showToast("ไม่มีข้อมูลสำหรับส่งออก PDF");
    return;
  }

  el.printReport.textContent = "";

  const headerDiv = document.createElement("div");
  headerDiv.className = "pr-header";

  const titleEl = document.createElement("h1");
  titleEl.textContent = "รายชื่อนักกีฬา • ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง (WUH)";

  const filterNoteParts = [];
  if (state.filterSport) {
    filterNoteParts.push(`กีฬา: ${SPORT_BY_NAME.get(state.filterSport)?.shortName || state.filterSport}`);
  }
  if (state.filterGender) filterNoteParts.push(`เพศ: ${state.filterGender}`);
  if (state.filterRole) {
    filterNoteParts.push(`สถานะ: ${state.filterRole === "main" ? "เฉพาะตัวจริง" : "เฉพาะตัวสำรอง"}`);
  }
  if (state.searchQuery) filterNoteParts.push(`ค้นหา: "${state.searchQuery}"`);
  const filterText = filterNoteParts.length > 0 ? filterNoteParts.join(" • ") : "ทั้งหมด";

  const nowStr = new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date());

  const metaEl = document.createElement("p");
  metaEl.className = "pr-meta";
  metaEl.textContent = `ตัวกรอง: ${filterText} | จำนวนผู้สมัคร: ${rows.length} คน | พิมพ์เมื่อ: ${nowStr}`;

  headerDiv.append(titleEl, metaEl);
  el.printReport.appendChild(headerDiv);

  const table = document.createElement("table");
  table.className = "pr-table";

  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  for (const col of ["#", "ชื่อ - สกุล", "แผนก", "เพศ", "เบอร์โทร", "กีฬาที่สมัคร", "เวลาที่สมัคร"]) {
    const th = document.createElement("th");
    th.textContent = col;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  rows.forEach((reg, idx) => {
    const tr = document.createElement("tr");
    const cells = [
      String(rows.length - idx),
      reg.fullName || "-",
      reg.department || "-",
      reg.gender || "-",
      reg.phone || "-",
      (reg.sports || []).map((s) => formatExportSportWithRole(reg, s, true)).join(", "),
      reg.timestamp || "-",
    ];
    cells.forEach((val, cIdx) => {
      const td = document.createElement("td");
      if (cIdx === 0 || cIdx === 3 || cIdx === 4 || cIdx === 6) td.className = "pr-nowrap";
      td.textContent = val;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  el.printReport.appendChild(table);

  const prevTitle = document.title;
  document.title = getExportFileBase();
  const restore = () => {
    document.title = prevTitle;
    window.removeEventListener("afterprint", restore);
  };
  window.addEventListener("afterprint", restore);
  window.print();
  setTimeout(restore, 1500);
}

let toastTimer = null;
function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add("hidden"), 2600);
}

document.addEventListener("DOMContentLoaded", init);

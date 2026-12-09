const PORTAL_API_URL = "/api/portal-a1376fe06d02";
const TOKEN_STORAGE_KEY = "moonfire_staff_session_v1";

const GENDERS = ["ชาย", "หญิง"];

const SPORTS = [
  {
    id: "tug-of-war",
    number: 1,
    name: "กระชากสายฟ้า พันธนาการมนต์ตรา (ชักเย่อ)",
    shortName: "ชักเย่อ",
    accent: "#2563EB",
    soft: "#EFF6FF",
    badgeClass: "sport-badge-1",
  },
  {
    id: "eating-relay",
    number: 2,
    name: "กลืนกินคำสาป ปราบพ่อมดมืด (กินวิบาก)",
    shortName: "กินวิบาก",
    accent: "#16A34A",
    soft: "#F0FDF4",
    badgeClass: "sport-badge-2",
  },
  {
    id: "three-legged",
    number: 3,
    name: "มนต์ตราขัดขา (วิ่งสามขา)",
    shortName: "วิ่งสามขา",
    accent: "#DC2626",
    soft: "#FEF2F2",
    badgeClass: "sport-badge-3",
  },
  {
    id: "eggplant-golf",
    number: 4,
    name: "มนต์ตราเอวเด้ง (มะเขือตีกอล์ฟ)",
    shortName: "มะเขือตีกอล์ฟ",
    accent: "#D97706",
    soft: "#FFFBEB",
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
  activeView: "roster",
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
    sportGenderCounts: {},
    genderCounts: {},
    topDepartments: [],
  },
  filterSport: "",
  filterGender: "",
  filterRole: "",
  searchQuery: "",
  editingRecord: null,
  deletingRecords: [],
  selectedRowNumbers: new Set(),
  crudSportChoices: {},
};

const el = {
  loginView: document.getElementById("admin-login-view"),
  dashboardView: document.getElementById("admin-dashboard-view"),
  viewRoster: document.getElementById("admin-view-roster"),
  viewSettings: document.getElementById("admin-view-settings"),
  tabRoster: document.getElementById("admin-tab-roster"),
  tabSettings: document.getElementById("admin-tab-settings"),
  dirtyBadge: document.getElementById("admin-dirty-badge"),
  openSettingsBtn: document.getElementById("admin-open-settings-btn"),
  backToRosterBtn: document.getElementById("admin-back-to-roster-btn"),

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
  bulkBar: document.getElementById("admin-bulk-bar"),
  selectAllBtn: document.getElementById("admin-select-all-btn"),
  selectedCount: document.getElementById("admin-selected-count"),
  clearSelectionBtn: document.getElementById("admin-clear-selection-btn"),
  bulkDeleteBtn: document.getElementById("admin-bulk-delete-btn"),
  sportRosters: document.getElementById("admin-sport-rosters"),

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
  deleteTitle: document.getElementById("admin-delete-title"),
  deleteSubtitle: document.getElementById("admin-delete-subtitle"),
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

  // Separate Admin View Switcher (Roster & Charts vs Quota Settings)
  document.querySelectorAll("[data-admin-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchAdminView(btn.getAttribute("data-admin-view"));
    });
  });
  if (el.openSettingsBtn) {
    el.openSettingsBtn.addEventListener("click", () => switchAdminView("settings"));
  }
  if (el.backToRosterBtn) {
    el.backToRosterBtn.addEventListener("click", () => switchAdminView("roster"));
  }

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

  if (el.selectAllBtn) {
    el.selectAllBtn.addEventListener("click", handleToggleSelectAllVisible);
  }
  if (el.clearSelectionBtn) {
    el.clearSelectionBtn.addEventListener("click", () => {
      state.selectedRowNumbers.clear();
      syncBulkSelectionUI();
    });
  }
  if (el.bulkDeleteBtn) {
    el.bulkDeleteBtn.addEventListener("click", handleOpenBulkDelete);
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

function switchAdminView(viewName) {
  state.activeView = viewName === "settings" ? "settings" : "roster";
  const isRoster = state.activeView === "roster";

  if (el.viewRoster) el.viewRoster.classList.toggle("hidden", !isRoster);
  if (el.viewSettings) el.viewSettings.classList.toggle("hidden", isRoster);

  if (el.tabRoster) {
    el.tabRoster.classList.toggle("is-active", isRoster);
    el.tabRoster.setAttribute("aria-selected", String(isRoster));
  }
  if (el.tabSettings) {
    el.tabSettings.classList.toggle("is-active", !isRoster);
    el.tabSettings.setAttribute("aria-selected", String(!isRoster));
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showDashboardView() {
  el.loginView.classList.add("hidden");
  el.dashboardView.classList.remove("hidden");
  el.logoutBtn.classList.remove("hidden");
  switchAdminView(state.activeView || "roster");
}

function applyPortalPayload(data, { preserveOtherDraftsForSportId = null } = {}) {
  state.registrations = Array.isArray(data.registrations) ? data.registrations : [];
  if (!preserveOtherDraftsForSportId) {
    state.selectedRowNumbers.clear();
  } else {
    const validRows = new Set(state.registrations.map((r) => r.rowNumber));
    for (const rowNum of [...state.selectedRowNumbers]) {
      if (!validRows.has(rowNum)) state.selectedRowNumbers.delete(rowNum);
    }
  }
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
    ? "โหมดผู้ดูแลระบบ — ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง (รายชื่อแยกตามชนิดกีฬา + เบอร์โทรเต็ม)"
    : "โหมดตัวอย่าง — ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง (รายชื่อแยกตามชนิดกีฬา + เพิ่ม/แก้ไข/ลบ)";
  el.updated.textContent = data.updatedAt || "-";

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
  state.selectedRowNumbers.clear();
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  closeEditModal();
  closeDeleteModal();
  syncBulkSelectionUI();
  showLoginView();
  showToast("ออกจากระบบเรียบร้อยแล้ว");
}

function handleUnauthorized(silent = false) {
  state.token = "";
  state.selectedRowNumbers.clear();
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  closeEditModal();
  closeDeleteModal();
  syncBulkSelectionUI();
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
  if (el.dirtyBadge) {
    el.dirtyBadge.textContent = String(dirtyCount);
    el.dirtyBadge.classList.toggle("hidden", dirtyCount === 0);
  }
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

function getVisibleUniqueRowNumbers() {
  return [...new Set(getFilteredRegistrations().map((reg) => reg.rowNumber))];
}

function handleToggleSelectAllVisible() {
  const visibleRows = getVisibleUniqueRowNumbers();
  if (visibleRows.length === 0) return;
  const allSelected = visibleRows.every((rowNum) => state.selectedRowNumbers.has(rowNum));
  if (allSelected) {
    for (const rowNum of visibleRows) state.selectedRowNumbers.delete(rowNum);
  } else {
    for (const rowNum of visibleRows) state.selectedRowNumbers.add(rowNum);
  }
  syncBulkSelectionUI();
}

function handleOpenBulkDelete() {
  if (state.selectedRowNumbers.size === 0) return;
  // Chronological order so the preview list reads top-to-bottom naturally
  const selected = [...state.registrations]
    .reverse()
    .filter((reg) => state.selectedRowNumbers.has(reg.rowNumber));
  if (selected.length === 0) {
    state.selectedRowNumbers.clear();
    syncBulkSelectionUI();
    return;
  }
  openDeleteModal(selected);
}

function syncBulkSelectionUI() {
  const selectedCount = state.selectedRowNumbers.size;
  const visibleRows = getVisibleUniqueRowNumbers();
  const visibleSelectedCount = visibleRows.filter((rowNum) => state.selectedRowNumbers.has(rowNum)).length;
  const allVisibleSelected = visibleRows.length > 0 && visibleSelectedCount === visibleRows.length;

  if (el.bulkBar) {
    el.bulkBar.classList.toggle("has-selection", selectedCount > 0);
  }
  if (el.selectedCount) {
    el.selectedCount.textContent =
      selectedCount > 0 ? `เลือกแล้ว ${selectedCount} คน` : "ยังไม่ได้เลือกรายการ";
  }
  if (el.selectAllBtn) {
    el.selectAllBtn.disabled = visibleRows.length === 0;
    el.selectAllBtn.textContent = allVisibleSelected
      ? `☑ ยกเลิกเลือกทั้งหมด (${visibleRows.length})`
      : `☑️ เลือกทั้งหมดที่แสดง (${visibleRows.length})`;
  }
  if (el.clearSelectionBtn) {
    el.clearSelectionBtn.classList.toggle("hidden", selectedCount === 0);
  }
  if (el.bulkDeleteBtn) {
    el.bulkDeleteBtn.disabled = selectedCount === 0;
    el.bulkDeleteBtn.textContent = `🗑️ ลบที่เลือก (${selectedCount})`;
  }

  if (!el.sportRosters) return;

  // Sync every row checkbox & selected row highlight across all sport tables
  el.sportRosters.querySelectorAll("input.row-select-cb").forEach((cb) => {
    const rowNum = Number(cb.dataset.rowNumber);
    const checked = state.selectedRowNumbers.has(rowNum);
    cb.checked = checked;
    const tr = cb.closest("tr");
    if (tr) tr.classList.toggle("is-row-selected", checked);
  });

  // Sync every per-sport header checkbox & mobile select-all pill
  el.sportRosters.querySelectorAll(".sport-roster-card").forEach((card) => {
    const rowCbs = [...card.querySelectorAll("input.row-select-cb")];
    const uniqueSportRows = [...new Set(rowCbs.map((cb) => Number(cb.dataset.rowNumber)))];
    const checkedSportCount = uniqueSportRows.filter((n) => state.selectedRowNumbers.has(n)).length;
    const allChecked = uniqueSportRows.length > 0 && checkedSportCount === uniqueSportRows.length;
    const someChecked = checkedSportCount > 0 && !allChecked;

    card.querySelectorAll("input.sport-select-all-cb").forEach((headCb) => {
      headCb.checked = allChecked;
      headCb.indeterminate = someChecked;
      headCb.disabled = uniqueSportRows.length === 0;
    });
    const pill = card.querySelector(".sport-select-pill");
    if (pill) {
      pill.classList.toggle("is-active", allChecked || someChecked);
    }
  });
}

function openDeleteModal(target) {
  const list = Array.isArray(target) ? target : target ? [target] : [];
  const uniqueMap = new Map();
  for (const item of list) {
    if (item && Number.isInteger(item.rowNumber) && !uniqueMap.has(item.rowNumber)) {
      uniqueMap.set(item.rowNumber, item);
    }
  }
  const records = [...uniqueMap.values()];
  if (records.length === 0) return;

  state.deletingRecords = records;
  el.deleteError.classList.add("hidden");
  el.deleteSummary.textContent = "";

  const isBulk = records.length > 1;
  if (el.deleteTitle) {
    el.deleteTitle.textContent = isBulk
      ? `ยืนยันการลบรายชื่อ ${records.length} คน?`
      : "ยืนยันการลบรายชื่อ?";
  }
  if (el.deleteSubtitle) {
    el.deleteSubtitle.textContent = isBulk
      ? "การลบจะมีผลทันที ไม่สามารถกู้คืนอัตโนมัติได้ และจะลบทุกชนิดกีฬาของบุคคลที่เลือก"
      : "การลบจะมีผลทันทีและไม่สามารถกู้คืนอัตโนมัติได้";
  }
  el.confirmDeleteBtn.textContent = isBulk
    ? `🗑️ ยืนยันลบทั้งหมด (${records.length} คน)`
    : "🗑️ ยืนยันลบรายชื่อ";

  if (!isBulk) {
    const record = records[0];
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
  } else {
    const listWrap = document.createElement("ol");
    listWrap.className = "bulk-delete-list";
    let hasMultiSport = false;
    for (const rec of records) {
      const sportCount = (rec.sports || []).length;
      if (sportCount > 1) hasMultiSport = true;
      const li = document.createElement("li");
      const nameStrong = document.createElement("strong");
      nameStrong.textContent = rec.fullName || "-";
      const meta = document.createElement("small");
      meta.textContent = ` (${rec.department || "-"} • ลง ${sportCount} กีฬา)`;
      li.append(nameStrong, meta);
      listWrap.appendChild(li);
    }
    el.deleteSummary.appendChild(listWrap);

    if (hasMultiSport) {
      const note = document.createElement("p");
      note.className = "bulk-delete-note";
      note.textContent =
        "⚠️ หมายเหตุ: บางรายชื่อลงสมัครมากกว่า 1 ชนิดกีฬา การลบจะลบข้อมูลทุกชนิดกีฬาของบุคคลนั้นออกทั้งหมด";
      el.deleteSummary.appendChild(note);
    }
  }

  el.deleteModal.classList.remove("hidden");
}

function closeDeleteModal() {
  state.deletingRecords = [];
  el.deleteModal.classList.add("hidden");
}

async function handleConfirmDelete() {
  const records = state.deletingRecords;
  if (!records || records.length === 0) return;

  const isBulk = records.length > 1;
  el.deleteError.classList.add("hidden");
  el.confirmDeleteBtn.disabled = true;
  el.confirmDeleteBtn.textContent = isBulk
    ? `กำลังลบ ${records.length} รายการ...`
    : "กำลังลบข้อมูล...";

  try {
    const payload = isBulk
      ? {
          items: records.map((rec) => ({
            rowNumber: rec.rowNumber,
            expectedTimestamp: rec.timestamp,
            expectedFullName: rec.fullName,
          })),
        }
      : {
          rowNumber: records[0].rowNumber,
          expectedTimestamp: records[0].timestamp,
          expectedFullName: records[0].fullName,
        };

    const resp = await fetch(PORTAL_API_URL, {
      method: "DELETE",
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
      el.deleteError.textContent = data.error || "ไม่สามารถลบข้อมูลได้";
      el.deleteError.classList.remove("hidden");
      return;
    }

    applyPortalPayload(data);
    closeDeleteModal();
    showToast(
      data.message ||
        (isBulk
          ? `ลบรายชื่อนักกีฬา ${records.length} คนเรียบร้อยแล้ว 🗑️`
          : "ลบรายชื่อเรียบร้อยแล้ว 🗑️"),
    );
  } catch {
    el.deleteError.textContent = "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่";
    el.deleteError.classList.remove("hidden");
  } finally {
    el.confirmDeleteBtn.disabled = false;
    el.confirmDeleteBtn.textContent = isBulk
      ? `🗑️ ยืนยันลบทั้งหมด (${records.length} คน)`
      : "🗑️ ยืนยันลบรายชื่อ";
  }
}

// ============================================================================
// Rendering Sport Filter Chips, Grouped-by-Sport Rosters & Export
// ============================================================================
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
  // Chronological oldest-first order (earliest applicant #1 -> latest #N)
  const chronological = [...state.registrations].reverse();
  return chronological.filter((reg) => {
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

function formatAllowedGendersLabel(allowedGenders) {
  if (!allowedGenders || allowedGenders.length === 0) return "ปิดรับชั่วคราว";
  if (allowedGenders.length === GENDERS.length) return "ชายหรือหญิง (ช/ญ)";
  return `เฉพาะ ${allowedGenders.join("-")}`;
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
  if (!el.sportRosters) return;
  const q = state.searchQuery;
  const chronological = [...state.registrations].reverse();
  const visibleSports = state.filterSport
    ? SPORTS.filter((sp) => sp.name === state.filterSport)
    : SPORTS;

  let totalMatchedEntries = 0;
  el.sportRosters.textContent = "";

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
      allowedGenders: [...GENDERS],
      isFullOverall: false,
      isReserveOnlyOverall: false,
    };

    const sportRegs = chronological.filter((reg) => {
      if (!(reg.sports || []).includes(sport.name)) return false;
      if (state.filterGender && reg.gender !== state.filterGender) return false;
      if (!matchesRoleFilter(reg.sportRoles?.[sport.name], state.filterRole)) return false;
      if (q) {
        const hay = `${reg.fullName} ${reg.department} ${reg.phone} ${reg.phoneDigits} ${sport.name} ${sport.shortName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    totalMatchedEntries += sportRegs.length;

    const section = document.createElement("section");
    section.className = "sport-roster-card";
    section.dataset.adminRosterSportId = sport.id;
    section.style.setProperty("--sport-accent", sport.accent);
    section.style.setProperty("--sport-soft", sport.soft);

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

    const headRight = document.createElement("div");
    headRight.className = "sport-roster-head-right";

    if (sportRegs.length > 0) {
      const selectAllPill = document.createElement("label");
      selectAllPill.className = "sport-select-pill";

      const pillCb = document.createElement("input");
      pillCb.type = "checkbox";
      pillCb.className = "admin-select-checkbox sport-select-all-cb";
      pillCb.dataset.sportId = sport.id;
      pillCb.setAttribute("aria-label", `เลือกทั้งหมดในกีฬา${sport.shortName}`);
      pillCb.addEventListener("change", () => {
        for (const r of sportRegs) {
          if (pillCb.checked) state.selectedRowNumbers.add(r.rowNumber);
          else state.selectedRowNumbers.delete(r.rowNumber);
        }
        syncBulkSelectionUI();
      });

      const pillTxt = document.createElement("span");
      pillTxt.textContent = `เลือกทั้งหมด (${sportRegs.length})`;
      selectAllPill.append(pillCb, pillTxt);
      headRight.appendChild(selectAllPill);
    }

    headRight.appendChild(statusBadge);
    head.append(titleWrap, headRight);

    // 4-Stat Strip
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

    const ratio = st.capacity > 0 ? Math.min(100, Math.round((st.usedTotal / st.capacity) * 100)) : 100;
    const track = document.createElement("div");
    track.className = "sport-quota-track roster-progress-track";
    const fill = document.createElement("div");
    fill.className = `sport-quota-fill${st.isFullOverall ? " is-full" : st.isReserveOnlyOverall ? " is-reserve" : ""}`;
    fill.style.width = `${ratio}%`;
    track.appendChild(fill);

    const tableWrap = document.createElement("div");
    tableWrap.className = "table-responsive";

    const table = document.createElement("table");
    table.className = "data-table";

    const thead = document.createElement("thead");
    const hr = document.createElement("tr");

    const thSelect = document.createElement("th");
    thSelect.scope = "col";
    thSelect.className = "select-col";
    const headCb = document.createElement("input");
    headCb.type = "checkbox";
    headCb.className = "admin-select-checkbox sport-select-all-cb";
    headCb.dataset.sportId = sport.id;
    headCb.disabled = sportRegs.length === 0;
    headCb.setAttribute("aria-label", `เลือกทั้งหมดในตาราง${sport.shortName}`);
    headCb.addEventListener("change", () => {
      for (const r of sportRegs) {
        if (headCb.checked) state.selectedRowNumbers.add(r.rowNumber);
        else state.selectedRowNumbers.delete(r.rowNumber);
      }
      syncBulkSelectionUI();
    });
    thSelect.appendChild(headCb);
    hr.appendChild(thSelect);

    for (const col of [
      "#",
      "ชื่อ - สกุล",
      "แผนก",
      "เพศ",
      "เบอร์โทรเต็ม (สำหรับติดต่อ)",
      "ตำแหน่ง",
      "เวลาที่สมัคร",
      "จัดการ",
    ]) {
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
      td.colSpan = 9;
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
        tr.dataset.rowNumber = String(reg.rowNumber);
        if (state.selectedRowNumbers.has(reg.rowNumber)) {
          tr.classList.add("is-row-selected");
        }

        const tdSelect = document.createElement("td");
        tdSelect.className = "select-cell";
        tdSelect.dataset.label = "เลือก";
        const cbLabel = document.createElement("label");
        cbLabel.className = "row-select-label";
        const rowCb = document.createElement("input");
        rowCb.type = "checkbox";
        rowCb.className = "admin-select-checkbox row-select-cb";
        rowCb.dataset.rowNumber = String(reg.rowNumber);
        rowCb.checked = state.selectedRowNumbers.has(reg.rowNumber);
        rowCb.setAttribute("aria-label", `เลือก ${reg.fullName}`);
        rowCb.addEventListener("change", () => {
          if (rowCb.checked) state.selectedRowNumbers.add(reg.rowNumber);
          else state.selectedRowNumbers.delete(reg.rowNumber);
          syncBulkSelectionUI();
        });
        const mobileCbTxt = document.createElement("span");
        mobileCbTxt.className = "row-select-mobile-text";
        mobileCbTxt.textContent = "เลือกเพื่อลบ";
        cbLabel.append(rowCb, mobileCbTxt);
        tdSelect.appendChild(cbLabel);

        const tdNum = document.createElement("td");
        tdNum.dataset.label = "ลำดับ";
        tdNum.textContent = String(idx + 1);

        const tdName = document.createElement("td");
        tdName.dataset.label = "ชื่อ - สกุล";
        const nameSpan = document.createElement("span");
        nameSpan.className = "athlete-name";
        nameSpan.textContent = reg.fullName;
        tdName.appendChild(nameSpan);
        if ((reg.sports || []).length > 1) {
          const multiTag = document.createElement("small");
          multiTag.className = "admin-multi-sport-note";
          multiTag.textContent = `ลง ${reg.sports.length} กีฬา`;
          tdName.appendChild(multiTag);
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

        tr.append(tdSelect, tdNum, tdName, tdDept, tdGender, tdPhone, tdRole, tdTime, tdActions);
        tbody.appendChild(tr);
      });
    }

    table.append(thead, tbody);
    tableWrap.appendChild(table);

    section.append(head, statsGrid, track, tableWrap);
    el.sportRosters.appendChild(section);
  }

  el.totalCount.textContent = String(state.registrations.length);
  el.filteredCount.textContent = String(totalMatchedEntries);
  syncBulkSelectionUI();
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
    idx + 1,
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
    ["สรุปยอดนักกีฬา ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง (WUH)", "", "", "", ""],
    ["จำนวนผู้สมัครที่ส่งออก (คน)", rows.length, "", "", ""],
    ["จำนวนรายการลงแข่งรวม (รายการ)", Object.values(sportCounts).reduce((a, b) => a + b, 0), "", "", ""],
    ["", "", "", "", ""],
    ["ชนิดกีฬา", "ตัวจริง (สมัคร/โควต้า)", "ตัวสำรอง (สมัคร/โควต้า)", "รวมทั้งหมด (คน)", "คงเหลือ (ที่)"],
    ...SPORTS.map((s) => {
      const st = state.quotaStatus?.[s.id];
      const mainCap = st?.mainCapacity ?? 0;
      const resCap = st?.reserveCapacity ?? 0;
      const rem = st?.remainingTotal ?? Math.max(0, mainCap + resCap - sportCounts[s.name]);
      return [
        s.name,
        `${sportMainCounts[s.name]}/${mainCap}`,
        `${sportReserveCounts[s.name]}/${resCap}`,
        sportCounts[s.name],
        rem,
      ];
    }),
    ["", "", "", "", ""],
    ["เพศ", "จำนวนผู้สมัคร (คน)", "", "", ""],
    ...GENDERS.map((g) => [g, genderCounts[g], "", "", ""]),
  ];
  const wsSummary = window.XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 46 }, { wch: 24 }, { wch: 24 }, { wch: 18 }, { wch: 16 }];
  window.XLSX.utils.book_append_sheet(wb, wsSummary, "สรุปยอดกีฬา");

  window.XLSX.writeFile(wb, `${getExportFileBase()}.xlsx`);
  showToast(`ดาวน์โหลด Excel .xlsx (${rows.length} รายการ) เรียบร้อย 📗`);
}

function createPrintSportListCell(entries) {
  const td = document.createElement("td");
  td.className = "pr-sports-cell";

  if (!entries || entries.length === 0) {
    const dash = document.createElement("span");
    dash.className = "pr-empty-dash";
    dash.textContent = "—";
    td.appendChild(dash);
    return td;
  }

  const list = document.createElement("div");
  list.className = "pr-sport-list";

  for (const { sportName, roleInfo } of entries) {
    const sp = SPORT_BY_NAME.get(sportName);
    const role = roleInfo?.role || "main";
    const isReserve = role === "reserve";
    const isOverflow = role === "overflow";

    const item = document.createElement("div");
    item.className = `pr-sport-item ${
      isOverflow ? "is-overflow" : isReserve ? "is-reserve" : "is-main"
    }`;

    const left = document.createElement("span");
    left.className = "pr-sport-left";

    const dot = document.createElement("span");
    dot.className = "pr-sport-dot";
    dot.style.background = sp?.accent || "#C81E3A";
    dot.setAttribute("aria-hidden", "true");

    const name = document.createElement("span");
    name.className = "pr-sport-name";
    name.textContent = sp?.shortName || sportName;

    left.append(dot, name);

    const pill = document.createElement("span");
    pill.className = `pr-slot-pill ${
      isOverflow ? "is-overflow" : isReserve ? "is-reserve" : "is-main"
    }`;
    if (isOverflow) {
      pill.textContent = "เกินโควต้า";
    } else if (isReserve) {
      pill.textContent = roleInfo?.slotNumber ? `คิวที่ ${roleInfo.slotNumber}` : "ตัวสำรอง";
    } else {
      pill.textContent = roleInfo?.slotNumber ? `ลำดับที่ ${roleInfo.slotNumber}` : "ตัวจริง";
    }

    item.append(left, pill);
    list.appendChild(item);
  }

  td.appendChild(list);
  return td;
}

function exportFilteredPdf() {
  const rows = getFilteredRegistrations();
  if (rows.length === 0) {
    showToast("ไม่มีข้อมูลสำหรับส่งออก PDF");
    return;
  }

  el.printReport.textContent = "";

  // Tally displayed main / reserve entries for the header summary
  let mainEntryCount = 0;
  let reserveEntryCount = 0;
  const rowBreakdowns = rows.map((reg) => {
    const visibleRegSports = state.filterSport
      ? (reg.sports || []).filter((sp) => sp === state.filterSport)
      : reg.sports || [];
    const mainEntries = [];
    const reserveEntries = [];
    for (const sp of visibleRegSports) {
      const roleInfo = reg.sportRoles?.[sp] || { role: "main", slotNumber: null };
      if (roleInfo.role === "reserve" || roleInfo.role === "overflow") {
        reserveEntries.push({ sportName: sp, roleInfo });
        reserveEntryCount += 1;
      } else {
        mainEntries.push({ sportName: sp, roleInfo });
        mainEntryCount += 1;
      }
    }
    return { reg, mainEntries, reserveEntries };
  });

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
  metaEl.textContent = `ตัวกรอง: ${filterText} | ผู้สมัคร: ${rows.length} คน | ลงแข่งรวม: ${
    mainEntryCount + reserveEntryCount
  } รายการ (ตัวจริง ${mainEntryCount} • ตัวสำรอง ${reserveEntryCount}) | พิมพ์เมื่อ: ${nowStr}`;

  const legend = document.createElement("div");
  legend.className = "pr-legend";
  for (const [cls, badgeText, desc] of [
    ["is-main", "ตัวจริง • ลำดับที่", "ได้สิทธิ์ลงแข่งตัวจริงตามลำดับเวลาที่สมัครในแต่ละกีฬา"],
    ["is-reserve", "ตัวสำรอง • คิวที่", "คิวสำรองเรียงตามลำดับเวลาที่สมัครในแต่ละกีฬา"],
  ]) {
    const legItem = document.createElement("span");
    legItem.className = "pr-legend-item";
    const badge = document.createElement("span");
    badge.className = `pr-slot-pill ${cls}`;
    badge.textContent = badgeText;
    legItem.append(badge, document.createTextNode(` = ${desc}`));
    legend.appendChild(legItem);
  }

  headerDiv.append(titleEl, metaEl, legend);
  el.printReport.appendChild(headerDiv);

  const table = document.createElement("table");
  table.className = "pr-table";

  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  const columns = [
    { label: "ลำดับ", cls: "pr-col-num" },
    { label: "ชื่อ - สกุล", cls: "pr-col-name" },
    { label: "แผนก", cls: "pr-col-dept" },
    { label: "เพศ", cls: "pr-col-gender" },
    { label: "เบอร์โทร", cls: "pr-col-phone" },
    { label: "กีฬาที่ลงตัวจริง", cls: "pr-th-main pr-col-sports" },
    { label: "กีฬาที่ลงตัวสำรอง", cls: "pr-th-reserve pr-col-sports" },
    { label: "เวลาที่สมัคร", cls: "pr-col-time" },
  ];
  for (const col of columns) {
    const th = document.createElement("th");
    th.textContent = col.label;
    if (col.cls) th.className = col.cls;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  rowBreakdowns.forEach(({ reg, mainEntries, reserveEntries }, idx) => {
    const tr = document.createElement("tr");

    const tdNum = document.createElement("td");
    tdNum.className = "pr-nowrap pr-center";
    tdNum.textContent = String(idx + 1);

    const tdName = document.createElement("td");
    tdName.className = "pr-name-cell";
    tdName.textContent = reg.fullName || "-";

    const tdDept = document.createElement("td");
    tdDept.textContent = reg.department || "-";

    const tdGender = document.createElement("td");
    tdGender.className = "pr-nowrap pr-center";
    tdGender.textContent = reg.gender || "-";

    const tdPhone = document.createElement("td");
    tdPhone.className = "pr-nowrap";
    tdPhone.textContent = reg.phone || "-";

    const tdMain = createPrintSportListCell(mainEntries);
    const tdReserve = createPrintSportListCell(reserveEntries);

    const tdTime = document.createElement("td");
    tdTime.className = "pr-nowrap pr-time-cell";
    tdTime.textContent = reg.timestamp || "-";

    tr.append(tdNum, tdName, tdDept, tdGender, tdPhone, tdMain, tdReserve, tdTime);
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

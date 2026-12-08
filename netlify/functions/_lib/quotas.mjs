import { GENDERS, SPORTS } from "./constants.mjs";

export const QUOTA_SHEET_TAB = "SportQuotas";

export const QUOTA_SHEET_HEADERS = [
  "sportId",
  "sportName",
  "mode",
  "maleLimit",
  "femaleLimit",
  "totalLimit",
  "allowedGenders",
];

export const QUOTA_MODES = ["by_gender", "combined"];
export const MAX_QUOTA_LIMIT = 9999;

const SPORT_BY_ID = new Map(SPORTS.map((s) => [s.id, s]));
const SPORT_BY_NAME = new Map(SPORTS.map((s) => [s.name, s]));

export const DEFAULT_SPORT_QUOTAS = Object.freeze({
  "tug-of-war": Object.freeze({
    sportId: "tug-of-war",
    mode: "by_gender",
    limits: Object.freeze({ ชาย: 10, หญิง: 20 }),
    totalLimit: 30,
    allowedGenders: Object.freeze(["ชาย", "หญิง"]),
  }),
  "eating-relay": Object.freeze({
    sportId: "eating-relay",
    mode: "combined",
    limits: Object.freeze({ ชาย: 5, หญิง: 5 }),
    totalLimit: 10,
    allowedGenders: Object.freeze(["ชาย", "หญิง"]),
  }),
  "three-legged": Object.freeze({
    sportId: "three-legged",
    mode: "combined",
    limits: Object.freeze({ ชาย: 8, หญิง: 7 }),
    totalLimit: 15,
    allowedGenders: Object.freeze(["ชาย", "หญิง"]),
  }),
  "eggplant-golf": Object.freeze({
    sportId: "eggplant-golf",
    mode: "by_gender",
    limits: Object.freeze({ ชาย: 6, หญิง: 6 }),
    totalLimit: 12,
    allowedGenders: Object.freeze(["ชาย", "หญิง"]),
  }),
});

function toSafeQuotaInt(value, fallback = 0) {
  if (value === "" || value === null || value === undefined) return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  const intVal = Math.floor(num);
  if (intVal < 0) return 0;
  if (intVal > MAX_QUOTA_LIMIT) return MAX_QUOTA_LIMIT;
  return intVal;
}

function normalizeAllowedGenders(raw, fallback = GENDERS) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    list = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  } else {
    list = [...fallback];
  }

  const validSet = new Set(list.filter((g) => GENDERS.includes(g)));
  return GENDERS.filter((g) => validSet.has(g));
}

export function cloneDefaultQuotas() {
  const result = {};
  for (const sport of SPORTS) {
    const def = DEFAULT_SPORT_QUOTAS[sport.id];
    result[sport.id] = {
      sportId: sport.id,
      mode: def.mode,
      limits: {
        ชาย: def.limits["ชาย"],
        หญิง: def.limits["หญิง"],
      },
      totalLimit: def.totalLimit,
      allowedGenders: [...def.allowedGenders],
    };
  }
  return result;
}

export function normalizeSportQuota(sportId, raw = {}, fallback = DEFAULT_SPORT_QUOTAS[sportId]) {
  const base = fallback || {
    sportId,
    mode: "combined",
    limits: { ชาย: 0, หญิง: 0 },
    totalLimit: 0,
    allowedGenders: [...GENDERS],
  };

  const mode = QUOTA_MODES.includes(raw?.mode) ? raw.mode : base.mode;
  const rawLimits = raw?.limits && typeof raw.limits === "object" ? raw.limits : {};

  const limits = {
    ชาย: toSafeQuotaInt(rawLimits["ชาย"] ?? raw?.maleLimit, base.limits["ชาย"] ?? 0),
    หญิง: toSafeQuotaInt(rawLimits["หญิง"] ?? raw?.femaleLimit, base.limits["หญิง"] ?? 0),
  };

  if (mode === "by_gender") {
    const allowedGenders = GENDERS.filter((g) => limits[g] > 0);
    const totalLimit = limits["ชาย"] + limits["หญิง"];
    return {
      sportId,
      mode,
      limits,
      totalLimit,
      allowedGenders,
    };
  }

  const totalLimit = toSafeQuotaInt(raw?.totalLimit, base.totalLimit ?? 0);
  const hasExplicitAllowed =
    raw && (Array.isArray(raw.allowedGenders) || typeof raw.allowedGenders === "string");
  const allowedGenders = hasExplicitAllowed
    ? normalizeAllowedGenders(raw.allowedGenders, [])
    : [...base.allowedGenders];

  return {
    sportId,
    mode: "combined",
    limits,
    totalLimit,
    allowedGenders,
  };
}

export function normalizeQuotasMap(rawMap = {}) {
  const defaults = cloneDefaultQuotas();
  const result = {};
  for (const sport of SPORTS) {
    const entry = rawMap?.[sport.id] ?? rawMap?.[sport.name];
    result[sport.id] = entry
      ? normalizeSportQuota(sport.id, entry, defaults[sport.id])
      : defaults[sport.id];
  }
  return result;
}

export function parseQuotaSheetRows(rows) {
  const defaults = cloneDefaultQuotas();
  if (!Array.isArray(rows) || rows.length === 0) return defaults;

  const firstRow = Array.isArray(rows[0]) ? rows[0] : [];
  const firstCell = String(firstRow[0] ?? "").trim().toLowerCase();
  const hasHeader = firstCell === "sportid" || firstCell.includes("รหัส");
  const headerHasLegacyOtherCol =
    hasHeader && String(firstRow[5] ?? "").trim().toLowerCase() === "otherlimit";

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const parsed = {};

  for (const row of dataRows) {
    if (!Array.isArray(row) || row.length === 0) continue;
    const rawId = String(row[0] ?? "").trim();
    const rawName = String(row[1] ?? "").trim();
    const sport = SPORT_BY_ID.get(rawId) || SPORT_BY_NAME.get(rawName);
    if (!sport) continue;

    // Backward-compatible with legacy 8-column SportQuotas sheets (that had col F = otherLimit)
    const isLegacy8Col = headerHasLegacyOtherCol || (!hasHeader && row.length >= 8);
    const totalLimitCell = isLegacy8Col ? row[6] : row[5];
    const allowedGendersCell = isLegacy8Col ? row[7] : row[6];

    parsed[sport.id] = normalizeSportQuota(
      sport.id,
      {
        mode: String(row[2] ?? "").trim(),
        maleLimit: row[3],
        femaleLimit: row[4],
        totalLimit: totalLimitCell,
        allowedGenders: typeof allowedGendersCell === "string" ? allowedGendersCell : undefined,
      },
      defaults[sport.id],
    );
  }

  return normalizeQuotasMap(parsed);
}

export function serializeQuotasToSheetRows(quotasMap) {
  const normalized = normalizeQuotasMap(quotasMap);
  // Pad 8th column with "" so overwriting any legacy 8-col sheet clears column H cleanly
  const rows = [[...QUOTA_SHEET_HEADERS, ""]];
  for (const sport of SPORTS) {
    const q = normalized[sport.id];
    rows.push([
      sport.id,
      sport.name,
      q.mode,
      String(q.limits["ชาย"]),
      String(q.limits["หญิง"]),
      String(q.totalLimit),
      q.allowedGenders.join(", "),
      "",
    ]);
  }
  return rows;
}

export function validateSingleSportQuota(sportId, entry) {
  const sport = SPORT_BY_ID.get(sportId);
  if (!sport) {
    return { valid: false, error: "ไม่พบชนิดกีฬาที่ต้องการบันทึกโควต้า" };
  }
  if (!entry || typeof entry !== "object") {
    return { valid: false, error: `ไม่พบข้อมูลโควต้าของกีฬา ${sport.shortName}` };
  }
  if (!QUOTA_MODES.includes(entry.mode)) {
    return { valid: false, error: `รูปแบบโควต้าของกีฬา ${sport.shortName} ไม่ถูกต้อง` };
  }

  if (entry.mode === "by_gender") {
    for (const g of GENDERS) {
      const val = Number(entry?.limits?.[g]);
      if (!Number.isInteger(val) || val < 0 || val > MAX_QUOTA_LIMIT) {
        return {
          valid: false,
          error: `จำนวนรับเพศ${g} ของกีฬา${sport.shortName} ต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง ${MAX_QUOTA_LIMIT}`,
        };
      }
    }
  } else {
    const totalVal = Number(entry.totalLimit);
    if (!Number.isInteger(totalVal) || totalVal < 0 || totalVal > MAX_QUOTA_LIMIT) {
      return {
        valid: false,
        error: `จำนวนรับรวมของกีฬา${sport.shortName} ต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง ${MAX_QUOTA_LIMIT}`,
      };
    }
    if (!Array.isArray(entry.allowedGenders)) {
      return {
        valid: false,
        error: `กรุณาระบุเพศที่เปิดรับสำหรับกีฬา${sport.shortName}`,
      };
    }
  }

  return { valid: true, sport, quota: normalizeSportQuota(sport.id, entry) };
}

export function validateQuotasUpdatePayload(payload) {
  if (!payload || typeof payload !== "object") {
    return { valid: false, error: "ข้อมูลโควต้าไม่ถูกต้อง" };
  }

  const rawMap = payload.quotas && typeof payload.quotas === "object" ? payload.quotas : payload;
  const normalized = {};

  for (const sport of SPORTS) {
    const single = validateSingleSportQuota(sport.id, rawMap[sport.id]);
    if (!single.valid) {
      return { valid: false, error: single.error };
    }
    normalized[sport.id] = single.quota;
  }

  return { valid: true, quotas: normalized };
}

export function computeSportQuotaStatus(registrations = [], quotasMap = DEFAULT_SPORT_QUOTAS) {
  const normalizedQuotas = normalizeQuotasMap(quotasMap);
  const countsBySportId = {};

  for (const sport of SPORTS) {
    countsBySportId[sport.id] = {
      total: 0,
      byGender: Object.fromEntries(GENDERS.map((g) => [g, 0])),
    };
  }

  for (const reg of registrations) {
    const regSports = Array.isArray(reg?.sports) ? reg.sports : [];
    const gender = reg?.gender;
    for (const sportName of regSports) {
      const sport = SPORT_BY_NAME.get(sportName);
      if (!sport) continue;
      const bucket = countsBySportId[sport.id];
      bucket.total += 1;
      if (gender && gender in bucket.byGender) {
        bucket.byGender[gender] += 1;
      }
    }
  }

  const statusMap = {};

  for (const sport of SPORTS) {
    const q = normalizedQuotas[sport.id];
    const counts = countsBySportId[sport.id];
    const usedTotal = counts.total;
    const usedByGender = { ...counts.byGender };

    const remainingByGender = {};
    const genderStatus = {};
    let capacity = 0;
    let remainingTotal = 0;
    let isFullOverall = true;

    if (q.mode === "by_gender") {
      capacity = q.limits["ชาย"] + q.limits["หญิง"];
      for (const g of GENDERS) {
        const limit = q.limits[g] || 0;
        const used = usedByGender[g] || 0;
        const rem = Math.max(0, limit - used);
        remainingByGender[g] = rem;
        remainingTotal += rem;
        if (limit <= 0) {
          genderStatus[g] = "closed";
        } else if (used >= limit) {
          genderStatus[g] = "full";
        } else {
          genderStatus[g] = "open";
          isFullOverall = false;
        }
      }
    } else {
      capacity = q.totalLimit;
      remainingTotal =
        q.allowedGenders.length > 0 ? Math.max(0, q.totalLimit - usedTotal) : 0;
      const poolFull =
        q.totalLimit <= 0 || q.allowedGenders.length === 0 || usedTotal >= q.totalLimit;
      isFullOverall = poolFull;

      for (const g of GENDERS) {
        if (!q.allowedGenders.includes(g)) {
          remainingByGender[g] = 0;
          genderStatus[g] = "closed";
        } else if (poolFull) {
          remainingByGender[g] = 0;
          genderStatus[g] = "full";
        } else {
          remainingByGender[g] = remainingTotal;
          genderStatus[g] = "open";
        }
      }
    }

    statusMap[sport.id] = {
      sportId: sport.id,
      sportName: sport.name,
      shortName: sport.shortName,
      mode: q.mode,
      limits: { ...q.limits },
      totalLimit: q.totalLimit,
      allowedGenders: [...q.allowedGenders],
      capacity,
      usedTotal,
      usedByGender,
      remainingTotal,
      remainingByGender,
      genderStatus,
      isFullOverall,
    };
  }

  return statusMap;
}

export function checkRegistrationQuota(selectedSports, gender, registrations, quotasMap) {
  const quotaStatus = computeSportQuotaStatus(registrations, quotasMap);
  const issues = [];

  for (const sportName of selectedSports || []) {
    const sport = SPORT_BY_NAME.get(sportName);
    if (!sport) continue;
    const st = quotaStatus[sport.id];
    if (!st) continue;

    const gStatus = st.genderStatus[gender];
    if (gStatus === "open") continue;

    if (gStatus === "closed") {
      const openLabels =
        st.allowedGenders.length > 0
          ? ` (เปิดรับเฉพาะ: ${st.allowedGenders.join(", ")})`
          : " (ปิดรับสมัครชั่วคราว)";
      issues.push({
        sportId: sport.id,
        sportName: sport.name,
        shortName: sport.shortName,
        reason: "gender_not_allowed",
        message: `${sport.shortName} ไม่ได้เปิดรับเพศ${gender}ในขณะนี้${openLabels}`,
      });
    } else if (st.mode === "by_gender") {
      issues.push({
        sportId: sport.id,
        sportName: sport.name,
        shortName: sport.shortName,
        reason: "quota_full",
        message: `${sport.shortName} สำหรับเพศ${gender}เต็มแล้ว (${st.usedByGender[gender]}/${st.limits[gender]} คน)`,
      });
    } else {
      issues.push({
        sportId: sport.id,
        sportName: sport.name,
        shortName: sport.shortName,
        reason: "quota_full",
        message: `${sport.shortName} เต็มแล้ว (${st.usedTotal}/${st.totalLimit} คน)`,
      });
    }
  }

  return {
    allowed: issues.length === 0,
    issues,
    quotaStatus,
  };
}

let demoQuotasStore = cloneDefaultQuotas();

export function getDemoQuotas() {
  return normalizeQuotasMap(demoQuotasStore);
}

export function setDemoQuotas(nextQuotas) {
  demoQuotasStore = normalizeQuotasMap(nextQuotas);
  return getDemoQuotas();
}

export function resetDemoQuotas() {
  demoQuotasStore = cloneDefaultQuotas();
  return getDemoQuotas();
}

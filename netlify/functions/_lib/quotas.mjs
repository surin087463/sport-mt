import { GENDERS, SPORTS } from "./constants.mjs";
import { normalizeSportRole } from "./validation.mjs";

export const QUOTA_SHEET_TAB = "SportQuotas";

export const QUOTA_SHEET_HEADERS = [
  "sportId",
  "sportName",
  "mode",
  "maleLimit",
  "femaleLimit",
  "totalLimit",
  "allowedGenders",
  "maleReserve",
  "femaleReserve",
  "totalReserve",
];

export const QUOTA_MODES = ["by_gender", "combined"];
export const MAX_QUOTA_LIMIT = 9999;

const SPORT_BY_ID = new Map(SPORTS.map((s) => [s.id, s]));
const SPORT_BY_NAME = new Map(SPORTS.map((s) => [s.name, s]));

export const DEFAULT_SPORT_QUOTAS = Object.freeze({
  "tug-of-war": Object.freeze({
    sportId: "tug-of-war",
    mode: "by_gender",
    limits: Object.freeze({ ชาย: 5, หญิง: 10 }),
    reserveLimits: Object.freeze({ ชาย: 3, หญิง: 3 }),
    totalLimit: 15,
    totalReserve: 6,
    allowedGenders: Object.freeze(["ชาย", "หญิง"]),
  }),
  "eating-relay": Object.freeze({
    sportId: "eating-relay",
    mode: "combined",
    limits: Object.freeze({ ชาย: 3, หญิง: 2 }),
    reserveLimits: Object.freeze({ ชาย: 2, หญิง: 1 }),
    totalLimit: 5,
    totalReserve: 3,
    allowedGenders: Object.freeze(["ชาย", "หญิง"]),
  }),
  "three-legged": Object.freeze({
    sportId: "three-legged",
    mode: "combined",
    limits: Object.freeze({ ชาย: 5, หญิง: 5 }),
    reserveLimits: Object.freeze({ ชาย: 2, หญิง: 2 }),
    totalLimit: 10,
    totalReserve: 4,
    allowedGenders: Object.freeze(["ชาย", "หญิง"]),
  }),
  "eggplant-golf": Object.freeze({
    sportId: "eggplant-golf",
    mode: "by_gender",
    limits: Object.freeze({ ชาย: 3, หญิง: 3 }),
    reserveLimits: Object.freeze({ ชาย: 2, หญิง: 2 }),
    totalLimit: 6,
    totalReserve: 4,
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
      reserveLimits: {
        ชาย: def.reserveLimits["ชาย"],
        หญิง: def.reserveLimits["หญิง"],
      },
      totalLimit: def.totalLimit,
      totalReserve: def.totalReserve,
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
    reserveLimits: { ชาย: 0, หญิง: 0 },
    totalLimit: 0,
    totalReserve: 0,
    allowedGenders: [...GENDERS],
  };

  const mode = QUOTA_MODES.includes(raw?.mode) ? raw.mode : base.mode;
  const rawLimits = raw?.limits && typeof raw.limits === "object" ? raw.limits : {};
  const rawReserveLimits =
    raw?.reserveLimits && typeof raw.reserveLimits === "object" ? raw.reserveLimits : {};

  const limits = {
    ชาย: toSafeQuotaInt(rawLimits["ชาย"] ?? raw?.maleLimit, base.limits?.["ชาย"] ?? 0),
    หญิง: toSafeQuotaInt(rawLimits["หญิง"] ?? raw?.femaleLimit, base.limits?.["หญิง"] ?? 0),
  };

  const reserveLimits = {
    ชาย: toSafeQuotaInt(
      rawReserveLimits["ชาย"] ?? raw?.maleReserve,
      base.reserveLimits?.["ชาย"] ?? 0,
    ),
    หญิง: toSafeQuotaInt(
      rawReserveLimits["หญิง"] ?? raw?.femaleReserve,
      base.reserveLimits?.["หญิง"] ?? 0,
    ),
  };

  if (mode === "by_gender") {
    const allowedGenders = GENDERS.filter((g) => limits[g] + reserveLimits[g] > 0);
    const totalLimit = limits["ชาย"] + limits["หญิง"];
    const totalReserve = reserveLimits["ชาย"] + reserveLimits["หญิง"];
    return {
      sportId,
      mode,
      limits,
      reserveLimits,
      totalLimit,
      totalReserve,
      allowedGenders,
    };
  }

  const totalLimit = toSafeQuotaInt(raw?.totalLimit, base.totalLimit ?? 0);
  const totalReserve = toSafeQuotaInt(raw?.totalReserve, base.totalReserve ?? 0);
  const hasExplicitAllowed =
    raw && (Array.isArray(raw.allowedGenders) || typeof raw.allowedGenders === "string");
  const allowedGenders = hasExplicitAllowed
    ? normalizeAllowedGenders(raw.allowedGenders, [])
    : [...base.allowedGenders];

  return {
    sportId,
    mode: "combined",
    limits,
    reserveLimits,
    totalLimit,
    totalReserve,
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
  const headerHasReserveCols =
    hasHeader && String(firstRow[7] ?? "").trim().toLowerCase() === "malereserve";

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const parsed = {};

  for (const row of dataRows) {
    if (!Array.isArray(row) || row.length === 0) continue;
    const rawId = String(row[0] ?? "").trim();
    const rawName = String(row[1] ?? "").trim();
    const sport = SPORT_BY_ID.get(rawId) || SPORT_BY_NAME.get(rawName);
    if (!sport) continue;

    // Detect legacy 8-column sheets (where col F = otherLimit, col G = totalLimit, col H = allowedGenders)
    const rowLooksLegacy8Col =
      !hasHeader &&
      row.length === 8 &&
      typeof row[7] === "string" &&
      (row[7].includes("ชาย") || row[7].includes("หญิง"));
    const isLegacy8Col = headerHasLegacyOtherCol || rowLooksLegacy8Col;
    const hasReserveCols =
      !isLegacy8Col && (headerHasReserveCols || (!hasHeader && row.length >= 10));

    const totalLimitCell = isLegacy8Col ? row[6] : row[5];
    const allowedGendersCell = isLegacy8Col ? row[7] : row[6];

    const rawEntry = {
      mode: String(row[2] ?? "").trim(),
      maleLimit: row[3],
      femaleLimit: row[4],
      totalLimit: totalLimitCell,
      allowedGenders: typeof allowedGendersCell === "string" ? allowedGendersCell : undefined,
    };

    if (hasReserveCols) {
      rawEntry.maleReserve = row[7];
      rawEntry.femaleReserve = row[8];
      rawEntry.totalReserve = row[9];
    }

    parsed[sport.id] = normalizeSportQuota(sport.id, rawEntry, defaults[sport.id]);
  }

  return normalizeQuotasMap(parsed);
}

export function serializeQuotasToSheetRows(quotasMap) {
  const normalized = normalizeQuotasMap(quotasMap);
  const rows = [[...QUOTA_SHEET_HEADERS]];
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
      String(q.reserveLimits["ชาย"]),
      String(q.reserveLimits["หญิง"]),
      String(q.totalReserve),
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

  const normalizedEntry = { ...entry };

  if (entry.mode === "by_gender") {
    const parsedReserve = { ชาย: 0, หญิง: 0 };
    for (const g of GENDERS) {
      const val = Number(entry?.limits?.[g]);
      if (!Number.isInteger(val) || val < 0 || val > MAX_QUOTA_LIMIT) {
        return {
          valid: false,
          error: `จำนวนตัวจริงเพศ${g} ของกีฬา${sport.shortName} ต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง ${MAX_QUOTA_LIMIT}`,
        };
      }

      const rawReserve =
        entry?.reserveLimits && g in entry.reserveLimits ? entry.reserveLimits[g] : 0;
      const resVal = Number(rawReserve);
      if (!Number.isInteger(resVal) || resVal < 0 || resVal > MAX_QUOTA_LIMIT) {
        return {
          valid: false,
          error: `จำนวนตัวสำรองเพศ${g} ของกีฬา${sport.shortName} ต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง ${MAX_QUOTA_LIMIT}`,
        };
      }
      parsedReserve[g] = resVal;
    }
    normalizedEntry.reserveLimits = parsedReserve;
  } else {
    const totalVal = Number(entry.totalLimit);
    if (!Number.isInteger(totalVal) || totalVal < 0 || totalVal > MAX_QUOTA_LIMIT) {
      return {
        valid: false,
        error: `จำนวนตัวจริงรวมของกีฬา${sport.shortName} ต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง ${MAX_QUOTA_LIMIT}`,
      };
    }

    const rawTotalReserve = entry.totalReserve !== undefined ? entry.totalReserve : 0;
    const totalResVal = Number(rawTotalReserve);
    if (!Number.isInteger(totalResVal) || totalResVal < 0 || totalResVal > MAX_QUOTA_LIMIT) {
      return {
        valid: false,
        error: `จำนวนตัวสำรองรวมของกีฬา${sport.shortName} ต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง ${MAX_QUOTA_LIMIT}`,
      };
    }
    normalizedEntry.totalReserve = totalResVal;

    if (!Array.isArray(entry.allowedGenders)) {
      return {
        valid: false,
        error: `กรุณาระบุเพศที่เปิดรับสำหรับกีฬา${sport.shortName}`,
      };
    }
  }

  return { valid: true, sport, quota: normalizeSportQuota(sport.id, normalizedEntry) };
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

/**
 * Assign chronological slot numbers for independent main vs reserve pools.
 * Uses explicit user choice (`sportChoices[sportName]`: "main" | "reserve") when present,
 * and gracefully falls back to FIFO assignment for legacy records without a role tag.
 * Note: `registrations` is ordered newest-first, so we iterate from end to start (oldest-first).
 */
export function annotateRegistrationsWithRoles(registrations = [], quotasMap = DEFAULT_SPORT_QUOTAS) {
  const normalizedQuotas = normalizeQuotasMap(quotasMap);
  const runningCounts = {};

  for (const sport of SPORTS) {
    runningCounts[sport.id] = {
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
    const regSports = Array.isArray(reg?.sports) ? reg.sports : [];
    const sportRoles = {};
    const sportChoices = {};

    for (const sportName of regSports) {
      const sport = SPORT_BY_NAME.get(sportName);
      if (!sport) continue;
      const q = normalizedQuotas[sport.id];
      const tracker = runningCounts[sport.id];
      const isGenderMode = q.mode === "by_gender" && gender && gender in tracker.mainByGender;

      const mainCap = isGenderMode ? q.limits[gender] || 0 : q.totalLimit;
      const reserveCap = isGenderMode ? q.reserveLimits[gender] || 0 : q.totalReserve;
      const currentMainUsed = isGenderMode ? tracker.mainByGender[gender] : tracker.mainTotal;

      const explicit = normalizeSportRole(reg?.sportChoices?.[sportName]);
      const effectiveRole = explicit || (currentMainUsed < mainCap ? "main" : "reserve");

      let slotNumber = 0;
      let tierCap = 0;

      if (effectiveRole === "reserve") {
        tracker.reserveTotal += 1;
        if (gender && gender in tracker.reserveByGender) {
          tracker.reserveByGender[gender] += 1;
        }
        slotNumber = isGenderMode ? tracker.reserveByGender[gender] : tracker.reserveTotal;
        tierCap = reserveCap;
      } else {
        tracker.mainTotal += 1;
        if (gender && gender in tracker.mainByGender) {
          tracker.mainByGender[gender] += 1;
        }
        slotNumber = isGenderMode ? tracker.mainByGender[gender] : tracker.mainTotal;
        tierCap = mainCap;
      }

      sportChoices[sportName] = effectiveRole;
      sportRoles[sportName] = {
        sportId: sport.id,
        role: effectiveRole,
        label: effectiveRole === "reserve" ? "ตัวสำรอง" : "ตัวจริง",
        slotNumber,
        isOverflow: slotNumber > tierCap,
      };
    }

    annotated[i] = {
      ...reg,
      sportChoices,
      sportRoles,
    };
  }

  return annotated;
}

export function computeSportQuotaStatus(registrations = [], quotasMap = DEFAULT_SPORT_QUOTAS) {
  const normalizedQuotas = normalizeQuotasMap(quotasMap);
  const annotated = annotateRegistrationsWithRoles(registrations, normalizedQuotas);
  const countsBySportId = {};

  for (const sport of SPORTS) {
    countsBySportId[sport.id] = {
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
    const regSports = Array.isArray(reg?.sports) ? reg.sports : [];
    const gender = reg?.gender;
    for (const sportName of regSports) {
      const sport = SPORT_BY_NAME.get(sportName);
      if (!sport) continue;
      const bucket = countsBySportId[sport.id];
      const roleInfo = reg.sportRoles?.[sportName];
      bucket.total += 1;
      if (gender && gender in bucket.byGender) {
        bucket.byGender[gender] += 1;
      }
      if (roleInfo?.role === "reserve") {
        bucket.reserveTotal += 1;
        if (gender && gender in bucket.reserveByGender) bucket.reserveByGender[gender] += 1;
      } else {
        bucket.mainTotal += 1;
        if (gender && gender in bucket.mainByGender) bucket.mainByGender[gender] += 1;
      }
      if (roleInfo?.isOverflow) {
        bucket.overflowTotal += 1;
      }
    }
  }

  const statusMap = {};

  for (const sport of SPORTS) {
    const q = normalizedQuotas[sport.id];
    const counts = countsBySportId[sport.id];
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
    const overflowUsedTotal = counts.overflowTotal;
    let mainRemainingTotal = 0;
    let reserveRemainingTotal = 0;
    let remainingTotal = 0;
    let isFullOverall = true;

    if (q.mode === "by_gender") {
      mainCapacity = q.limits["ชาย"] + q.limits["หญิง"];
      reserveCapacity = q.reserveLimits["ชาย"] + q.reserveLimits["หญิง"];
      capacity = mainCapacity + reserveCapacity;

      for (const g of GENDERS) {
        const mainLim = q.limits[g] || 0;
        const resLim = q.reserveLimits[g] || 0;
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

        mainStatusByGender[g] =
          mainLim <= 0 ? "closed" : mainUsedG >= mainLim ? "full" : "open";
        reserveStatusByGender[g] =
          resLim <= 0 ? "closed" : resUsedG >= resLim ? "full" : "open";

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
      mainCapacity = q.totalLimit;
      reserveCapacity = q.totalReserve;
      capacity = mainCapacity + reserveCapacity;

      const hasAllowed = q.allowedGenders.length > 0;
      mainRemainingTotal = hasAllowed ? Math.max(0, mainCapacity - mainUsedTotal) : 0;
      reserveRemainingTotal = hasAllowed ? Math.max(0, reserveCapacity - reserveUsedTotal) : 0;
      remainingTotal = mainRemainingTotal + reserveRemainingTotal;

      const mainPoolStatus =
        !hasAllowed || mainCapacity <= 0
          ? "closed"
          : mainUsedTotal >= mainCapacity
            ? "full"
            : "open";
      const reservePoolStatus =
        !hasAllowed || reserveCapacity <= 0
          ? "closed"
          : reserveUsedTotal >= reserveCapacity
            ? "full"
            : "open";
      const poolOpen = mainPoolStatus === "open" || reservePoolStatus === "open";
      isFullOverall = !poolOpen;

      for (const g of GENDERS) {
        totalLimitsByGender[g] = q.allowedGenders.includes(g) ? capacity : 0;
        if (!q.allowedGenders.includes(g)) {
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

    const mainStatusOverall =
      q.allowedGenders.length === 0 || mainCapacity <= 0
        ? "closed"
        : mainRemainingTotal > 0
          ? "open"
          : "full";
    const reserveStatusOverall =
      q.allowedGenders.length === 0 || reserveCapacity <= 0
        ? "closed"
        : reserveRemainingTotal > 0
          ? "open"
          : "full";
    const isReserveOnlyOverall =
      !isFullOverall && mainRemainingTotal === 0 && reserveRemainingTotal > 0;
    const isMainOnlyOverall =
      !isFullOverall && reserveRemainingTotal === 0 && mainRemainingTotal > 0;

    statusMap[sport.id] = {
      sportId: sport.id,
      sportName: sport.name,
      shortName: sport.shortName,
      mode: q.mode,
      limits: { ...q.limits },
      reserveLimits: { ...q.reserveLimits },
      totalLimitsByGender,
      totalLimit: q.totalLimit,
      totalReserve: q.totalReserve,
      mainCapacity,
      reserveCapacity,
      capacity,
      allowedGenders: [...q.allowedGenders],
      usedTotal,
      usedByGender,
      mainUsedTotal,
      reserveUsedTotal,
      overflowUsedTotal,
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

export function checkRegistrationQuota(
  selectedSports,
  gender,
  registrations,
  quotasMap,
  sportChoices = {},
) {
  const quotaStatus = computeSportQuotaStatus(registrations, quotasMap);
  const issues = [];
  const resolvedChoices = {};

  for (const sportName of selectedSports || []) {
    const sport = SPORT_BY_NAME.get(sportName);
    if (!sport) continue;
    const st = quotaStatus[sport.id];
    if (!st) continue;

    const gStatus = st.genderStatus[gender];
    const mainSt = st.mainStatusByGender[gender];
    const resSt = st.reserveStatusByGender[gender];
    const requested = normalizeSportRole(sportChoices?.[sportName]);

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
      continue;
    }

    const isByGender = st.mode === "by_gender";
    const genderSuffix = isByGender ? ` สำหรับเพศ${gender}` : "";
    const mainUsed = isByGender ? st.mainUsedByGender[gender] : st.mainUsedTotal;
    const mainLim = isByGender ? st.limits[gender] : st.mainCapacity;
    const resUsed = isByGender ? st.reserveUsedByGender[gender] : st.reserveUsedTotal;
    const resLim = isByGender ? st.reserveLimits[gender] : st.reserveCapacity;
    const mainRem = isByGender ? st.mainRemainingByGender[gender] : st.mainRemainingTotal;
    const resRem = isByGender ? st.reserveRemainingByGender[gender] : st.reserveRemainingTotal;

    if (requested === "main") {
      if (mainSt === "open") {
        resolvedChoices[sportName] = "main";
        continue;
      }
      if (mainSt === "closed") {
        const hint = resSt === "open" ? ` (ยังสามารถเลือกสมัครตัวสำรองได้ ว่าง ${resRem} ที่)` : "";
        issues.push({
          sportId: sport.id,
          sportName: sport.name,
          shortName: sport.shortName,
          reason: "role_closed",
          message: `${sport.shortName} ไม่ได้เปิดรับตัวจริง${genderSuffix}${hint}`,
        });
      } else {
        const hint = resSt === "open" ? ` — สามารถเลือกสมัครเป็นตัวสำรองได้ (ว่าง ${resRem} ที่)` : "";
        issues.push({
          sportId: sport.id,
          sportName: sport.name,
          shortName: sport.shortName,
          reason: "quota_full",
          message: `${sport.shortName} (ตัวจริง)${genderSuffix}เต็มแล้ว (${mainUsed}/${mainLim} คน)${hint}`,
        });
      }
      continue;
    }

    if (requested === "reserve") {
      if (resSt === "open") {
        resolvedChoices[sportName] = "reserve";
        continue;
      }
      if (resSt === "closed") {
        const hint = mainSt === "open" ? ` (ยังสามารถเลือกสมัครตัวจริงได้ ว่าง ${mainRem} ที่)` : "";
        issues.push({
          sportId: sport.id,
          sportName: sport.name,
          shortName: sport.shortName,
          reason: "role_closed",
          message: `${sport.shortName} ไม่ได้เปิดรับตัวสำรอง${genderSuffix}${hint}`,
        });
      } else {
        const hint = mainSt === "open" ? ` — สามารถเลือกสมัครเป็นตัวจริงได้ (ว่าง ${mainRem} ที่)` : "";
        issues.push({
          sportId: sport.id,
          sportName: sport.name,
          shortName: sport.shortName,
          reason: "quota_full",
          message: `${sport.shortName} (ตัวสำรอง)${genderSuffix}เต็มแล้ว (${resUsed}/${resLim} คน)${hint}`,
        });
      }
      continue;
    }

    // Legacy / unspecified choice fallback: prefer main if open, else reserve
    if (mainSt === "open") {
      resolvedChoices[sportName] = "main";
      continue;
    }
    if (resSt === "open") {
      resolvedChoices[sportName] = "reserve";
      continue;
    }

    const totalCap = isByGender ? st.totalLimitsByGender[gender] : st.capacity;
    const totalUsed = isByGender ? st.usedByGender[gender] : st.usedTotal;
    const hasReserve = resLim > 0;
    issues.push({
      sportId: sport.id,
      sportName: sport.name,
      shortName: sport.shortName,
      reason: "quota_full",
      message: hasReserve
        ? `${sport.shortName}${genderSuffix}เต็มทั้งตัวจริงและตัวสำรองแล้ว (${totalUsed}/${totalCap} คน)`
        : `${sport.shortName}${genderSuffix}เต็มแล้ว (${totalUsed}/${totalCap} คน)`,
    });
  }

  return {
    allowed: issues.length === 0,
    issues,
    resolvedChoices,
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

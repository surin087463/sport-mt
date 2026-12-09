import { GENDERS, SPORT_ALIASES, SPORT_NAMES } from "./constants.mjs";

export const SPORT_ROLES = ["main", "reserve"];
export const SPORT_ROLE_LABELS = Object.freeze({
  main: "ตัวจริง",
  reserve: "ตัวสำรอง",
});

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const FORMULA_PREFIX_RE = /^[=+\-@]/;
const ROLE_TAG_RE = /\s*\[(ตัวจริง|ตัวสำรอง|สำรอง)\]\s*$/;

export function cleanText(value, maxLen = 120) {
  if (typeof value !== "string") return "";
  return value.replace(CONTROL_CHARS_RE, " ").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

/**
 * Defense-in-depth against Spreadsheet Formula Injection
 * (even though Sheets API also receives valueInputOption=RAW).
 */
export function sanitizeForSheet(value) {
  const cleaned = cleanText(String(value ?? ""), 500);
  if (!cleaned) return "";
  return FORMULA_PREFIX_RE.test(cleaned) ? `'${cleaned}` : cleaned;
}

export function normalizePhoneDigits(raw) {
  return String(raw ?? "").replace(/[^\d]/g, "");
}

/**
 * Server-side PDPA phone masking:
 * 10 digits (0812345678) -> 08x-xxx-5678
 *  9 digits (075123456)  -> 07x-xxx-456
 */
export function maskPhone(raw) {
  const digits = normalizePhoneDigits(raw);
  if (digits.length === 10) {
    return `${digits.slice(0, 2)}x-xxx-${digits.slice(6)}`;
  }
  if (digits.length === 9) {
    return `${digits.slice(0, 2)}x-xxx-${digits.slice(6)}`;
  }
  if (digits.length >= 6) {
    return `${digits.slice(0, 2)}x-xxx-${digits.slice(-3)}`;
  }
  if (digits.length > 0) {
    return `xxx-${digits.slice(-2)}`;
  }
  return "ไม่ระบุ";
}

export function normalizeSportRole(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  const text = cleanText(String(raw), 40).toLowerCase();
  if (text === "main" || text === "ตัวจริง") return "main";
  if (text === "reserve" || text === "ตัวสำรอง" || text === "สำรอง") return "reserve";
  return null;
}

export function formatSportCellEntry(sportName, role) {
  const normalizedRole = normalizeSportRole(role);
  if (!normalizedRole) return sportName;
  return `${sportName} [${SPORT_ROLE_LABELS[normalizedRole]}]`;
}

export function parseSportEntry(raw) {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const sport = normalizeSportName(raw.sport ?? raw.name ?? raw.sportName);
    if (!sport) return null;
    const role = normalizeSportRole(raw.role ?? raw.choice);
    return { sport, role };
  }
  const cleaned = cleanText(String(raw ?? ""), 200);
  if (!cleaned) return null;

  let role = null;
  let baseName = cleaned;
  const match = cleaned.match(ROLE_TAG_RE);
  if (match) {
    role = normalizeSportRole(match[1]);
    baseName = cleaned.slice(0, match.index).trim();
  }

  const sport = normalizeSportName(baseName);
  if (!sport) return null;
  return { sport, role };
}

export function normalizeSportName(raw) {
  const cleaned = cleanText(raw, 160);
  if (!cleaned) return null;
  if (SPORT_ALIASES[cleaned]) return SPORT_ALIASES[cleaned];
  if (SPORT_NAMES.includes(cleaned)) return cleaned;
  return null;
}

export function normalizeGender(raw) {
  const cleaned = cleanText(raw, 40);
  if (GENDERS.includes(cleaned)) return cleaned;
  return cleaned || "ไม่ระบุ";
}

export function parseSportsWithChoicesCell(cellValue) {
  if (!cellValue) return { sports: [], sportChoices: {} };
  const rawList = Array.isArray(cellValue)
    ? cellValue
    : String(cellValue)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

  const sports = [];
  const sportChoices = {};
  for (const item of rawList) {
    const parsed = parseSportEntry(item);
    if (parsed && !sports.includes(parsed.sport)) {
      sports.push(parsed.sport);
      if (parsed.role) {
        sportChoices[parsed.sport] = parsed.role;
      }
    }
  }
  return { sports, sportChoices };
}

export function parseSportsCell(cellValue) {
  return parseSportsWithChoicesCell(cellValue).sports;
}

export function validateRegistrationPayload(payload) {
  const errors = {};

  if (!payload || typeof payload !== "object") {
    return { valid: false, errors: { form: "รูปแบบข้อมูลไม่ถูกต้อง" } };
  }

  // Honeypot anti-spam trap (must stay empty)
  if (typeof payload.website === "string" && payload.website.trim().length > 0) {
    return { valid: false, isSpam: true, errors: { form: "คำขอไม่ถูกต้อง" } };
  }

  const fullName = cleanText(payload.fullName, 120);
  if (fullName.length < 2) {
    errors.fullName = "กรุณากรอกชื่อ - สกุล (อย่างน้อย 2 ตัวอักษร)";
  }

  const department = cleanText(payload.department, 120);
  if (department.length < 1) {
    errors.department = "กรุณากรอกแผนก / หน่วยงาน";
  }

  const gender = cleanText(payload.gender, 40);
  if (!GENDERS.includes(gender)) {
    errors.gender = "กรุณาเลือกเพศให้ถูกต้อง (ชาย / หญิง)";
  }

  const phoneDigits = normalizePhoneDigits(payload.phone);
  if (!/^0\d{8,9}$/.test(phoneDigits)) {
    errors.phone = "กรุณากรอกเบอร์โทรศัพท์ที่ถูกต้อง (9–10 หลัก ขึ้นต้นด้วย 0)";
  }

  const rawSports = Array.isArray(payload.sports) ? payload.sports : [];
  const rawChoices =
    payload.sportChoices && typeof payload.sportChoices === "object" ? payload.sportChoices : {};

  // Support optional unified applicant role (`playerRole` / `role`) as fallback for per-sport choices
  const rawDefaultRole = payload.playerRole ?? payload.role;
  let defaultRole = null;
  let invalidDefaultRole = false;
  if (rawDefaultRole !== undefined && rawDefaultRole !== null && rawDefaultRole !== "") {
    defaultRole = normalizeSportRole(rawDefaultRole);
    if (!defaultRole) {
      invalidDefaultRole = true;
    }
  }

  const sports = [];
  const sportChoices = {};
  let invalidRoleFound = false;

  for (const item of rawSports) {
    const parsed = parseSportEntry(item);
    if (!parsed) continue;
    if (!sports.includes(parsed.sport)) {
      sports.push(parsed.sport);
    }

    const explicitRaw =
      parsed.sport in rawChoices ? rawChoices[parsed.sport] : parsed.role ?? defaultRole;
    if (explicitRaw !== undefined && explicitRaw !== null && explicitRaw !== "") {
      const normalizedRole = normalizeSportRole(explicitRaw);
      if (!normalizedRole) {
        invalidRoleFound = true;
      } else {
        sportChoices[parsed.sport] = normalizedRole;
      }
    }
  }

  if (invalidDefaultRole) {
    errors.playerRole = "กรุณาเลือกตำแหน่งการสมัครให้ถูกต้อง (ลงตัวจริง หรือ ลงตัวสำรอง)";
  }

  if (sports.length === 0) {
    errors.sports = "กรุณาเลือกชนิดกีฬาที่ต้องการสมัครอย่างน้อย 1 รายการ";
  } else if (invalidRoleFound) {
    errors.sports = "กรุณาเลือกตำแหน่งการสมัครให้ถูกต้อง (ตัวจริง หรือ ตัวสำรอง)";
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      fullName,
      department,
      gender,
      phone: phoneDigits,
      maskedPhone: maskPhone(phoneDigits),
      sports,
      sportChoices,
      sportCount: sports.length,
    },
  };
}

export function formatBangkokTimestamp(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  return formatter.format(date);
}

export function buildDashboardSummary(registrations) {
  const sportCounts = Object.fromEntries(SPORT_NAMES.map((name) => [name, 0]));
  const sportGenderCounts = Object.fromEntries(
    SPORT_NAMES.map((name) => [name, Object.fromEntries(GENDERS.map((g) => [g, 0]))]),
  );
  const genderCounts = Object.fromEntries(GENDERS.map((g) => [g, 0]));
  const departmentMap = new Map();

  let totalSportEntries = 0;

  for (const reg of registrations) {
    for (const sport of reg.sports) {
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
    } else if (reg.gender) {
      genderCounts[reg.gender] = (genderCounts[reg.gender] || 0) + 1;
    }
    if (reg.department) {
      const deptKey = reg.department.trim();
      departmentMap.set(deptKey, (departmentMap.get(deptKey) || 0) + 1);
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

  const topDepartments = [...departmentMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "th"))
    .slice(0, 8);

  return {
    totalAthletes: registrations.length,
    totalSportEntries,
    totalDepartments: departmentMap.size,
    topSport,
    topSportCount,
    sportCounts,
    sportGenderCounts,
    genderCounts,
    topDepartments,
  };
}

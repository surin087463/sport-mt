import { GENDERS, SPORT_ALIASES, SPORT_NAMES } from "./constants.mjs";

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const FORMULA_PREFIX_RE = /^[=+\-@]/;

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

export function parseSportsCell(cellValue) {
  if (!cellValue) return [];
  const rawList = Array.isArray(cellValue)
    ? cellValue
    : String(cellValue)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

  const unique = [];
  for (const item of rawList) {
    const normalized = normalizeSportName(item);
    if (normalized && !unique.includes(normalized)) {
      unique.push(normalized);
    }
  }
  return unique;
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
  const sports = [];
  for (const item of rawSports) {
    const canonical = normalizeSportName(item);
    if (canonical && !sports.includes(canonical)) {
      sports.push(canonical);
    }
  }
  if (sports.length === 0) {
    errors.sports = "กรุณาเลือกชนิดกีฬาที่ต้องการสมัครอย่างน้อย 1 รายการ";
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

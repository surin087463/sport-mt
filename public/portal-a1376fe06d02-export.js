const DEFAULT_GENDERS = ["ชาย", "หญิง"];

export const SPORT_ROSTER_EXPORT_HEADERS = [
  "ลำดับ",
  "ชื่อ - สกุล",
  "แผนก",
  "เพศ",
  "เบอร์โทร",
  "ตำแหน่ง",
  "เวลาที่สมัคร",
];

export const SPORT_ROSTER_COL_WIDTHS = [
  { wch: 8 },
  { wch: 28 },
  { wch: 28 },
  { wch: 10 },
  { wch: 16 },
  { wch: 22 },
  { wch: 22 },
];

export function sanitizeSpreadsheetString(value) {
  const text = String(value ?? "").replace(/\r?\n/g, " ");
  return /^[\t ]*[=+\-@]/.test(text) ? `'${text}` : text;
}

export function sanitizeDisplayCell(value, fallback = "—") {
  const raw = String(value ?? "").trim();
  if (!raw || raw === "-") return fallback;
  return sanitizeSpreadsheetString(raw);
}

export function escapeCsvCell(value) {
  const text = sanitizeSpreadsheetString(value);
  if (/[",]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function matchesRoleFilter(roleInfo, filterRole) {
  if (!filterRole) return true;
  if (!roleInfo) return filterRole === "main";
  if (filterRole === "main") return roleInfo.role === "main";
  if (filterRole === "reserve") return roleInfo.role === "reserve" || roleInfo.role === "overflow";
  return true;
}

export function formatRoleExportLabel(roleInfo, { style = "compact" } = {}) {
  const role = roleInfo?.role || "main";
  const slot = roleInfo?.slotNumber;
  const isOverflow = role === "overflow" || Boolean(roleInfo?.isOverflow);

  if (role === "overflow") {
    return "เกินโควต้า";
  }

  if (role === "reserve") {
    const base =
      style === "pdf"
        ? slot
          ? `ตัวสำรอง • คิวที่ ${slot}`
          : "ตัวสำรอง"
        : slot
          ? `ตัวสำรอง #${slot}`
          : "ตัวสำรอง";
    return isOverflow ? `${base} (เกินโควต้า)` : base;
  }

  const base =
    style === "pdf"
      ? slot
        ? `ตัวจริง • ลำดับที่ ${slot}`
        : "ตัวจริง"
      : slot
        ? `ตัวจริง #${slot}`
        : "ตัวจริง";
  return isOverflow ? `${base} (เกินโควต้า)` : base;
}

export function formatBangkokDateTag(date = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
}

export function formatExportFileBase({ filterSport = "", sports = [], date = new Date() } = {}) {
  const dateTag = formatBangkokDateTag(date);
  const sportShort = filterSport
    ? sports.find((s) => s.name === filterSport)?.shortName || ""
    : "";
  return sportShort
    ? `moonfire-athletes-${sportShort}-${dateTag}`
    : `moonfire-athletes-by-sport-${dateTag}`;
}

export function buildFilterSummaryText({
  filterSport = "",
  filterGender = "",
  filterRole = "",
  searchQuery = "",
  sports = [],
} = {}) {
  const parts = [];
  if (filterSport) {
    const shortName = sports.find((s) => s.name === filterSport)?.shortName || filterSport;
    parts.push(`กีฬา: ${shortName}`);
  }
  if (filterGender) parts.push(`เพศ: ${filterGender}`);
  if (filterRole) {
    parts.push(`สถานะ: ${filterRole === "main" ? "เฉพาะตัวจริง" : "เฉพาะตัวสำรอง"}`);
  }
  if (searchQuery) parts.push(`ค้นหา: "${searchQuery}"`);
  return parts.length > 0 ? parts.join(" • ") : "ทั้งหมด";
}

export function sanitizeExcelSheetName(rawName, usedNames = new Set()) {
  let cleaned = String(rawName ?? "Sheet")
    .replace(/[:\\/?*[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  cleaned = cleaned.replace(/^'+|'+$/g, "").trim() || "Sheet";

  let base = cleaned.slice(0, 31).trim() || "Sheet";
  let candidate = base;
  let suffix = 2;

  while (usedNames.has(candidate.toLowerCase())) {
    const tail = ` (${suffix})`;
    candidate = `${base.slice(0, Math.max(1, 31 - tail.length)).trim()}${tail}`;
    suffix += 1;
  }

  usedNames.add(candidate.toLowerCase());
  return candidate;
}

export function formatSportSectionSummary(section, { hasNarrowFilter = false } = {}) {
  const { counts, quotaStatus } = section;
  const baseCount = `ตัวจริง ${counts.main} • ตัวสำรอง ${counts.reserve} | ชาย ${counts.male} • หญิง ${counts.female}`;

  if (!quotaStatus) {
    return hasNarrowFilter
      ? `แสดงตามตัวกรอง ${counts.total} คน (${baseCount})`
      : `ลงทะเบียนทั้งหมด ${counts.total} คน (${baseCount})`;
  }

  const mainCap = quotaStatus.mainCapacity ?? 0;
  const resCap = quotaStatus.reserveCapacity ?? 0;
  const totalCap = quotaStatus.capacity ?? mainCap + resCap;
  const rem = quotaStatus.remainingTotal ?? Math.max(0, totalCap - (quotaStatus.usedTotal ?? counts.total));

  if (hasNarrowFilter) {
    return `แสดงตามตัวกรอง ${counts.total} คน (${baseCount}) | โควต้ารวม ${quotaStatus.usedTotal ?? counts.total}/${totalCap} คน (คงเหลือ ${rem} ที่)`;
  }

  return `ทั้งหมด ${counts.total}/${totalCap} คน | ตัวจริง ${counts.main}/${mainCap} • ตัวสำรอง ${counts.reserve}/${resCap} | ชาย ${counts.male} • หญิง ${counts.female} | คงเหลือ ${rem} ที่`;
}

/**
 * Group registrations into separate per-sport tables matching the exact Admin UI filters,
 * ordered chronologically (earliest applicant #1 -> latest #N).
 */
export function buildGroupedSportExportData({
  registrations = [],
  sports = [],
  quotaStatus = {},
  filterSport = "",
  filterGender = "",
  filterRole = "",
  searchQuery = "",
  genders = DEFAULT_GENDERS,
} = {}) {
  const normalizedQuery = String(searchQuery || "").trim().toLowerCase();
  const hasNarrowFilter = Boolean(filterGender || filterRole || normalizedQuery);
  const chronological = [...registrations].reverse();
  const visibleSports = filterSport ? sports.filter((sp) => sp.name === filterSport) : sports;

  const uniqueAthleteMap = new Map();
  let totalEntries = 0;
  let totalMain = 0;
  let totalReserve = 0;
  const allSections = [];

  for (const sport of visibleSports) {
    const sportRegs = chronological.filter((reg) => {
      if (!(reg?.sports || []).includes(sport.name)) return false;
      if (filterGender && reg.gender !== filterGender) return false;
      if (!matchesRoleFilter(reg.sportRoles?.[sport.name], filterRole)) return false;
      if (normalizedQuery) {
        const hay = `${reg.fullName || ""} ${reg.department || ""} ${reg.phone || ""} ${reg.phoneDigits || ""} ${sport.name} ${sport.shortName || ""}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });

    let mainCount = 0;
    let reserveCount = 0;
    let maleCount = 0;
    let femaleCount = 0;

    const entries = sportRegs.map((reg, idx) => {
      const roleInfo = reg.sportRoles?.[sport.name] || { role: "main", slotNumber: null };
      const isReserve = roleInfo.role === "reserve";
      const isOverflowRole = roleInfo.role === "overflow";
      const isOverflow = isOverflowRole || Boolean(roleInfo.isOverflow);

      if (isReserve || isOverflowRole) reserveCount += 1;
      else mainCount += 1;

      if (reg.gender === "ชาย") maleCount += 1;
      else if (reg.gender === "หญิง") femaleCount += 1;

      const uniqueKey = reg.rowNumber ?? reg.id ?? `${reg.timestamp}|${reg.fullName}|${reg.phone}`;
      if (!uniqueAthleteMap.has(uniqueKey)) {
        uniqueAthleteMap.set(uniqueKey, reg);
      }

      return {
        index: idx + 1,
        registration: reg,
        roleInfo,
        role: isOverflowRole ? "overflow" : isReserve ? "reserve" : "main",
        isOverflow,
        roleLabel: formatRoleExportLabel(roleInfo, { style: "compact" }),
        pdfRoleLabel: formatRoleExportLabel(roleInfo, { style: "pdf" }),
      };
    });

    totalEntries += entries.length;
    totalMain += mainCount;
    totalReserve += reserveCount;

    allSections.push({
      sport,
      quotaStatus: quotaStatus?.[sport.id] || null,
      entries,
      counts: {
        total: entries.length,
        main: mainCount,
        reserve: reserveCount,
        male: maleCount,
        female: femaleCount,
      },
      emptyMessage: hasNarrowFilter
        ? `ไม่พบผู้สมัครในกีฬา${sport.shortName || sport.name} ที่ตรงกับเงื่อนไขตัวกรอง`
        : `ยังไม่มีผู้ลงทะเบียนในกีฬา${sport.shortName || sport.name}`,
    });
  }

  // When a narrow filter (gender/role/search) is active, omit empty sport sections so PDF/XLSX/CSV
  // stay focused on sports that actually contain matching athletes.
  const sections = hasNarrowFilter
    ? allSections.filter((sec) => sec.entries.length > 0)
    : allSections;

  const uniqueGenderCounts = Object.fromEntries(genders.map((g) => [g, 0]));
  for (const reg of uniqueAthleteMap.values()) {
    if (reg.gender in uniqueGenderCounts) {
      uniqueGenderCounts[reg.gender] += 1;
    }
  }

  const filterText = buildFilterSummaryText({
    filterSport,
    filterGender,
    filterRole,
    searchQuery: String(searchQuery || "").trim(),
    sports,
  });

  return {
    sections,
    allSections,
    hasNarrowFilter,
    filterText,
    totalEntries,
    totalMain,
    totalReserve,
    uniqueAthleteCount: uniqueAthleteMap.size,
    uniqueGenderCounts,
    genders: [...genders],
  };
}

/**
 * Build CSV string with clearly separated tables per sport (no merged all-sports table).
 */
export function buildGroupedCsvContent(groupedData, { exportedAt = "", includeBom = true } = {}) {
  const lines = [];

  lines.push(
    [
      "รายชื่อนักกีฬาแยกตามชนิดกีฬา • ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง (WUH)",
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  const metaCols = [
    `ตัวกรอง: ${groupedData.filterText}`,
    `ผู้สมัครไม่ซ้ำคน: ${groupedData.uniqueAthleteCount} คน`,
    `รายการลงแข่งรวม: ${groupedData.totalEntries} รายการ (ตัวจริง ${groupedData.totalMain} • ตัวสำรอง ${groupedData.totalReserve})`,
  ];
  if (exportedAt) metaCols.push(`ส่งออกเมื่อ: ${exportedAt}`);
  lines.push(metaCols.map(escapeCsvCell).join(","));

  for (const section of groupedData.sections) {
    lines.push("");

    const summaryLine = formatSportSectionSummary(section, {
      hasNarrowFilter: groupedData.hasNarrowFilter,
    });
    lines.push(
      [
        `กีฬาที่ ${section.sport.number}: ${section.sport.name}`,
        summaryLine,
      ]
        .map(escapeCsvCell)
        .join(","),
    );

    lines.push(SPORT_ROSTER_EXPORT_HEADERS.map(escapeCsvCell).join(","));

    if (section.entries.length === 0) {
      lines.push(
        ["—", section.emptyMessage, "—", "—", "—", "—", "—"].map(escapeCsvCell).join(","),
      );
    } else {
      for (const entry of section.entries) {
        const reg = entry.registration;
        lines.push(
          [
            entry.index,
            sanitizeDisplayCell(reg.fullName),
            sanitizeDisplayCell(reg.department),
            sanitizeDisplayCell(reg.gender),
            sanitizeDisplayCell(reg.phone),
            sanitizeSpreadsheetString(entry.roleLabel),
            sanitizeDisplayCell(reg.timestamp),
          ]
            .map(escapeCsvCell)
            .join(","),
        );
      }
    }
  }

  const content = lines.join("\r\n");
  return includeBom ? `\uFEFF${content}` : content;
}

/**
 * Build worksheet definitions for XLSX: one dedicated sheet per sport + one summary sheet.
 * Never produces a combined all-sports athlete sheet.
 */
export function buildGroupedXlsxSheets(groupedData, { exportedAt = "" } = {}) {
  const usedNames = new Set();
  const sheets = [];

  for (const section of groupedData.sections) {
    const sheetName = sanitizeExcelSheetName(
      `${section.sport.number}. ${section.sport.shortName || section.sport.name}`,
      usedNames,
    );
    const summaryLine = formatSportSectionSummary(section, {
      hasNarrowFilter: groupedData.hasNarrowFilter,
    });

    const aoa = [
      [
        sanitizeSpreadsheetString(`กีฬาที่ ${section.sport.number}: ${section.sport.name}`),
        "",
        "",
        "",
        "",
        "",
        "",
      ],
      [sanitizeSpreadsheetString(summaryLine), "", "", "", "", "", ""],
      ["", "", "", "", "", "", ""],
      [...SPORT_ROSTER_EXPORT_HEADERS],
    ];

    if (section.entries.length === 0) {
      aoa.push(["—", sanitizeSpreadsheetString(section.emptyMessage), "—", "—", "—", "—", "—"]);
    } else {
      for (const entry of section.entries) {
        const reg = entry.registration;
        aoa.push([
          entry.index,
          sanitizeDisplayCell(reg.fullName),
          sanitizeDisplayCell(reg.department),
          sanitizeDisplayCell(reg.gender),
          sanitizeDisplayCell(reg.phone),
          sanitizeSpreadsheetString(entry.roleLabel),
          sanitizeDisplayCell(reg.timestamp),
        ]);
      }
    }

    sheets.push({
      name: sheetName,
      sportId: section.sport.id,
      aoa,
      cols: SPORT_ROSTER_COL_WIDTHS.map((c) => ({ ...c })),
      merges: [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 6 } },
      ],
    });
  }

  // Summary worksheet (per-sport breakdown aligned with current filter)
  const summarySheetName = sanitizeExcelSheetName("สรุปยอดกีฬา", usedNames);
  let totalMaleEntries = 0;
  let totalFemaleEntries = 0;
  let totalRemaining = 0;

  const sportSummaryRows = groupedData.sections.map((sec) => {
    const st = sec.quotaStatus;
    const mainCap = st?.mainCapacity ?? 0;
    const resCap = st?.reserveCapacity ?? 0;
    const rem = st?.remainingTotal ?? Math.max(0, mainCap + resCap - sec.counts.total);

    totalMaleEntries += sec.counts.male;
    totalFemaleEntries += sec.counts.female;
    totalRemaining += rem;

    return [
      sanitizeSpreadsheetString(`${sec.sport.number}. ${sec.sport.name}`),
      sec.counts.main,
      sec.counts.reserve,
      sec.counts.total,
      sec.counts.male,
      sec.counts.female,
      `${mainCap} / ${resCap}`,
      rem,
    ];
  });

  const summaryAoa = [
    ["สรุปยอดนักกีฬาแยกตามชนิดกีฬา • ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง (WUH)", "", "", "", "", "", "", ""],
    ["ตัวกรองที่ใช้", sanitizeSpreadsheetString(groupedData.filterText), "", "", "", "", "", ""],
    ...(exportedAt ? [["ส่งออกเมื่อ", sanitizeSpreadsheetString(exportedAt), "", "", "", "", "", ""]] : []),
    ["จำนวนผู้สมัครไม่ซ้ำคน (ตามตัวกรอง)", groupedData.uniqueAthleteCount, "", "", "", "", "", ""],
    ["จำนวนรายการลงแข่งรวม (ตามตัวกรอง)", groupedData.totalEntries, "", "", "", "", "", ""],
    ["", "", "", "", "", "", "", ""],
    [
      "ชนิดกีฬา",
      "ตัวจริง (คน)",
      "ตัวสำรอง (คน)",
      "รวมตามตัวกรอง (คน)",
      "ชาย",
      "หญิง",
      "โควต้า (จริง / สำรอง)",
      "คงเหลือทั้งหมด (ที่)",
    ],
    ...sportSummaryRows,
    [
      "รวมทุกกีฬาที่ส่งออก",
      groupedData.totalMain,
      groupedData.totalReserve,
      groupedData.totalEntries,
      totalMaleEntries,
      totalFemaleEntries,
      "—",
      totalRemaining,
    ],
    ["", "", "", "", "", "", "", ""],
    ["เพศ (ผู้สมัครไม่ซ้ำคน)", "จำนวน (คน)", "", "", "", "", "", ""],
    ...groupedData.genders.map((g) => [g, groupedData.uniqueGenderCounts[g] || 0, "", "", "", "", "", ""]),
  ];

  sheets.push({
    name: summarySheetName,
    sportId: null,
    aoa: summaryAoa,
    cols: [
      { wch: 46 },
      { wch: 15 },
      { wch: 16 },
      { wch: 20 },
      { wch: 10 },
      { wch: 10 },
      { wch: 22 },
      { wch: 20 },
    ],
    merges: [{ s: { r: 0, c: 0 }, e: { r: 0, c: 7 } }],
  });

  return sheets;
}

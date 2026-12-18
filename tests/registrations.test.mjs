import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import {
  createAdminToken,
  verifyAdminPassword,
  verifyAdminToken,
} from "../netlify/functions/_lib/admin-auth.mjs";
import {
  GENDERS,
  PORTAL_API_PATH,
  PORTAL_API_SLUG,
  PORTAL_PAGE_PATH,
  PORTAL_PAGE_SLUG,
  SPORTS,
  SPORT_NAMES,
} from "../netlify/functions/_lib/constants.mjs";
import {
  annotateRegistrationsWithRoles,
  checkRegistrationQuota,
  cloneDefaultQuotas,
  computeSportQuotaStatus,
  DEFAULT_SPORT_QUOTAS,
  parseQuotaSheetRows,
  resetDemoQuotas,
  serializeQuotasToSheetRows,
  validateQuotasUpdatePayload,
} from "../netlify/functions/_lib/quotas.mjs";
import {
  buildDescendingDeleteRanges,
  createServiceAccountJwt,
  mapSheetRowsToAdminRecords,
  mapSheetRowsToPublicRecords,
  normalizePrivateKey,
} from "../netlify/functions/_lib/sheets.mjs";
import {
  buildDashboardSummary,
  formatSportCellEntry,
  maskPhone,
  parseSportsWithChoicesCell,
  sanitizeForSheet,
  validateRegistrationPayload,
} from "../netlify/functions/_lib/validation.mjs";
import { createDevServer } from "../scripts/dev-server.mjs";
import {
  buildGroupedCsvContent,
  buildGroupedSportExportData,
  buildGroupedXlsxSheets,
  formatExportFileBase,
  sanitizeExcelSheetName,
} from "../public/portal-a1376fe06d02-export.js";

test("maskPhone masks Thai 10-digit and 9-digit phone numbers properly", () => {
  assert.equal(maskPhone("0812345678"), "08x-xxx-5678");
  assert.equal(maskPhone("081-234-5678"), "08x-xxx-5678");
  assert.equal(maskPhone("075123456"), "07x-xxx-456");
  assert.equal(maskPhone(""), "ไม่ระบุ");
});

test("sanitizeForSheet neutralizes Spreadsheet Formula Injection prefixes", () => {
  assert.equal(sanitizeForSheet("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(sanitizeForSheet("+SUM(A1:A2)"), "'+SUM(A1:A2)");
  assert.equal(sanitizeForSheet("-1+1"), "'-1+1");
  assert.equal(sanitizeForSheet("@SUM(1,2)"), "'@SUM(1,2)");
  assert.equal(sanitizeForSheet("  สมชาย   ใจดี  "), "สมชาย ใจดี");
});

test("validateRegistrationPayload enforces only ชาย and หญิง and required fields", () => {
  assert.deepEqual(GENDERS, ["ชาย", "หญิง"]);

  const emptyRes = validateRegistrationPayload({});
  assert.equal(emptyRes.valid, false);
  assert.ok(emptyRes.errors.fullName);
  assert.ok(emptyRes.errors.department);
  assert.ok(emptyRes.errors.gender);
  assert.ok(emptyRes.errors.phone);
  assert.ok(emptyRes.errors.sports);

  // Rejects unsupported genders including legacy "ตัวเลือก 2" and removed "เพศทางเลือก"
  for (const invalidGender of ["ตัวเลือก 2", "เพศทางเลือก", "อื่นๆ"]) {
    const badGender = validateRegistrationPayload({
      fullName: "น.ส.ทดสอบ ระบบ",
      department: "ไอที",
      gender: invalidGender,
      phone: "0812345678",
      sports: [SPORT_NAMES[0]],
    });
    assert.equal(badGender.valid, false, `Expected ${invalidGender} to be rejected`);
    assert.ok(badGender.errors.gender);
  }

  const spam = validateRegistrationPayload({
    fullName: "Bot User",
    department: "Spam",
    gender: "ชาย",
    phone: "0812345678",
    sports: [SPORT_NAMES[0]],
    website: "https://spam.example",
  });
  assert.equal(spam.valid, false);
  assert.equal(spam.isSpam, true);

  for (const gender of GENDERS) {
    const ok = validateRegistrationPayload({
      fullName: "คุณทดสอบ นักกีฬา",
      department: "แผนกสื่อสารองค์กร",
      gender,
      phone: "089-876-5432",
      sports: [SPORT_NAMES[0], SPORT_NAMES[1], SPORT_NAMES[3], SPORT_NAMES[0]],
    });
    assert.equal(ok.valid, true);
    assert.equal(ok.data.gender, gender);
    assert.equal(ok.data.phone, "0898765432");
    assert.equal(ok.data.maskedPhone, "08x-xxx-5432");
    assert.equal(ok.data.sports.length, 3);
  }

  // Unified playerRole applies cleanly to all selected sports and rejects invalid roles
  const unifiedReserve = validateRegistrationPayload({
    fullName: "คุณทดสอบ ตัวสำรอง",
    department: "แผนกสื่อสารองค์กร",
    gender: "หญิง",
    playerRole: "reserve",
    phone: "081-234-5678",
    sports: [SPORT_NAMES[0], SPORT_NAMES[2]],
  });
  assert.equal(unifiedReserve.valid, true);
  assert.deepEqual(unifiedReserve.data.sportChoices, {
    [SPORT_NAMES[0]]: "reserve",
    [SPORT_NAMES[2]]: "reserve",
  });

  const invalidUnifiedRole = validateRegistrationPayload({
    fullName: "คุณทดสอบ ผิดตำแหน่ง",
    department: "แผนกสื่อสารองค์กร",
    gender: "ชาย",
    playerRole: "captain",
    phone: "081-234-5678",
    sports: [SPORT_NAMES[0]],
  });
  assert.equal(invalidUnifiedRole.valid, false);
  assert.ok(invalidUnifiedRole.errors.playerRole);
});

test("DEFAULT_SPORT_QUOTAS matches main+reserve limits and parses 10-col, 7-col, and legacy 8-col sheets", () => {
  // ชักเย่อ: ตัวจริง ชาย 5 สำรอง 3, ตัวจริง หญิง 10 สำรอง 3
  assert.equal(DEFAULT_SPORT_QUOTAS["tug-of-war"].mode, "by_gender");
  assert.deepEqual(DEFAULT_SPORT_QUOTAS["tug-of-war"].limits, { ชาย: 5, หญิง: 10 });
  assert.deepEqual(DEFAULT_SPORT_QUOTAS["tug-of-war"].reserveLimits, { ชาย: 3, หญิง: 3 });
  assert.equal(DEFAULT_SPORT_QUOTAS["tug-of-war"].totalLimit, 15);
  assert.equal(DEFAULT_SPORT_QUOTAS["tug-of-war"].totalReserve, 6);

  // กินวิบาก: ตัวจริง 5 ช/ญ, สำรอง 3 ช/ญ
  assert.equal(DEFAULT_SPORT_QUOTAS["eating-relay"].mode, "combined");
  assert.equal(DEFAULT_SPORT_QUOTAS["eating-relay"].totalLimit, 5);
  assert.equal(DEFAULT_SPORT_QUOTAS["eating-relay"].totalReserve, 3);
  assert.deepEqual(DEFAULT_SPORT_QUOTAS["eating-relay"].allowedGenders, ["ชาย", "หญิง"]);

  // วิ่งสามขา: ตัวจริง 10 ช/ญ, สำรอง 4 ช/ญ
  assert.equal(DEFAULT_SPORT_QUOTAS["three-legged"].mode, "combined");
  assert.equal(DEFAULT_SPORT_QUOTAS["three-legged"].totalLimit, 10);
  assert.equal(DEFAULT_SPORT_QUOTAS["three-legged"].totalReserve, 4);
  assert.deepEqual(DEFAULT_SPORT_QUOTAS["three-legged"].allowedGenders, ["ชาย", "หญิง"]);

  // มะเขือตีกอล์ฟ: ตัวจริง ชาย 3 หญิง 3, สำรอง ชาย 2 หญิง 2
  assert.equal(DEFAULT_SPORT_QUOTAS["eggplant-golf"].mode, "by_gender");
  assert.deepEqual(DEFAULT_SPORT_QUOTAS["eggplant-golf"].limits, { ชาย: 3, หญิง: 3 });
  assert.deepEqual(DEFAULT_SPORT_QUOTAS["eggplant-golf"].reserveLimits, { ชาย: 2, หญิง: 2 });
  assert.equal(DEFAULT_SPORT_QUOTAS["eggplant-golf"].totalLimit, 6);
  assert.equal(DEFAULT_SPORT_QUOTAS["eggplant-golf"].totalReserve, 4);

  // Round-trip 10-col serialization (including reserve limits)
  const modified = cloneDefaultQuotas();
  modified["tug-of-war"].limits["ชาย"] = 7;
  modified["tug-of-war"].reserveLimits["ชาย"] = 4;
  modified["eating-relay"].totalLimit = 6;
  modified["eating-relay"].totalReserve = 5;
  modified["eating-relay"].allowedGenders = ["หญิง"];

  const rows = serializeQuotasToSheetRows(modified);
  assert.equal(rows[0].length, 10);
  const parsed = parseQuotaSheetRows(rows);
  assert.equal(parsed["tug-of-war"].limits["ชาย"], 7);
  assert.equal(parsed["tug-of-war"].reserveLimits["ชาย"], 4);
  assert.equal(parsed["tug-of-war"].totalReserve, 7);
  assert.equal(parsed["eating-relay"].totalLimit, 6);
  assert.equal(parsed["eating-relay"].totalReserve, 5);
  assert.deepEqual(parsed["eating-relay"].allowedGenders, ["หญิง"]);

  // Backward compatibility with previous 7-col SportQuotas tab (falls back to default reserves)
  const old7ColRows = [
    ["sportId", "sportName", "mode", "maleLimit", "femaleLimit", "totalLimit", "allowedGenders"],
    ["tug-of-war", SPORT_NAMES[0], "by_gender", "6", "12", "18", "ชาย, หญิง"],
    ["eating-relay", SPORT_NAMES[1], "combined", "3", "2", "7", "ชาย, หญิง"],
  ];
  const parsed7Col = parseQuotaSheetRows(old7ColRows);
  assert.equal(parsed7Col["tug-of-war"].limits["ชาย"], 6);
  assert.deepEqual(parsed7Col["tug-of-war"].reserveLimits, { ชาย: 3, หญิง: 3 });
  assert.equal(parsed7Col["eating-relay"].totalLimit, 7);
  assert.equal(parsed7Col["eating-relay"].totalReserve, 3);

  // Backward compatibility with legacy 8-col SportQuotas tab containing otherLimit
  const legacy8ColRows = [
    ["sportId", "sportName", "mode", "maleLimit", "femaleLimit", "otherLimit", "totalLimit", "allowedGenders"],
    ["eating-relay", SPORT_NAMES[1], "combined", "5", "5", "0", "12", "ชาย, หญิง, เพศทางเลือก"],
    ["tug-of-war", SPORT_NAMES[0], "by_gender", "12", "22", "3", "37", "ชาย, หญิง, เพศทางเลือก"],
  ];
  const parsedLegacy = parseQuotaSheetRows(legacy8ColRows);
  assert.equal(parsedLegacy["eating-relay"].totalLimit, 12);
  assert.equal(parsedLegacy["eating-relay"].totalReserve, 3);
  assert.deepEqual(parsedLegacy["eating-relay"].allowedGenders, ["ชาย", "หญิง"]);
  assert.equal(parsedLegacy["tug-of-war"].limits["ชาย"], 12);
  assert.equal(parsedLegacy["tug-of-war"].limits["หญิง"], 22);
  assert.equal(parsedLegacy["tug-of-war"].totalLimit, 34);
  assert.deepEqual(parsedLegacy["tug-of-war"].reserveLimits, { ชาย: 3, หญิง: 3 });

  // Validation rejects invalid main or reserve quota values
  const invalidPayload = validateQuotasUpdatePayload({
    quotas: { ...modified, "eating-relay": { ...modified["eating-relay"], totalLimit: -3 } },
  });
  assert.equal(invalidPayload.valid, false);

  const invalidReservePayload = validateQuotasUpdatePayload({
    quotas: { ...modified, "eating-relay": { ...modified["eating-relay"], totalReserve: -1 } },
  });
  assert.equal(invalidReservePayload.valid, false);

  const invalidGenderReserve = validateQuotasUpdatePayload({
    quotas: {
      ...modified,
      "eggplant-golf": {
        ...modified["eggplant-golf"],
        reserveLimits: { ชาย: -2, หญิง: 2 },
      },
    },
  });
  assert.equal(invalidGenderReserve.valid, false);
});

test("computeSportQuotaStatus, FIFO role annotation, and checkRegistrationQuota enforce main+reserve tiers", () => {
  // Newest-first order (index 0 = latest, last index = earliest)
  const regs = [
    // 6th male in tug-of-war (main 5 + reserve #1) & 6th in eating-relay (main 5 + reserve #1)
    { id: "m-6", gender: "ชาย", sports: [SPORT_NAMES[0], SPORT_NAMES[1]] },
    // 5 earlier males -> fills tug-of-war male main (5/5) & eating-relay combined main (5/5)
    ...Array.from({ length: 5 }, (_, i) => ({
      id: `m-${5 - i}`,
      gender: "ชาย",
      sports: [SPORT_NAMES[0], SPORT_NAMES[1]],
    })),
    // 5 females in eggplant-golf -> fills female main (3) + female reserve (2) = 5/5 FULL
    ...Array.from({ length: 5 }, (_, i) => ({
      id: `f-${5 - i}`,
      gender: "หญิง",
      sports: [SPORT_NAMES[3]],
    })),
  ];

  // Verify chronological FIFO role annotation
  const annotated = annotateRegistrationsWithRoles(regs, DEFAULT_SPORT_QUOTAS);
  const newestMale = annotated.find((r) => r.id === "m-6");
  const earliestMale = annotated.find((r) => r.id === "m-1");
  assert.equal(earliestMale.sportRoles[SPORT_NAMES[0]].role, "main");
  assert.equal(earliestMale.sportRoles[SPORT_NAMES[0]].slotNumber, 1);
  assert.equal(newestMale.sportRoles[SPORT_NAMES[0]].role, "reserve");
  assert.equal(newestMale.sportRoles[SPORT_NAMES[0]].slotNumber, 1);
  assert.equal(newestMale.sportRoles[SPORT_NAMES[1]].role, "reserve");
  assert.equal(newestMale.sportRoles[SPORT_NAMES[1]].slotNumber, 1);

  const earliestFemaleGolf = annotated.find((r) => r.id === "f-1");
  const fifthFemaleGolf = annotated.find((r) => r.id === "f-5");
  assert.equal(earliestFemaleGolf.sportRoles[SPORT_NAMES[3]].role, "main");
  assert.equal(earliestFemaleGolf.sportRoles[SPORT_NAMES[3]].slotNumber, 1);
  assert.equal(fifthFemaleGolf.sportRoles[SPORT_NAMES[3]].role, "reserve");
  assert.equal(fifthFemaleGolf.sportRoles[SPORT_NAMES[3]].slotNumber, 2);

  const status = computeSportQuotaStatus(regs, DEFAULT_SPORT_QUOTAS);

  // tug-of-war male: 5/5 main, 1/3 reserve -> STILL OPEN in reserve phase
  assert.equal(status["tug-of-war"].mainUsedByGender["ชาย"], 5);
  assert.equal(status["tug-of-war"].reserveUsedByGender["ชาย"], 1);
  assert.equal(status["tug-of-war"].reserveRemainingByGender["ชาย"], 2);
  assert.equal(status["tug-of-war"].genderStatus["ชาย"], "open");
  assert.equal(status["tug-of-war"].nextRoleByGender["ชาย"], "reserve");
  assert.equal(status["tug-of-war"].genderStatus["หญิง"], "open");
  assert.equal(status["tug-of-war"].nextRoleByGender["หญิง"], "main");
  assert.equal(status["tug-of-war"].capacity, 21);

  // eating-relay combined: 5/5 main, 1/3 reserve -> reserve-only overall
  assert.equal(status["eating-relay"].mainUsedTotal, 5);
  assert.equal(status["eating-relay"].reserveUsedTotal, 1);
  assert.equal(status["eating-relay"].reserveRemainingTotal, 2);
  assert.equal(status["eating-relay"].isFullOverall, false);
  assert.equal(status["eating-relay"].isReserveOnlyOverall, true);
  assert.equal(status["eating-relay"].nextRoleByGender["หญิง"], "reserve");

  // eggplant-golf female: 3 main + 2 reserve = 5/5 -> FULL; male still OPEN (main)
  assert.equal(status["eggplant-golf"].genderStatus["หญิง"], "full");
  assert.equal(status["eggplant-golf"].nextRoleByGender["หญิง"], "full");
  assert.equal(status["eggplant-golf"].genderStatus["ชาย"], "open");
  assert.equal(status["eggplant-golf"].nextRoleByGender["ชาย"], "main");
  assert.equal(status["eggplant-golf"].capacity, 10);

  // three-legged combined: 0/10 main, 0/4 reserve = 14 remaining
  assert.equal(status["three-legged"].mainCapacity, 10);
  assert.equal(status["three-legged"].reserveCapacity, 4);
  assert.equal(status["three-legged"].remainingTotal, 14);

  // Registration checks
  assert.equal(checkRegistrationQuota([SPORT_NAMES[0]], "ชาย", regs, DEFAULT_SPORT_QUOTAS).allowed, true);
  assert.equal(checkRegistrationQuota([SPORT_NAMES[1]], "หญิง", regs, DEFAULT_SPORT_QUOTAS).allowed, true);

  const femaleGolf = checkRegistrationQuota([SPORT_NAMES[3]], "หญิง", regs, DEFAULT_SPORT_QUOTAS);
  assert.equal(femaleGolf.allowed, false);
  assert.equal(femaleGolf.issues[0].reason, "quota_full");
  assert.match(femaleGolf.issues[0].message, /ตัวจริงและตัวสำรอง/);

  assert.equal(checkRegistrationQuota([SPORT_NAMES[3]], "ชาย", regs, DEFAULT_SPORT_QUOTAS).allowed, true);

  // Fill remaining 2 reserve slots on eating-relay (total 8/8) -> becomes completely full
  const fullEatingRegs = [
    { id: "e-8", gender: "หญิง", sports: [SPORT_NAMES[1]] },
    { id: "e-7", gender: "หญิง", sports: [SPORT_NAMES[1]] },
    ...regs,
  ];
  const fullEatingCheck = checkRegistrationQuota(
    [SPORT_NAMES[1]],
    "หญิง",
    fullEatingRegs,
    DEFAULT_SPORT_QUOTAS,
  );
  assert.equal(fullEatingCheck.allowed, false);
  assert.equal(fullEatingCheck.quotaStatus["eating-relay"].isFullOverall, true);
});

test("Explicit user choice allows choosing reserve independently from main and validates each tier strictly", () => {
  // Parse & format [ตัวจริง] and [ตัวสำรอง] tags in Google Sheet cells
  const cell = `${formatSportCellEntry(SPORT_NAMES[0], "reserve")}, ${formatSportCellEntry(SPORT_NAMES[1], "main")}, ${SPORT_NAMES[2]}`;
  const parsed = parseSportsWithChoicesCell(cell);
  assert.deepEqual(parsed.sports, [SPORT_NAMES[0], SPORT_NAMES[1], SPORT_NAMES[2]]);
  assert.equal(parsed.sportChoices[SPORT_NAMES[0]], "reserve");
  assert.equal(parsed.sportChoices[SPORT_NAMES[1]], "main");
  assert.equal(parsed.sportChoices[SPORT_NAMES[2]], undefined);

  // 3 people explicitly pick ตัวสำรอง for eating-relay (main 0/5, reserve 3/3 FULL!)
  const reserveOnlyRegs = Array.from({ length: 3 }, (_, i) => ({
    id: `r-${3 - i}`,
    gender: "หญิง",
    sports: [SPORT_NAMES[1]],
    sportChoices: { [SPORT_NAMES[1]]: "reserve" },
  }));

  const st = computeSportQuotaStatus(reserveOnlyRegs, DEFAULT_SPORT_QUOTAS);
  assert.equal(st["eating-relay"].mainUsedTotal, 0);
  assert.equal(st["eating-relay"].mainRemainingTotal, 5);
  assert.equal(st["eating-relay"].reserveUsedTotal, 3);
  assert.equal(st["eating-relay"].reserveRemainingTotal, 0);
  assert.equal(st["eating-relay"].mainStatusOverall, "open");
  assert.equal(st["eating-relay"].reserveStatusOverall, "full");
  assert.equal(st["eating-relay"].isFullOverall, false);

  // Requesting reserve when reserve is full -> rejected with hint that main is open!
  const blockedReserve = checkRegistrationQuota(
    [SPORT_NAMES[1]],
    "ชาย",
    reserveOnlyRegs,
    DEFAULT_SPORT_QUOTAS,
    { [SPORT_NAMES[1]]: "reserve" },
  );
  assert.equal(blockedReserve.allowed, false);
  assert.match(blockedReserve.issues[0].message, /ตัวสำรอง/);
  assert.match(blockedReserve.issues[0].message, /ตัวจริง/);

  // Requesting main while reserve is full -> ALLOWED!
  const allowedMain = checkRegistrationQuota(
    [SPORT_NAMES[1]],
    "ชาย",
    reserveOnlyRegs,
    DEFAULT_SPORT_QUOTAS,
    { [SPORT_NAMES[1]]: "main" },
  );
  assert.equal(allowedMain.allowed, true);
  assert.equal(allowedMain.resolvedChoices[SPORT_NAMES[1]], "main");

  // Conversely: 5 people fill main on tug-of-war male (5/5), reserve still 0/3
  const mainFullRegs = Array.from({ length: 5 }, (_, i) => ({
    id: `tm-${5 - i}`,
    gender: "ชาย",
    sports: [SPORT_NAMES[0]],
    sportChoices: { [SPORT_NAMES[0]]: "main" },
  }));
  const blockedMain = checkRegistrationQuota(
    [SPORT_NAMES[0]],
    "ชาย",
    mainFullRegs,
    DEFAULT_SPORT_QUOTAS,
    { [SPORT_NAMES[0]]: "main" },
  );
  assert.equal(blockedMain.allowed, false);
  assert.match(blockedMain.issues[0].message, /ตัวจริง/);
  assert.match(blockedMain.issues[0].message, /ตัวสำรอง/);

  const allowedReserve = checkRegistrationQuota(
    [SPORT_NAMES[0]],
    "ชาย",
    mainFullRegs,
    DEFAULT_SPORT_QUOTAS,
    { [SPORT_NAMES[0]]: "reserve" },
  );
  assert.equal(allowedReserve.allowed, true);
  assert.equal(allowedReserve.resolvedChoices[SPORT_NAMES[0]], "reserve");
});

test("mapSheetRowsToPublicRecords masks phone, never exposes raw phone, and normalizes legacy sport 2", () => {
  const rows = [
    ["เวลาที่สมัคร", "ชื่อ - สกุล", "แผนก", "เพศ", "เบอร์โทร", "กีฬาที่สมัคร"],
    [
      "2026-12-08 09:00:00",
      "นายเอ ทดสอบ",
      "แผนกเวชระเบียน",
      "ชาย",
      "0819998888",
      "กลืนคำสาปปราบพ่อมดมืด (กินวิบาก), มนต์ตราขัดขา (วิ่งสามขา)",
    ],
    [
      "2026-12-08 09:10:00",
      "น.ส.บี ทดสอบ",
      "แผนกเภสัชกรรม",
      "หญิง",
      "0921112222",
      "มนต์ตราเอวเด้ง (มะเขือตีกอล์ฟ)",
    ],
  ];

  const records = mapSheetRowsToPublicRecords(rows);
  assert.equal(records.length, 2);
  assert.equal(records[0].fullName, "น.ส.บี ทดสอบ");
  assert.equal(records[0].maskedPhone, "09x-xxx-2222");
  assert.equal("phone" in records[0], false);

  assert.equal(records[1].sports[0], "กลืนกินคำสาป ปราบพ่อมดมืด (กินวิบาก)");
  assert.equal(records[1].maskedPhone, "08x-xxx-8888");
  assert.equal("phone" in records[1], false);

  const summary = buildDashboardSummary(records);
  assert.equal(summary.totalAthletes, 2);
  assert.equal(summary.totalSportEntries, 3);
  assert.equal(summary.genderCounts["ชาย"], 1);
  assert.equal(summary.genderCounts["หญิง"], 1);
  assert.equal(summary.sportGenderCounts[SPORT_NAMES[1]]["ชาย"], 1);
});

test("createServiceAccountJwt signs verifiable RS256 JWT and normalizePrivateKey unescapes newlines", () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  const envEscaped = `"${privateKey.replace(/\n/g, "\\n")}"`;
  const normalized = normalizePrivateKey(envEscaped);
  const jwt = createServiceAccountJwt("bot@test-project.iam.gserviceaccount.com", normalized, 1700000000);
  const parts = jwt.split(".");
  assert.equal(parts.length, 3);

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${parts[0]}.${parts[1]}`);
  verifier.end();
  const sigBuf = Buffer.from(parts[2], "base64url");
  assert.equal(verifier.verify(publicKey, sigBuf), true);
});

test("Encoded portal URLs hide admin, survey hides portal link, and third gender is removed from UI", async () => {
  assert.equal(PORTAL_PAGE_SLUG.toLowerCase().includes("admin"), false);
  assert.equal(PORTAL_API_SLUG.toLowerCase().includes("admin"), false);

  const server = createDevServer({ loadEnv: false });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const indexHtml = await (await fetch(`${base}/`)).text();
    const appJs = await (await fetch(`${base}/app.js`)).text();
    const stylesCss = await (await fetch(`${base}/styles.css`)).text();
    const portalHtml = await (await fetch(`${base}${PORTAL_PAGE_PATH}`)).text();
    const portalJs = await (await fetch(`${base}/${PORTAL_API_SLUG}.js`)).text();
    const portalExportResp = await fetch(`${base}/${PORTAL_API_SLUG}-export.js`);
    assert.equal(portalExportResp.status, 200);
    assert.match(portalExportResp.headers.get("x-robots-tag") || "", /noindex/);
    assert.match(portalExportResp.headers.get("cache-control") || "", /no-store/);
    const portalExportJs = await portalExportResp.text();

    assert.ok(
      stylesCss.includes(".sport-card.is-selected .sport-check-badge {"),
      "styles.css must style selected sport check badge",
    );
    assert.ok(
      stylesCss.includes(".sport-card.is-full .sport-check-badge {"),
      "styles.css must hide check badge ONLY on full cards",
    );
    assert.ok(
      stylesCss.includes(".choice-pill-reserve input:checked + .choice-pill-box {") &&
        stylesCss.includes(".sport-select-pill.is-selected {"),
      "styles.css must style relocated role choice pills and sport card selection pills",
    );

    // Verify per-sport ลงตัวจริง / ลงตัวสำรอง selector is in Step 2 right after เพศ (and NOT inside sport cards)
    assert.equal(
      appJs.includes("sport-role-chooser"),
      false,
      "app.js must not render main/reserve role chooser buttons inside sport cards",
    );
    const stepInfoIdx = indexHtml.indexOf('id="step-info"');
    const genderIdx = indexHtml.indexOf('name="gender"');
    const roleIdx = indexHtml.indexOf('id="per-sport-role-field"');
    const phoneIdx = indexHtml.indexOf('id="phone"');
    assert.ok(stepInfoIdx > 0, "index.html must contain step-info section");
    assert.ok(
      stepInfoIdx < genderIdx && genderIdx < roleIdx && roleIdx < phoneIdx,
      "per-sport role selector must appear inside step-info immediately after gender and before phone",
    );
    assert.ok(
      indexHtml.includes('id="per-sport-roles-container"') &&
        appJs.includes("sportRole__") &&
        appJs.includes("ลงตัวจริง") &&
        appJs.includes("ลงตัวสำรอง"),
      "Registration form must support per-sport ลงตัวจริง / ลงตัวสำรอง choices in one submission",
    );

    // Verify prominent Next CTA + floating bottom bar & grouped-by-sport public roster
    assert.ok(
      indexHtml.includes('id="floating-next-bar"') &&
        indexHtml.includes("btn-next-step") &&
        indexHtml.includes('id="sport-rosters-container"'),
      "index.html must include prominent Next step CTA bar and grouped-by-sport roster container",
    );

    // Verify KPI and Chart cards were removed from both Public Dashboard and Staff Portal, keeping only grouped-by-sport rosters
    for (const removed of [
      'class="kpi-grid"',
      'class="charts-grid"',
      'id="sports-chart"',
      'id="gender-chart"',
      'id="admin-sports-chart"',
      'id="admin-gender-chart"',
      'id="admin-sport-gender-chart"',
      'id="admin-dept-chart"',
      "chart.js",
    ]) {
      assert.equal(indexHtml.includes(removed), false, `index.html must not contain ${removed}`);
      assert.equal(portalHtml.includes(removed), false, `portal.html must not contain ${removed}`);
    }

    // Verify Staff Portal separates Quota Settings view, groups roster by sport, supports bulk delete, and formats PDF clearly
    assert.ok(
      portalHtml.includes('id="admin-view-roster"') &&
        portalHtml.includes('id="admin-view-settings"') &&
        portalHtml.includes('id="admin-tab-settings"') &&
        portalHtml.includes('id="admin-sport-rosters"') &&
        portalHtml.includes('id="admin-bulk-bar"') &&
        portalHtml.includes('id="admin-bulk-delete-btn"') &&
        portalHtml.includes('id="admin-select-all-btn"'),
      "Staff portal must separate quota settings view, group rosters by sport, and provide bulk delete controls",
    );
    assert.ok(
      portalJs.includes("buildGroupedCsvContent") &&
        portalJs.includes("buildGroupedXlsxSheets") &&
        portalJs.includes("pr-sport-section") &&
        portalJs.includes("pr-sport-head") &&
        portalJs.includes("row-select-cb"),
      "Staff portal JS must export separated per-sport tables for CSV/XLSX/PDF and render row selection checkboxes",
    );
    assert.ok(
      stylesCss.includes(".floating-next-bar {") &&
        stylesCss.includes(".sport-roster-card {") &&
        stylesCss.includes(".admin-view-tabs {") &&
        stylesCss.includes(".admin-bulk-bar {") &&
        stylesCss.includes(".pr-sport-section {") &&
        stylesCss.includes(".pr-sport-head {"),
      "styles.css must style floating Next bar, grouped sport rosters, admin view tabs, bulk delete bar, and per-sport print sections",
    );

    for (const forbidden of ["/admin", "admin.html", PORTAL_PAGE_SLUG, PORTAL_API_SLUG]) {
      assert.equal(indexHtml.includes(forbidden), false, `index.html must not contain ${forbidden}`);
      assert.equal(appJs.includes(forbidden), false, `app.js must not contain ${forbidden}`);
    }

    for (const [name, content] of [
      ["index.html", indexHtml],
      ["app.js", appJs],
      ["portal.html", portalHtml],
      ["portal.js", portalJs],
      ["portal-export.js", portalExportJs],
    ]) {
      assert.equal(content.includes("เพศทางเลือก"), false, `${name} must not contain เพศทางเลือก`);
      assert.equal(
        content.includes("ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง"),
        true,
        `${name} must display updated system name ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง`,
      );
    }

    for (const oldPath of [
      "/admin",
      "/admin/",
      "/admin.html",
      "/admin.js",
      "/api/admin-registrations",
    ]) {
      const resp = await fetch(`${base}${oldPath}`);
      assert.equal(resp.status, 404, `Expected 404 for legacy path ${oldPath}`);
    }

    const portalResp = await fetch(`${base}${PORTAL_PAGE_PATH}`);
    assert.equal(portalResp.status, 200);
    assert.match(portalResp.headers.get("x-robots-tag") || "", /noindex/);
    assert.match(portalResp.headers.get("cache-control") || "", /no-store/);
    assert.equal(portalResp.headers.get("referrer-policy"), "no-referrer");
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("End-to-end HTTP server serves assets, masks phones, and rejects non-binary/invalid genders", async () => {
  resetDemoQuotas();
  const server = createDevServer({ loadEnv: false });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    for (const assetPath of [
      "/",
      "/styles.css",
      "/app.js",
      "/assets/cover.webp",
      "/assets/sports-banner.webp",
      "/assets/sport-1.webp",
      "/assets/sport-2.webp",
      "/assets/sport-3.webp",
      "/assets/sport-4.webp",
    ]) {
      const resp = await fetch(`${base}${assetPath}`);
      assert.equal(resp.status, 200, `Expected 200 for ${assetPath}`);
    }

    const get1 = await fetch(`${base}/api/registrations`);
    assert.equal(get1.status, 200);
    const data1 = await get1.json();
    assert.equal(data1.ok, true);
    assert.ok(Array.isArray(data1.registrations));
    assert.equal(data1.quotaStatus["tug-of-war"].limits["ชาย"], 5);
    assert.equal(data1.quotaStatus["tug-of-war"].reserveLimits["ชาย"], 3);
    assert.equal(data1.quotaStatus["tug-of-war"].limits["หญิง"], 10);
    assert.equal(data1.quotaStatus["tug-of-war"].reserveLimits["หญิง"], 3);
    assert.equal(data1.quotaStatus["eating-relay"].totalLimit, 5);
    assert.equal(data1.quotaStatus["eating-relay"].totalReserve, 3);
    assert.equal(data1.quotaStatus["eggplant-golf"].limits["ชาย"], 3);
    assert.equal(data1.quotaStatus["eggplant-golf"].reserveLimits["ชาย"], 2);
    assert.equal(data1.quotaStatus["eggplant-golf"].limits["หญิง"], 3);
    assert.equal(data1.quotaStatus["eggplant-golf"].reserveLimits["หญิง"], 2);
    assert.equal(data1.quotaStatus["three-legged"].totalLimit, 10);
    assert.equal(data1.quotaStatus["three-legged"].totalReserve, 4);
    assert.ok(data1.registrations[0].sportRoles, "registrations must include sportRoles");
    const beforeCount = data1.registrations.length;

    // Removed gender "เพศทางเลือก" must now return 400 validation error
    const rejectedGenderPost = await fetch(`${base}/api/registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "คุณทดสอบ ไม่รองรับเพศ",
        department: "แผนกกายภาพบำบัด",
        gender: "เพศทางเลือก",
        phone: "0891234567",
        sports: [SPORT_NAMES[2]],
      }),
    });
    assert.equal(rejectedGenderPost.status, 400);

    // Valid POST for ชาย explicitly choosing reserve on sport 0 & main on sport 2 -> returns 201 and masks phone
    const rawPhone = "0891234567";
    const goodPost = await fetch(`${base}/api/registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "นายทดสอบ ครบวงจร",
        department: "แผนกกายภาพบำบัด",
        gender: "ชาย",
        phone: rawPhone,
        sports: [SPORT_NAMES[0], SPORT_NAMES[2]],
        sportChoices: {
          [SPORT_NAMES[0]]: "reserve",
          [SPORT_NAMES[2]]: "main",
        },
      }),
    });
    assert.equal(goodPost.status, 201);
    const postRawText = await goodPost.text();
    assert.equal(postRawText.includes(rawPhone), false, "Raw phone must NEVER appear in response");

    const postJson = JSON.parse(postRawText);
    assert.equal(postJson.ok, true);
    assert.equal(postJson.registration.maskedPhone, "08x-xxx-4567");
    assert.equal("phone" in postJson.registration, false);
    assert.equal(postJson.registration.sportRoles[SPORT_NAMES[0]].role, "reserve");
    assert.equal(postJson.registration.sportRoles[SPORT_NAMES[0]].slotNumber, 1);
    assert.equal(postJson.registration.sportRoles[SPORT_NAMES[2]].role, "main");

    const get2 = await fetch(`${base}/api/registrations?fresh=1`);
    const get2Text = await get2.text();
    assert.equal(get2Text.includes(rawPhone), false, "Raw phone must NEVER leak on GET");
    const data2 = JSON.parse(get2Text);
    assert.equal(data2.registrations.length, beforeCount + 1);
    assert.equal(data2.registrations[0].fullName, "นายทดสอบ ครบวงจร");
    assert.equal(data2.registrations[0].gender, "ชาย");
  } finally {
    resetDemoQuotas();
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Encoded portal API protects phones, supports CRUD, and dynamically updates sport quotas", async () => {
  resetDemoQuotas();
  const secret = "TestAdminPass!2026";
  assert.equal(verifyAdminPassword(secret, secret), true);
  assert.equal(verifyAdminPassword("wrong", secret), false);

  const validTok = createAdminToken(secret, 3600, 1700000000);
  assert.equal(verifyAdminToken(validTok, secret, 1700000100), true);
  assert.equal(verifyAdminToken(validTok, "rotated-password", 1700000100), false);
  assert.equal(verifyAdminToken(validTok, secret, 1700004000), false);
  assert.equal(verifyAdminToken(`${validTok}tampered`, secret, 1700000100), false);

  const adminRows = mapSheetRowsToAdminRecords([
    ["เวลาที่สมัคร", "ชื่อ - สกุล", "แผนก", "เพศ", "เบอร์โทร", "กีฬาที่สมัคร"],
    ["2026-12-08 10:00:00", "น.ส.แอดมิน ทดสอบ", "ไอที", "หญิง", "0812345678", SPORT_NAMES[0]],
  ]);
  assert.equal(adminRows.length, 1);
  assert.equal(adminRows[0].phone, "081-234-5678");
  assert.equal(adminRows[0].phoneDigits, "0812345678");
  assert.equal(adminRows[0].maskedPhone, "08x-xxx-5678");

  const prevAdminPass = process.env.ADMIN_PASSWORD;
  process.env.ADMIN_PASSWORD = secret;
  const server = createDevServer({ loadEnv: false });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const unauth = await fetch(`${base}${PORTAL_API_PATH}`);
    assert.equal(unauth.status, 401);

    const badLogin = await fetch(`${base}${PORTAL_API_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "wrong-password" }),
    });
    assert.equal(badLogin.status, 401);

    const okLogin = await fetch(`${base}${PORTAL_API_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: secret }),
    });
    assert.equal(okLogin.status, 200);
    const loginJson = await okLogin.json();
    assert.equal(loginJson.ok, true);
    assert.ok(loginJson.token);

    const portalGet = await fetch(`${base}${PORTAL_API_PATH}`, {
      headers: { Authorization: `Bearer ${loginJson.token}` },
    });
    assert.equal(portalGet.status, 200);
    assert.match(portalGet.headers.get("cache-control") || "", /no-store/);
    const portalJson = await portalGet.json();
    assert.equal(portalJson.ok, true);
    assert.ok(portalJson.quotas && portalJson.quotaStatus);
    assert.match(portalJson.registrations[0].phone, /^\d{3}-\d{3}-\d{4}$/);

    for (const method of ["PUT", "DELETE"]) {
      const r = await fetch(`${base}${PORTAL_API_PATH}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowNumber: 2 }),
      });
      assert.equal(r.status, 401, `${method} without token must be 401`);
    }

    // Staff closes both main and reserve male quota on eggplant-golf -> male registration returns 409
    const closedMaleQuotas = cloneDefaultQuotas();
    closedMaleQuotas["eggplant-golf"].limits["ชาย"] = 0;
    closedMaleQuotas["eggplant-golf"].reserveLimits["ชาย"] = 0;

    const quotaUpdateResp = await fetch(`${base}${PORTAL_API_PATH}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginJson.token}`,
      },
      body: JSON.stringify({
        action: "updateQuotas",
        quotas: closedMaleQuotas,
      }),
    });
    assert.equal(quotaUpdateResp.status, 200);

    const maleBlockedGolf = await fetch(`${base}/api/registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "นายทดสอบ กอล์ฟปิด",
        department: "ไอที",
        gender: "ชาย",
        phone: "0812345678",
        sports: [SPORT_NAMES[3]],
      }),
    });
    assert.equal(maleBlockedGolf.status, 409);

    // Staff opens ONLY reserve slots for male on eggplant-golf (main=0, reserve=2) -> male registers as reserve #1
    const reserveOnlyQuotas = cloneDefaultQuotas();
    reserveOnlyQuotas["eggplant-golf"].limits["ชาย"] = 0;
    reserveOnlyQuotas["eggplant-golf"].reserveLimits["ชาย"] = 2;
    const reopenResp = await fetch(`${base}${PORTAL_API_PATH}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginJson.token}`,
      },
      body: JSON.stringify({
        action: "updateQuotas",
        quotas: reserveOnlyQuotas,
      }),
    });
    assert.equal(reopenResp.status, 200);

    const maleReserveGolf = await fetch(`${base}/api/registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "นายทดสอบ กอล์ฟสำรอง",
        department: "ไอที",
        gender: "ชาย",
        phone: "0812345679",
        sports: [SPORT_NAMES[3]],
      }),
    });
    assert.equal(maleReserveGolf.status, 201);
    const reserveGolfJson = await maleReserveGolf.json();
    assert.equal(reserveGolfJson.registration.sportRoles[SPORT_NAMES[3]].role, "reserve");
    assert.equal(reserveGolfJson.registration.sportRoles[SPORT_NAMES[3]].slotNumber, 1);

    // Staff saves a SINGLE sport card (eating-relay -> totalLimit 12, totalReserve 6) without altering other 3 sports
    const singleSaveResp = await fetch(`${base}${PORTAL_API_PATH}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginJson.token}`,
      },
      body: JSON.stringify({
        action: "updateQuotas",
        sportId: "eating-relay",
        quota: {
          sportId: "eating-relay",
          mode: "combined",
          limits: { ชาย: 6, หญิง: 6 },
          reserveLimits: { ชาย: 3, หญิง: 3 },
          totalLimit: 12,
          totalReserve: 6,
          allowedGenders: ["ชาย", "หญิง"],
        },
      }),
    });
    assert.equal(singleSaveResp.status, 200);
    const singleSaved = await singleSaveResp.json();
    assert.equal(singleSaved.savedSportId, "eating-relay");
    assert.equal(singleSaved.quotas["eating-relay"].totalLimit, 12);
    assert.equal(singleSaved.quotas["eating-relay"].totalReserve, 6);
    assert.equal(singleSaved.quotas["eggplant-golf"].limits["ชาย"], 0); // preserved previous change
    assert.equal(singleSaved.quotas["eggplant-golf"].reserveLimits["ชาย"], 2); // preserved previous change
    assert.equal(singleSaved.quotas["tug-of-war"].limits["ชาย"], 5); // preserved default
    assert.equal(singleSaved.quotas["tug-of-war"].reserveLimits["ชาย"], 3); // preserved default

    // Verify public fresh GET immediately sees single-sport saved main+reserve quota
    const pubAfterSingle = await (await fetch(`${base}/api/registrations?fresh=1`)).json();
    assert.equal(pubAfterSingle.quotas["eating-relay"].totalLimit, 12);
    assert.equal(pubAfterSingle.quotas["eating-relay"].totalReserve, 6);

    // Staff CRUD: CREATE (with explicit reserve choice) -> UPDATE (switch to main) -> DELETE
    const createResp = await fetch(`${base}${PORTAL_API_PATH}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginJson.token}`,
      },
      body: JSON.stringify({
        action: "create",
        fullName: "น.ส.แอดมิน เพิ่มใหม่",
        department: "งานบริหารทั่วไป",
        gender: "หญิง",
        phone: "085-111-2222",
        sports: [SPORT_NAMES[0], SPORT_NAMES[3]],
        sportChoices: {
          [SPORT_NAMES[0]]: "reserve",
          [SPORT_NAMES[3]]: "main",
        },
      }),
    });
    assert.equal(createResp.status, 201);
    const created = await createResp.json();
    assert.equal(created.registration.sportRoles[SPORT_NAMES[0]].role, "reserve");
    assert.equal(created.registration.sportRoles[SPORT_NAMES[3]].role, "main");
    const newRowNum = created.registration.rowNumber;
    const newTs = created.registration.timestamp;

    const updateResp = await fetch(`${base}${PORTAL_API_PATH}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginJson.token}`,
      },
      body: JSON.stringify({
        rowNumber: newRowNum,
        expectedTimestamp: newTs,
        expectedFullName: "น.ส.แอดมิน เพิ่มใหม่",
        fullName: "นายแอดมิน แก้ไขแล้ว",
        department: "แผนกสื่อสารองค์กร",
        gender: "ชาย",
        phone: "085-999-8888",
        sports: [SPORT_NAMES[1]],
        sportChoices: {
          [SPORT_NAMES[1]]: "reserve",
        },
      }),
    });
    assert.equal(updateResp.status, 200);
    const updated = await updateResp.json();
    const foundUpdated = updated.registrations.find((r) => r.rowNumber === newRowNum);
    assert.equal(foundUpdated.fullName, "นายแอดมิน แก้ไขแล้ว");
    assert.equal(foundUpdated.gender, "ชาย");
    assert.equal(foundUpdated.phone, "085-999-8888");
    assert.equal(foundUpdated.sports.length, 1);
    assert.equal(foundUpdated.sportRoles[SPORT_NAMES[1]].role, "reserve");

    const deleteResp = await fetch(`${base}${PORTAL_API_PATH}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginJson.token}`,
      },
      body: JSON.stringify({
        rowNumber: newRowNum,
        expectedTimestamp: newTs,
        expectedFullName: "นายแอดมิน แก้ไขแล้ว",
      }),
    });
    assert.equal(deleteResp.status, 200);
    const deleted = await deleteResp.json();
    assert.equal(
      deleted.registrations.some((r) => r.rowNumber === newRowNum),
      false,
    );

    // Bulk DELETE test: create 2 athletes, verify atomic 409 rollback on stale item, then bulk delete both
    const bulkTargets = [];
    for (const [idx, fullName] of ["นายทดสอบ ลบกลุ่มหนึ่ง", "น.ส.ทดสอบ ลบกลุ่มสอง"].entries()) {
      const cResp = await fetch(`${base}${PORTAL_API_PATH}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${loginJson.token}`,
        },
        body: JSON.stringify({
          action: "create",
          fullName,
          department: "งานบริหารทั่วไป",
          gender: idx === 0 ? "ชาย" : "หญิง",
          phone: `086-000-000${idx + 1}`,
          sports: [SPORT_NAMES[0], SPORT_NAMES[2]],
          sportChoices: {
            [SPORT_NAMES[0]]: "main",
            [SPORT_NAMES[2]]: "reserve",
          },
        }),
      });
      assert.equal(cResp.status, 201);
      const cJson = await cResp.json();
      bulkTargets.push({
        rowNumber: cJson.registration.rowNumber,
        expectedTimestamp: cJson.registration.timestamp,
        expectedFullName: cJson.registration.fullName,
      });
    }

    // Stale expectation on 2nd item must fail atomically with 409 and NOT delete 1st item
    const staleBulkResp = await fetch(`${base}${PORTAL_API_PATH}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginJson.token}`,
      },
      body: JSON.stringify({
        items: [
          bulkTargets[0],
          { ...bulkTargets[1], expectedFullName: "ชื่อไม่ตรง" },
        ],
      }),
    });
    assert.equal(staleBulkResp.status, 409);
    const afterStale = await (
      await fetch(`${base}${PORTAL_API_PATH}`, {
        headers: { Authorization: `Bearer ${loginJson.token}` },
      })
    ).json();
    assert.equal(
      afterStale.registrations.some((r) => r.rowNumber === bulkTargets[0].rowNumber),
      true,
      "Atomic bulk delete must not delete first item when second item fails verification",
    );

    // Valid bulk delete (including duplicate entry to verify deduplication) removes both cleanly
    const validBulkResp = await fetch(`${base}${PORTAL_API_PATH}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginJson.token}`,
      },
      body: JSON.stringify({
        items: [bulkTargets[0], bulkTargets[1], bulkTargets[0]],
      }),
    });
    assert.equal(validBulkResp.status, 200);
    const bulkDeleted = await validBulkResp.json();
    assert.equal(bulkDeleted.deletedCount, 2);
    for (const target of bulkTargets) {
      assert.equal(
        bulkDeleted.registrations.some((r) => r.rowNumber === target.rowNumber),
        false,
        `Bulk-deleted row ${target.rowNumber} must no longer exist`,
      );
    }
  } finally {
    resetDemoQuotas();
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    if (prevAdminPass === undefined) {
      delete process.env.ADMIN_PASSWORD;
    } else {
      process.env.ADMIN_PASSWORD = prevAdminPass;
    }
  }
});

test("buildDescendingDeleteRanges sorts descending, deduplicates, merges contiguous rows, and rejects invalid rows", () => {
  assert.deepEqual(buildDescendingDeleteRanges([5]), [{ startIndex: 4, endIndex: 5 }]);
  assert.deepEqual(buildDescendingDeleteRanges([2, 3, 5, 3, 7, 8, 9]), [
    { startIndex: 6, endIndex: 9 },
    { startIndex: 4, endIndex: 5 },
    { startIndex: 1, endIndex: 3 },
  ]);
  assert.deepEqual(buildDescendingDeleteRanges([10, 4, 2]), [
    { startIndex: 9, endIndex: 10 },
    { startIndex: 3, endIndex: 4 },
    { startIndex: 1, endIndex: 2 },
  ]);

  assert.throws(() => buildDescendingDeleteRanges([]), /อย่างน้อย 1 รายการ/);
  assert.throws(() => buildDescendingDeleteRanges([1, 2]), /หมายเลขแถวไม่ถูกต้อง/);
  assert.throws(() => buildDescendingDeleteRanges([2, -3]), /หมายเลขแถวไม่ถูกต้อง/);
  assert.throws(() => buildDescendingDeleteRanges([2.5]), /หมายเลขแถวไม่ถูกต้อง/);
});

test("Admin export groups athletes into separate per-sport tables for CSV, XLSX, and PDF without merging", () => {
  // Newest-first registrations (as returned by portal API)
  const rawRegistrations = [
    {
      id: "r-3",
      rowNumber: 4,
      timestamp: "2026-12-18 10:15:00",
      fullName: "=CMD|' /C calc'!A0",
      department: 'แผนก "ไอที", ฝ่ายระบบ',
      gender: "ชาย",
      phone: "089-333-4444",
      phoneDigits: "0893334444",
      sports: [SPORT_NAMES[0], SPORT_NAMES[1]],
      sportChoices: {
        [SPORT_NAMES[0]]: "reserve",
        [SPORT_NAMES[1]]: "main",
      },
    },
    {
      id: "r-2",
      rowNumber: 3,
      timestamp: "2026-12-18 09:30:00",
      fullName: "นายสมชาย ใจสู้",
      department: "แผนกเวชระเบียน",
      gender: "ชาย",
      phone: "082-222-3333",
      phoneDigits: "0822223333",
      sports: [SPORT_NAMES[0], SPORT_NAMES[2]],
      sportChoices: {
        [SPORT_NAMES[0]]: "main",
        [SPORT_NAMES[2]]: "reserve",
      },
    },
    {
      id: "r-1",
      rowNumber: 2,
      timestamp: "2026-12-18 09:00:00",
      fullName: "น.ส.กมลวรรณ เพลิงจันทรา",
      department: "-",
      gender: "หญิง",
      phone: "081-111-2222",
      phoneDigits: "0811112222",
      sports: [SPORT_NAMES[0], SPORT_NAMES[1]],
      sportChoices: {
        [SPORT_NAMES[0]]: "main",
        [SPORT_NAMES[1]]: "main",
      },
    },
  ];

  const quotaStatus = computeSportQuotaStatus(rawRegistrations, DEFAULT_SPORT_QUOTAS);
  const annotated = annotateRegistrationsWithRoles(rawRegistrations, DEFAULT_SPORT_QUOTAS);

  // 1) Full export (no filters): 4 separated sport sections (including sport 4 with 0 athletes)
  const fullGrouped = buildGroupedSportExportData({
    registrations: annotated,
    sports: SPORTS,
    quotaStatus,
    genders: GENDERS,
  });

  assert.equal(fullGrouped.sections.length, 4);
  assert.equal(fullGrouped.uniqueAthleteCount, 3);
  assert.equal(fullGrouped.totalEntries, 6);
  assert.equal(fullGrouped.totalMain, 4);
  assert.equal(fullGrouped.totalReserve, 2);

  // Sport 1 (ชักเย่อ): chronological oldest-first -> กมลวรรณ (main #1), สมชาย (main #1), =CMD (reserve #1)
  const tugSec = fullGrouped.sections[0];
  assert.equal(tugSec.sport.id, "tug-of-war");
  assert.equal(tugSec.entries.length, 3);
  assert.equal(tugSec.entries[0].index, 1);
  assert.equal(tugSec.entries[0].registration.fullName, "น.ส.กมลวรรณ เพลิงจันทรา");
  assert.equal(tugSec.entries[0].roleLabel, "ตัวจริง #1");
  assert.equal(tugSec.entries[0].pdfRoleLabel, "ตัวจริง • ลำดับที่ 1");
  assert.equal(tugSec.entries[2].index, 3);
  assert.equal(tugSec.entries[2].roleLabel, "ตัวสำรอง #1");
  assert.equal(tugSec.entries[2].pdfRoleLabel, "ตัวสำรอง • คิวที่ 1");

  // Sport 4 (มะเขือตีกอล์ฟ): empty sport still present when unfiltered
  const golfSec = fullGrouped.sections[3];
  assert.equal(golfSec.sport.id, "eggplant-golf");
  assert.equal(golfSec.entries.length, 0);
  assert.match(golfSec.emptyMessage, /ยังไม่มีผู้ลงทะเบียน/);

  // 2) CSV export: UTF-8 BOM, separate section + header per sport, formula injection neutralized, clean em-dash
  const csv = buildGroupedCsvContent(fullGrouped, { exportedAt: "18 ธ.ค. 2569 10:30" });
  assert.equal(csv.startsWith("\uFEFF"), true, "CSV must start with UTF-8 BOM for Thai Excel");
  assert.equal(csv.includes("\r\n"), true, "CSV must use CRLF line endings");
  assert.equal(
    csv.split("ลำดับ,ชื่อ - สกุล,แผนก,เพศ,เบอร์โทร,ตำแหน่ง,เวลาที่สมัคร").length - 1,
    4,
    "CSV must render 4 separate sport tables with individual headers",
  );
  assert.equal(csv.includes("กีฬาที่ 1: กระชากสายฟ้า พันธนาการมนต์ตรา (ชักเย่อ)"), true);
  assert.equal(csv.includes("กีฬาที่ 4: มนต์ตราเอวเด้ง (มะเขือตีกอล์ฟ)"), true);
  assert.equal(csv.includes("'=CMD|' /C calc'!A0"), true, "CSV must neutralize leading = formula");
  assert.equal(csv.includes('"""ไอที""", ฝ่ายระบบ') || csv.includes('"แผนก ""ไอที"", ฝ่ายระบบ"'), true);
  assert.equal(csv.includes("'-"), false, "Empty placeholder '-' must not render as formula-escaped \"'-\"");

  // 3) XLSX export: one dedicated sheet per sport + summary sheet, NO combined 'รายชื่อนักกีฬา' sheet
  const xlsxSheets = buildGroupedXlsxSheets(fullGrouped, { exportedAt: "18 ธ.ค. 2569 10:30" });
  assert.deepEqual(
    xlsxSheets.map((s) => s.name),
    ["1. ชักเย่อ", "2. กินวิบาก", "3. วิ่งสามขา", "4. มะเขือตีกอล์ฟ", "สรุปยอดกีฬา"],
  );
  assert.equal(
    xlsxSheets.some((s) => s.name === "รายชื่อนักกีฬา"),
    false,
    "XLSX must NOT include a combined all-sports athlete sheet",
  );
  // Check ชักเย่อ sheet rows: banner, summary, blank, header, 3 athlete rows = 7 rows
  assert.equal(xlsxSheets[0].aoa.length, 7);
  assert.deepEqual(xlsxSheets[0].aoa[3], [
    "ลำดับ",
    "ชื่อ - สกุล",
    "แผนก",
    "เพศ",
    "เบอร์โทร",
    "ตำแหน่ง",
    "เวลาที่สมัคร",
  ]);
  assert.equal(xlsxSheets[0].aoa[4][1], "น.ส.กมลวรรณ เพลิงจันทรา");
  assert.equal(xlsxSheets[0].aoa[4][2], "—"); // sanitized placeholder instead of '-'
  assert.equal(xlsxSheets[0].aoa[6][1], "'=CMD|' /C calc'!A0"); // formula neutralized
  assert.equal(xlsxSheets[0].aoa[6][5], "ตัวสำรอง #1");
  // Empty sport sheet shows clean empty message row
  assert.equal(xlsxSheets[3].aoa.length, 5);
  assert.match(xlsxSheets[3].aoa[4][1], /ยังไม่มีผู้ลงทะเบียน/);

  // 4) Role filter accuracy: filterRole="reserve" must NOT leak sports where athlete is main
  const reserveOnly = buildGroupedSportExportData({
    registrations: annotated,
    sports: SPORTS,
    quotaStatus,
    filterRole: "reserve",
    genders: GENDERS,
  });
  // Only ชักเย่อ (=CMD is reserve) and วิ่งสามขา (สมชาย is reserve) should appear; กินวิบาก & มะเขือตีกอล์ฟ omitted
  assert.deepEqual(
    reserveOnly.sections.map((s) => s.sport.id),
    ["tug-of-war", "three-legged"],
  );
  assert.equal(reserveOnly.totalEntries, 2);
  assert.equal(reserveOnly.totalMain, 0);
  assert.equal(reserveOnly.totalReserve, 2);
  assert.equal(reserveOnly.sections[0].entries.length, 1);
  assert.equal(reserveOnly.sections[0].entries[0].registration.id, "r-3");
  assert.equal(reserveOnly.sections[1].entries.length, 1);
  assert.equal(reserveOnly.sections[1].entries[0].registration.id, "r-2");

  const reserveXlsx = buildGroupedXlsxSheets(reserveOnly);
  assert.deepEqual(
    reserveXlsx.map((s) => s.name),
    ["1. ชักเย่อ", "3. วิ่งสามขา", "สรุปยอดกีฬา"],
  );

  // 5) Single-sport filter exports only that sport
  const singleSport = buildGroupedSportExportData({
    registrations: annotated,
    sports: SPORTS,
    quotaStatus,
    filterSport: SPORT_NAMES[1],
    genders: GENDERS,
  });
  assert.deepEqual(
    singleSport.sections.map((s) => s.sport.id),
    ["eating-relay"],
  );
  assert.equal(singleSport.totalEntries, 2);

  // 6) Sheet name sanitizer enforces Excel 31-char limit, strips illegal chars, and deduplicates
  const used = new Set();
  const s1 = sanitizeExcelSheetName("1. ชื่อกีฬา:ยาวมาก/เกิน*[31]?ตัวอักษรแน่นอนในระบบนี้", used);
  const s2 = sanitizeExcelSheetName("1. ชื่อกีฬา:ยาวมาก/เกิน*[31]?ตัวอักษรแน่นอนในระบบนี้", used);
  assert.ok(s1.length <= 31);
  assert.ok(s2.length <= 31);
  assert.notEqual(s1, s2);
  assert.equal(/[:\\/?*[\]]/.test(s1), false);

  // 7) Export filename date respects Asia/Bangkok timezone (2026-12-17T18:30Z -> 2026-12-18 in TH)
  const utcLateNight = new Date("2026-12-17T18:30:00.000Z");
  assert.equal(
    formatExportFileBase({ sports: SPORTS, date: utcLateNight }),
    "moonfire-athletes-by-sport-2026-12-18",
  );
  assert.equal(
    formatExportFileBase({ filterSport: SPORT_NAMES[0], sports: SPORTS, date: utcLateNight }),
    "moonfire-athletes-ชักเย่อ-2026-12-18",
  );
});

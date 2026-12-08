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
  SPORT_NAMES,
} from "../netlify/functions/_lib/constants.mjs";
import {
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
  createServiceAccountJwt,
  mapSheetRowsToAdminRecords,
  mapSheetRowsToPublicRecords,
  normalizePrivateKey,
} from "../netlify/functions/_lib/sheets.mjs";
import {
  buildDashboardSummary,
  maskPhone,
  sanitizeForSheet,
  validateRegistrationPayload,
} from "../netlify/functions/_lib/validation.mjs";
import { createDevServer } from "../scripts/dev-server.mjs";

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
});

test("DEFAULT_SPORT_QUOTAS matches specified limits and parses both 7-col and legacy 8-col sheets", () => {
  assert.equal(DEFAULT_SPORT_QUOTAS["tug-of-war"].mode, "by_gender");
  assert.deepEqual(DEFAULT_SPORT_QUOTAS["tug-of-war"].limits, {
    ชาย: 10,
    หญิง: 20,
  });

  assert.equal(DEFAULT_SPORT_QUOTAS["eating-relay"].mode, "combined");
  assert.equal(DEFAULT_SPORT_QUOTAS["eating-relay"].totalLimit, 10);
  assert.deepEqual(DEFAULT_SPORT_QUOTAS["eating-relay"].allowedGenders, ["ชาย", "หญิง"]);

  assert.equal(DEFAULT_SPORT_QUOTAS["eggplant-golf"].mode, "by_gender");
  assert.deepEqual(DEFAULT_SPORT_QUOTAS["eggplant-golf"].limits, {
    ชาย: 6,
    หญิง: 6,
  });

  assert.equal(DEFAULT_SPORT_QUOTAS["three-legged"].mode, "combined");
  assert.equal(DEFAULT_SPORT_QUOTAS["three-legged"].totalLimit, 15);
  assert.deepEqual(DEFAULT_SPORT_QUOTAS["three-legged"].allowedGenders, ["ชาย", "หญิง"]);

  // Round-trip 7-col serialization
  const modified = cloneDefaultQuotas();
  modified["tug-of-war"].limits["ชาย"] = 15;
  modified["eating-relay"].totalLimit = 14;
  modified["eating-relay"].allowedGenders = ["หญิง"];

  const rows = serializeQuotasToSheetRows(modified);
  const parsed = parseQuotaSheetRows(rows);
  assert.equal(parsed["tug-of-war"].limits["ชาย"], 15);
  assert.equal(parsed["eating-relay"].totalLimit, 14);
  assert.deepEqual(parsed["eating-relay"].allowedGenders, ["หญิง"]);

  // Backward compatibility with legacy 8-col SportQuotas tab containing otherLimit
  const legacy8ColRows = [
    ["sportId", "sportName", "mode", "maleLimit", "femaleLimit", "otherLimit", "totalLimit", "allowedGenders"],
    ["eating-relay", SPORT_NAMES[1], "combined", "5", "5", "0", "12", "ชาย, หญิง, เพศทางเลือก"],
    ["tug-of-war", SPORT_NAMES[0], "by_gender", "12", "22", "3", "37", "ชาย, หญิง, เพศทางเลือก"],
  ];
  const parsedLegacy = parseQuotaSheetRows(legacy8ColRows);
  assert.equal(parsedLegacy["eating-relay"].totalLimit, 12);
  assert.deepEqual(parsedLegacy["eating-relay"].allowedGenders, ["ชาย", "หญิง"]);
  assert.equal(parsedLegacy["tug-of-war"].limits["ชาย"], 12);
  assert.equal(parsedLegacy["tug-of-war"].limits["หญิง"], 22);
  assert.equal(parsedLegacy["tug-of-war"].totalLimit, 34);

  // Validation rejects invalid quota values
  const invalidPayload = validateQuotasUpdatePayload({
    quotas: { ...modified, "eating-relay": { ...modified["eating-relay"], totalLimit: -3 } },
  });
  assert.equal(invalidPayload.valid, false);
});

test("computeSportQuotaStatus and checkRegistrationQuota enforce per-gender and combined caps", () => {
  const regs = [
    ...Array.from({ length: 10 }, (_, i) => ({
      gender: "ชาย",
      sports: [SPORT_NAMES[0], SPORT_NAMES[1]], // fills tug-of-war male (10/10) & eating-relay combined (10/10)
      id: `m-${i}`,
    })),
    ...Array.from({ length: 6 }, (_, i) => ({
      gender: "หญิง",
      sports: [SPORT_NAMES[3]], // fills eggplant-golf female (6/6)
      id: `f-${i}`,
    })),
  ];

  const status = computeSportQuotaStatus(regs, DEFAULT_SPORT_QUOTAS);
  assert.equal(status["tug-of-war"].genderStatus["ชาย"], "full");
  assert.equal(status["tug-of-war"].genderStatus["หญิง"], "open");
  assert.equal(status["tug-of-war"].isFullOverall, false);

  assert.equal(status["eating-relay"].isFullOverall, true);
  assert.equal(status["eating-relay"].remainingTotal, 0);

  assert.equal(status["eggplant-golf"].genderStatus["หญิง"], "full");
  assert.equal(status["eggplant-golf"].genderStatus["ชาย"], "open");

  assert.equal(status["three-legged"].genderStatus["ชาย"], "open");
  assert.equal(status["three-legged"].genderStatus["หญิง"], "open");
  assert.equal(status["three-legged"].remainingTotal, 15);

  const maleTug = checkRegistrationQuota([SPORT_NAMES[0]], "ชาย", regs, DEFAULT_SPORT_QUOTAS);
  assert.equal(maleTug.allowed, false);
  assert.equal(maleTug.issues[0].reason, "quota_full");

  const femaleTug = checkRegistrationQuota([SPORT_NAMES[0]], "หญิง", regs, DEFAULT_SPORT_QUOTAS);
  assert.equal(femaleTug.allowed, true);

  const femaleEating = checkRegistrationQuota([SPORT_NAMES[1]], "หญิง", regs, DEFAULT_SPORT_QUOTAS);
  assert.equal(femaleEating.allowed, false);

  const femaleGolf = checkRegistrationQuota([SPORT_NAMES[3]], "หญิง", regs, DEFAULT_SPORT_QUOTAS);
  assert.equal(femaleGolf.allowed, false);
  const maleGolf = checkRegistrationQuota([SPORT_NAMES[3]], "ชาย", regs, DEFAULT_SPORT_QUOTAS);
  assert.equal(maleGolf.allowed, true);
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
    const portalHtml = await (await fetch(`${base}${PORTAL_PAGE_PATH}`)).text();
    const portalJs = await (await fetch(`${base}/${PORTAL_API_SLUG}.js`)).text();

    for (const forbidden of ["/admin", "admin.html", PORTAL_PAGE_SLUG, PORTAL_API_SLUG]) {
      assert.equal(indexHtml.includes(forbidden), false, `index.html must not contain ${forbidden}`);
      assert.equal(appJs.includes(forbidden), false, `app.js must not contain ${forbidden}`);
    }

    for (const [name, content] of [
      ["index.html", indexHtml],
      ["app.js", appJs],
      ["portal.html", portalHtml],
      ["portal.js", portalJs],
    ]) {
      assert.equal(content.includes("เพศทางเลือก"), false, `${name} must not contain เพศทางเลือก`);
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
    assert.equal(data1.quotaStatus["tug-of-war"].limits["ชาย"], 10);
    assert.equal(data1.quotaStatus["tug-of-war"].limits["หญิง"], 20);
    assert.equal(data1.quotaStatus["eating-relay"].totalLimit, 10);
    assert.equal(data1.quotaStatus["eggplant-golf"].limits["ชาย"], 6);
    assert.equal(data1.quotaStatus["eggplant-golf"].limits["หญิง"], 6);
    assert.equal(data1.quotaStatus["three-legged"].totalLimit, 15);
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

    // Valid POST for ชาย returns 201 and masks phone completely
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
      }),
    });
    assert.equal(goodPost.status, 201);
    const postRawText = await goodPost.text();
    assert.equal(postRawText.includes(rawPhone), false, "Raw phone must NEVER appear in response");

    const postJson = JSON.parse(postRawText);
    assert.equal(postJson.ok, true);
    assert.equal(postJson.registration.maskedPhone, "08x-xxx-4567");
    assert.equal("phone" in postJson.registration, false);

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

    // Staff closes male quota on eggplant-golf -> male registration returns 409
    const closedMaleQuotas = cloneDefaultQuotas();
    closedMaleQuotas["eggplant-golf"].limits["ชาย"] = 0;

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

    // Staff re-opens male quota on eggplant-golf -> male registration succeeds 201
    const reopenedQuotas = cloneDefaultQuotas();
    reopenedQuotas["eggplant-golf"].limits["ชาย"] = 10;
    const reopenResp = await fetch(`${base}${PORTAL_API_PATH}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginJson.token}`,
      },
      body: JSON.stringify({
        action: "updateQuotas",
        quotas: reopenedQuotas,
      }),
    });
    assert.equal(reopenResp.status, 200);

    const maleAllowedGolf = await fetch(`${base}/api/registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "นายทดสอบ กอล์ฟเปิดเพิ่ม",
        department: "ไอที",
        gender: "ชาย",
        phone: "0812345679",
        sports: [SPORT_NAMES[3]],
      }),
    });
    assert.equal(maleAllowedGolf.status, 201);

    // Staff saves a SINGLE sport card (eating-relay -> totalLimit 25) without altering other 3 sports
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
          limits: { ชาย: 5, หญิง: 5 },
          totalLimit: 25,
          allowedGenders: ["ชาย", "หญิง"],
        },
      }),
    });
    assert.equal(singleSaveResp.status, 200);
    const singleSaved = await singleSaveResp.json();
    assert.equal(singleSaved.savedSportId, "eating-relay");
    assert.equal(singleSaved.quotas["eating-relay"].totalLimit, 25);
    assert.equal(singleSaved.quotas["eggplant-golf"].limits["ชาย"], 10); // preserved previous change
    assert.equal(singleSaved.quotas["tug-of-war"].limits["ชาย"], 10); // preserved default

    // Verify public fresh GET immediately sees single-sport saved quota
    const pubAfterSingle = await (await fetch(`${base}/api/registrations?fresh=1`)).json();
    assert.equal(pubAfterSingle.quotas["eating-relay"].totalLimit, 25);

    // Staff CRUD: CREATE -> UPDATE -> DELETE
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
      }),
    });
    assert.equal(createResp.status, 201);
    const created = await createResp.json();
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
      }),
    });
    assert.equal(updateResp.status, 200);
    const updated = await updateResp.json();
    const foundUpdated = updated.registrations.find((r) => r.rowNumber === newRowNum);
    assert.equal(foundUpdated.fullName, "นายแอดมิน แก้ไขแล้ว");
    assert.equal(foundUpdated.gender, "ชาย");
    assert.equal(foundUpdated.phone, "085-999-8888");
    assert.equal(foundUpdated.sports.length, 1);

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

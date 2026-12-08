import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import {
  createAdminToken,
  verifyAdminPassword,
  verifyAdminToken,
} from "../netlify/functions/_lib/admin-auth.mjs";
import { GENDERS, SPORT_NAMES } from "../netlify/functions/_lib/constants.mjs";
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

test("validateRegistrationPayload enforces all required fields and valid gender/sports", () => {
  // Missing all required fields
  const emptyRes = validateRegistrationPayload({});
  assert.equal(emptyRes.valid, false);
  assert.ok(emptyRes.errors.fullName);
  assert.ok(emptyRes.errors.department);
  assert.ok(emptyRes.errors.gender);
  assert.ok(emptyRes.errors.phone);
  assert.ok(emptyRes.errors.sports);

  // Rejects legacy broken option "ตัวเลือก 2"
  const badGender = validateRegistrationPayload({
    fullName: "น.ส.ทดสอบ ระบบ",
    department: "ไอที",
    gender: "ตัวเลือก 2",
    phone: "0812345678",
    sports: [SPORT_NAMES[0]],
  });
  assert.equal(badGender.valid, false);
  assert.ok(badGender.errors.gender);

  // Rejects honeypot spam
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

  // Accepts all 3 allowed genders and multi-select sports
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
    assert.equal(ok.data.sports.length, 3); // deduplicated
  }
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
      "คุณบี ทดสอบ",
      "แผนกเภสัชกรรม",
      "เพศทางเลือก",
      "0921112222",
      "มนต์ตราเอวเด้ง (มะเขือตีกอล์ฟ)",
    ],
  ];

  const records = mapSheetRowsToPublicRecords(rows);
  assert.equal(records.length, 2);
  // Reversed (latest first)
  assert.equal(records[0].fullName, "คุณบี ทดสอบ");
  assert.equal(records[0].maskedPhone, "09x-xxx-2222");
  assert.equal("phone" in records[0], false);

  // Legacy sport 2 normalized to canonical name from image
  assert.equal(records[1].sports[0], "กลืนกินคำสาป ปราบพ่อมดมืด (กินวิบาก)");
  assert.equal(records[1].maskedPhone, "08x-xxx-8888");
  assert.equal("phone" in records[1], false);

  const summary = buildDashboardSummary(records);
  assert.equal(summary.totalAthletes, 2);
  assert.equal(summary.totalSportEntries, 3);
  assert.equal(summary.genderCounts["ชาย"], 1);
  assert.equal(summary.genderCounts["เพศทางเลือก"], 1);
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

test("End-to-end HTTP server serves assets and API masks phone numbers on GET and POST", async () => {
  const server = createDevServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Static files & WebP assets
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

    // 2. Initial GET /api/registrations
    const get1 = await fetch(`${base}/api/registrations`);
    assert.equal(get1.status, 200);
    const data1 = await get1.json();
    assert.equal(data1.ok, true);
    assert.ok(Array.isArray(data1.registrations));
    const beforeCount = data1.registrations.length;

    // 3. Invalid POST returns 400
    const badPost = await fetch(`${base}/api/registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName: "ก", department: "", gender: "", phone: "123", sports: [] }),
    });
    assert.equal(badPost.status, 400);

    // 4. Valid POST returns 201 and masks phone completely
    const rawPhone = "0891234567";
    const goodPost = await fetch(`${base}/api/registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "คุณทดสอบ ครบวงจร",
        department: "แผนกกายภาพบำบัด",
        gender: "เพศทางเลือก",
        phone: rawPhone,
        sports: [SPORT_NAMES[0], SPORT_NAMES[1], SPORT_NAMES[2]],
      }),
    });
    assert.equal(goodPost.status, 201);
    const postRawText = await goodPost.text();
    assert.equal(postRawText.includes(rawPhone), false, "Raw phone must NEVER appear in response");

    const postJson = JSON.parse(postRawText);
    assert.equal(postJson.ok, true);
    assert.equal(postJson.registration.maskedPhone, "08x-xxx-4567");
    assert.equal("phone" in postJson.registration, false);

    // 5. Subsequent GET shows updated realtime count and no raw phone leak
    const get2 = await fetch(`${base}/api/registrations?fresh=1`);
    const get2Text = await get2.text();
    assert.equal(get2Text.includes(rawPhone), false, "Raw phone must NEVER leak on GET");
    const data2 = JSON.parse(get2Text);
    assert.equal(data2.registrations.length, beforeCount + 1);
    assert.equal(data2.registrations[0].fullName, "คุณทดสอบ ครบวงจร");
    assert.equal(data2.registrations[0].gender, "เพศทางเลือก");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Admin auth tokens and /api/admin-registrations protect unmasked phone numbers", async () => {
  const secret = "TestAdminPass!2026";
  assert.equal(verifyAdminPassword(secret, secret), true);
  assert.equal(verifyAdminPassword("wrong", secret), false);

  const validTok = createAdminToken(secret, 3600, 1700000000);
  assert.equal(verifyAdminToken(validTok, secret, 1700000100), true);
  assert.equal(verifyAdminToken(validTok, "rotated-password", 1700000100), false);
  assert.equal(verifyAdminToken(validTok, secret, 1700004000), false); // expired
  assert.equal(verifyAdminToken(`${validTok}tampered`, secret, 1700000100), false);

  // Admin sheet mapper returns both full phone and maskedPhone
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
    // 1. /admin page serves HTML
    const pageResp = await fetch(`${base}/admin`);
    assert.equal(pageResp.status, 200);

    // 2. Unauthenticated GET to admin API MUST fail with 401
    const unauth = await fetch(`${base}/api/admin-registrations`);
    assert.equal(unauth.status, 401);

    // 3. Wrong password login MUST fail with 401
    const badLogin = await fetch(`${base}/api/admin-registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "wrong-password" }),
    });
    assert.equal(badLogin.status, 401);

    // 4. Correct password returns token
    const okLogin = await fetch(`${base}/api/admin-registrations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: secret }),
    });
    assert.equal(okLogin.status, 200);
    const loginJson = await okLogin.json();
    assert.equal(loginJson.ok, true);
    assert.ok(loginJson.token);

    // 5. Authenticated GET returns full unmasked phone numbers with no-store header
    const adminGet = await fetch(`${base}/api/admin-registrations`, {
      headers: { Authorization: `Bearer ${loginJson.token}` },
    });
    assert.equal(adminGet.status, 200);
    assert.match(adminGet.headers.get("cache-control") || "", /no-store/);
    const adminJson = await adminGet.json();
    assert.equal(adminJson.ok, true);
    assert.ok(adminJson.registrations.length > 0);
    assert.match(adminJson.registrations[0].phone, /^\d{3}-\d{3}-\d{4}$/);
    assert.match(adminJson.registrations[0].maskedPhone, /^\d{2}x-xxx-\d{4}$/);

    // 6. Unauthenticated Create / Update / Delete MUST fail with 401
    for (const method of ["PUT", "DELETE"]) {
      const r = await fetch(`${base}/api/admin-registrations`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowNumber: 2 }),
      });
      assert.equal(r.status, 401, `${method} without token must be 401`);
    }

    // 7. Authenticated Admin CREATE
    const createResp = await fetch(`${base}/api/admin-registrations`, {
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
    assert.equal(created.ok, true);
    assert.equal(created.registration.fullName, "น.ส.แอดมิน เพิ่มใหม่");
    const newRowNum = created.registration.rowNumber;
    const newTs = created.registration.timestamp;

    // 8. Authenticated Admin UPDATE
    const updateResp = await fetch(`${base}/api/admin-registrations`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginJson.token}`,
      },
      body: JSON.stringify({
        rowNumber: newRowNum,
        expectedTimestamp: newTs,
        expectedFullName: "น.ส.แอดมิน เพิ่มใหม่",
        fullName: "น.ส.แอดมิน แก้ไขแล้ว",
        department: "แผนกสื่อสารองค์กร",
        gender: "เพศทางเลือก",
        phone: "085-999-8888",
        sports: [SPORT_NAMES[1]],
      }),
    });
    assert.equal(updateResp.status, 200);
    const updated = await updateResp.json();
    assert.equal(updated.ok, true);
    const foundUpdated = updated.registrations.find((r) => r.rowNumber === newRowNum);
    assert.equal(foundUpdated.fullName, "น.ส.แอดมิน แก้ไขแล้ว");
    assert.equal(foundUpdated.phone, "085-999-8888");
    assert.equal(foundUpdated.sports.length, 1);

    // 9. Authenticated Admin DELETE
    const deleteResp = await fetch(`${base}/api/admin-registrations`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginJson.token}`,
      },
      body: JSON.stringify({
        rowNumber: newRowNum,
        expectedTimestamp: newTs,
        expectedFullName: "น.ส.แอดมิน แก้ไขแล้ว",
      }),
    });
    assert.equal(deleteResp.status, 200);
    const deleted = await deleteResp.json();
    assert.equal(deleted.ok, true);
    assert.equal(
      deleted.registrations.some((r) => r.rowNumber === newRowNum),
      false,
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (prevAdminPass === undefined) {
      delete process.env.ADMIN_PASSWORD;
    } else {
      process.env.ADMIN_PASSWORD = prevAdminPass;
    }
  }
});

import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { GENDERS, SPORT_NAMES } from "../netlify/functions/_lib/constants.mjs";
import {
  createServiceAccountJwt,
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

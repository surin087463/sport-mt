import {
  createAdminToken,
  getAdminPassword,
  verifyAdminPassword,
  verifyAdminToken,
} from "./_lib/admin-auth.mjs";
import { SPORTS } from "./_lib/constants.mjs";
import {
  appendRegistrationToSheet,
  deleteRegistrationFromSheet,
  fetchAdminRegistrationsFromSheet,
  formatPhoneDisplay,
  getGoogleConfig,
  updateRegistrationInSheet,
} from "./_lib/sheets.mjs";
import {
  buildDashboardSummary,
  formatBangkokTimestamp,
  validateRegistrationPayload,
} from "./_lib/validation.mjs";

const LOGIN_WINDOW_MS = 5 * 60_000;
const LOGIN_MAX_FAILS = 8;
const failedLoginLog = new Map();

let demoNextRow = 6;
const demoAdminRecords = [
  {
    id: "demo-5",
    rowNumber: 5,
    timestamp: "2026-12-08 09:28:12",
    fullName: "น.ส.อรุณี ใจดี (ตัวอย่าง)",
    department: "แผนกสื่อสารองค์กรและการตลาด",
    gender: "หญิง",
    phone: "081-234-4821",
    phoneDigits: "0812344821",
    maskedPhone: "08x-xxx-4821",
    sports: [SPORTS[1].name, SPORTS[3].name],
    sportCount: 2,
  },
  {
    id: "demo-4",
    rowNumber: 4,
    timestamp: "2026-12-08 09:20:45",
    fullName: "นายภาคิน รักกีฬา (ตัวอย่าง)",
    department: "งานเวชระเบียน",
    gender: "ชาย",
    phone: "092-555-7710",
    phoneDigits: "0925557710",
    maskedPhone: "09x-xxx-7710",
    sports: [SPORTS[0].name, SPORTS[2].name],
    sportCount: 2,
  },
  {
    id: "demo-3",
    rowNumber: 3,
    timestamp: "2026-12-08 09:12:04",
    fullName: "คุณณัฐพล สดใส (ตัวอย่าง)",
    department: "แผนกเภสัชกรรม",
    gender: "เพศทางเลือก",
    phone: "064-888-3194",
    phoneDigits: "0648883194",
    maskedPhone: "06x-xxx-3194",
    sports: [SPORTS[2].name, SPORTS[3].name],
    sportCount: 2,
  },
  {
    id: "demo-2",
    rowNumber: 2,
    timestamp: "2026-12-08 09:05:30",
    fullName: "น.ส.กมลวรรณ เพลิงจันทรา (ตัวอย่าง)",
    department: "แผนกการพยาบาลผู้ป่วยนอก",
    gender: "หญิง",
    phone: "089-777-9052",
    phoneDigits: "0897779052",
    maskedPhone: "08x-xxx-9052",
    sports: [SPORTS[0].name, SPORTS[1].name, SPORTS[2].name],
    sportCount: 3,
  },
];

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, private",
      "Netlify-CDN-Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function getClientIp(request) {
  const forwarded =
    request.headers.get("x-nf-client-connection-ip") ||
    request.headers.get("x-forwarded-for") ||
    "unknown";
  return forwarded.split(",")[0].trim();
}

function isLoginLocked(ip) {
  const now = Date.now();
  const recent = (failedLoginLog.get(ip) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  failedLoginLog.set(ip, recent);
  return recent.length >= LOGIN_MAX_FAILS;
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const recent = (failedLoginLog.get(ip) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  recent.push(now);
  failedLoginLog.set(ip, recent);
}

function clearFailedLogins(ip) {
  failedLoginLog.delete(ip);
}

function requireBearerAdmin(request, adminPassword) {
  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : "";
  return verifyAdminToken(token, adminPassword);
}

async function handleLogin(request, body, adminPassword) {
  const ip = getClientIp(request);
  if (isLoginLocked(ip)) {
    return jsonResponse(
      {
        ok: false,
        error: "กรอกรหัสผ่านผิดหลายครั้ง กรุณารอสัก 5 นาทีแล้วลองใหม่อีกครั้ง",
      },
      429,
    );
  }

  const candidate = typeof body?.password === "string" ? body.password.trim() : "";
  if (!verifyAdminPassword(candidate, adminPassword)) {
    recordFailedLogin(ip);
    return jsonResponse({ ok: false, error: "รหัสผ่านผู้ดูแลระบบไม่ถูกต้อง" }, 401);
  }

  clearFailedLogins(ip);
  const token = createAdminToken(adminPassword);
  return jsonResponse({
    ok: true,
    token,
    expiresInSeconds: 14400,
  });
}

async function buildAdminListPayload(config) {
  if (!config.configured) {
    return {
      ok: true,
      mode: "demo",
      configured: false,
      updatedAt: formatBangkokTimestamp(),
      summary: buildDashboardSummary(demoAdminRecords),
      registrations: demoAdminRecords,
    };
  }

  const registrations = await fetchAdminRegistrationsFromSheet(config);
  return {
    ok: true,
    mode: "live",
    configured: true,
    updatedAt: formatBangkokTimestamp(),
    summary: buildDashboardSummary(registrations),
    registrations,
  };
}

async function handleGetAdminData(request, adminPassword) {
  if (!requireBearerAdmin(request, adminPassword)) {
    return jsonResponse(
      { ok: false, error: "เซสชันหมดอายุหรือยังไม่ได้เข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่" },
      401,
    );
  }

  const config = getGoogleConfig();
  return jsonResponse(await buildAdminListPayload(config));
}

async function handleCreateAdminRecord(request, body, adminPassword) {
  if (!requireBearerAdmin(request, adminPassword)) {
    return jsonResponse({ ok: false, error: "กรุณาเข้าสู่ระบบผู้ดูแลก่อนทำรายการ" }, 401);
  }

  const validation = validateRegistrationPayload(body);
  if (!validation.valid) {
    return jsonResponse(
      {
        ok: false,
        error: "กรุณาตรวจสอบข้อมูลให้ครบถ้วนและถูกต้อง",
        errors: validation.errors,
      },
      400,
    );
  }

  const config = getGoogleConfig();
  const timestamp = formatBangkokTimestamp();
  const d = validation.data;

  if (!config.configured) {
    const rowNumber = demoNextRow++;
    const rec = {
      id: `demo-${rowNumber}`,
      rowNumber,
      timestamp,
      fullName: d.fullName,
      department: d.department,
      gender: d.gender,
      phone: formatPhoneDisplay(d.phone),
      phoneDigits: d.phone,
      maskedPhone: d.maskedPhone,
      sports: d.sports,
      sportCount: d.sportCount,
    };
    demoAdminRecords.unshift(rec);
    return jsonResponse(
      {
        ...(await buildAdminListPayload(config)),
        message: "เพิ่มรายชื่อนักกีฬาสำเร็จ (โหมดทดสอบ)",
        registration: rec,
      },
      201,
    );
  }

  await appendRegistrationToSheet(config, {
    timestamp,
    fullName: d.fullName,
    department: d.department,
    gender: d.gender,
    phone: d.phone,
    sports: d.sports,
  });

  return jsonResponse(
    {
      ...(await buildAdminListPayload(config)),
      message: "เพิ่มรายชื่อนักกีฬาเรียบร้อยแล้ว",
    },
    201,
  );
}

async function handleUpdateAdminRecord(request, adminPassword) {
  if (!requireBearerAdmin(request, adminPassword)) {
    return jsonResponse({ ok: false, error: "กรุณาเข้าสู่ระบบผู้ดูแลก่อนทำรายการ" }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "ข้อมูล JSON ไม่ถูกต้อง" }, 400);
  }

  const rowNumber = Number(body?.rowNumber);
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    return jsonResponse({ ok: false, error: "ไม่พบตำแหน่งแถวข้อมูลที่ต้องการแก้ไข" }, 400);
  }

  const validation = validateRegistrationPayload(body);
  if (!validation.valid) {
    return jsonResponse(
      {
        ok: false,
        error: "กรุณาตรวจสอบข้อมูลที่แก้ไขให้ครบถ้วนและถูกต้อง",
        errors: validation.errors,
      },
      400,
    );
  }

  const config = getGoogleConfig();
  const d = validation.data;

  if (!config.configured) {
    const idx = demoAdminRecords.findIndex((r) => r.rowNumber === rowNumber);
    if (idx === -1) {
      return jsonResponse({ ok: false, error: "ไม่พบข้อมูลที่ต้องการแก้ไข" }, 404);
    }
    const existing = demoAdminRecords[idx];
    demoAdminRecords[idx] = {
      ...existing,
      fullName: d.fullName,
      department: d.department,
      gender: d.gender,
      phone: formatPhoneDisplay(d.phone),
      phoneDigits: d.phone,
      maskedPhone: d.maskedPhone,
      sports: d.sports,
      sportCount: d.sportCount,
    };
    return jsonResponse({
      ...(await buildAdminListPayload(config)),
      message: "แก้ไขข้อมูลเรียบร้อยแล้ว (โหมดทดสอบ)",
    });
  }

  await updateRegistrationInSheet(config, {
    rowNumber,
    expectedTimestamp: body.expectedTimestamp,
    expectedFullName: body.expectedFullName,
    record: {
      timestamp: body.expectedTimestamp || formatBangkokTimestamp(),
      fullName: d.fullName,
      department: d.department,
      gender: d.gender,
      phone: d.phone,
      sports: d.sports,
    },
  });

  return jsonResponse({
    ...(await buildAdminListPayload(config)),
    message: "แก้ไขข้อมูลนักกีฬาเรียบร้อยแล้ว",
  });
}

async function handleDeleteAdminRecord(request, adminPassword) {
  if (!requireBearerAdmin(request, adminPassword)) {
    return jsonResponse({ ok: false, error: "กรุณาเข้าสู่ระบบผู้ดูแลก่อนทำรายการ" }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "ข้อมูล JSON ไม่ถูกต้อง" }, 400);
  }

  const rowNumber = Number(body?.rowNumber);
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    return jsonResponse({ ok: false, error: "ไม่พบตำแหน่งแถวข้อมูลที่ต้องการลบ" }, 400);
  }

  const config = getGoogleConfig();

  if (!config.configured) {
    const idx = demoAdminRecords.findIndex((r) => r.rowNumber === rowNumber);
    if (idx === -1) {
      return jsonResponse({ ok: false, error: "ไม่พบข้อมูลที่ต้องการลบ" }, 404);
    }
    demoAdminRecords.splice(idx, 1);
    return jsonResponse({
      ...(await buildAdminListPayload(config)),
      message: "ลบรายชื่อเรียบร้อยแล้ว (โหมดทดสอบ)",
    });
  }

  await deleteRegistrationFromSheet(config, {
    rowNumber,
    expectedTimestamp: body.expectedTimestamp,
    expectedFullName: body.expectedFullName,
  });

  return jsonResponse({
    ...(await buildAdminListPayload(config)),
    message: "ลบรายชื่อนักกีฬาเรียบร้อยแล้ว",
  });
}

export default async function handler(request) {
  try {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204 });
    }

    const adminPassword = getAdminPassword();
    if (!adminPassword) {
      return jsonResponse(
        {
          ok: false,
          code: "ADMIN_NOT_CONFIGURED",
          error:
            "ยังไม่ได้ตั้งค่ารหัสผ่านผู้ดูแลระบบ (ADMIN_PASSWORD) ใน Netlify Environment variables",
        },
        503,
      );
    }

    if (request.method === "GET") {
      return await handleGetAdminData(request, adminPassword);
    }

    if (request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: "ข้อมูลคำขอไม่ถูกต้อง" }, 400);
      }

      if (body?.action === "create") {
        return await handleCreateAdminRecord(request, body, adminPassword);
      }
      return await handleLogin(request, body, adminPassword);
    }

    if (request.method === "PUT") {
      return await handleUpdateAdminRecord(request, adminPassword);
    }

    if (request.method === "DELETE") {
      return await handleDeleteAdminRecord(request, adminPassword);
    }

    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  } catch (error) {
    console.error("[admin-registrations API error]", error);
    const statusCode = Number(error?.statusCode) || 500;
    return jsonResponse(
      {
        ok: false,
        error:
          statusCode >= 400 && statusCode < 500
            ? error.message
            : "เกิดข้อผิดพลาดในการจัดการข้อมูลผู้ดูแลระบบ",
      },
      statusCode,
    );
  }
}

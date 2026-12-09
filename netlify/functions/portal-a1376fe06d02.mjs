import {
  createAdminToken,
  getAdminPassword,
  verifyAdminPassword,
  verifyAdminToken,
} from "./_lib/admin-auth.mjs";
import { SPORTS } from "./_lib/constants.mjs";
import {
  annotateRegistrationsWithRoles,
  computeSportQuotaStatus,
  getDemoQuotas,
  setDemoQuotas,
  validateQuotasUpdatePayload,
  validateSingleSportQuota,
} from "./_lib/quotas.mjs";
import {
  appendRegistrationToSheet,
  deleteRegistrationFromSheet,
  deleteRegistrationsFromSheet,
  fetchAdminRegistrationsFromSheet,
  fetchQuotasFromSheet,
  formatPhoneDisplay,
  getGoogleConfig,
  saveQuotasToSheet,
  updateRegistrationInSheet,
} from "./_lib/sheets.mjs";
import {
  buildDashboardSummary,
  formatBangkokTimestamp,
  validateRegistrationPayload,
} from "./_lib/validation.mjs";
import { invalidateRegistrationsCache } from "./registrations.mjs";

const LOGIN_WINDOW_MS = 5 * 60_000;
const LOGIN_MAX_FAILS = 8;
const failedLoginLog = new Map();

let demoNextRow = 6;
const demoPortalRecords = [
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
    fullName: "นายณัฐพล สดใส (ตัวอย่าง)",
    department: "แผนกเภสัชกรรม",
    gender: "ชาย",
    phone: "064-888-3194",
    phoneDigits: "0648883194",
    maskedPhone: "06x-xxx-3194",
    sports: [SPORTS[2].name],
    sportCount: 1,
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
      "X-Robots-Tag": "noindex, nofollow",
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

function requireBearerStaff(request, adminPassword) {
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

async function buildPortalListPayload(config) {
  if (!config.configured) {
    const quotas = getDemoQuotas();
    const quotaStatus = computeSportQuotaStatus(demoPortalRecords, quotas);
    const annotated = annotateRegistrationsWithRoles(demoPortalRecords, quotas);
    return {
      ok: true,
      mode: "demo",
      configured: false,
      updatedAt: formatBangkokTimestamp(),
      summary: buildDashboardSummary(demoPortalRecords),
      quotas,
      quotaStatus,
      registrations: annotated,
    };
  }

  const [registrations, quotas] = await Promise.all([
    fetchAdminRegistrationsFromSheet(config),
    fetchQuotasFromSheet(config),
  ]);
  const quotaStatus = computeSportQuotaStatus(registrations, quotas);
  const annotated = annotateRegistrationsWithRoles(registrations, quotas);

  return {
    ok: true,
    mode: "live",
    configured: true,
    updatedAt: formatBangkokTimestamp(),
    summary: buildDashboardSummary(registrations),
    quotas,
    quotaStatus,
    registrations: annotated,
  };
}

async function handleGetPortalData(request, adminPassword) {
  if (!requireBearerStaff(request, adminPassword)) {
    return jsonResponse(
      { ok: false, error: "เซสชันหมดอายุหรือยังไม่ได้เข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่" },
      401,
    );
  }

  const config = getGoogleConfig();
  return jsonResponse(await buildPortalListPayload(config));
}

async function handleCreateRecord(request, body, adminPassword) {
  if (!requireBearerStaff(request, adminPassword)) {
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
  const resolvedChoices = Object.fromEntries(
    d.sports.map((sp) => [sp, d.sportChoices?.[sp] || "main"]),
  );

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
      sportChoices: resolvedChoices,
      sportCount: d.sportCount,
    };
    demoPortalRecords.unshift(rec);
    invalidateRegistrationsCache();
    const portalPayload = await buildPortalListPayload(config);
    return jsonResponse(
      {
        ...portalPayload,
        message: "เพิ่มรายชื่อนักกีฬาสำเร็จ (โหมดทดสอบ)",
        registration: portalPayload.registrations[0] || rec,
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
    sportChoices: resolvedChoices,
  });
  invalidateRegistrationsCache();

  return jsonResponse(
    {
      ...(await buildPortalListPayload(config)),
      message: "เพิ่มรายชื่อนักกีฬาเรียบร้อยแล้ว",
    },
    201,
  );
}

async function handleUpdateQuotas(body, config) {
  // Support saving either a single sport card ({ sportId, quota }) or all 4 sports ({ quotas })
  if (typeof body?.sportId === "string" && body.sportId.trim()) {
    const single = validateSingleSportQuota(body.sportId.trim(), body.quota);
    if (!single.valid) {
      return jsonResponse({ ok: false, error: single.error }, 400);
    }

    const currentQuotas = config.configured
      ? await fetchQuotasFromSheet(config)
      : getDemoQuotas();
    const mergedQuotas = {
      ...currentQuotas,
      [single.sport.id]: single.quota,
    };

    if (!config.configured) {
      setDemoQuotas(mergedQuotas);
      invalidateRegistrationsCache();
      return jsonResponse({
        ...(await buildPortalListPayload(config)),
        savedSportId: single.sport.id,
        message: `บันทึกโควต้า “${single.sport.shortName}” เรียบร้อยแล้ว (โหมดทดสอบ)`,
      });
    }

    await saveQuotasToSheet(config, mergedQuotas);
    invalidateRegistrationsCache();

    return jsonResponse({
      ...(await buildPortalListPayload(config)),
      savedSportId: single.sport.id,
      message: `บันทึกโควต้า “${single.sport.shortName}” เรียบร้อยแล้ว (มีผลทันที)`,
    });
  }

  const validation = validateQuotasUpdatePayload(body);
  if (!validation.valid) {
    return jsonResponse({ ok: false, error: validation.error }, 400);
  }

  if (!config.configured) {
    setDemoQuotas(validation.quotas);
    invalidateRegistrationsCache();
    return jsonResponse({
      ...(await buildPortalListPayload(config)),
      message: "บันทึกโควต้ากีฬาทั้งหมดเรียบร้อยแล้ว (โหมดทดสอบ)",
    });
  }

  await saveQuotasToSheet(config, validation.quotas);
  invalidateRegistrationsCache();

  return jsonResponse({
    ...(await buildPortalListPayload(config)),
    message: "บันทึกโควต้ากีฬาทั้งหมดเรียบร้อยแล้ว (มีผลในหน้าลงทะเบียนทันที)",
  });
}

async function handleUpdateRecord(request, adminPassword) {
  if (!requireBearerStaff(request, adminPassword)) {
    return jsonResponse({ ok: false, error: "กรุณาเข้าสู่ระบบผู้ดูแลก่อนทำรายการ" }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "ข้อมูล JSON ไม่ถูกต้อง" }, 400);
  }

  const config = getGoogleConfig();

  if (body?.action === "updateQuotas") {
    return await handleUpdateQuotas(body, config);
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

  const d = validation.data;
  const resolvedChoices = Object.fromEntries(
    d.sports.map((sp) => [sp, d.sportChoices?.[sp] || "main"]),
  );

  if (!config.configured) {
    const idx = demoPortalRecords.findIndex((r) => r.rowNumber === rowNumber);
    if (idx === -1) {
      return jsonResponse({ ok: false, error: "ไม่พบข้อมูลที่ต้องการแก้ไข" }, 404);
    }
    const existing = demoPortalRecords[idx];
    demoPortalRecords[idx] = {
      ...existing,
      fullName: d.fullName,
      department: d.department,
      gender: d.gender,
      phone: formatPhoneDisplay(d.phone),
      phoneDigits: d.phone,
      maskedPhone: d.maskedPhone,
      sports: d.sports,
      sportChoices: resolvedChoices,
      sportCount: d.sportCount,
    };
    invalidateRegistrationsCache();
    return jsonResponse({
      ...(await buildPortalListPayload(config)),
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
      sportChoices: resolvedChoices,
    },
  });
  invalidateRegistrationsCache();

  return jsonResponse({
    ...(await buildPortalListPayload(config)),
    message: "แก้ไขข้อมูลนักกีฬาเรียบร้อยแล้ว",
  });
}

async function handleDeleteRecord(request, adminPassword) {
  if (!requireBearerStaff(request, adminPassword)) {
    return jsonResponse({ ok: false, error: "กรุณาเข้าสู่ระบบผู้ดูแลก่อนทำรายการ" }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "ข้อมูล JSON ไม่ถูกต้อง" }, 400);
  }

  const rawItems = Array.isArray(body?.items)
    ? body.items
    : body && "rowNumber" in body
      ? [body]
      : [];

  if (rawItems.length === 0) {
    return jsonResponse({ ok: false, error: "ไม่พบตำแหน่งแถวข้อมูลที่ต้องการลบ" }, 400);
  }
  if (rawItems.length > 500) {
    return jsonResponse({ ok: false, error: "สามารถลบได้สูงสุดครั้งละ 500 รายการ" }, 400);
  }

  const uniqueMap = new Map();
  for (const item of rawItems) {
    const rowNumber = Number(item?.rowNumber);
    if (!Number.isInteger(rowNumber) || rowNumber < 2) {
      return jsonResponse({ ok: false, error: "พบตำแหน่งแถวข้อมูลที่ไม่ถูกต้อง" }, 400);
    }
    if (!uniqueMap.has(rowNumber)) {
      uniqueMap.set(rowNumber, {
        rowNumber,
        expectedTimestamp: item?.expectedTimestamp,
        expectedFullName: item?.expectedFullName,
      });
    }
  }

  const targets = [...uniqueMap.values()];
  const config = getGoogleConfig();

  if (!config.configured) {
    // Atomically verify all targets exist and match expectations before deleting any
    for (const target of targets) {
      const existing = demoPortalRecords.find((r) => r.rowNumber === target.rowNumber);
      if (!existing) {
        return jsonResponse(
          {
            ok: false,
            error:
              targets.length > 1
                ? "ไม่พบข้อมูลบางรายการที่ต้องการลบ กรุณากดรีเฟรชแล้วลองใหม่"
                : "ไม่พบข้อมูลที่ต้องการลบ",
          },
          targets.length > 1 ? 409 : 404,
        );
      }
      if (
        (target.expectedTimestamp && existing.timestamp !== target.expectedTimestamp) ||
        (target.expectedFullName && existing.fullName !== target.expectedFullName)
      ) {
        return jsonResponse(
          {
            ok: false,
            error: "ข้อมูลมีการเปลี่ยนแปลงระหว่างทำรายการ กรุณากดรีเฟรชแล้วลองใหม่",
          },
          409,
        );
      }
    }

    const rowNumSet = new Set(targets.map((t) => t.rowNumber));
    for (let i = demoPortalRecords.length - 1; i >= 0; i -= 1) {
      if (rowNumSet.has(demoPortalRecords[i].rowNumber)) {
        demoPortalRecords.splice(i, 1);
      }
    }

    invalidateRegistrationsCache();
    const deletedCount = targets.length;
    return jsonResponse({
      ...(await buildPortalListPayload(config)),
      deletedCount,
      message:
        deletedCount > 1
          ? `ลบรายชื่อนักกีฬา ${deletedCount} คนเรียบร้อยแล้ว (โหมดทดสอบ)`
          : "ลบรายชื่อเรียบร้อยแล้ว (โหมดทดสอบ)",
    });
  }

  if (targets.length === 1) {
    await deleteRegistrationFromSheet(config, targets[0]);
  } else {
    await deleteRegistrationsFromSheet(config, targets);
  }
  invalidateRegistrationsCache();

  const deletedCount = targets.length;
  return jsonResponse({
    ...(await buildPortalListPayload(config)),
    deletedCount,
    message:
      deletedCount > 1
        ? `ลบรายชื่อนักกีฬา ${deletedCount} คนเรียบร้อยแล้ว`
        : "ลบรายชื่อนักกีฬาเรียบร้อยแล้ว",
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
      return await handleGetPortalData(request, adminPassword);
    }

    if (request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ ok: false, error: "ข้อมูลคำขอไม่ถูกต้อง" }, 400);
      }

      if (body?.action === "create") {
        return await handleCreateRecord(request, body, adminPassword);
      }
      return await handleLogin(request, body, adminPassword);
    }

    if (request.method === "PUT") {
      return await handleUpdateRecord(request, adminPassword);
    }

    if (request.method === "DELETE") {
      return await handleDeleteRecord(request, adminPassword);
    }

    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  } catch (error) {
    console.error("[staff-portal API error]", error);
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

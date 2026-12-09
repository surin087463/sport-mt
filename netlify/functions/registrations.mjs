import { SPORTS } from "./_lib/constants.mjs";
import {
  annotateRegistrationsWithRoles,
  checkRegistrationQuota,
  computeSportQuotaStatus,
  getDemoQuotas,
} from "./_lib/quotas.mjs";
import {
  appendRegistrationToSheet,
  fetchQuotasFromSheet,
  fetchRegistrationsFromSheet,
  getGoogleConfig,
} from "./_lib/sheets.mjs";
import {
  buildDashboardSummary,
  formatBangkokTimestamp,
  validateRegistrationPayload,
} from "./_lib/validation.mjs";

const CACHE_TTL_MS = 2_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_POSTS = 12;
const MAX_BODY_BYTES = 16_384;

let cachedPayload = null;
let cacheTimestamp = 0;
const ipPostLog = new Map();

export function invalidateRegistrationsCache() {
  cachedPayload = null;
  cacheTimestamp = 0;
}

// Sample data used ONLY when Google Sheet env vars are not yet configured (Demo Mode)
const demoStore = [
  {
    id: "demo-4",
    timestamp: "2026-12-08 09:28:12",
    fullName: "น.ส.อรุณี ใจดี (ตัวอย่าง)",
    department: "แผนกสื่อสารองค์กรและการตลาด",
    gender: "หญิง",
    maskedPhone: "08x-xxx-4821",
    sports: [SPORTS[1].name, SPORTS[3].name],
    sportCount: 2,
  },
  {
    id: "demo-3",
    timestamp: "2026-12-08 09:20:45",
    fullName: "นายภาคิน รักกีฬา (ตัวอย่าง)",
    department: "งานเวชระเบียน",
    gender: "ชาย",
    maskedPhone: "09x-xxx-7710",
    sports: [SPORTS[0].name, SPORTS[2].name],
    sportCount: 2,
  },
  {
    id: "demo-2",
    timestamp: "2026-12-08 09:12:04",
    fullName: "นายณัฐพล สดใส (ตัวอย่าง)",
    department: "แผนกเภสัชกรรม",
    gender: "ชาย",
    maskedPhone: "06x-xxx-3194",
    sports: [SPORTS[2].name],
    sportCount: 1,
  },
  {
    id: "demo-1",
    timestamp: "2026-12-08 09:05:30",
    fullName: "น.ส.กมลวรรณ เพลิงจันทรา (ตัวอย่าง)",
    department: "แผนกการพยาบาลผู้ป่วยนอก",
    gender: "หญิง",
    maskedPhone: "08x-xxx-9052",
    sports: [SPORTS[0].name, SPORTS[1].name, SPORTS[2].name],
    sportCount: 3,
  },
];

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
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

function isRateLimited(ip) {
  const now = Date.now();
  const recent = (ipPostLog.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_POSTS) {
    ipPostLog.set(ip, recent);
    return true;
  }
  recent.push(now);
  ipPostLog.set(ip, recent);
  return false;
}

async function handleGet(request, config) {
  const url = new URL(request.url);
  const fresh = url.searchParams.get("fresh") === "1";

  if (!config.configured) {
    const quotas = getDemoQuotas();
    const quotaStatus = computeSportQuotaStatus(demoStore, quotas);
    const annotatedRegistrations = annotateRegistrationsWithRoles(demoStore, quotas);
    return jsonResponse(
      {
        ok: true,
        mode: "demo",
        configured: false,
        updatedAt: formatBangkokTimestamp(),
        summary: buildDashboardSummary(demoStore),
        quotas,
        quotaStatus,
        registrations: annotatedRegistrations,
      },
      200,
      { "Cache-Control": "no-store" },
    );
  }

  const now = Date.now();
  if (!fresh && cachedPayload && now - cacheTimestamp < CACHE_TTL_MS) {
    return jsonResponse(cachedPayload, 200, {
      "Cache-Control": "no-cache",
      "Netlify-CDN-Cache-Control": "public, s-maxage=2",
      "X-Cache": "HIT",
    });
  }

  const [registrations, quotas] = await Promise.all([
    fetchRegistrationsFromSheet(config),
    fetchQuotasFromSheet(config),
  ]);
  const quotaStatus = computeSportQuotaStatus(registrations, quotas);
  const annotatedRegistrations = annotateRegistrationsWithRoles(registrations, quotas);

  const payload = {
    ok: true,
    mode: "live",
    configured: true,
    updatedAt: formatBangkokTimestamp(),
    summary: buildDashboardSummary(registrations),
    quotas,
    quotaStatus,
    registrations: annotatedRegistrations,
  };

  cachedPayload = payload;
  cacheTimestamp = now;

  return jsonResponse(payload, 200, {
    "Cache-Control": fresh ? "no-store" : "no-cache",
    "Netlify-CDN-Cache-Control": fresh ? "no-store" : "public, s-maxage=2",
    "X-Cache": "MISS",
  });
}

async function handlePost(request, config) {
  const ip = getClientIp(request);
  if (isRateLimited(ip)) {
    return jsonResponse(
      { ok: false, error: "ส่งข้อมูลถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง" },
      429,
      { "Cache-Control": "no-store" },
    );
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: "ขนาดข้อมูลใหญ่เกินกำหนด" }, 413);
  }

  let bodyText;
  try {
    bodyText = await request.text();
  } catch {
    return jsonResponse({ ok: false, error: "ไม่สามารถอ่านข้อมูลที่ส่งมาได้" }, 400);
  }

  if (Buffer.byteLength(bodyText, "utf8") > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: "ขนาดข้อมูลใหญ่เกินกำหนด" }, 413);
  }

  let payload;
  try {
    payload = JSON.parse(bodyText);
  } catch {
    return jsonResponse({ ok: false, error: "ข้อมูล JSON ไม่ถูกต้อง" }, 400);
  }

  const validation = validateRegistrationPayload(payload);
  if (!validation.valid) {
    return jsonResponse(
      {
        ok: false,
        error: "กรุณาตรวจสอบข้อมูลให้ครบถ้วนและถูกต้อง",
        errors: validation.errors,
      },
      400,
      { "Cache-Control": "no-store" },
    );
  }

  const timestamp = formatBangkokTimestamp();
  const validData = validation.data;

  // Public-safe record (NEVER contains raw phone)
  const basePublicRecord = {
    id: `reg-${Date.now()}`,
    timestamp,
    fullName: validData.fullName,
    department: validData.department,
    gender: validData.gender,
    maskedPhone: validData.maskedPhone,
    sports: validData.sports,
    sportChoices: validData.sportChoices || {},
    sportCount: validData.sportCount,
  };

  if (!config.configured) {
    const quotas = getDemoQuotas();
    const quotaCheck = checkRegistrationQuota(
      validData.sports,
      validData.gender,
      demoStore,
      quotas,
      validData.sportChoices,
    );
    if (!quotaCheck.allowed) {
      const combinedMsg = quotaCheck.issues.map((i) => i.message).join(" • ");
      return jsonResponse(
        {
          ok: false,
          code: "QUOTA_EXCEEDED",
          error: `ไม่สามารถสมัครได้: ${combinedMsg}`,
          errors: { sports: combinedMsg },
          quotaIssues: quotaCheck.issues,
          quotas,
          quotaStatus: quotaCheck.quotaStatus,
          summary: buildDashboardSummary(demoStore),
          registrations: annotateRegistrationsWithRoles(demoStore, quotas),
        },
        409,
        { "Cache-Control": "no-store" },
      );
    }

    const publicRecord = {
      ...basePublicRecord,
      sportChoices: quotaCheck.resolvedChoices,
    };

    demoStore.unshift(publicRecord);
    if (demoStore.length > 200) demoStore.pop();
    const nextQuotaStatus = computeSportQuotaStatus(demoStore, quotas);
    const annotatedDemo = annotateRegistrationsWithRoles(demoStore, quotas);

    return jsonResponse(
      {
        ok: true,
        mode: "demo",
        configured: false,
        message: "บันทึกในโหมดทดสอบสำเร็จ (ยังไม่ได้เชื่อมต่อ Google Sheet จริง)",
        registration: annotatedDemo[0],
        summary: buildDashboardSummary(demoStore),
        quotas,
        quotaStatus: nextQuotaStatus,
        registrations: annotatedDemo,
      },
      201,
      { "Cache-Control": "no-store" },
    );
  }

  // Always check live registrations + latest quotas directly from Google Sheets before appending
  const [liveRegistrations, liveQuotas] = await Promise.all([
    fetchRegistrationsFromSheet(config),
    fetchQuotasFromSheet(config),
  ]);
  const quotaCheck = checkRegistrationQuota(
    validData.sports,
    validData.gender,
    liveRegistrations,
    liveQuotas,
    validData.sportChoices,
  );
  if (!quotaCheck.allowed) {
    invalidateRegistrationsCache();
    const combinedMsg = quotaCheck.issues.map((i) => i.message).join(" • ");
    return jsonResponse(
      {
        ok: false,
        code: "QUOTA_EXCEEDED",
        error: `ไม่สามารถสมัครได้: ${combinedMsg}`,
        errors: { sports: combinedMsg },
        quotaIssues: quotaCheck.issues,
        quotas: liveQuotas,
        quotaStatus: quotaCheck.quotaStatus,
        summary: buildDashboardSummary(liveRegistrations),
        registrations: annotateRegistrationsWithRoles(liveRegistrations, liveQuotas),
      },
      409,
      { "Cache-Control": "no-store" },
    );
  }

  const publicRecord = {
    ...basePublicRecord,
    sportChoices: quotaCheck.resolvedChoices,
  };

  await appendRegistrationToSheet(config, {
    timestamp,
    fullName: validData.fullName,
    department: validData.department,
    gender: validData.gender,
    phone: validData.phone, // Full phone written ONLY to private Google Sheet
    sports: validData.sports,
    sportChoices: quotaCheck.resolvedChoices,
  });

  // Invalidate server cache so next read reflects the new row immediately
  invalidateRegistrationsCache();

  const updatedRegistrations = [publicRecord, ...liveRegistrations];
  const updatedQuotaStatus = computeSportQuotaStatus(updatedRegistrations, liveQuotas);
  const annotatedUpdated = annotateRegistrationsWithRoles(updatedRegistrations, liveQuotas);

  return jsonResponse(
    {
      ok: true,
      mode: "live",
      configured: true,
      message: "ลงทะเบียนนักกีฬาสำเร็จ!",
      registration: annotatedUpdated[0],
      summary: buildDashboardSummary(updatedRegistrations),
      quotas: liveQuotas,
      quotaStatus: updatedQuotaStatus,
    },
    201,
    { "Cache-Control": "no-store" },
  );
}

export default async function handler(request) {
  try {
    const config = getGoogleConfig();

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204 });
    }

    if (request.method === "GET") {
      return await handleGet(request, config);
    }

    if (request.method === "POST") {
      return await handlePost(request, config);
    }

    return jsonResponse({ ok: false, error: "Method not allowed" }, 405, {
      Allow: "GET, POST, OPTIONS",
    });
  } catch (error) {
    console.error("[registrations API error]", error);
    return jsonResponse(
      {
        ok: false,
        error: "เกิดข้อผิดพลาดในการเชื่อมต่อระบบข้อมูล กรุณาลองใหม่อีกครั้ง",
      },
      500,
      { "Cache-Control": "no-store" },
    );
  }
}

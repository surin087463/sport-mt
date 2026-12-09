import crypto from "node:crypto";
import { SHEET_HEADERS } from "./constants.mjs";
import {
  cloneDefaultQuotas,
  normalizeQuotasMap,
  parseQuotaSheetRows,
  QUOTA_SHEET_TAB,
  serializeQuotasToSheetRows,
} from "./quotas.mjs";
import {
  cleanText,
  formatSportCellEntry,
  maskPhone,
  normalizeGender,
  normalizePhoneDigits,
  parseSportsWithChoicesCell,
  sanitizeForSheet,
} from "./validation.mjs";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

let cachedAccessToken = null;
let tokenExpiresAt = 0;
let cachedSheetMeta = null;
let headerVerifiedForTab = null;

export function extractSpreadsheetId(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  const urlMatch = value.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return urlMatch ? urlMatch[1] : value;
}

export function getGoogleConfig(env = process.env) {
  const sheetId = extractSpreadsheetId(env.GOOGLE_SHEET_ID || "");
  const clientEmail = (env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "").trim();
  const privateKey = normalizePrivateKey(env.GOOGLE_PRIVATE_KEY || "");
  const sheetTab = (env.GOOGLE_SHEET_TAB || "").trim();

  const isPlaceholder =
    sheetId === "your_google_spreadsheet_id_here" ||
    clientEmail.includes("your-project.iam.gserviceaccount.com") ||
    privateKey.includes("YOUR_PRIVATE_KEY_HERE");

  const configured = Boolean(
    !isPlaceholder && sheetId && clientEmail && privateKey.includes("PRIVATE KEY"),
  );
  return { configured, sheetId, clientEmail, privateKey, sheetTab };
}

export function normalizePrivateKey(raw) {
  let key = String(raw || "").trim();
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, "\n").replace(/\r\n/g, "\n");
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), "utf8");
  return buf.toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

export function createServiceAccountJwt(clientEmail, privateKey, nowSec = Math.floor(Date.now() / 1000)) {
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: SHEETS_SCOPE,
      aud: TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );
  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const signature = signer.sign(privateKey);
  return `${unsigned}.${base64UrlEncode(signature)}`;
}

async function getAccessToken(config) {
  const now = Date.now();
  if (cachedAccessToken && now < tokenExpiresAt - 60_000) {
    return cachedAccessToken;
  }

  const assertion = createServiceAccountJwt(config.clientEmail, config.privateKey);
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  const resp = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Google OAuth failed (${resp.status}): ${errText.slice(0, 300)}`);
  }

  const data = await resp.json();
  cachedAccessToken = data.access_token;
  tokenExpiresAt = now + (Number(data.expires_in) || 3600) * 1000;
  return cachedAccessToken;
}

function quoteTabName(tabName) {
  return `'${String(tabName).replace(/'/g, "''")}'`;
}

async function resolveSheetMeta(config, token) {
  if (
    cachedSheetMeta &&
    cachedSheetMeta.spreadsheetId === config.sheetId &&
    (!config.sheetTab || cachedSheetMeta.title === config.sheetTab)
  ) {
    return cachedSheetMeta;
  }

  const url = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}?fields=sheets.properties(sheetId,title)`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Failed to read spreadsheet metadata (${resp.status}): ${errText.slice(0, 300)}`);
  }

  const meta = await resp.json();
  const sheets = meta?.sheets || [];
  if (sheets.length === 0) {
    throw new Error("Spreadsheet has no worksheets");
  }

  const matched = config.sheetTab
    ? sheets.find((s) => s?.properties?.title === config.sheetTab)
    : sheets.find((s) => s?.properties?.title && s.properties.title !== QUOTA_SHEET_TAB) ||
      sheets[0];

  if (!matched?.properties?.title) {
    throw new Error(`Worksheet "${config.sheetTab}" not found`);
  }

  cachedSheetMeta = {
    spreadsheetId: config.sheetId,
    title: matched.properties.title,
    gid: Number(matched.properties.sheetId),
  };
  return cachedSheetMeta;
}

async function resolveSheetTabName(config, token) {
  const meta = await resolveSheetMeta(config, token);
  return meta.title;
}

async function ensureSheetHeader(config, token, tabName) {
  if (headerVerifiedForTab === tabName) return;

  const range = encodeURIComponent(`${quoteTabName(tabName)}!A1:G1`);
  const checkUrl = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}/values/${range}`;
  const checkResp = await fetch(checkUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!checkResp.ok) {
    const errText = await checkResp.text();
    throw new Error(`Failed to inspect header row (${checkResp.status}): ${errText.slice(0, 300)}`);
  }

  const data = await checkResp.json();
  const existingRow = data?.values?.[0];
  if (!existingRow || existingRow.length === 0) {
    const writeUrl = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}/values/${range}?valueInputOption=RAW`;
    const writeResp = await fetch(writeUrl, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ values: [SHEET_HEADERS] }),
    });

    if (!writeResp.ok) {
      const errText = await writeResp.text();
      throw new Error(`Failed to write header row (${writeResp.status}): ${errText.slice(0, 300)}`);
    }
  }

  headerVerifiedForTab = tabName;
}

/**
 * Convert raw Google Sheet rows into safe public registration records.
 * Notice: raw phone is NEVER included — only maskedPhone is returned.
 */
export function mapSheetRowsToPublicRecords(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  // Skip header row if Row 1 looks like column titles
  const firstCell = String(rows[0]?.[0] ?? "").trim().toLowerCase();
  const secondCell = String(rows[0]?.[1] ?? "").trim();
  const hasHeader =
    firstCell.includes("เวลา") ||
    firstCell.includes("timestamp") ||
    secondCell.includes("ชื่อ");

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const records = [];

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i] || [];
    const timestamp = cleanText(String(row[0] ?? ""), 60);
    const fullName = cleanText(String(row[1] ?? ""), 120);
    const department = cleanText(String(row[2] ?? ""), 120);
    const gender = normalizeGender(String(row[3] ?? ""));
    const maskedPhone = maskPhone(String(row[4] ?? ""));
    const { sports, sportChoices } = parseSportsWithChoicesCell(row[5]);

    if (!fullName && sports.length === 0) continue;

    records.push({
      id: `row-${i + 2}`,
      timestamp,
      fullName,
      department: department || "-",
      gender,
      maskedPhone,
      sports,
      sportChoices,
      sportCount: sports.length,
    });
  }

  // Latest registration first
  return records.reverse();
}

export function formatPhoneDisplay(raw) {
  const digits = normalizePhoneDigits(raw);
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 9) {
    return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`;
  }
  return cleanText(String(raw ?? ""), 30) || "-";
}

/**
 * Admin-only mapper: includes unmasked phone number for authorized staff.
 * MUST ONLY be called after verified admin authentication.
 */
export function mapSheetRowsToAdminRecords(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const firstCell = String(rows[0]?.[0] ?? "").trim().toLowerCase();
  const secondCell = String(rows[0]?.[1] ?? "").trim();
  const hasHeader =
    firstCell.includes("เวลา") ||
    firstCell.includes("timestamp") ||
    secondCell.includes("ชื่อ");

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const records = [];

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i] || [];
    const rowNumber = hasHeader ? i + 2 : i + 1;
    const timestamp = cleanText(String(row[0] ?? ""), 60);
    const fullName = cleanText(String(row[1] ?? ""), 120);
    const department = cleanText(String(row[2] ?? ""), 120);
    const gender = normalizeGender(String(row[3] ?? ""));
    const rawPhone = String(row[4] ?? "");
    const phoneDigits = normalizePhoneDigits(rawPhone);
    const phone = formatPhoneDisplay(rawPhone);
    const maskedPhone = maskPhone(rawPhone);
    const { sports, sportChoices } = parseSportsWithChoicesCell(row[5]);

    if (!fullName && sports.length === 0) continue;

    records.push({
      id: `row-${rowNumber}`,
      rowNumber,
      timestamp,
      fullName,
      department: department || "-",
      gender,
      phone,
      phoneDigits,
      maskedPhone,
      sports,
      sportChoices,
      sportCount: sports.length,
    });
  }

  return records.reverse();
}

export async function fetchRegistrationsFromSheet(config) {
  const token = await getAccessToken(config);
  const tabName = await resolveSheetTabName(config, token);
  const range = encodeURIComponent(`${quoteTabName(tabName)}!A:G`);
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}/values/${range}?majorDimension=ROWS`;

  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Failed to read Google Sheet (${resp.status}): ${errText.slice(0, 300)}`);
  }

  const data = await resp.json();
  return mapSheetRowsToPublicRecords(data.values || []);
}

export async function fetchAdminRegistrationsFromSheet(config) {
  const token = await getAccessToken(config);
  const tabName = await resolveSheetTabName(config, token);
  const range = encodeURIComponent(`${quoteTabName(tabName)}!A:G`);
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}/values/${range}?majorDimension=ROWS`;

  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Failed to read Google Sheet (${resp.status}): ${errText.slice(0, 300)}`);
  }

  const data = await resp.json();
  return mapSheetRowsToAdminRecords(data.values || []);
}

export async function appendRegistrationToSheet(config, record) {
  const token = await getAccessToken(config);
  const tabName = await resolveSheetTabName(config, token);
  await ensureSheetHeader(config, token, tabName);

  const range = encodeURIComponent(`${quoteTabName(tabName)}!A:G`);
  const url =
    `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}/values/${range}:append` +
    `?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;

  const formattedSports = record.sports
    .map((sp) => formatSportCellEntry(sp, record.sportChoices?.[sp]))
    .join(", ");

  const rowValues = [
    sanitizeForSheet(record.timestamp),
    sanitizeForSheet(record.fullName),
    sanitizeForSheet(record.department),
    sanitizeForSheet(record.gender),
    sanitizeForSheet(record.phone), // Full phone safely stored only inside private Google Sheet
    sanitizeForSheet(formattedSports),
    String(record.sports.length),
  ];

  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: [rowValues] }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Failed to append to Google Sheet (${resp.status}): ${errText.slice(0, 300)}`);
  }

  return resp.json();
}

async function verifyRowMatches(config, token, tabName, rowNumber, expectedTimestamp, expectedFullName) {
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    const err = new Error("หมายเลขแถวไม่ถูกต้อง");
    err.statusCode = 400;
    throw err;
  }

  const range = encodeURIComponent(`${quoteTabName(tabName)}!A${rowNumber}:G${rowNumber}`);
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}/values/${range}`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Failed to read target row (${resp.status}): ${errText.slice(0, 300)}`);
  }

  const data = await resp.json();
  const row = data?.values?.[0];
  if (!row || row.length === 0) {
    const err = new Error("ไม่พบแถวข้อมูลดังกล่าว อาจถูกลบไปแล้ว กรุณากดรีเฟรช");
    err.statusCode = 409;
    throw err;
  }

  const actualTs = cleanText(String(row[0] ?? ""), 60);
  const actualName = cleanText(String(row[1] ?? ""), 120);

  if (
    (expectedTimestamp && actualTs !== cleanText(expectedTimestamp, 60)) ||
    (expectedFullName && actualName !== cleanText(expectedFullName, 120))
  ) {
    const err = new Error("ข้อมูลมีการเปลี่ยนแปลงระหว่างทำรายการ กรุณากดรีเฟรชแล้วลองใหม่");
    err.statusCode = 409;
    throw err;
  }

  return { actualTs, actualName };
}

export async function updateRegistrationInSheet(config, {
  rowNumber,
  expectedTimestamp,
  expectedFullName,
  record,
}) {
  const token = await getAccessToken(config);
  const { title: tabName } = await resolveSheetMeta(config, token);
  const { actualTs } = await verifyRowMatches(
    config,
    token,
    tabName,
    rowNumber,
    expectedTimestamp,
    expectedFullName,
  );

  const range = encodeURIComponent(`${quoteTabName(tabName)}!A${rowNumber}:G${rowNumber}`);
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}/values/${range}?valueInputOption=RAW`;

  const formattedSports = record.sports
    .map((sp) => formatSportCellEntry(sp, record.sportChoices?.[sp]))
    .join(", ");

  const rowValues = [
    sanitizeForSheet(actualTs || record.timestamp),
    sanitizeForSheet(record.fullName),
    sanitizeForSheet(record.department),
    sanitizeForSheet(record.gender),
    sanitizeForSheet(record.phone),
    sanitizeForSheet(formattedSports),
    String(record.sports.length),
  ];

  const resp = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: [rowValues] }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Failed to update Google Sheet row (${resp.status}): ${errText.slice(0, 300)}`);
  }

  return { timestamp: actualTs || record.timestamp };
}

export function buildDescendingDeleteRanges(rowNumbers) {
  if (!Array.isArray(rowNumbers) || rowNumbers.length === 0) {
    const err = new Error("กรุณาเลือกรายการที่ต้องการลบอย่างน้อย 1 รายการ");
    err.statusCode = 400;
    throw err;
  }

  const uniqueSet = new Set();
  for (const raw of rowNumbers) {
    const num = Number(raw);
    if (!Number.isInteger(num) || num < 2) {
      const err = new Error("หมายเลขแถวไม่ถูกต้อง");
      err.statusCode = 400;
      throw err;
    }
    uniqueSet.add(num);
  }

  // Sort strictly descending so deleting higher rows never shifts lower row indices
  const sortedDesc = [...uniqueSet].sort((a, b) => b - a);
  const ranges = [];

  for (const rowNum of sortedDesc) {
    const prev = ranges[ranges.length - 1];
    // Contiguous descending row: rowNum === prev.startIndex (since prev.startIndex is 0-based of prev lowest row)
    if (prev && rowNum === prev.startIndex) {
      prev.startIndex = rowNum - 1;
    } else {
      ranges.push({
        startIndex: rowNum - 1,
        endIndex: rowNum,
      });
    }
  }

  return ranges;
}

export async function deleteRegistrationFromSheet(config, {
  rowNumber,
  expectedTimestamp,
  expectedFullName,
}) {
  await deleteRegistrationsFromSheet(config, [
    { rowNumber, expectedTimestamp, expectedFullName },
  ]);
  return { deletedRowNumber: rowNumber };
}

export async function deleteRegistrationsFromSheet(config, items) {
  if (!Array.isArray(items) || items.length === 0) {
    const err = new Error("กรุณาเลือกรายการที่ต้องการลบอย่างน้อย 1 รายการ");
    err.statusCode = 400;
    throw err;
  }

  // Deduplicate by rowNumber while preserving first expectations
  const uniqueMap = new Map();
  for (const item of items) {
    const rowNumber = Number(item?.rowNumber);
    if (!Number.isInteger(rowNumber) || rowNumber < 2) {
      const err = new Error("หมายเลขแถวไม่ถูกต้อง");
      err.statusCode = 400;
      throw err;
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
  const token = await getAccessToken(config);
  const { title: tabName, gid } = await resolveSheetMeta(config, token);

  // Read A:B once to atomically verify ALL target rows before deleting any row
  const maxRow = Math.max(...targets.map((t) => t.rowNumber));
  const checkRange = encodeURIComponent(`${quoteTabName(tabName)}!A1:B${maxRow}`);
  const checkUrl = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}/values/${checkRange}?majorDimension=ROWS`;
  const checkResp = await fetch(checkUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!checkResp.ok) {
    const errText = await checkResp.text();
    throw new Error(`Failed to inspect target rows (${checkResp.status}): ${errText.slice(0, 300)}`);
  }

  const checkData = await checkResp.json();
  const sheetRows = checkData?.values || [];

  for (const target of targets) {
    const row = sheetRows[target.rowNumber - 1];
    if (!row || row.length === 0) {
      const err = new Error("ไม่พบแถวข้อมูลบางรายการ อาจถูกลบไปแล้ว กรุณากดรีเฟรช");
      err.statusCode = 409;
      throw err;
    }
    const actualTs = cleanText(String(row[0] ?? ""), 60);
    const actualName = cleanText(String(row[1] ?? ""), 120);
    if (
      (target.expectedTimestamp && actualTs !== cleanText(target.expectedTimestamp, 60)) ||
      (target.expectedFullName && actualName !== cleanText(target.expectedFullName, 120))
    ) {
      const err = new Error("ข้อมูลมีการเปลี่ยนแปลงระหว่างทำรายการ กรุณากดรีเฟรชแล้วลองใหม่");
      err.statusCode = 409;
      throw err;
    }
  }

  const deleteRanges = buildDescendingDeleteRanges(targets.map((t) => t.rowNumber));
  const requests = deleteRanges.map((range) => ({
    deleteDimension: {
      range: {
        sheetId: gid,
        dimension: "ROWS",
        startIndex: range.startIndex,
        endIndex: range.endIndex,
      },
    },
  }));

  const url = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}:batchUpdate`;
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ requests }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Failed to delete Google Sheet rows (${resp.status}): ${errText.slice(0, 300)}`);
  }

  return {
    deletedRowNumbers: targets.map((t) => t.rowNumber).sort((a, b) => b - a),
    deletedCount: targets.length,
  };
}

/**
 * Fetch sport quotas from dedicated `SportQuotas` worksheet tab inside the same spreadsheet.
 * Falls back gracefully to DEFAULT_SPORT_QUOTAS if the tab has not been created yet.
 */
export async function fetchQuotasFromSheet(config) {
  const token = await getAccessToken(config);
  const range = encodeURIComponent(`${quoteTabName(QUOTA_SHEET_TAB)}!A1:J20`);
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}/values/${range}?majorDimension=ROWS`;

  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (resp.status === 400 || resp.status === 404) {
    // Tab does not exist yet — use default quotas without mutating the sheet on read
    return cloneDefaultQuotas();
  }

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Failed to read SportQuotas (${resp.status}): ${errText.slice(0, 300)}`);
  }

  const data = await resp.json();
  return parseQuotaSheetRows(data.values || []);
}

async function ensureQuotaSheetExists(config, token) {
  const metaUrl = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}?fields=sheets.properties(sheetId,title)`;
  const metaResp = await fetch(metaUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!metaResp.ok) {
    const errText = await metaResp.text();
    throw new Error(`Failed to inspect spreadsheet tabs (${metaResp.status}): ${errText.slice(0, 300)}`);
  }

  const meta = await metaResp.json();
  const exists = (meta?.sheets || []).some((s) => s?.properties?.title === QUOTA_SHEET_TAB);
  if (exists) return;

  const createUrl = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}:batchUpdate`;
  const createResp = await fetch(createUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      requests: [
        {
          addSheet: {
            properties: {
              title: QUOTA_SHEET_TAB,
            },
          },
        },
      ],
    }),
  });

  if (!createResp.ok) {
    const errText = await createResp.text();
    // Ignore already-exists race condition if two requests created it simultaneously
    if (!errText.includes("already exists")) {
      throw new Error(`Failed to create SportQuotas tab (${createResp.status}): ${errText.slice(0, 300)}`);
    }
  }
}

export async function saveQuotasToSheet(config, quotasMap) {
  const normalized = normalizeQuotasMap(quotasMap);
  const token = await getAccessToken(config);
  await ensureQuotaSheetExists(config, token);

  const rows = serializeQuotasToSheetRows(normalized);
  const range = encodeURIComponent(`${quoteTabName(QUOTA_SHEET_TAB)}!A1:J${rows.length}`);
  const writeUrl = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}/values/${range}?valueInputOption=RAW`;

  const resp = await fetch(writeUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: rows }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Failed to write SportQuotas (${resp.status}): ${errText.slice(0, 300)}`);
  }

  return normalized;
}

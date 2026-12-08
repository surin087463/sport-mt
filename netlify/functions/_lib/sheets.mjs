import crypto from "node:crypto";
import { SHEET_HEADERS } from "./constants.mjs";
import {
  cleanText,
  maskPhone,
  normalizeGender,
  normalizePhoneDigits,
  parseSportsCell,
  sanitizeForSheet,
} from "./validation.mjs";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

let cachedAccessToken = null;
let tokenExpiresAt = 0;
let cachedTabName = null;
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

async function resolveSheetTabName(config, token) {
  if (config.sheetTab) return config.sheetTab;
  if (cachedTabName) return cachedTabName;

  const url = `${SHEETS_API_BASE}/${encodeURIComponent(config.sheetId)}?fields=sheets.properties.title`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Failed to read spreadsheet metadata (${resp.status}): ${errText.slice(0, 300)}`);
  }

  const meta = await resp.json();
  const firstTitle = meta?.sheets?.[0]?.properties?.title;
  if (!firstTitle) {
    throw new Error("Spreadsheet has no worksheets");
  }
  cachedTabName = firstTitle;
  return cachedTabName;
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
    const sports = parseSportsCell(row[5]);

    if (!fullName && sports.length === 0) continue;

    records.push({
      id: `row-${i + 2}`,
      timestamp,
      fullName,
      department: department || "-",
      gender,
      maskedPhone,
      sports,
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
    const timestamp = cleanText(String(row[0] ?? ""), 60);
    const fullName = cleanText(String(row[1] ?? ""), 120);
    const department = cleanText(String(row[2] ?? ""), 120);
    const gender = normalizeGender(String(row[3] ?? ""));
    const rawPhone = String(row[4] ?? "");
    const phoneDigits = normalizePhoneDigits(rawPhone);
    const phone = formatPhoneDisplay(rawPhone);
    const maskedPhone = maskPhone(rawPhone);
    const sports = parseSportsCell(row[5]);

    if (!fullName && sports.length === 0) continue;

    records.push({
      id: `row-${i + 2}`,
      timestamp,
      fullName,
      department: department || "-",
      gender,
      phone,
      phoneDigits,
      maskedPhone,
      sports,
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

  const rowValues = [
    sanitizeForSheet(record.timestamp),
    sanitizeForSheet(record.fullName),
    sanitizeForSheet(record.department),
    sanitizeForSheet(record.gender),
    sanitizeForSheet(record.phone), // Full phone safely stored only inside private Google Sheet
    sanitizeForSheet(record.sports.join(", ")),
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

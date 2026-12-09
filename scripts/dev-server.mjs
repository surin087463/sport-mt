import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import portalHandler from "../netlify/functions/portal-a1376fe06d02.mjs";
import registrationsHandler from "../netlify/functions/registrations.mjs";
import { PORTAL_API_SLUG, PORTAL_PAGE_SLUG } from "../netlify/functions/_lib/constants.mjs";
import { getGoogleConfig } from "../netlify/functions/_lib/sheets.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const PORT = Number(process.env.PORT || 8888);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

export function loadDotEnv() {
  if (process.env.SKIP_DOTENV === "1") return;
  const envPath = path.join(ROOT_DIR, ".env");
  if (!fs.existsSync(envPath)) return;
  if (typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
    return;
  }
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

async function handleApi(req, res, fnHandler) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;

  const url = `http://localhost:${PORT}${req.url}`;
  const webRequest = new Request(url, {
    method: req.method,
    headers: req.headers,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
  });

  const webResponse = await fnHandler(webRequest);
  res.writeHead(webResponse.status, Object.fromEntries(webResponse.headers.entries()));
  const respBuf = Buffer.from(await webResponse.arrayBuffer());
  res.end(respBuf);
}

function serveStatic(req, res) {
  const reqUrl = new URL(req.url, `http://localhost:${PORT}`);
  let relPath = decodeURIComponent(reqUrl.pathname);
  if (relPath === "/") relPath = "/index.html";
  if (relPath === `/${PORTAL_PAGE_SLUG}` || relPath === `/${PORTAL_PAGE_SLUG}/`) {
    relPath = `/${PORTAL_PAGE_SLUG}.html`;
  }

  const fullPath = path.resolve(PUBLIC_DIR, `.${relPath}`);
  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }

  const ext = path.extname(fullPath).toLowerCase();
  const headers = { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" };
  if (relPath.startsWith(`/${PORTAL_PAGE_SLUG}`) || relPath.startsWith(`/${PORTAL_API_SLUG}`)) {
    headers["X-Robots-Tag"] = "noindex, nofollow";
    headers["Cache-Control"] = "no-store";
    headers["Referrer-Policy"] = "no-referrer";
  }
  res.writeHead(200, headers);
  fs.createReadStream(fullPath).pipe(res);
}

export function createDevServer({ loadEnv = false } = {}) {
  if (loadEnv) loadDotEnv();
  return http.createServer(async (req, res) => {
    try {
      if (
        req.url.startsWith(`/api/${PORTAL_API_SLUG}`) ||
        req.url.startsWith(`/.netlify/functions/${PORTAL_API_SLUG}`)
      ) {
        await handleApi(req, res, portalHandler);
        return;
      }
      if (
        req.url.startsWith("/api/registrations") ||
        req.url.startsWith("/.netlify/functions/registrations")
      ) {
        await handleApi(req, res, registrationsHandler);
        return;
      }
      serveStatic(req, res);
    } catch (err) {
      console.error("[dev-server error]", err);
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: "Internal Server Error" }));
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createDevServer({ loadEnv: true });
  server.listen(PORT, "127.0.0.1", () => {
    const mode = getGoogleConfig().configured
      ? "LIVE (Google Sheets)"
      : "DEMO (ยังไม่ตั้งค่า .env จริง)";
    console.log(`🔥 ระบบแสวงหานักกีฬาฮาเฮทีมสีแดง running at http://localhost:${PORT}`);
    console.log(`📊 Mode: ${mode}`);
  });
}

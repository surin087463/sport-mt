import { fetchRegistrationsFromSheet, getGoogleConfig } from "../netlify/functions/_lib/sheets.mjs";
import { loadDotEnv } from "./dev-server.mjs";

loadDotEnv();
const cfg = getGoogleConfig();

if (!cfg.configured) {
  console.error("❌ ยังไม่ได้ตั้งค่า .env จริง (พบค่าว่างหรือค่าตัวอย่าง)");
  process.exit(1);
}

try {
  const rows = await fetchRegistrationsFromSheet(cfg);
  console.log(`✅ เชื่อมต่อ Google Sheet สำเร็จ! (อ่านพบข้อมูล ${rows.length} รายการ)`);
} catch (err) {
  console.error("❌ เชื่อมต่อ Google Sheet ไม่สำเร็จ:");
  console.error(err.message);
  if (String(err.message).includes("PERMISSION_DENIED") || String(err.message).includes("(403)")) {
    console.error(
      "\n👉 วิธีแก้: เปิดไฟล์ Google Sheet -> กด Share (แชร์) -> เพิ่มอีเมล GOOGLE_SERVICE_ACCOUNT_EMAIL ให้สิทธิ์เป็น Editor -> กด Send",
    );
  }
  process.exit(1);
}

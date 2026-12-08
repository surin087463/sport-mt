# คู่มือเชื่อมต่อ Google Sheets และ Deploy บน Netlify (ไม่ใช้ GAS)

โปรเจกต์นี้เชื่อมต่อ **Google Sheets API v4** ผ่าน **Netlify Functions** ด้วย **Google Service Account** ทำให้:
- Google Sheet ตั้งเป็น **Private 100%** (ไม่ต้องเปิด Public ให้คนนอกดู)
- เบอร์โทรจริงถูกเก็บเฉพาะใน Google Sheet ส่วนหน้า Dashboard สาธารณะจะแสดงแบบ Mask (`08x-xxx-1234`) ตั้งแต่ฝั่ง Server
- ไม่ต้องใช้ Google Apps Script (GAS) และไม่มีแพ็กเกจ npm หนักๆ

---

## ขั้นตอนที่ 1: สร้าง Google Service Account (ทำครั้งเดียว ~5 นาที)

1. เข้าไปที่ [Google Cloud Console](https://console.cloud.google.com/) และสร้าง Project ใหม่ (เช่น `wuh-moonfire-sport`)
2. ไปที่เมนู **APIs & Services → Library** ค้นหา **`Google Sheets API`** แล้วกด **Enable**
3. ไปที่เมนู **IAM & Admin → Service Accounts** กด **Create Service Account**
   - ตั้งชื่อ เช่น `sport-registration-bot` แล้วกด **Create and Continue** → **Done**
4. คลิกเข้าไปที่ Service Account ที่สร้าง → แท็บ **Keys** → กด **Add Key → Create new key** → เลือก **JSON** → กด **Create**
5. เปิดไฟล์ `.json` ที่ดาวน์โหลดมา เตรียมค่า 2 ค่านี้ไว้:
   - `client_email` (เช่น `sport-registration-bot@xxx.iam.gserviceaccount.com`)
   - `private_key` (ข้อความที่ขึ้นต้นด้วย `-----BEGIN PRIVATE KEY-----`)

---

## ขั้นตอนที่ 2: เตรียม Google Sheet และแชร์ให้ Service Account

1. สร้าง Google Sheet ใหม่ (หรือเปิด Sheet เดิมที่มีอยู่แล้ว)
2. กดปุ่ม **Share (แชร์)** มุมขวาบน → วางอีเมล `client_email` ของ Service Account → เลือกสิทธิ์เป็น **Editor** → กด **Send**
   - *หมายเหตุ: ตัว Google Sheet ยังคงตั้งเป็น **Restricted (จำกัดสิทธิ์)** ได้ตามปกติ ไม่ต้องเปิดสาธารณะ*
3. คัดลอก **Spreadsheet ID** จาก URL ของ Google Sheet:
   ```text
   https://docs.google.com/spreadsheets/d/THIS_IS_YOUR_GOOGLE_SHEET_ID/edit
   ```
4. ไม่ต้องสร้างหัวตารางเองก็ได้ — เมื่อมีการสมัครครั้งแรก ระบบจะสร้างแถวหัวตารางให้อัตโนมัติ (`เวลาที่สมัคร | ชื่อ - สกุล | แผนก | เพศ | เบอร์โทร | กีฬาที่สมัคร | จำนวนกีฬา`) และตรวจชื่อแท็บแรกให้อัตโนมัติ (รองรับทั้ง `Sheet1` และ `แผ่น1`)

---

## ขั้นตอนที่ 3: ตั้งค่าและ Deploy บน Netlify

1. อัปโหลดโฟลเดอร์โปรเจกต์ขึ้น GitHub (ห้ามอัปโหลดไฟล์ `.env` หรือไฟล์ JSON Key) แล้วเชื่อม Repo กับ [Netlify](https://app.netlify.com/)
   - **Publish directory:** `public`
   - **Functions directory:** `netlify/functions`
   - **Build command:** เว้นว่างได้ (ไฟล์ `netlify.toml` ตั้งค่าไว้ให้ครบแล้ว)
2. ไปที่ **Site configuration → Environment variables** เพิ่มตัวแปร 3 ตัว:

| Key | Value |
| :--- | :--- |
| `GOOGLE_SHEET_ID` | Spreadsheet ID จากขั้นตอนที่ 2 |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `client_email` จากไฟล์ JSON |
| `GOOGLE_PRIVATE_KEY` | `private_key` จากไฟล์ JSON (วางทั้งชุดรวม `-----BEGIN PRIVATE KEY-----` ได้เลย) |
| `ADMIN_PASSWORD` | รหัสผ่านสำหรับเข้าหน้าผู้ดูแลระบบ (URL แบบเข้ารหัส `/mfe-3af6f41e6d8f8bb1b6d5`) เพื่อจัดการโควต้ากีฬา ดูรายชื่อพร้อมเบอร์โทรเต็ม และส่งออกรายงาน (แนะนำให้ติ๊ก Contains secret values) |

3. กด **Deploys → Trigger deploy → Clear cache and deploy site**
4. เปิดหน้าเว็บ — แถบสีเหลือง "โหมดตัวอย่าง" จะหายไปอัตโนมัติ และสถานะ Dashboard จะเปลี่ยนเป็น **เชื่อมต่อ Google Sheet แบบ Realtime**

---

## การทดสอบบนเครื่องก่อน Deploy

```powershell
# 1. ทดสอบ Unit Tests & API Tests
node --test tests/*.test.mjs

# 2. รันเว็บทดสอบบนเครื่อง (Demo Mode หรือสร้างไฟล์ .env จาก .env.example เพื่อต่อ Sheet จริง)
node scripts/dev-server.mjs
```
จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:8888`

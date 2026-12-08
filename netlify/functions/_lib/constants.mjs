export const GENDERS = ["ชาย", "หญิง"];

export const SPORTS = [
  {
    id: "tug-of-war",
    number: 1,
    name: "กระชากสายฟ้า พันธนาการมนต์ตรา (ชักเย่อ)",
    shortName: "ชักเย่อ",
    themeTitle: "กระชากสายฟ้า พันธนาการมนต์ตรา",
    accent: "#2563EB",
    image: "/assets/sport-1.webp",
  },
  {
    id: "eating-relay",
    number: 2,
    name: "กลืนกินคำสาป ปราบพ่อมดมืด (กินวิบาก)",
    shortName: "กินวิบาก",
    themeTitle: "กลืนกินคำสาป ปราบพ่อมดมืด",
    accent: "#16A34A",
    image: "/assets/sport-2.webp",
  },
  {
    id: "three-legged",
    number: 3,
    name: "มนต์ตราขัดขา (วิ่งสามขา)",
    shortName: "วิ่งสามขา",
    themeTitle: "มนต์ตราขัดขา",
    accent: "#DC2626",
    image: "/assets/sport-3.webp",
  },
  {
    id: "eggplant-golf",
    number: 4,
    name: "มนต์ตราเอวเด้ง (มะเขือตีกอล์ฟ)",
    shortName: "มะเขือตีกอล์ฟ",
    themeTitle: "มนต์ตราเอวเด้ง",
    accent: "#D97706",
    image: "/assets/sport-4.webp",
  },
];

export const SPORT_NAMES = SPORTS.map((s) => s.name);

// Normalize legacy strings from the original Google Form into canonical sport names
export const SPORT_ALIASES = {
  "กระชากสายฟ้าพันธนาการมนต์ตรา (ชักเย่อ)": SPORTS[0].name,
  "กระชากสายฟ้า พันธนาการมนต์ตรา (ชักเย่อ)": SPORTS[0].name,
  "กลืนคำสาปปราบพ่อมดมืด (กินวิบาก)": SPORTS[1].name,
  "กลืนกินคำสาป ปราบพ่อมดมืด (กินวิบาก)": SPORTS[1].name,
  "มนต์ตราขัดขา (วิ่งสามขา)": SPORTS[2].name,
  "มนต์ตราเอวเด้ง (มะเขือตีกอล์ฟ)": SPORTS[3].name,
};

export const SHEET_HEADERS = [
  "เวลาที่สมัคร",
  "ชื่อ - สกุล",
  "แผนก",
  "เพศ",
  "เบอร์โทร",
  "กีฬาที่สมัคร",
  "จำนวนกีฬา",
];

// Encoded staff portal paths (must never contain the word "admin")
export const PORTAL_PAGE_SLUG = "mfe-3af6f41e6d8f8bb1b6d5";
export const PORTAL_API_SLUG = "portal-a1376fe06d02";
export const PORTAL_PAGE_PATH = `/${PORTAL_PAGE_SLUG}`;
export const PORTAL_API_PATH = `/api/${PORTAL_API_SLUG}`;

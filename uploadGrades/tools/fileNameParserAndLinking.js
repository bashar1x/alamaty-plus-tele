
import fs from "fs/promises";
import path from "path";

// ============================================================
// 1) تطبيع النص العربي
// ============================================================
function normalizeArabic(text) {
  if (!text) return "";
  return text
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[\[\]{}()<>«»"'`~!@#$%^&*_+=|\\\/:;,.?؟،؛…–—ـ\-]/g, " ")
    .replace(/[^\u0600-\u06FF\u0750-\u077F\u08A0-\u08FFA-Za-z0-9\s]/g, " ")
    .replace(/\s+/g, "")
    .trim();
}

// ============================================================
// 2) تحويل الأرقام العربية + استخراج السنة
// ============================================================
function arabicToEnglishDigits(str) {
  if (!str) return str;
  const ar = "٠١٢٣٤٥٦٧٨٩";
  const en = "0123456789";
  return str.replace(/[٠-٩]/g, d => en[ar.indexOf(d)]);
}

function extractYear(text) {
  if (!text) return null;
  const cleaned = arabicToEnglishDigits(text.trim());
  const m = cleaned.match(/س\s*(\d+)/);
  if (m) return parseInt(m[1], 10);
  const n = cleaned.match(/(\d+)/);
  if (n) return parseInt(n[1], 10);
  return null;
}

// ============================================================
// 3) تحميل ملفات الإعداد
// ============================================================
let _cache = null;

async function loadConfig() {
  if (_cache) return _cache;

  const configDir = path.resolve(process.cwd(), "config");
  const adminsPath = path.join(configDir, "admins.json");
  const collegesPath = path.join(configDir, "collegesData.json");

  const [adminsRaw, collegesRaw] = await Promise.all([
    fs.readFile(adminsPath, "utf-8"),
    fs.readFile(collegesPath, "utf-8"),
  ]);

  _cache = {
    basicInfoData: JSON.parse(adminsRaw),
    coursesData: JSON.parse(collegesRaw),
  };

  return _cache;
}

// ============================================================
// 4) البحث في الإعداد
// ============================================================

// ابحث عن الفرع بالاسم
function findBranchByName(basicInfoData, branchName) {
  if (!branchName) return null;
  const target = normalizeArabic(branchName);
  for (const item of basicInfoData) {
    if (item.branch && normalizeArabic(item.branch) === target) return item;
  }
  return null;
}

// ابحث عن مواد الفرع
function findBranchCourses(coursesData, basicInfo) {
  if (!basicInfo) return null;
  for (const group of coursesData) {
    const [gCollege, gBranch] = (group.key || "").split("/");
    if (gCollege === basicInfo.college_id && gBranch === basicInfo.branch_id) {
      return group.courses || [];
    }
  }
  return null;
}

function findCourseByName(yearCourses, nameFromFile) {
  if (!yearCourses || !nameFromFile) return null;
  const target = normalizeArabic(nameFromFile);
  for (const c of yearCourses) {
    if (normalizeArabic(c.name) === target) return c;
  }
  return null;
}

// ============================================================
// 5) الدالة الرئيسية
// ============================================================
export default async function fileNameParserAndLinking(fileName) {
  // ---------- تحليل اسم الملف ----------
  const baseName = fileName.replace(/\.[^.]+$/, "");

  const parts = baseName.split(/\s*ـ\s*/).map(p => p.trim()).filter(Boolean);

  // في حال حدث خطأ في احد المراحل يجب ارسال مع الخطئ اكبر كمية من البيانات عن المادة والفرع والكلية والجامعة لتسهيل عملية الربط اليدوي
  if (parts.length < 3) {
    return {
      ok: false,
      error: "تنسيق اسم الملف غير صحيح (يجب 3 أجزاء مفصولة بـ ـ)",
      raw: baseName,
    };
  }

  const year = extractYear(parts[0]);
  const courseName = parts[1];
  const branchName = parts[2];

  if (year === null) {
    return {
      ok: false,
      error: `تعذّر استخراج السنة من: "${parts[0]}"`,
      raw: baseName,
    };
  }

  // ---------- تحميل الإعداد ----------
  let basicInfoData, coursesData;
  try {
    const cfg = await loadConfig();
    basicInfoData = cfg.basicInfoData;
    coursesData = cfg.coursesData;
  } catch (err) {
    return {
      ok: false,
      error: `فشل تحميل ملفات الإعداد: ${err.message}`,
      raw: baseName,
    };
  }

  // ---------- البحث عن الفرع ----------
  const basicInfo = findBranchByName(basicInfoData, branchName);
  if (!basicInfo) {
    return {
      ok: false,
      error: `الفرع غير موجود: "${branchName}"`,
      raw: baseName,
      year: year,
    };
  }

  // ---------- مواد الفرع ----------
  const branchCourses = findBranchCourses(coursesData, basicInfo);
  if (!branchCourses) {
    return {
      ok: false,
      error: `لا توجد مواد للفرع: "${basicInfo.branch}"`,
      raw: baseName,
      year: year,
      // بيانات الفرع والكلية والجامعة
      branch: basicInfo.branch,
      branch_id: basicInfo.branch_id,
      college: basicInfo.college,
      college_id: basicInfo.college_id,
      university: basicInfo.university,
      university_id: basicInfo.university_id,
      admin_info: basicInfo.admin_info,
    };
  }

  // ---------- مواد السنة ----------
  const yearCourses = branchCourses.filter(c => Number(c.year) === Number(year));
  if (yearCourses.length === 0) {
    return {
      ok: false,
      error: `لا توجد مواد للسنة ${year} في فرع "${basicInfo.branch}"`,
      raw: baseName,
      year: year,
      // بيانات الفرع والكلية والجامعة
      branch: basicInfo.branch,
      branch_id: basicInfo.branch_id,
      college: basicInfo.college,
      college_id: basicInfo.college_id,
      university: basicInfo.university,
      university_id: basicInfo.university_id,
      admin_info: basicInfo.admin_info,
    };
  }

  // ---------- المادة ----------
  const course = findCourseByName(yearCourses, courseName);
  if (!course) {
    return {
      ok: false,
      error: `المادة غير موجودة: ((${courseName})) سنة ${year}`,
      raw: baseName,
      year: year,
      // بيانات الفرع والكلية والجامعة
      branch: basicInfo.branch,
      branch_id: basicInfo.branch_id,
      college: basicInfo.college,
      college_id: basicInfo.college_id,
      university: basicInfo.university,
      university_id: basicInfo.university_id,
      admin_info: basicInfo.admin_info,
    };
  }

  // ---------- نجاح: بيانات جاهزة ----------
  return {
    ok: true,
    error: null,
    raw: baseName,

    // بيانات المادة
    subjectName: course.name,
    subjectID: course.subjectID,
    course_year: course.year,
    course_semester: course.semester,

    // بيانات الفرع والكلية والجامعة
    branch: basicInfo.branch,
    branch_id: basicInfo.branch_id,
    college: basicInfo.college,
    college_id: basicInfo.college_id,
    university: basicInfo.university,
    university_id: basicInfo.university_id,
    admin_info: basicInfo.admin_info,
  };
}
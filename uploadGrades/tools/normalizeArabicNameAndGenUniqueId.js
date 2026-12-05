/* ============================================
   توليد unique_id (مطابق لدالة الخادم)
   ============================================ */
export default function normalizeArabicNameAndGenUniqueId(input, student_id = 123) {
    if (!input || typeof input !== "string") return "";

    let name = input;

    // 0. تطبيع Unicode + إزالة المحارف غير المرئية
    name = name.normalize("NFKC");
    name = name.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "");

    // 1. إزالة التشكيل
    name = name.replace(/[\u064B-\u065F\u0670]/g, "");
    name = name.replace(/\u0640/g, "");
    name = name.replace(/\u0651/g, "");
    name = name.replace(/\u0652/g, "");

    // 2. توحيد الألف
    name = name.replace(/[أإآٱﺃﺇﺁ]/g, "ا");

    // 3. توحيد الهمزات
    name = name.replace(/[ؤ]/g, "و");
    name = name.replace(/[ئ]/g, "ي");

    // 4. التاء المربوطة
    name = name.replace(/ة/g, "ه");

    // 5. الياء والألف المقصورة
    name = name.replace(/[ىیﻯﻰ]/g, "ي");

    // 6. الكاف الفارسية
    name = name.replace(/[ک]/g, "ك");

    // 7. إزالة الأرقام
    name = name.replace(/[0-9٠-٩۰-۹]/g, "");

    // 8. إزالة الرموز
    name = name.replace(/[^\u0600-\u06FF0-9a-zA-Z\s]/g, "");

    // 9. توحيد المسافات
    name = name.replace(/[\s\u00A0\u2000-\u200B\u202F\u205F\u3000]+/g, " ");

    // 10. trim
    name = name.trim();

    // 11. دمج الكلمات ذات الحرف الواحد مع ما يليها
    name = name.replace(/(^| )(\S) (?=\S)/g, (m, p1, p2) => p1 + p2);

    // 12. دمج "عبد" مع الكلمة التي تليها
    name = name.replace(/(^| )عبد (?=\S)/g, (m, p1) => p1 + "عبد");

    // 13. الاحتفاظ بأول كلمة
    name = name.split(" ").slice(0, 1).join(" ");

    // 14. إلغاء المسافات
    name = name.replace(/\s+/g, "").trim();

    return `v1:${student_id}:${name}`.trim();
}
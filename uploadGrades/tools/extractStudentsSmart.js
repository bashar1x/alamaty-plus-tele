import * as cheerio from "cheerio";
import iconv from "iconv-lite";
import normalizeArabicNameAndGenUniqueId from "./normalizeArabicNameAndGenUniqueId.js";
const artColleges = ["ART", "LAW", "MBA"]; // الكليات التي النجاح فيها من 50

import fs from "fs";

export default async function extractStudentsSmart(
  info, filePath, fileName, fileId,
) {

  // تنظيف العلامة وتحويلها إلى رقم إذا أمكن
  const cleanGrade = (gradeText) => {
    if (!gradeText || gradeText === '') return gradeText;
    const cleaned = gradeText.replace(/[^\d.-]/g, '');
    if (!cleaned) return gradeText;
    const num = parseFloat(cleaned);
    return isNaN(num) ? gradeText : num;
  };

  const results = {
    fileId,
    fileName,
    admin_info: info.admin_info,
    university_id: info.university_id,
    university: info.university,
    college_id: info.college_id,
    college: info.college,
    branch: info.branch,
    branch_id: info.branch_id,
    subject: info.subjectName,
    subjectID: info.subjectID,
    course_year: info.course_year,
    course_semester: info.course_semester,
    studentsCount: 0,
    students: [],
  };

  const html = iconv.decode(filePath, "windows-1256");
  const $ = cheerio.load(html);



  // التابل الثاني دائمًا
  const tables = $("table");
  const studentsTable = tables.eq(1);

  // كل الصفوف مع تجاهل رأس الجدول
  const rows = studentsTable.find("tr").slice(1);

  if (!rows.length) return results.erorr = "❌ لم يتم العثور على أي صفوف في الجدول.";

  // تحديد عدد الأعمدة في أول TR
  const firstCells = $(rows[0]).find("td");
  const colCount = firstCells.length;

  // تحديد نوع الملف
  let mode = null;
  if (colCount % 3 === 0) mode = "final";      // رقم - اسم - علامة
  if (colCount % 5 === 0) mode = "workTheory"; // رقم - اسم - عملي - نظري - علامة
  if (!mode) {
    console.log("❌ لم يتم التعرف على نوع الملف: عدد الأعمدة =", colCount);
    return results.erorr = "❌ لم يتم التعرف على نوع الملف: عدد الأعمدة = ";
  }

  rows.each((_, row) => {
    const cells = $(row).find("td");
    const len = cells.length;

    if (mode === "final") {
      for (let i = 0; i < len; i += 3) {
        const student_id = $(cells[i]).text().trim();
        const name = $(cells[i + 1]).text().trim();
        const gradeText = $(cells[i + 2]).text().trim();

        const unique_id = normalizeArabicNameAndGenUniqueId(name, student_id);

        let grade = gradeText;
        let passed = false;

        const cleanedGrade = cleanGrade(gradeText);

        if (typeof cleanedGrade === 'number') {
          grade = cleanedGrade;
          passed = artColleges.includes(results.college_id) ? grade >= 50 : grade >= 60;
        }

        results.students.push({
          unique_id,
          student_id,
          name,
          grade,
          passed,
        });
      }
    }

    else if (mode === "workTheory") {
      for (let i = 0; i < len; i += 5) {
        const student_id = $(cells[i]).text().trim();
        const name = $(cells[i + 1]).text().trim();
        const work = $(cells[i + 2]).text().trim();
        const theory = $(cells[i + 3]).text().trim();
        const gradeText = $(cells[i + 4]).text().trim();

        const unique_id = normalizeArabicNameAndGenUniqueId(name, student_id);

        let grade = gradeText;
        let passed = false;

        const cleanedGrade = cleanGrade(gradeText);

        if (typeof cleanedGrade === 'number') {
          grade = cleanedGrade;
          passed = artColleges.includes(results.college_id) ? grade >= 50 : grade >= 60;
        }

        results.students.push({
          unique_id,
          student_id,
          name,
          work,
          theory,
          grade,
          passed,
        });
      }
    }

  });

  results.studentsCount = results.students.length;
  results.students.sort((a, b) => b.grade - a.grade);
  results.students.forEach((student, index) => {
    if (student.passed) student.rank = index + 1;
  });

  // fs.writeFileSync('gradesData.json', JSON.stringify(results, null, 2));
  return results;
}

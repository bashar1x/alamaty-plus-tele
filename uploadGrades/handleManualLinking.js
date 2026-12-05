import { allResults } from '../config/allResults.js';
import extractStudentsSmart from './tools/extractStudentsSmart.js';
import fs from 'fs/promises';
import path from 'path';

// ---- تحميل الإعدادات ----
let _cfgCache = null;
async function loadConfig() {
    if (_cfgCache) return _cfgCache;
    const dir = path.resolve(process.cwd(), 'config');
    const [a, c] = await Promise.all([
        fs.readFile(path.join(dir, 'admins.json'), 'utf-8'),
        fs.readFile(path.join(dir, 'collegesData.json'), 'utf-8'),
    ]);
    _cfgCache = { basicInfoData: JSON.parse(a), coursesData: JSON.parse(c) };
    return _cfgCache;
}

function findBranchCourses(coursesData, branch_id, college_id) {
    // مطابقة دقيقة أولاً
    for (const g of coursesData) {
        const [gc, gb] = (g.key || '').split('/');
        if (gb === branch_id && gc === college_id) return g.courses || [];
    }
    // fallback
    for (const g of coursesData) {
        const [, gb] = (g.key || '').split('/');
        if (gb === branch_id) return g.courses || [];
    }
    return [];
}

// ---- أزرار ----
function branchesKeyboard(basicInfoData) {
    const rows = basicInfoData.map((b, i) => ([{
        text: `${b.branch} — ${b.college}`,
        callback_data: `ml_branch:${i}`,
    }]));
    rows.push([{ text: '❌ إلغاء', callback_data: 'ml_cancel' }]);
    return { inline_keyboard: rows };
}

function yearsKeyboard() {
    const rows = [1, 2, 3, 4, 5, 6].map(y => ([{
        text: `السنة ${y}`, callback_data: `ml_year:${y}`,
    }]));
    rows.push([{ text: '↩️ رجوع للفروع', callback_data: 'ml_back_branch' }]);
    return { inline_keyboard: rows };
}

function coursesKeyboard(courses) {
    const rows = courses.map((c, i) => ([{
        text: `${c.name} (س${c.year}/${c.semester ?? '-'})`,
        callback_data: `ml_course:${i}`,
    }]));
    rows.push([{ text: '↩️ رجوع للسنوات', callback_data: 'ml_back_year' }]);
    return { inline_keyboard: rows };
}

// ---- كتابة الرسالة: نفس الشكل { info, filePath, fileName, fileId } ----
// مع إضافة _step و _year داخل info فقط عند الحاجة
function writeMessage(payload) {
    return JSON.stringify(payload, null, 2);
}

// ---- تحويل info إلى كائن info الناجح الكامل ----
function buildInfo(info) {
    return {
        ok: true,
        error: null,
        raw: info.raw,
        subjectName: info.subjectName,
        subjectID: info.subjectID,
        course_year: info.course_year,
        course_semester: info.course_semester,
        branch: info.branch,
        branch_id: info.branch_id,
        college: info.college,
        college_id: info.college_id,
        university: info.university,
        university_id: info.university_id,
        admin_info: info.admin_info,
    };
}

export default function handleManualLinking(bot) {
    bot.on('callback_query', async (query) => {

        const data = query.data || '';
        if (!data.startsWith('ml_') && data !== 'link_file') return;

        const msg = query.message;
        const chatId = msg.chat.id;
        const messageId = msg.message_id;

        if (chatId != process.env.ADMIN_CHAT_ID) return;

        // ---- قراءة JSON مباشرة ----
        let payload;
        try {
            payload = JSON.parse(msg.text);
        } catch {
            return bot.answerCallbackQuery(query.id, {
                text: 'تعذّر قراءة الحالة من الرسالة.', show_alert: true,
            });
        }
        const info = payload.info || {};
        const [action, arg] = data.split(':');
        const cfg = await loadConfig();

        try {
            // =====================================================
            // 1) بدء الربط اليدوي
            // =====================================================
            if (action === 'link_file') {
                await bot.answerCallbackQuery(query.id);

                // فرع + سنة → مواد مباشرة
                if (info.branch_id && info.year) {
                    const courses = findBranchCourses(
                        cfg.coursesData, info.branch_id, info.college_id
                    ).filter(c => Number(c.year) === Number(info.year));
                    if (courses.length === 0) {
                        return bot.answerCallbackQuery(query.id, {
                            text: `لا توجد مواد للسنة ${info.year} في هذا الفرع`,
                            show_alert: true,
                        });
                    }
                    info._step = 'select_course';
                    return bot.editMessageText(
                        writeMessage(payload),
                        {
                            chat_id: chatId, message_id: messageId,
                            reply_markup: coursesKeyboard(courses)
                        }
                    );
                }

                // فرع فقط → سنوات
                if (info.branch_id) {
                    info._step = 'select_year';
                    return bot.editMessageText(
                        writeMessage(payload),
                        {
                            chat_id: chatId, message_id: messageId,
                            reply_markup: yearsKeyboard()
                        }
                    );
                }

                // لا شيء → فروع
                info._step = 'select_branch';
                return bot.editMessageText(
                    writeMessage(payload),
                    {
                        chat_id: chatId, message_id: messageId,
                        reply_markup: branchesKeyboard(cfg.basicInfoData)
                    }
                );
            }

            // =====================================================
            // 2) اختيار فرع
            // =====================================================
            if (action === 'ml_branch') {
                const idx = parseInt(arg, 10);
                const b = cfg.basicInfoData[idx];
                if (!b) return bot.answerCallbackQuery(query.id, { text: 'فرع غير صالح' });

                info.branch = b.branch;
                info.branch_id = b.branch_id;
                info.college = b.college;
                info.college_id = b.college_id;
                info.university = b.university;
                info.university_id = b.university_id;
                info.admin_info = b.admin_info;
                info._step = 'select_year';

                await bot.answerCallbackQuery(query.id, { text: `تم: ${b.branch}` });
                return bot.editMessageText(
                    writeMessage(payload),
                    {
                        chat_id: chatId, message_id: messageId,
                        reply_markup: yearsKeyboard()
                    }
                );
            }

            // =====================================================
            // 3) اختيار سنة
            // =====================================================
            if (action === 'ml_year') {
                const year = parseInt(arg, 10);
                if (!info.branch_id) {
                    return bot.answerCallbackQuery(query.id, {
                        text: 'اختر الفرع أولاً', show_alert: true
                    });
                }
                const courses = findBranchCourses(
                    cfg.coursesData, info.branch_id, info.college_id
                ).filter(c => Number(c.year) === year);
                if (courses.length === 0) {
                    return bot.answerCallbackQuery(query.id, {
                        text: `لا توجد مواد للسنة ${year}`, show_alert: true
                    });
                }
                info.year = year;
                info._step = 'select_course';

                await bot.answerCallbackQuery(query.id, { text: `السنة ${year}` });
                return bot.editMessageText(
                    writeMessage(payload),
                    {
                        chat_id: chatId, message_id: messageId,
                        reply_markup: coursesKeyboard(courses)
                    }
                );
            }

            // =====================================================
            // 4) اختيار مادة → تأكيد/رفض
            // =====================================================
            if (action === 'ml_course') {
                const idx = parseInt(arg, 10);
                const courses = findBranchCourses(
                    cfg.coursesData, info.branch_id, info.college_id
                ).filter(c => Number(c.year) === Number(info.year));
                const course = courses[idx];
                if (!course) {
                    return bot.answerCallbackQuery(query.id, { text: 'مادة غير صالحة' });
                }

                info.subjectName = course.name;
                info.subjectID = course.subjectID;
                info.course_year = course.year;
                info.course_semester = course.semester;
                info._step = 'confirm';

                await bot.answerCallbackQuery(query.id, { text: `تم: ${course.name}` });
                return bot.editMessageText(
                    writeMessage(payload),
                    {
                        chat_id: chatId, message_id: messageId,
                        reply_markup: {
                            inline_keyboard: [[
                                { text: '✅ تأكيد', callback_data: 'ml_confirm' },
                                { text: '❌ رفض', callback_data: 'ml_reject' },
                            ]]
                        }
                    }
                );
            }

            // =====================================================
            // 5) رجوع
            // =====================================================
            if (action === 'ml_back_branch') {
                await bot.answerCallbackQuery(query.id);
                info.year = null;
                info.subjectName = null;
                info.subjectID = null;
                info.course_year = null;
                info.course_semester = null;
                info._step = 'select_branch';
                return bot.editMessageText(
                    writeMessage(payload),
                    {
                        chat_id: chatId, message_id: messageId,
                        reply_markup: branchesKeyboard(cfg.basicInfoData)
                    }
                );
            }

            if (action === 'ml_back_year') {
                await bot.answerCallbackQuery(query.id);
                info.subjectName = null;
                info.subjectID = null;
                info.course_year = null;
                info.course_semester = null;
                info._step = 'select_year';
                return bot.editMessageText(
                    writeMessage(payload),
                    {
                        chat_id: chatId, message_id: messageId,
                        reply_markup: yearsKeyboard()
                    }
                );
            }

            // =====================================================
            // 6) تأكيد → extractStudentsSmart
            // =====================================================
            if (action === 'ml_confirm') {
                await bot.answerCallbackQuery(query.id, { text: 'جارٍ المعالجة...' });

                if (!info.subjectID || !info.branch_id || !info.year) {
                    return bot.answerCallbackQuery(query.id, {
                        text: 'البيانات غير مكتملة', show_alert: true
                    });
                }

                // إعادة تنزيل الملف من filePath
                const resp = await fetch(payload.filePath);
                const fileBuffer = Buffer.from(await resp.arrayBuffer());

                const finalInfo = buildInfo(info);
                let result;
                try {
                    result = await extractStudentsSmart(
                        finalInfo, fileBuffer, payload.fileName, payload.fileId
                    );
                } catch (err) {
                    return bot.sendMessage(chatId, `❌8 خطأ: ${err.message}`);
                }

                if (result.error) {
                    return bot.sendMessage(chatId, `❌ خطأ: ${result.error}`);
                }

                allResults.set(String(result.fileId), result);

                // حذف الرسالة القديمة (بدل تعديل أزرارها)
                try { await bot.deleteMessage(chatId, messageId) } catch (_) { }

                const message = `
تم معالجة المستند بنجاح ✅
اسم المادة: ${result.subject}
معرف الملف: ${result.fileId}
عدد الطلاب: ${result.studentsCount}
\n عينة من البيانات:
\`\`\`JSON
${JSON.stringify({ ...result, students: result.students.slice(0, 3) }, null, 2)}
\`\`\`
\n\n هل ترغب في تأكيد أو رفض البيانات المستخرجة؟
`;
                return bot.sendMessage(chatId, message, {
                    parse_mode: 'Markdown',
                    reply_to_message_id: result.fileId,
                    reply_markup: {
                        inline_keyboard: [[
                            { text: '✅ تأكيد', callback_data: 'confirm:' + result.fileId },
                            { text: '❌ رفض', callback_data: 'reject:' + result.fileId },
                        ]]
                    }
                });
            }

            // =====================================================
            // 7) رفض / إلغاء
            // =====================================================
            if (action === 'ml_reject' || action === 'ml_cancel') {
                await bot.answerCallbackQuery(query.id, { text: 'تم الإلغاء' });
                return bot.editMessageText(
                    JSON.stringify({ cancelled: true, fileName: payload.fileName }, null, 2),
                    { chat_id: chatId, message_id: messageId }
                );
            }

        } catch (err) {
            console.error('handleManualLinking:', err);
            try {
                await bot.answerCallbackQuery(query.id, {
                    text: `خطأ: ${err.message}`, show_alert: true
                });
            } catch (_) { }
        }
    });
}
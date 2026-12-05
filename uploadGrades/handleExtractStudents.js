import extractStudentsSmart from './tools/extractStudentsSmart.js';
import fileNameParserAndLinking from "./tools/fileNameParserAndLinking.js";
import { allResults } from '../config/allResults.js';

export default function handleExtractStudents(bot) {
  bot.on('document', async (msg) => {
    try {
      if (msg.chat.id != process.env.ADMIN_CHAT_ID) return;
      
      console.log('📄 مستند تم استلامه من المستخدم:', msg);
      // 1. تحميل الملف من تيليجرام
      const fileLink = await bot.getFileLink(msg.document.file_id);

      // 2. تحميل محتوى الملف كـ Buffer
      const response = await fetch(fileLink);
      const fileBuffer = Buffer.from(await response.arrayBuffer());

      // 3. ربط الملف بالبيانات 
      const info = await fileNameParserAndLinking(msg.document.file_name);

      if (!info.ok) {
        return await bot.sendMessage(msg.chat.id, JSON.stringify({
          info: info,
          filePath: fileLink,
          fileName: msg.document.file_name,
          fileId: msg.message_id
        }, null, 2), {
          reply_to_message_id: msg.message_id,
          reply_markup: {
            inline_keyboard: [
              [{ text: '🔗 ربط الملف بالبيانات', callback_data: 'link_file' }]
            ]
          }
        });
      }

      // 3. تمرير الملف إلى الدالة (الباقي فارغ حالياً)
      const result = await extractStudentsSmart(
        info,
        fileBuffer,
        msg.document.file_name,
        msg.message_id
      );

      if (result.error) {
        return await bot.sendMessage(msg.chat.id, `❌ حدث خطأ في معالجة الملف: ${result.error}`, {
          reply_to_message_id: msg.message_id,
        });
      }

      allResults.set(String(result.fileId), result);

      const message = `
      تم معالجة المستند بنجاح ✅
      اسم المادة: ${result.subject}
      معرف الملف: ${result.fileId}
      عدد الطلاب: ${result.studentsCount}
      \n عينة من البيانات:
      \`\`\`JSON
      ${JSON.stringify({ ...result, students: result.students.slice(0, 3) }, null, 2)}
      \`\`\`
      \n\n هل ترغب في تأكيد أو رفض البيانات المستخرجة？
       `;

      await bot.sendMessage(msg.chat.id, message, {
        parse_mode: 'Markdown',
        reply_to_message_id: msg.message_id,
        reply_markup: {
          inline_keyboard: [
            [
              { text: '✅ تأكيد', callback_data: 'confirm:' + result.fileId },
              { text: '❌ رفض', callback_data: 'reject:' + result.fileId },
            ]
          ]
        }
      });

    } catch (error) {
      console.error('خطأ في معالجة المستند:', error);
      await bot.sendMessage(msg.chat.id, '❌ حدث خطأ في معالجة الملف');
    }
  });
}
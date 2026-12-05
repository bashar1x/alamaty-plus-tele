import { allResults } from '../config/allResults.js';
import sendToServer from './tools/sendToServer.js';
export default async function handleUploadGrades(bot) {
  bot.on('callback_query', async (query) => {
    const data = query.data, messageId = query.message.message_id, chatId = query.message.chat.id;

    try {
      if (chatId != process.env.ADMIN_CHAT_ID) return;
      const [action, fileId] = data.split(':');
      if (action === 'confirm') {
        await bot.answerCallbackQuery(query.id, { text: 'جاري رفع البيانات...' });

        const result = allResults.get(String(fileId));
        if (!result) {
          return await bot.sendMessage(chatId, 'لم يتم العثور على بيانات الملف ❓', {
            reply_to_message_id: messageId
          })
        }

        const response = await sendToServer(result);
        if (!response.success) {
          return await bot.sendMessage(chatId, `❌ خطأ: ${response.message} \n\n في الملف: ${result.fileName}`, {
            reply_to_message_id: messageId,
          });
        }

        await bot.editMessageText(`✅ تم رفع البيانات. \n\n للملف: ${result.fileName} \n\n ${response.message}`, {
          chat_id: chatId, message_id: messageId,
        });

        allResults.delete(String(fileId));

      } else if (action === 'reject') {
        await bot.answerCallbackQuery(query.id, { text: 'جاري الرفض...' });
        allResults.delete(String(fileId));
        await bot.editMessageText(`❌ تم رفض البيانات.`, {
          chat_id: chatId, message_id: messageId,
        });
      }

    } catch (error) {
      console.error('خطأ في معالجة callback_query:', error);
      await bot.answerCallbackQuery(query.id, { text: 'حدث خطأ' });
    }
  });
}
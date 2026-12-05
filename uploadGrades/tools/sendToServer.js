export default async function sendToServer(data) {
    try {
        const response = await fetch(process.env.GRADES_API_URL + '/api/tele/v1/up-grades-tele', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': process.env.API_KEY,
            },
            body: JSON.stringify(data),
        });

        const result = await response.json();
        return result;
    } catch (error) {
        console.error('Error sending data to server:', error);
        return { success: false, message: 'خطأ في رفع العلامات, لم يتم رفع البيانات' }
    }
}
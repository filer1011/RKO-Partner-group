const express = require('express');
const puppeteer = require('puppeteer');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static('public'));

// ⚙️ НАСТРОЙКИ ДОСТУПА (ЗАПОЛНИ СВОИМИ ДАННЫМИ!)
const CONFIG = {
    loginUrl: 'https://lk.bs-rko.ru/login', // Уточни точную ссылку входа
    formUrl: 'https://lk.bs-rko.ru/product',
    username: 'YOUR_LOGIN', 
    password: 'YOUR_PASSWORD'
};

app.post('/api/bridge', async (req, res) => {
    const data = req.body;
    let browser;

    try {
        console.log('🤖 Запуск робота...');
        // Для серверов используем headless: true и дополнительные флаги
        browser = await puppeteer.launch({
            headless: "new",
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
        });
        
        const page = await browser.newPage();
        await page.setViewport({ width: 1280, height: 720 });

        // 1. Логин
        console.log('🔑 Авторизация...');
        await page.goto(CONFIG.loginUrl, { waitUntil: 'networkidle2' });
        
        // ВАЖНО: Проверь селекторы через F12 на сайте друга!
        // Ниже примерные, они могут отличаться
        await page.type('input[type="email"], input[name="email"]', CONFIG.username);
        await page.type('input[type="password"], input[name="password"]', CONFIG.password);
        await Promise.all([
            page.click('button[type="submit"], input[type="submit"]'),
            page.waitForNavigation({ waitUntil: 'networkidle2' })
        ]);

        // 2. Переход к форме
        console.log('📝 Открытие формы заявки...');
        await page.goto(CONFIG.formUrl, { waitUntil: 'networkidle2' });

        // 3. Заполнение полей
        const typeSafe = async (selector, value) => {
            const el = await page.$(selector);
            if (el) await el.type(value, { delay: 20 });
        };

        // Адаптируй селекторы под реальный HTML сайта друга
        await typeSafe('input[placeholder*="ИНН"]', data.inn);
        await typeSafe('input[placeholder*="ФИО"]', data.fio);
        await typeSafe('input[placeholder*="Наименование"]', data.companyName);
        await typeSafe('input[placeholder*="Телефон"]', data.phone);
        await typeSafe('textarea[placeholder*="Комментарий"]', data.comment || 'Пранк с ДР!');

        // Выбор города (если select)
        try { await page.select('select', data.city); } catch(e) {}

        // 4. Загрузка файла
        const fileInput = await page.$('input[type="file"]');
        if (fileInput) {
            await fileInput.uploadFile(path.join(__dirname, 'fake.pdf'));
            console.log('📎 Файл загружен');
        }

        // 5. Согласие и отправка
        const checkbox = await page.$('input[type="checkbox"]');
        if (checkbox) await checkbox.click();

        console.log('📨 Отправка заявки...');
        const submitBtn = await page.$('button'); // Или более точный селектор
        if (submitBtn) {
            await Promise.all([
                submitBtn.click(),
                page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 })
            ]);
        }

        // 6. Получаем результат
        const resultLink = page.url();
        console.log('✅ Готово! Ссылка:', resultLink);
        
        res.json({ success: true, link: resultLink });

    } catch (error) {
        console.error('❌ Ошибка:', error);
        res.status(500).json({ success: false, error: error.message });
    } finally {
        if (browser) await browser.close();
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Сервер запущен на порту ${PORT}`));
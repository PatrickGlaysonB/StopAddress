/* Автоматическая проверка кнопок + скриншоты (Edge headless через playwright-core) */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = path.join(__dirname, '..', 'screenshots');
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function report(name, ok, how) {
  results.push({ name, ok, how });
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + '  —  ' + how);
}
const tabBtn = (page, text) => page.locator('.tabbar').getByRole('button', { name: text }).first();

(async () => {
  const browser = await chromium.launch({
    executablePath: EDGE,
    args: ['--no-first-run', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, permissions: ['clipboard-read'] });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGE ERROR:', e.message));
  const dialogs = [];
  page.on('dialog', async (d) => { dialogs.push(d.message()); await d.accept().catch(() => {}); });

  await page.goto('http://localhost:4173', { waitUntil: 'networkidle' });

  // === Обучение: 3 экрана ===
  const tutOpen = (await page.locator('.tutorial').count()) > 0;
  const startBtn = tutOpen ? page.getByRole('button', { name: /Далее/ }).first() : page.getByRole('button', { name: /Начать/ }).first();
  const hasTutorial = (await startBtn.count()) > 0;
  if (hasTutorial) {
    const t1 = await page.locator('.tutorial-title').textContent(); // экран 1
    await startBtn.click(); // → экран 2
    await page.waitForTimeout(200);
    const t2 = await page.locator('.tutorial-title').textContent(); // экран 2
    await page.getByRole('button', { name: /Далее/ }).first().click(); // → экран 3
    await page.waitForTimeout(150);
    const t3 = await page.locator('.tutorial-title').textContent(); // экран 3
    await page.getByRole('button', { name: /Начать/ }).first().click(); // закрыть
    await page.waitForTimeout(300);
    const closed = (await page.locator('.tutorial').count()) === 0;
    report('Обучение: 3 разных экрана', t1 && t2 && t3 && t1 !== t2 && t2 !== t3, `"${t1}" → "${t2}" → "${t3}"` + (closed ? '; закрылось' : ''));
  } else {
    report('Обучение: 3 экрана', false, 'кнопка "Начать" не найдена');
  }

  const input = page.locator('.address-input');

  // === Название «СтопАдрес» везде на русском ===
  const brandTitle = (await page.locator('.brand h1').textContent()) || '';
  const brandSub = (await page.locator('.brand p').textContent()) || '';
  report('Название «СтопАдрес»', brandTitle === 'СтопАдрес', 'заголовок: «' + brandTitle + '», подзаголовок: «' + brandSub.slice(0, 30) + '…»');

  // === Пустой экран: «Как это работает» + пример подмены (не сохраняется) ===
  const emptyShown = (await page.locator('.empty-state').count()) > 0;
  const stepsTxt = emptyShown ? await page.locator('.empty-state').innerText() : '';
  report('Пустой экран: три шага', emptyShown && /1 ·/.test(stepsTxt) && /2 ·/.test(stepsTxt) && /3 ·/.test(stepsTxt), emptyShown ? '«' + stepsTxt.split('\n')[0] + '» + 3 шага' : 'empty-state не показан');
  await page.getByRole('button', { name: /Показать пример подмены/ }).click();
  await page.waitForSelector('.result-card.similar');
  const exHint = (await page.locator('.example-hint').count()) > 0;
  const exNoSave = (await page.locator('.result-card').getByRole('button', { name: /Всё равно сохранить/ }).count()) === 0;
  report('Пример подмены', exHint && exNoSave, exHint ? 'показан similar-карточка с пометкой «не сохраняется», кнопки сохранения нет' : 'пометка не найдена');
  await page.locator('.address-actions').getByTitle(/Очистить/).click();
  await page.waitForTimeout(200);
  await tabBtn(page, 'Книга').click();
  await page.waitForTimeout(200);
  const bookStillEmpty = (await page.locator('.book-item').count()) === 0;
  await tabBtn(page, 'Проверка').click();
  await page.waitForTimeout(200);
  report('Пример не попадает в книгу', bookStillEmpty, bookStillEmpty ? 'вкладка «Книга» пуста после примера' : 'в книге появились записи');

  // === Точное совпадение (красный → зелёный): сначала вставим адрес в книгу? Нет — sampleBook из теста не в IDB.
  // Точное совпадение будет с записью, которую мы добавим. Сначала проверим "новый" и сохраним. ===

  // === Новый адрес 🟡 + сохранение в книгу ===
  await input.fill('0xd8d847cad289db23447952a65b796d655f58c70e');
  await page.locator('.check-btn').click();
  await page.waitForSelector('.result-card');
  let cls = await page.locator('.result-card').getAttribute('class');
  report('Новый адрес 🟡', / new/.test(cls || ''), 'className="' + cls + '"');
  await page.getByRole('button', { name: /Сохранить в книгу/ }).first().click();
  await page.waitForTimeout(200);
  await page.locator('.modal .field input').last().fill('Колодец ETH');
  await page.locator('.modal .modal-actions').getByRole('button', { name: /Сохранить/ }).click();
  await page.waitForTimeout(400);
  report('Сохранение в книгу', (await page.locator('.toast').count()) > 0, 'появился тост');

  // === Уведомление не перекрывает результат ===
  const overlap = await page.evaluate(() => {
    const t = document.querySelector('.toast');
    const c = document.querySelector('.result-card');
    if (!t || !c) return 'нет-элемента';
    const a = t.getBoundingClientRect();
    const b = c.getBoundingClientRect();
    const isOverlap = !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
    return isOverlap ? 'перекрывает' : 'не пересекается';
  });
  report('Тост не перекрывает результат', overlap === 'не пересекается', overlap);

  // === Точное совпадение 🟢 ===
  await input.fill('0xd8d847cad289db23447952a65b796d655f58c70e');
  await page.locator('.check-btn').click();
  await page.waitForTimeout(300);
  cls = await page.locator('.result-card').getAttribute('class');
  const exactText = await page.locator('.result-card').innerText();
  report('Точное совпадение 🟢', /exact/.test(cls || ''), 'className="' + cls + '"; заголовок: ' + exactText.split('\n')[0]);

  // === Подобный, но другой 🔴 (два адреса с подписями, различия в обоих) ===
  await input.fill('0xd8d847cad289db23447952a65b796d655f58c70f');
  await page.locator('.check-btn').click();
  await page.waitForSelector('.diff-part');
  const diffCount = await page.locator('.diff-part.diff').count();
  cls = await page.locator('.result-card').getAttribute('class');
  const tagCount = await page.locator('.sim-tag').count();
  const tipShown = (await page.locator('.similar-tip').count()) > 0;
  const cardTxt = await page.locator('.result-card').innerText();
  const cardNoWs = cardTxt.replace(/\s+/g, ''); // адреса показаны с разбивкой на 4 символа — убираем пробелы для проверки
  const headOk = /не отправляйте/i.test(cardTxt) && /сохран[её]нный/i.test(cardTxt) && /вставленный/i.test(cardTxt);
  const bothFull = cardNoWs.includes('0xd8d847cad289db23447952a65b796d655f58c70e') && cardNoWs.includes('0xd8d847cad289db23447952a65b796d655f58c70f');
  report('Подобный адрес 🔴', /similar/.test(cls || '') && diffCount >= 2 && tagCount === 2, diffCount + ' выделенных символов в ' + tagCount + ' строках');
  report('Карточка: заголовок/подписи/полные адреса', headOk && bothFull && tipShown, headOk && bothFull ? '«Не отправляйте» + «Сохранённый»/«Вставленный» + оба адреса целиком' + (tipShown ? ' + совет' : '') : 'неполная карточка');

  // === Скриншот мобильный: результат "similar" (тёмная тема — начальная) ===
  await page.screenshot({ path: path.join(OUT, 'mobile-360-dark.png') });

  // === Похожие нельзя сохранить без отдельного подтверждения ===
  await page.getByRole('button', { name: /Всё равно сохранить в книгу/ }).click();
  await page.waitForSelector('.modal');
  const simWarn = await page.locator('.modal .modal-desc').innerText().catch(() => '');
  const simHead = (await page.locator('.modal h2').textContent()) || '';
  await page.locator('.modal .modal-actions').getByRole('button', { name: /Отмена/ }).click();
  await page.waitForTimeout(150);
  const simModalClosed = (await page.locator('.modal').count()) === 0;
  await page.getByRole('button', { name: /Всё равно сохранить в книгу/ }).click();
  await page.waitForSelector('.modal');
  await page.locator('.modal .modal-actions').getByRole('button', { name: /Сохранить адрес/ }).click();
  await page.waitForTimeout(200);
  const contactOpened = /Добавить/.test((await page.locator('.modal h2').textContent().catch(() => '')) || '');
  const contactPrefill = contactOpened ? await page.locator('.modal .field input').first().inputValue() : '';
  await page.locator('.modal .modal-actions').getByRole('button', { name: /Отмена/ }).click();
  await page.waitForTimeout(150);
  report('Подтверждение сохранения похожего', simModalClosed && contactOpened && contactPrefill === '0xd8d847cad289db23447952a65b796d655f58c70f',
    'модал с предупреждением (отмена) + повторное подтверждение → форма контакта с предзаполненным адресом');
  report('Текст предупреждения', /отличается от/.test(simWarn) && /символ \d+/.test(simWarn), simWarn.slice(0, 80) + '…');

  // === Опасный ввод (сид-фраза): поле само очищается и показывается предупреждение ===
  await input.fill('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
  await page.waitForTimeout(300);
  const inputCleared = (await input.inputValue()) === '';
  const dangerVisible = (await page.locator('.danger-card').count()) > 0;
  report('Защита от сид-фразы', inputCleared && dangerVisible, 'поле очищено, показана danger-card');

  // === Невалидный адрес ⚫ ===
  await input.fill('0x123');
  await page.locator('.check-btn').click();
  await page.waitForTimeout(300);
  cls = await page.locator('.result-card').getAttribute('class');
  report('Невалидный адрес ⚫', /invalid/.test(cls || ''), 'className="' + cls + '"');

  // === Вкладка Книга ===
  await tabBtn(page, 'Книга').click();
  await page.waitForTimeout(300);
  const bookItems = await page.locator('.book-item').count();
  report('Книга: список контактов', bookItems > 0, bookItems + ' записей');

  // Добавление через модал
  await page.locator('.btn.wide').first().click();
  await page.waitForTimeout(200);
  await page.locator('.modal .field input').first().fill('bc1qz4242424242424242424242424242424gq0lwkn');
  await page.locator('.modal .field input').last().fill('Биржа BTC');
  await page.locator('.modal .modal-actions').getByRole('button', { name: /Сохранить/ }).click();
  await page.waitForTimeout(400);
  const bookItems2 = await page.locator('.book-item').count();
  report('Книга: добавление', bookItems2 === bookItems + 1, bookItems2 + ' записей после добавления');

  // Неверный адрес нельзя сохранить: алерт, форма остаётся открытой, книга не растёт
  const beforeInvalid = await page.locator('.book-item').count();
  await page.locator('.btn.wide').first().click();
  await page.waitForTimeout(200);
  await page.locator('.modal .field input').first().fill('bc1q-невалидный-адрес');
  const dialogsBeforeInvalid = dialogs.length;
  await page.locator('.modal .modal-actions').getByRole('button', { name: /Сохранить/ }).click();
  await page.waitForTimeout(400);
  const formStillOpen = (await page.locator('.modal .field input').count()) > 0;
  const invalidAlert = dialogs.slice(dialogsBeforeInvalid).some((d) => /Неверный адрес/.test(d));
  const afterInvalid = await page.locator('.book-item').count();
  report('Книга: неверный адрес не сохраняется', formStillOpen && invalidAlert && afterInvalid === beforeInvalid,
    invalidAlert ? 'алерт «Неверный адрес…», форма открыта' : 'алерта не было' + ', записей: ' + afterInvalid);
  await page.locator('.modal .modal-actions').getByRole('button', { name: /Отмена/ }).click();
  await page.waitForTimeout(200);

  // Редактирование
  await page.locator('.book-item').first().getByTitle(/Изменить/).click();
  await page.waitForTimeout(200);
  const editModal = (await page.locator('.modal h2').textContent()) || '';
  await page.locator('.modal .modal-actions').getByRole('button', { name: /Отмена/ }).click();
  report('Книга: редактирование (модал)', /Изменить/.test(editModal), 'заголовок модала: "' + editModal + '"');

  // Удаление
  const countBefore = await page.locator('.book-item').count();
  await page.locator('.book-item').first().getByTitle(/Удалить/).click();
  await page.waitForTimeout(300);
  const countAfter = await page.locator('.book-item').count();
  const hadConfirm = dialogs.some((d) => /Удалить/.test(d));
  report('Книга: удаление', countAfter === countBefore - 1, countBefore + ' → ' + countAfter + (hadConfirm ? ' (с подтверждением)' : ' (без подтверждения)'));

  // === Экспорт книги ===
  const dlPromise = page.waitForEvent('download', { timeout: 10000 }).catch(() => null);
  await page.getByRole('button', { name: /Экспорт/ }).first().click();
  await page.waitForTimeout(200);
  await page.locator('.modal input[type="password"]').fill('testpass');
  await page.locator('.modal .modal-actions').getByRole('button', { name: /Экспорт/ }).click();
  const dl = await dlPromise;
  report('Экспорт книги (шифр. паролем)', !!dl && dl.suggestedFilename().includes('stopaddress'), dl ? 'файл: ' + dl.suggestedFilename() : 'загрузки не произошло');

  // === Импорт книги (модал + явная кнопка «Импорт» + понятные сообщения) ===
  await page.getByRole('button', { name: /^Импорт$/ }).first().click();
  await page.waitForTimeout(200);
  const importModal = (await page.locator('.modal h2').count()) > 0;
  let importOk = false;
  let importMsg = 'модал не открыт';
  if (importModal && dl) {
    const saveTo = path.join(__dirname, '..', 'scripts', 'book.json');
    await dl.saveAs(saveTo);
    const raw = JSON.parse(fs.readFileSync(saveTo, 'utf8'));
    // 1) без файла — понятное сообщение
    await page.locator('.modal .modal-actions').getByRole('button', { name: /Импорт/ }).click();
    await page.waitForTimeout(150);
    const noFileErr = await page.locator('.modal .modal-err').textContent().catch(() => '');
    const noFileMsg = noFileErr && /Сначала выберите файл/.test(noFileErr);
    // 2) выбрать файл, но без пароля
    const filePick = page.locator('.modal .file-pick');
    const filePickTxt = (await filePick.textContent()) || '';
    await page.locator('.modal input[type="file"].hidden-file').setInputFiles(saveTo);
    await page.waitForTimeout(150);
    const fileNameShown = ((await filePick.textContent()) || '').includes(path.basename(saveTo));
    await page.locator('.modal .modal-actions').getByRole('button', { name: /Импорт/ }).click();
    await page.waitForTimeout(150);
    const noPwErr = await page.locator('.modal .modal-err').textContent().catch(() => '');
    const noPwMsg = noPwErr && /Введите пароль/.test(noPwErr);
    // 3) неверный пароль — сообщение об ошибке
    await page.locator('.modal input[type="password"]').fill('wrongpass');
    await page.locator('.modal .modal-actions').getByRole('button', { name: /Импорт/ }).click();
    await page.waitForTimeout(400);
    const badPwErr = await page.locator('.modal .modal-err').textContent().catch(() => '');
    const badPwMsg = badPwErr && /Ошибка/.test(badPwErr);
    // 4) верный пароль — успех, тост, модал закрывается
    await page.locator('.modal input[type="password"]').fill('testpass');
    await page.locator('.modal .modal-actions').getByRole('button', { name: /Импорт/ }).click();
    let importToast = '';
    for (let i = 0; i < 40 && !importToast; i++) {
      await page.waitForTimeout(200);
      importToast = await page.evaluate(() => {
        const el = document.querySelector('.toast');
        return el ? el.textContent : '';
      });
    }
    const modalClosed = (await page.locator('.modal').count()) === 0;
    importOk = raw.kdf === 'pbkdf2-sha256' && noFileMsg && noPwMsg && badPwMsg && /Импортировано/.test(importToast) && modalClosed;
    importMsg = 'без файла: «' + (noFileErr || '?') + '» | без пароля: «' + (noPwErr || '?') + '» | неверный пароль: «' + (badPwErr || '?') + '» | тост: «' + (importToast || 'нет') + '»' + (modalClosed ? '; модал закрыт' : '; модал не закрыт');
  }
  report('Импорт книги (кнопка, сообщения, успех)', importOk, importMsg);

  // === История ===
  await tabBtn(page, 'История').click();
  await page.waitForTimeout(300);
  const histItems = await page.locator('.history-item').count();
  report('История: записи', histItems >= 2, histItems + ' записей');
  // рядом с цветной точкой — сеть и результат текстом
  const histRowTxt = histItems > 0 ? ((await page.locator('.history-item').first().innerText()) || '') : '';
  const histHasNet = /(Ethereum|Bitcoin|Tron|Solana|Авто|Auto|авто)/i.test(histRowTxt);
  const histHasStatus = /(Совпадение|Похож|Новый адрес|Неверный адрес|Exact|Similar|New|Invalid)/i.test(histRowTxt);
  const histHasDot = (await page.locator('.history-item .status-dot').count()) > 0;
  report('История: сеть + результат текстом', histHasDot && histHasNet && histHasStatus, 'первая запись: «' + histRowTxt.replace(/\s+/g, ' ').slice(0, 60) + '»');
  await page.getByRole('button', { name: /Очистить историю/ }).click();
  await page.waitForTimeout(300);
  const histEmpty = await page.locator('.history-item').count();
  report('История: очистка', histEmpty === 0, 'осталось 0 записей');

  // === QR-сканер ===
  await tabBtn(page, 'Проверка').click();
  await page.locator('.address-actions').getByTitle(/QR/).click();
  await page.waitForTimeout(2000);
  const qrOpen = (await page.locator('.qr-overlay').count()) > 0;
  // В headless-Edge (fake-камера) пользовательский поток даёт фреймы → показывается видео
  const qrCam = (await page.locator('.qr-video').count()) > 0;
  await page.locator('.qr-overlay .btn').last().click();
  await page.waitForTimeout(200);
  const qrClosed = (await page.locator('.qr-overlay').count()) === 0;
  report('QR-сканер: камера', qrOpen && qrCam && qrClosed, qrOpen ? ('модал открыт; видео=' + qrCam + '; закрылся=' + qrClosed) : 'модал не открылся');

  // Fallback-ветка: камеры нет (navigator.mediaDevices отсутствует) → объяснение + загрузка картинки
  const page2 = await context.newPage();
  await page2.addInitScript(() => {
    try { Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true }); } catch { /* ignore */ }
  });
  await page2.goto('http://localhost:4173');
  await page2.waitForSelector('.address-input', { timeout: 10000 });
  await page2.locator('.address-actions').getByTitle(/QR/).click();
  let fbShown = false;
  try { await page2.waitForSelector('.qr-fallback', { timeout: 5000 }); fbShown = true; } catch { /* ignore */ }
  const fbTxt = fbShown ? ((await page2.locator('.qr-fallback').innerText()) || '') : '';
  const fbUpload = fbShown ? (await page2.locator('.qr-fallback .qr-upload').count()) > 0 : false;
  report('QR: нет камеры → объяснение + загрузка картинки', fbShown && /Камера не найдена/.test(fbTxt) && fbUpload, fbShown ? ('«' + fbTxt.replace(/\s+/g, ' ').slice(0, 60) + '»' + (fbUpload ? ' + кнопка загрузки' : '')) : '.qr-fallback не показан');
  await page2.close();

  // === Вставить из буфера (stub readText, чтобы проверить саму кнопку handlePaste) ===
  const PASTE_ADDR = 'bc1qar0s7r7cxefg52j826gjpy0g60r51mk8nln8dng';
  await page.evaluate((addr) => {
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { readText: async () => addr, writeText: async () => {} },
      configurable: true,
    });
  }, PASTE_ADDR);
  await page.locator('.address-actions').getByTitle(/Вставить/).click();
  await page.waitForTimeout(300);
  const pasted = await input.inputValue();
  const fmt = await page.locator('.fmt-box').innerText().catch(() => '');
  const fmtNoWs = fmt.replace(/\s+/g, ''); // fmt-box показывает адрес с разбивкой — сравниваем без пробелов
  report('Вставить из буфера', pasted === PASTE_ADDR || fmtNoWs.includes(PASTE_ADDR), 'поле/результат: ' + (pasted ? pasted.slice(0, 14) + '…' : 'пусто') + (fmt ? ' → ' + fmt.slice(0, 14) : ''));

  // === Очистить ===
  await input.fill('1BoatSLRHtKNngkdXEeobR76b53LETtpyT');
  await page.locator('.address-actions').getByTitle(/Очистить/).click();
  await page.waitForTimeout(200);
  report('Очистить поле', (await input.inputValue()) === '', 'поле пустое');

  // === Тема: светлая ===
  const bodyBg = async () =>
    (await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toLowerCase();
  const themeSwitch = page.locator('button.switch').first();
  const bgBefore = await bodyBg();
  report('Тёмная тема (фон body)', bgBefore === 'rgb(10, 10, 12)', 'background: ' + bgBefore);
  await themeSwitch.click();
  await page.waitForTimeout(500);
  const isLight =
    (await page.locator('.app-shell').getAttribute('data-theme')) === 'light' &&
    (await page.locator('html').getAttribute('data-theme')) === 'light';
  const bgLight = await bodyBg();
  report('Светлая тема', isLight && bgLight === 'rgb(232, 232, 234)', 'background: ' + bgLight);

  // === Язык EN ===
  await page.locator('.lang-pill').click();
  await page.waitForTimeout(300);
  const checkTab = await page.locator('.tabbar').getByRole('button', { name: 'Check' }).count();
  report('Смена языка на EN', checkTab > 0, 'вкладка "Check" появилась');

  // === Desktop: разделы под шапкой, в потоке (не плавающая плашка) ===
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(400);
  const desktopNav = await page.evaluate(() => {
    const tabbar = document.querySelector('.tabbar');
    const top = document.querySelector('.topbar');
    const pane = document.querySelector('.tabpane');
    if (!tabbar) return { ok: false, why: 'нет .tabbar' };
    const pos = getComputedStyle(tabbar).position;
    const inFlow = pos !== 'fixed' && pos !== 'absolute';
    const orderOk = top && pane ? tabbar.offsetTop < pane.offsetTop : false;
    return { ok: inFlow && orderOk, pos, topBelow: orderOk };
  });
  report('Desktop: разделы под шапкой', desktopNav.ok, 'position=' + desktopNav.pos + (desktopNav.topBelow ? '; навигация выше контента' : ''));

  // Скриншоты финальные
  await page.waitForTimeout(2700); // дать тосту исчезнуть
  await tabBtn(page, 'Check').click().catch(() => {});
  await page.waitForTimeout(300);

  // 360px, светлая тема
  await page.setViewportSize({ width: 360, height: 740 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, 'mobile-360-light.png') });

  // 1024px: две колонки (проверка + книга/история справа)
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(400);
  const railAt1024 = await page.evaluate(() => {
    const r = document.querySelector('.side-rail');
    return r ? getComputedStyle(r).display !== 'none' : false;
  });
  report('Desktop 1024: правая колонка', railAt1024, 'side-rail ' + (railAt1024 ? 'видна' : 'НЕ видна') + ' при 1024px');
  await page.screenshot({ path: path.join(OUT, 'desktop-1024-light.png') });
  await themeSwitch.click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, 'desktop-1024-dark.png') });

  // 1920px
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, 'desktop-1920-dark.png') });
  await themeSwitch.click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, 'desktop-1920-light.png') });

  report('Скриншоты', true, 'mobile-360-{dark,light}.png, desktop-1024-{dark,light}.png, desktop-1920-{dark,light}.png в screenshots/');

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log('\n=== ИТОГ: ' + (results.length - failed.length) + '/' + results.length + ' ===');
  if (failed.length) {
    console.log('Провалы:');
    failed.forEach((f) => console.log(' - ' + f.name + ': ' + f.how));
    process.exitCode = 1;
  }
})().catch((e) => {
  console.error('SCRIPT ERROR:', e);
  process.exit(2);
});

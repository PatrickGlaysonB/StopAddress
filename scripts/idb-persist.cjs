/* Проверка: книга и история сохраняются в IndexedDB и переживают перезапуск браузера */
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PROFILE = path.join(__dirname, '..', 'scripts', 'profile');
const URL = 'http://localhost:4173';

async function run(context, i) {
  const page = await context.newPage();
  // Все системные диалоги (подтверждение похожего адреса, алерты) принимаем автоматически
  page.on('dialog', (d) => d.accept());
  await page.goto(URL, { waitUntil: 'networkidle' });

  if (i === 1) {
    // Первый запуск: закрываем обучение, добавляем 2 адреса в книгу, делаем проверку
    const nextBtn = page.getByRole('button', { name: /Далее|Начать/ }).first();
    if (await nextBtn.count()) {
      await nextBtn.click();
      const b2 = page.getByRole('button', { name: /Далее|Начать/ }).first();
      if (await b2.count()) await b2.click();
      const b3 = page.getByRole('button', { name: /Далее|Начать|Готово/ }).first();
      if (await b3.count()) await b3.click();
    }
    await page.waitForSelector('.tabpane');
    const input = page.locator('.address-input');

    // адрес 1: новый → в книгу
    await input.fill('0xd8d847cad289db23447952a65b796d655f58c70e');
    await page.locator('.check-btn').click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: /Сохранить в книгу|Save to book/ }).click();
    await page.waitForTimeout(150);
    await page.locator('.modal .field input').last().fill('Колодец ETH');
    await page.locator('.modal .modal-actions').getByRole('button', { name: /Сохранить|Save/ }).click();
    await page.waitForTimeout(400);

    // адрес 2: добавить напрямую
    await page.locator('.tabbar').getByRole('button', { name: /Книга|Book/ }).click();
    await page.locator('.btn.wide').click();
    await page.waitForTimeout(150);
    await page.locator('.modal .field input').first().fill('bc1qta047h6lta047h6lta047h6lta047h6lcfk96f');
    await page.locator('.modal .field input').last().fill('Биржа BTC');
    await page.locator('.modal .modal-actions').getByRole('button', { name: /Сохранить|Save/ }).click();
    await page.waitForTimeout(400);

    const n = await page.locator('.book-item').count();
    console.log('Запуск 1: в книге ' + n + ' записей');
    return { bookAfter: n };
  }

  // Второй запуск (новый браузер): читаем книгу
  await page.waitForSelector('.tabpane');
  await page.locator('.tabbar').getByRole('button', { name: /Книга|Book/ }).click();
  await page.waitForTimeout(400);
  const labels = await page.locator('.book-item .label').allTextContents();
  const n = await page.locator('.book-item').count();
  const histTab = page.locator('.tabbar').getByRole('button', { name: /История|History/ });
  await histTab.click();
  await page.waitForTimeout(300);
  const histN = await page.locator('.history-item').count();
  console.log('Запуск 2 (новый браузер): в книге ' + n + ' записей: [' + labels.join(', ') + ']; в истории ' + histN + ' записей');
  return { bookAfter: n, labels, histN };
}

(async () => {
  fs.rmSync(PROFILE, { recursive: true, force: true });
  fs.mkdirSync(PROFILE, { recursive: true });

  const b1 = await chromium.launchPersistentContext(PROFILE, {
    executablePath: EDGE,
    args: ['--no-first-run'],
  });
  const r1 = await run(b1, 1);
  await b1.close();

  const b2 = await chromium.launchPersistentContext(PROFILE, {
    executablePath: EDGE,
    args: ['--no-first-run'],
  });
  const r2 = await run(b2, 2);
  await b2.close();

  const ok = r2.bookAfter >= 2 && r2.labels.includes('Колодец ETH') && r2.labels.includes('Биржа BTC') && r2.histN >= 1;
  console.log(ok ? '\nPASS: данные в IndexedDB переживают перезапуск браузера' : '\nFAIL: данные не пережили перезапуск');
  process.exitCode = ok ? 0 : 1;
})().catch((e) => {
  console.error('SCRIPT ERROR:', e);
  process.exitCode = 2;
});

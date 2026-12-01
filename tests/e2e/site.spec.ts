import { test, expect } from '@playwright/test';
import { SUBJECTS } from '../../src/data/subjects';

test('home lists every subject in both languages and subject pages work', async ({ page }) => {
  for (const [prefix, lang] of [['', 'uk'], ['/en', 'en']] as const) {
    await page.goto(`${prefix}/`);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    for (const s of SUBJECTS) {
      const link = page.locator(`main a[href="${prefix}/${s.id}/"]`);
      await expect(link).toContainText(s.name[lang]);
    }
  }
  for (const s of SUBJECTS) {
    await page.goto(`/${s.id}/`);
    await expect(page.locator('h1')).toHaveText(s.name.uk);
    const topics = page.locator('main ol.list a');
    expect(await topics.count()).toBeGreaterThan(3);
  }
});

test('language switch keeps the same page', async ({ page }) => {
  await page.goto('/c/pointers/');
  await page.locator('[data-lang-switch]').click();
  await expect(page).toHaveURL(/\/en\/c\/pointers\/$/);
  await expect(page.locator('h1')).toHaveText('Pointers');
  await page.locator('[data-lang-switch]').click();
  await expect(page).toHaveURL(/\/c\/pointers\/$/);
});

test('search finds a topic', async ({ page, isMobile }) => {
  await page.goto('/');
  if (isMobile) await page.locator('#search-open').click();
  else await page.keyboard.press('/');
  await page.locator('#search-input').fill('вказівник');
  const first = page.locator('#search-results a').first();
  await expect(first).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('#search-results')).toContainText('Вказівники');
});

test('C code runs in the browser', async ({ page }) => {
  await page.goto('/tools/c-runner/');
  await page.getByRole('button', { name: /Запустити/ }).click();
  await expect(page.locator('.out pre').first()).toContainText('5^2 = 25', { timeout: 45_000 });
});

test('exercise: fail, then pass, kitten gains XP', async ({ page }) => {
  await page.goto('/exercises/sum-two/');
  const typeCode = async (src: string) => {
    await page.locator('.cm-content').first().click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(src);
  };
  await typeCode('#include <stdio.h>\nint main(void){printf("0\\n");return 0;}');
  await page.getByRole('button', { name: 'Перевірити' }).click();
  await expect(page.locator('.verdict')).toContainText('Тест не пройдено', { timeout: 45_000 });
  const hintBtn = page.getByRole('button', { name: /Підказка|Ще підказка/ });
  while (await hintBtn.count()) await hintBtn.first().click();
  await expect(page.locator('.runner .hint').first()).toBeVisible();
  await typeCode('#include <stdio.h>\nint main(void){printf("1\\n");return 0;}');
  await page.getByRole('button', { name: 'Перевірити' }).click();
  await expect(page.locator('.verdict')).toContainText('Тест не пройдено');
  await page.getByRole('button', { name: /Показати розв/ }).click();
  await page.getByRole('button', { name: 'Перевірити' }).click();
  await expect(page.locator('.verdict')).toContainText('Усі тести пройдено');
  const xp = await page.evaluate(() => JSON.parse(localStorage.getItem('kpi-progress') || '{}').xp);
  expect(xp).toBeGreaterThanOrEqual(30);
  await expect(page.locator('.cat .sprite')).toHaveAttribute('aria-label', /XP/);
});

test('kitten grows with XP', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const read: Record<string, number> = {};
    for (let i = 0; i < 30; i++) read[`c/t${i}`] = 1;
    localStorage.setItem('kpi-progress', JSON.stringify({ v: 1, read, solved: {}, code: {}, formulas: [], streak: { last: '', days: 0 }, updated: 1 }));
  });
  await page.reload();
  await expect(page.locator('.cat .sprite')).toHaveAttribute('aria-label', /Рівень 3/);
});

test('works offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium');
  await page.goto('/c/loops/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.goto('/kdm/sets/');
  await context.setOffline(true);
  await page.goto('/c/loops/');
  await expect(page.locator('h1')).toContainText('Цикли');
  await page.goto('/kdm/');
  await expect(page.locator('h1')).toContainText('дискретна');
  await context.setOffline(false);
});

test('login with mocked provider syncs progress', async ({ page }) => {
  await page.goto('/account/');
  await page.evaluate(() => localStorage.setItem('kpi-progress', JSON.stringify({ v: 1, read: { 'c/loops': 1 }, solved: {}, code: {}, formulas: [], streak: { last: '', days: 0 }, updated: 1 })));
  await page.reload();
  await page.getByRole('button', { name: 'Mock login' }).click();
  await expect(page.getByText('Синхронізовано')).toBeVisible({ timeout: 10_000 });
  const server = await page.evaluate(() => fetch('/api/progress').then((r) => r.json()));
  expect(server.read['c/loops']).toBe(1);
  await page.getByRole('button', { name: 'Вийти' }).click();
  await expect(page.getByRole('button', { name: 'Mock login' })).toBeVisible();
});

test('lesson runner works and explains UB', async ({ page }) => {
  await page.goto('/c/pointers/');
  const run = page.getByRole('button', { name: /Запустити/ }).first();
  await run.scrollIntoViewIfNeeded();
  await run.click();
  await expect(page.locator('.out pre').first()).toBeVisible({ timeout: 45_000 });
  await page.goto('/tools/c-runner/');
  await page.locator('.cm-content').first().click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('#include <stdio.h>\nint main(void){int *p=0; printf("x\\n"); return *p;}');
  await page.getByRole('button', { name: /Запустити/ }).click();
  await expect(page.getByText(/невизначена поведінка/)).toBeVisible({ timeout: 45_000 });
});

test('exercise rules and hidden tests', async ({ page }) => {
  await page.goto('/exercises/swap/');
  await page.locator('.cm-content').first().click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('#include <stdio.h>\nint main(void){int x,y;scanf("%d %d",&x,&y);printf("%d %d\\n",y,x);return 0;}');
  await page.getByRole('button', { name: 'Перевірити' }).click();
  await expect(page.getByText(/Перевірка коду/)).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText('Ще 2 приховані тести.')).toBeVisible();
});

test('slash in the formula editor does not open search', async ({ page }) => {
  await page.goto('/tools/formula/');
  const mf = page.locator('math-field').first();
  await mf.waitFor({ timeout: 20_000 });
  await mf.click();
  await page.waitForTimeout(500);
  await page.keyboard.type('1/2');
  await expect(page.locator('#search')).not.toHaveAttribute('open', '');
});

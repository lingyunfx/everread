import { expect, test } from '@playwright/test';
import { newUserPage, token } from './helpers';

test('搜索分页和离线重开冲突回归（独立测试书籍）', async ({ browser }) => {
  const page = await newUserPage(browser, 'bob');
  const headers = { Authorization: `Bearer ${await token(page)}` };
  const text = `回归样本 ${Date.now()}\n` + Array.from({ length: 100 }, (_, i) => `第${i}段 测试内容。`.repeat(30)).join('\n');
  const uploaded = await page.request.post('/api/v1/books', { headers, multipart: { file: { name: 'regression.txt', mimeType: 'text/plain', buffer: Buffer.from(text) } } });
  expect(uploaded.status()).toBe(201);
  const book = await uploaded.json();
  const url = `/api/v1/books/${book.id}`;
  try {
    await expect.poll(async () => (await (await page.request.get(url, { headers })).json()).status).toBe('ready');
    const locator = { type: 'txt', v: 1, para: 2, offset: 0 };
    for (let i = 0; i < 55; i++) {
      expect((await page.request.post(`${url}/notes`, { headers, data: { body: `分页笔记 ${i}`, locator } })).status()).toBe(201);
      expect((await page.request.post(`${url}/annotations`, { headers, data: { quote: `分页标注 ${i}`, locator } })).status()).toBe(201);
    }
    await page.goto(`/read/${book.id}`);
    await page.getByRole('button', { name: '搜索', exact: true }).click();
    for (const [kind, query] of [['我的笔记', '分页笔记'], ['我的标注', '分页标注']]) {
      await page.getByRole('tab', { name: kind }).click();
      await page.getByLabel('搜索关键词').fill(query);
      await page.getByLabel('搜索关键词').press('Enter');
      await expect(page.getByTestId('search-hit')).toHaveCount(50);
      await page.getByRole('button', { name: '加载更多' }).click();
      await expect(page.getByTestId('search-hit')).toHaveCount(55);
      await expect(page.getByRole('button', { name: '加载更多' })).toHaveCount(0);
    }
    await page.goto('/'); // 先离开阅读页，避免活跃的自动保存影响模拟
    const saved = await (await page.request.put(`${url}/progress`, { headers, data: { locator, percent: 2, force: true } })).json();
    const me = await (await page.request.get('/api/v1/users/me', { headers })).json();
    const local = { locator: { ...locator, para: 4 }, percent: 4, base: saved.revision };
    await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: `everread:pending-progress:${me.id}:${book.id}`, value: local });
    const remote = await (await page.request.put(`${url}/progress`, { headers, data: { locator: { ...locator, para: 8 }, percent: 8, base_revision: saved.revision } })).json();
    await page.goto(`/read/${book.id}`);
    await expect(page.getByTestId('progress-conflict')).toBeVisible();
    expect((await (await page.request.get(`${url}/progress`, { headers })).json()).revision).toBe(remote.revision);
    await page.getByRole('button', { name: '跳到该位置' }).click();
    await expect(page.getByTestId('progress-conflict')).toHaveCount(0);
    expect((await (await page.request.get(`${url}/progress`, { headers })).json()).locator.para).toBe(8);
  } finally {
    await page.goto('/');
    await page.request.delete(url, { headers });
    await page.request.delete(`${url}/my-records`, { headers });
    await page.context().close();
  }
});

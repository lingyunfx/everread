import { test, expect } from '@playwright/test';
import { login, token } from './helpers';

test('管理员页面创建停用启用重置，以及图书馆下载', async ({ page }) => {
  await login(page, process.env.FIRST_SUPERUSER!, process.env.FIRST_SUPERUSER_PASSWORD!);
  await page.getByTitle('账号设置', { exact: true }).click();
  await page.getByRole('link', { name: /用户管理/ }).click();
  const email = process.env.TEST_MEMBER_EMAIL!;
  await page.getByLabel('邮箱', { exact: true }).fill(email);
  await page.getByLabel('姓名', { exact: true }).fill('界面回归临时用户');
  await page.getByRole('button', { name: '创建账号' }).click();
  await expect(page.getByTestId('temporary-password')).not.toBeEmpty();
  await page.getByRole('button', { name: '已保存，关闭' }).click();
  const row = page.getByTestId('user-row').filter({ hasText: email });
  await row.getByRole('button', { name: '停用', exact: true }).click();
  await page.getByRole('button', { name: '确认', exact: true }).click();
  await expect(row).toContainText('已停用');
  await row.getByRole('button', { name: '启用', exact: true }).click();
  await page.getByRole('button', { name: '确认', exact: true }).click();
  await expect(row).toContainText('已启用');
  await row.getByRole('button', { name: '重置密码', exact: true }).click();
  await page.getByRole('button', { name: '确认', exact: true }).click();
  await expect(page.getByTestId('temporary-password')).not.toBeEmpty();
  await page.getByRole('button', { name: '已保存，关闭' }).click();
  const headers = { Authorization: `Bearer ${await token(page)}` };
  const filename = `下载验证-${Date.now()}.txt`;
  const response = await page.request.post('/api/v1/books', { headers, multipart: { file: { name: filename, mimeType: 'text/plain', buffer: Buffer.from(filename + '\n下载验证正文') } } });
  expect(response.status()).toBe(201);
  const book = await response.json();
  try {
    await expect.poll(async () => (await (await page.request.get(`/api/v1/books/${book.id}`, { headers })).json()).status).toBe('ready');
    await page.goto('/manage');
    const bookRow = page.getByTestId('manage-row').filter({ hasText: filename.replace('.txt','') });
    await bookRow.getByRole('button', { name: '私有', exact: true }).click();
    await expect(bookRow).toContainText('已公开');
    await page.goto('/library');
    const card = page.getByTestId('library-card').filter({ hasText: filename.replace('.txt','') });
    const pending = page.waitForEvent('download');
    await card.getByRole('button', { name: '下载原文件' }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe(filename);
    expect(await download.failure()).toBeNull();
  } finally {
    await page.request.delete(`/api/v1/books/${book.id}`, { headers });
    await page.request.delete(`/api/v1/books/${book.id}/my-records`, { headers });
  }
});

import { expect, test } from '@playwright/test';
import { newUserPage, findBookId } from './helpers';

test('三种格式的正文左右点击均不翻页', async ({ browser }) => {
  const p = await newUserPage(browser, 'alice');
  try {
    for (const [title, selector] of [['永读示例文本书', 'pdf-scroll'], ['示例UTF8', 'txt-scroll'], ['永读示例 EPUB', 'epub-host']]) {
      const id = await findBookId(p, title);
      await p.goto(`/read/${id}`);
      const view = p.getByTestId(selector);
      await expect(view).toBeVisible();
      const label = p.getByTestId('location-label');
      await expect(label).not.toHaveText('加载中…');
      if (selector === 'epub-host') await expect(view.locator('iframe').first()).toBeAttached();
      const before = await label.textContent();
      const box = (await view.boundingBox())!;
      for (const x of [0.15, 0.85]) {
        await p.mouse.click(box.x + box.width * x, box.y + box.height * 0.3);
        await expect(label).toHaveText(before!);
      }
    }
  } finally { await p.context().close(); }
});

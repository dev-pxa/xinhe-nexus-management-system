import { expect, test } from '@playwright/test';

const plans = [
  {
    id: 1,
    name: '确认设备验收',
    priority: 'CRITICAL',
    ownerName: '林悦',
    customerName: '华东智造',
    collaboratorName: '周敏',
    assigneeUserId: 27,
    assignerName: '许宁',
    sourceDate: '2026-11-30',
    displayDate: '2026-12-02',
  },
  {
    id: 2,
    name: '准备项目报价',
    priority: 'IMPORTANT',
    ownerName: '许宁',
    customerName: '远山科技',
    collaboratorName: '李静',
  },
  {
    id: 3,
    name: '回复交付确认',
    priority: 'URGENT',
    ownerName: '许宁',
    customerName: '北辰物流',
    collaboratorName: '周敏',
  },
  {
    id: 4,
    name: '归档客户纪要',
    priority: 'ROUTINE',
    ownerName: '许宁',
    customerName: '星河商贸',
  },
  {
    id: 5,
    name: '整理拜访清单',
    priority: 'IMPORTANT',
    ownerName: '许宁',
    customerName: '远山科技',
  },
].map((plan) => ({
  ...plan,
  planDate: plan.sourceDate || (plan.id === 5 ? '2026-12-01' : '2026-12-02'),
  dayTotal: plan.id === 5 ? 1 : 4,
  dayCompleted: 1,
  completed: plan.id >= 4,
  canComplete: plan.id !== 5,
  canEdit: plan.id !== 5,
}));

for (const period of ['daily', 'weekly'] as const) {
  const weekly = period === 'weekly';
  const displayPlans = weekly
    ? plans.map((plan) => ({
        ...plan,
        planDate:
          plan.id === 1
            ? '2026-11-23'
            : plan.id === 5
            ? '2026-11-30'
            : '2026-12-07',
        sourceDate: plan.id === 1 ? '2026-11-23' : undefined,
        displayDate: plan.id === 5 ? '2026-11-30' : '2026-12-07',
      }))
    : plans;
  for (const width of [1440, 390]) {
    test(`${weekly ? '每周' : '每日'}计划截图审查（${width}px）`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.setFixedTime(
        new Date(weekly ? '2026-12-09T04:00:00Z' : '2026-12-02T04:00:00Z'),
      );

      await page.route('**/api/**', (route) => {
        const path = new URL(route.request().url()).pathname;
        const data =
          path === '/api/auth/current'
            ? {
                id: 16,
                name: '许宁',
                companyId: 1,
                roles: ['COMPANY_ADMIN'],
                permissions: [],
              }
            : path === `/api/crm/${period}-plan-items`
            ? { items: displayPlans, total: 38 }
            : path.endsWith('/feishu-reminders')
            ? false
            : [];
        return route.fulfill({ json: { code: 0, data } });
      });

      await page.goto(`/crm/${period}-plans?year=2026&month=12`);
      const list = page.getByRole('region', { name: '计划项列表' });
      const cards = list.locator('article');
      await expect(cards).toHaveCount(5, { timeout: 20_000 });
      await expect(list).toHaveCSS('background-color', 'rgb(245, 245, 245)');
      await expect(cards.first()).not.toHaveCSS('box-shadow', 'none');
      await expect(
        page.getByText(weekly ? '本周' : '今天', { exact: true }),
      ).toBeVisible();
      await expect(page.getByText('1/4 已完成')).toBeVisible();
      await expect(page.getByText('1/1 已完成')).toBeVisible();
      await expect(cards.first()).toContainText('指派人：许宁');
      await expect(cards.first()).toContainText(
        weekly ? '由 11月23日—11月29日 顺延' : '由 11月30日 顺延',
      );
      await expect(cards.nth(3).locator('.ant-tag-success')).toHaveText(
        '已完成',
      );
      await expect(cards.nth(4).locator('.ant-tag-success')).toHaveText(
        '已完成',
      );

      const legend = page.getByRole('group', { name: '计划级别图例' });
      const colors = await legend
        .locator('li > span[aria-hidden="true"]')
        .evaluateAll((swatches) =>
          swatches.map((swatch) => getComputedStyle(swatch).backgroundColor),
        );
      expect(new Set(colors).size).toBe(4);
      await expect(list.locator('.anticon-flag')).toHaveCount(5);
      for (const [index, color] of colors.entries()) {
        await expect(cards.nth(index).locator('.anticon-flag')).toHaveCSS(
          'color',
          color,
        );
        await expect(cards.nth(index)).toHaveCSS(
          'background-color',
          'rgb(255, 255, 255)',
        );
      }

      const boxes = await Promise.all(
        [0, 1, 2].map((index) => cards.nth(index).boundingBox()),
      );
      const [first, second, third] = boxes;
      expect(first && second && third).toBeTruthy();
      if (!first || !second || !third) return;
      const complete = cards.first().getByRole('button', { name: '标为完成' });
      const edit = cards.first().getByRole('button', { name: /^编\s*辑$/ });
      if (width === 390) {
        expect(second.x).toBe(first.x);
        expect(second.y).toBeGreaterThan(first.y);
        await expect(complete).toBeHidden();
        await expect(edit).toBeHidden();
      } else {
        expect(second.y).toBe(first.y);
        expect(second.x).toBeGreaterThan(first.x);
        expect(third.x).toBe(first.x);
        expect(third.y).toBeGreaterThan(first.y);
        await expect(complete).toBeVisible();
        await expect(edit).toBeVisible();
      }

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: testInfo.outputPath(`${period}-plan-${width}.png`),
        fullPage: true,
        animations: 'disabled',
        scale: 'css',
      });

      if (width === 390) {
        const more = cards
          .first()
          .getByRole('button', { name: '确认设备验收的操作' });
        await more.click();
        await expect(more).toHaveAttribute('aria-expanded', 'true');
        await expect(complete).toBeVisible();
        await expect(edit).toBeVisible();
        const editFill = await cards
          .nth(1)
          .locator('.anticon-flag')
          .evaluate(
            (flag) => getComputedStyle(flag.parentElement!).backgroundColor,
          );
        await expect(edit).toHaveCSS('background-color', editFill);
        const completeBox = await complete.boundingBox();
        const editBox = await edit.boundingBox();
        expect(completeBox?.height).toBeGreaterThanOrEqual(44);
        expect(editBox?.height).toBeGreaterThanOrEqual(44);
        expect(editBox?.x).toBeGreaterThan(completeBox?.x ?? 0);
        await page.screenshot({
          path: testInfo.outputPath(`${period}-plan-390-swipe.png`),
          fullPage: true,
          animations: 'disabled',
          scale: 'css',
        });
      }
    });
  }
}

import { expect, test } from '@playwright/test';

const priorities = ['CRITICAL', 'IMPORTANT', 'URGENT', 'ROUTINE'];
const priorityRank = (priority: string) => {
  const index = priorities.indexOf(priority);
  return index === -1 ? priorities.length : index;
};

for (const period of ['daily', 'weekly'] as const) {
  const endpoint = `/api/crm/${period}-plan-items`;
  const listPath = `/crm/${period}-plans`;
  const weekly = period === 'weekly';
  const day = weekly ? '2026-11-30' : '2026-12-02';
  const sourceDate = weekly ? '2026-11-23' : '2026-11-30';
  const carryover = weekly ? '由 11月23日—11月29日 顺延' : '由 11月30日 顺延';
  for (const width of [1280, 390]) {
    test(`${
      weekly ? '每周' : '每日'
    }计划卡片直达编辑、只读权限与逐条新增（${width}px）`, async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      await page.clock.install({ time: new Date('2026-12-02T04:00:00Z') });
      await page.emulateMedia({
        reducedMotion: width === 390 ? 'reduce' : 'no-preference',
      });
      let isAssignee = false;
      await page.route('**/api/auth/current', (route) =>
        route.fulfill({
          json: {
            code: 0,
            data: {
              id: isAssignee ? 27 : 16,
              name: isAssignee ? '王小雨' : '测试员工',
              companyId: 1,
              roles: [isAssignee ? 'COMPANY_USER' : 'COMPANY_ADMIN'],
              permissions: isAssignee ? ['crm:plan:view'] : [],
            },
          },
        }),
      );
      await page.route('**/api/approval-center/feishu-reminders', (route) =>
        route.fulfill({ json: { code: 0, data: false } }),
      );
      for (const path of ['/plan-eligible-users', '/customers/mine', '/'+period+'-plan-owners']) {
        await page.route(`**/api/crm${path}`, (route) =>
          route.fulfill({ json: { code: 0, data: [] } }),
        );
      }

      const items: Array<{
        id: number;
        name: string;
        priority: string;
        contentHtml: string;
        version: number;
        sourceDate?: string;
        displayDate?: string;
        customerName?: string;
        customerNo?: string;
        ownerName?: string;
        collaboratorName?: string;
        assignerName?: string;
        assigneeUserId?: number;
        canEdit: boolean;
        canComplete: boolean;
        completed: boolean;
      }> = [
        {
          id: 1,
          name: '确认验收安排',
          priority: 'CRITICAL',
          contentHtml: '<p>联系客户确认时间</p>',
          version: 1,
          sourceDate,
          displayDate: day,
          customerName: '验收客户华东供应链协同服务有限公司',
          customerNo: 'CRM-CUSTOMER-10001',
          ownerName: '归属员工陈雨',
          collaboratorName: '同事小林',
          canEdit: true,
          canComplete: true,
          completed: false,
        },
        {
          id: 2,
          name: '更新项目报价',
          priority: 'IMPORTANT',
          contentHtml: '',
          version: 0,
          canEdit: false,
          canComplete: false,
          completed: false,
        },
      ];
      let unavailable = true;
      const postedNames: string[] = [];
      await page.route(`**${endpoint}**`, async (route) => {
        const url = new URL(route.request().url());
        const method = route.request().method();
        const id = Number(url.pathname.replace(endpoint + '/', ''));
        const respond = (data: unknown) =>
          route.fulfill({ json: { code: 0, data } });
        if (url.pathname.endsWith('/assignment-options')) {
          return respond({
            canAssign: !isAssignee,
            employees: isAssignee ? [] : [{ id: 27, name: '王小雨' }],
          });
        }
        if (method === 'POST') {
          const body = route.request().postDataJSON();
          expect(body).not.toHaveProperty('items');
          expect(body.contentHtml).toBe('');
          postedNames.push(body.name);
          const assigned = body.name === '补充试用资料';
          expect(body.assignmentEnabled).toBe(assigned);
          if (assigned) expect(body.assigneeUserId).toBe(27);
          items.push({
            ...body,
            id: items.length + 1,
            version: 0,
            ownerName: assigned ? '王小雨' : undefined,
            assignerName: assigned ? '测试员工' : undefined,
            canEdit: true,
            canComplete: true,
            completed: false,
          });
          return respond({ id: items.length, planDate: day });
        }
        if (method === 'PUT') {
          const body = route.request().postDataJSON();
          if (url.pathname.endsWith('/completion')) {
            const completionId = Number(url.pathname.split('/').at(-2));
            const item = items.find((entry) => entry.id === completionId)!;
            item.completed = body.completed;
            item.version += 1;
            return respond(null);
          }
          expect(body.version).toBe(items[0].version);
          Object.assign(items[0], body, { version: items[0].version + 1 });
          return respond(null);
        }
        if (id) {
          const item = items.find((entry) => entry.id === id);
          return respond({
            ...item,
            planDate: item?.sourceDate || day,
            ownerName: item?.ownerName || '测试员工',
            canEdit: !isAssignee,
          });
        }
        if (unavailable) {
          return route.fulfill({
            status: 500,
            json: { code: 500, message: '计划项暂时无法加载' },
          });
        }
        const results =
          url.searchParams.get('month') === '12'
            ? items
                .filter((item) => !isAssignee || item.assigneeUserId === 27)
                .sort(
                  (a, b) =>
                    Number(a.completed) - Number(b.completed) ||
                    priorityRank(a.priority) - priorityRank(b.priority),
                )
            : [];
        return respond({
          total: results.length,
          items: results.map((item) => ({
            ...item,
            planDate: item.sourceDate || day,
            canEdit: item.canEdit && !isAssignee,
            dayTotal: results.length,
            dayCompleted: results.filter((record) => record.completed).length,
          })),
        });
      });

      await page.goto(`${listPath}?year=2026&month=12&ownerUserId=16`);
      await expect(
        page.locator('.ant-alert').getByText('计划项暂时无法加载'),
      ).toBeVisible({ timeout: 20_000 });
      unavailable = false;
      await page.getByRole('button', { name: /^重\s*试$/ }).click();
      const first = page.getByRole('link', { name: /确认验收安排/ });
      const second = page.getByRole('link', { name: /更新项目报价/ });
      await expect(first).toBeVisible();
      const enterAnimation = await page
        .getByRole('region', { name: '计划项列表' })
        .evaluate((list) => getComputedStyle(list).animationName);
      if (width === 390) expect(enterAnimation).toBe('none');
      else expect(enterAnimation).not.toBe('none');
      await expect(first).toContainText('验收客户');
      await expect(first).not.toContainText('CRM-CUSTOMER-10001');
      await expect(first).toContainText('归属员工陈雨');
      await expect(first).toContainText('同事小林');
      await expect(first).toContainText(carryover);
      await expect(first.locator('xpath=ancestor::section')).toContainText(
        weekly ? '11月30日—12月6日' : '12月2日',
      );
      await expect(page.getByText(carryover, { exact: true })).toHaveCount(1);
      await expect(second).toContainText('更新项目报价');
      const firstCard = first.locator('xpath=ancestor::article');
      const secondCard = second.locator('xpath=ancestor::article');
      const background = (link: typeof first) =>
        link
          .locator('xpath=ancestor::article')
          .evaluate((card) => getComputedStyle(card).backgroundColor);
      const criticalBackground = await background(first);
      expect(criticalBackground).toBe(await background(second));
      const legend = page.getByRole('group', { name: '计划级别图例' });
      await expect(legend.getByRole('listitem')).toHaveText([
        '重要又紧急',
        '重要不紧急',
        '紧急不重要',
        '不重要不紧急',
      ]);
      const swatches = await legend
        .locator('li > span[aria-hidden="true"]')
        .evaluateAll((elements) =>
          elements.map((element) => getComputedStyle(element).backgroundColor),
        );
      expect(new Set(swatches).size).toBe(4);
      const firstAccent = await firstCard
        .locator('.anticon-flag')
        .evaluate((flag) => getComputedStyle(flag).color);
      expect(firstAccent).toBe(swatches[0]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);

      const complete = firstCard.getByRole('button', { name: '标为完成' });
      const undo = firstCard.getByRole('button', { name: '标为未完成' });
      const actions = firstCard.getByRole('button', {
        name: '确认验收安排的操作',
      });
      const edit = firstCard.getByRole('button', { name: /^编\s*辑$/ });
      await expect(
        secondCard.getByRole('button', { name: '标为完成' }),
      ).toHaveCount(0);
      if (width === 390) {
        const ownerField = first.getByText('归属员工陈雨', { exact: true });
        const customerField = first.getByText(items[0].customerName!, {
          exact: true,
        });
        const ownerBounds = (await ownerField.boundingBox())!;
        const customerBounds = (await customerField.boundingBox())!;
        expect(Math.abs(ownerBounds.y - customerBounds.y)).toBeLessThan(1);
        expect(customerBounds.x).toBeGreaterThan(ownerBounds.x);
        expect(
          await customerField.evaluate((element) => element.scrollWidth),
        ).toBeGreaterThan(customerBounds.width);
        await expect(complete).toBeHidden();
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const session = await page.context().newCDPSession(page);
        await session.send('Emulation.setTouchEmulationEnabled', {
          enabled: true,
        });
        const rect = (await first.boundingBox())!;
        const x = Math.floor(rect.x + rect.width - 10);
        const y = Math.floor(rect.y + rect.height / 2);
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x, y }],
        });
        for (const distance of [18, 48, 92, 130]) {
          await session.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: x - distance, y }],
          });
        }
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        });
        await expect(actions).toHaveAttribute('aria-expanded', 'true');
        const surface = firstCard.locator(':scope > div').first();
        await expect(surface).toHaveCSS('transition-timing-function', /1\.16/);
        await expect(surface).toHaveCSS(
          'transform',
          'matrix(1, 0, 0, 1, -168, 0)',
        );
        await expect(page).toHaveURL((url) => url.pathname === listPath);
        await expect(edit).toBeVisible();
        await session.detach();
      } else {
        await expect(edit).toBeVisible();
        await page
          .getByRole('region', { name: '计划项列表' })
          .evaluate((list) =>
            Promise.all(
              list.getAnimations().map((animation) => animation.finished),
            ),
          );
        const firstBounds = (await firstCard.boundingBox())!;
        const secondBounds = (await secondCard.boundingBox())!;
        expect(secondBounds.y).toBe(firstBounds.y);
        expect(secondBounds.x).toBeGreaterThan(firstBounds.x);
        expect(secondBounds.width).toBe(firstBounds.width);
      }
      await complete.click();
      await expect(page.getByText('1/2 已完成')).toBeVisible();
      await expect(
        firstCard.getByText('已完成', { exact: true }),
      ).toBeVisible();
      await expect(
        firstCard.getByText(carryover, { exact: true }),
      ).toBeVisible();
      await expect(firstCard.locator('del')).toHaveText('确认验收安排');
      await expect(
        page
          .getByRole('region', { name: '计划项列表' })
          .locator('article')
          .first(),
      ).toContainText('更新项目报价');
      if (width === 390) {
        await expect(actions).toHaveAttribute('aria-expanded', 'false');
        await actions.click();
      }
      await undo.click();
      await expect(page.getByText('0/2 已完成')).toBeVisible();
      await expect(firstCard.getByText('已完成', { exact: true })).toHaveCount(
        0,
      );
      await expect(firstCard.locator('del')).toHaveCount(0);
      await expect(
        page
          .getByRole('region', { name: '计划项列表' })
          .locator('article')
          .first(),
      ).toContainText('确认验收安排');

      await first.click();
      await expect(page).toHaveURL(/\/items\/1\/edit\?/);
      await expect(page.getByText(carryover, { exact: true })).toBeVisible();
      await expect(page.getByLabel('计划内容（选填）')).toHaveValue(
        '联系客户确认时间',
      );
      await page.getByLabel('计划名称').fill('确认设备验收安排');
      await page.getByRole('combobox', { name: '级别' }).press('ArrowDown');
      await page
        .locator('.ant-select-dropdown:visible')
        .getByText('紧急不重要', { exact: true })
        .click();
      await page.getByRole('button', { name: /^保\s*存$/ }).click();
      await expect(page).toHaveURL(
        (url) =>
          url.pathname + url.search ===
          `${listPath}?year=2026&month=12&ownerUserId=16`,
      );
      const updated = page.getByRole('link', { name: /确认设备验收安排/ });
      await expect(updated).toBeVisible();
      expect(await background(updated)).toBe(criticalBackground);
      await expect(updated.locator('.anticon-flag')).toHaveCSS(
        'color',
        swatches[2],
      );
      const updatedCard = updated.locator('xpath=ancestor::article');
      if (width === 390) {
        await updatedCard
          .getByRole('button', { name: '确认设备验收安排的操作' })
          .click();
      }
      await updatedCard.getByRole('button', { name: /^编\s*辑$/ }).click();
      await expect(page).toHaveURL(/\/items\/1\/edit\?/);
      await page.getByRole('button', { name: /^取\s*消$/ }).click();
      await expect(page).toHaveURL(
        (url) =>
          url.pathname + url.search ===
          `${listPath}?year=2026&month=12&ownerUserId=16`,
      );

      await page.getByRole('button', { name: '新增计划项' }).click();
      await expect(page).toHaveURL((url) => url.pathname === `${listPath}/new`);
      await page.getByRole('button', { name: /^保\s*存$/ }).click();
      await expect(page.getByText('请填写计划名称')).toBeVisible();
      const name = page.getByLabel('计划名称');
      await name.fill('补充试用资料');
      const assignmentSwitch = page.getByRole('switch', {
        name: '指派给下级员工',
      });
      await assignmentSwitch.click();
      await page.getByRole('button', { name: '保存并继续新增' }).click();
      await expect(page.getByText('请选择被指派员工')).toBeVisible();
      await page.getByRole('combobox', { name: '被指派人' }).press('ArrowDown');
      await page
        .locator('.ant-select-dropdown:visible')
        .getByText('王小雨', { exact: true })
        .click();
      await page.getByRole('button', { name: '保存并继续新增' }).click();
      await expect(name).toHaveValue('');
      await expect(assignmentSwitch).not.toBeChecked();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await name.fill('发送客户纪要');
      await page
        .locator('button[type="submit"][form="daily-plan-item-form"]')
        .click();
      await expect(
        page.getByRole('link', { name: '发送客户纪要' }),
      ).toBeVisible();
      const assignedPlan = page.getByRole('link', { name: /补充试用资料/ });
      await expect(assignedPlan).toContainText('指派人：测试员工');
      await expect(assignedPlan).toContainText('王小雨');
      expect(postedNames).toEqual(['补充试用资料', '发送客户纪要']);

      await page.goto(`${listPath}?year=2026&month=11`);
      await expect(page.getByText('本月暂无我的计划')).toBeVisible();

      isAssignee = true;
      await page.goto(`${listPath}?year=2026&month=12&ownerUserId=27`);
      await expect(assignedPlan).toContainText('指派人：测试员工');
      await expect(
        page.getByRole('link', { name: '发送客户纪要' }),
      ).toHaveCount(0);
      await assignedPlan.click();
      await expect(page).toHaveURL(/\/items\/3\/edit\?/);
      await expect(
        page.getByText('指派人：测试员工', { exact: true }),
      ).toBeVisible();
      await expect(page.getByLabel('计划名称')).toBeDisabled();
      await expect(page.getByRole('button', { name: /^保\s*存$/ })).toHaveCount(
        0,
      );
      await page.getByRole('button', { name: '标为完成' }).click();
      await expect(
        page.getByRole('button', { name: '标为未完成' }),
      ).toBeVisible();

      isAssignee = false;
      await page.goto(`${listPath}?year=2026&month=12&ownerUserId=16`);
      await assignedPlan.click();
      await expect(
        page.getByRole('button', { name: '标为未完成' }),
      ).toBeVisible();
      await expect(page.getByLabel('计划名称')).toBeEnabled();
      await expect(assignmentSwitch).toBeChecked();
      await expect(
        page
          .locator('.ant-select-selection-item')
          .filter({ hasText: '王小雨' }),
      ).toBeVisible();

      await page.goto(`${listPath}/items/3?year=2026&month=12&ownerUserId=16`);
      await expect(page).toHaveURL(
        /\/items\/3\/edit\?year=2026&month=12&ownerUserId=16/,
      );
      await expect(page.getByLabel('计划名称')).toHaveValue('补充试用资料');

      if (weekly) {
        await page.route('**/api/crm/weekly-plans/99', (route) =>
          route.fulfill({
            json: { code: 0, data: { weekStart: '2026-11-16' } },
          }),
        );
        await page.goto(`${listPath}/view/99`);
        await expect(page).toHaveURL(
          (url) =>
            url.pathname + url.search === `${listPath}?year=2026&month=11`,
        );
        await expect(page.getByText('本月暂无我的计划')).toBeVisible();
      }
    });
  }
}

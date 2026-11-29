import { expect, test } from '@playwright/test';

const a = {
  id: 11,
  companyId: 1,
  companyName: '苏州辰川科技有限公司',
  name: '张明',
  roles: ['COMPANY_USER'],
  permissions: [],
};
const b = { ...a, id: 21, companyId: 2, companyName: '无锡辰川商贸有限公司' };

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`账号菜单查询档案、拦截未保存编辑并切换公司（${viewport.width}px）`, async ({
    page,
  }, testInfo) => {
    let user = a;
    let switches = 0;
    await page.setViewportSize(viewport);
    await page.route('**/api/auth/current', (route) =>
      route.fulfill({ json: { code: 0, data: user } }),
    );
    await page.route('**/api/auth/switch-accounts', (route) => {
      expect(route.request().headers()['x-xinhe-account']).toBe('11:1');
      return route.fulfill({
        json: {
          code: 0,
          data: [
            {
              accountId: a.id,
              companyId: a.companyId,
              companyName: a.companyName,
              positionName: '总经理',
            },
            {
              accountId: b.id,
              companyId: b.companyId,
              companyName: b.companyName,
              positionName: '业务负责人',
            },
          ],
        },
      });
    });
    await page.route('**/api/auth/switch-account', (route) => {
      switches++;
      expect(route.request().headers()['x-xinhe-account']).toBe('11:1');
      expect(route.request().postDataJSON()).toEqual({
        accountId: b.id,
        companyId: b.companyId,
      });
      user = b;
      return route.fulfill({ json: { code: 0, data: b } });
    });
    await page.route('**/api/hr/profiles/me', (route) =>
      route.fulfill({
        status: 404,
        json: { code: 404, message: '个人档案不存在' },
      }),
    );
    await page.route('**/api/auth/profile', (route) =>
      route.fulfill({
        json: { code: 0, data: { displayName: a.name, phone: '13800138000' } },
      }),
    );
    await page.goto('/dashboard');
    const menu = page.getByRole('button', { name: '账号菜单', exact: true });
    await expect(menu).toContainText(a.companyName);
    if (viewport.width === 390) {
      await expect
        .poll(() =>
          menu.evaluate((element) => {
            const box = element.getBoundingClientRect();
            return {
              right: Math.round(window.innerWidth - box.right),
              height: Math.round(box.height),
            };
          }),
        )
        .toEqual({ right: 16, height: 44 });
    } else {
      await expect
        .poll(() =>
          menu.evaluate((element) => {
            const box = element.getBoundingClientRect();
            const sidebar = element.closest('aside')!.getBoundingClientRect();
            return [
              Math.round(box.left - sidebar.left),
              Math.round(sidebar.right - box.right),
            ];
          }),
        )
        .toEqual([12, 12]);
      await page.screenshot({
        path: testInfo.outputPath('account-entry-desktop.png'),
      });
    }
    await menu.click();
    await expect(
      page.getByRole('dialog', { name: '个人信息', exact: true }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: '查看个人档案' }).click();
    await expect(page).toHaveURL(/\/oa\/profile$/);
    const name = page.getByRole('textbox', { name: /姓名/ });
    await expect(name).toHaveValue(a.name);
    await expect(page.getByText('申请修改档案', { exact: true })).toHaveCount(
      0,
    );
    if (viewport.width === 390) {
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.locator('.ant-message-notice')).toHaveCount(0);
      await page.screenshot({
        animations: 'disabled',
        path: testInfo.outputPath('account-entry-mobile-390.png'),
      });
    }
    await name.fill('未保存的姓名');
    await menu.click();
    await page.getByRole('button', { name: '切换账号', exact: true }).click();
    await expect(
      page.getByRole('button', { name: /苏州辰川.*当前账号/ }),
    ).toBeDisabled();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(viewport.width);
    await page.getByRole('button', { name: /无锡辰川.*进入/ }).click();
    await page.getByRole('button', { name: '继续编辑' }).click();
    expect(switches).toBe(0);
    await expect(name).toHaveValue('未保存的姓名');
    await page.getByRole('button', { name: /无锡辰川.*进入/ }).click();
    await page.getByRole('button', { name: '仍要切换' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(menu).toContainText(b.companyName);
    expect(switches).toBe(1);
  });
}

test('更改密码使用独立表单并重新登录', async ({ page }) => {
  await page.route('**/api/auth/current', (route) =>
    route.fulfill({ json: { code: 0, data: a } }),
  );
  await page.route('**/api/auth/password', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      currentPassword: 'OldDemo123!',
      newPassword: 'NewDemo123!',
      confirmPassword: 'NewDemo123!',
    });
    return route.fulfill({ json: { code: 0 } });
  });
  await page.route('**/api/auth/logout', (route) =>
    route.fulfill({ json: { code: 0 } }),
  );
  await page.goto('/dashboard');
  await page.getByRole('button', { name: '账号菜单' }).click();
  await page.getByRole('button', { name: '更改密码', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '更改密码' });
  await dialog.getByLabel(/当前密码/).fill('OldDemo123!');
  await dialog
    .locator('input[autocomplete=new-password]')
    .first()
    .fill('NewDemo123!');
  await dialog.getByLabel(/确认新密码/).fill('NewDemo123!');
  await dialog.getByRole('button', { name: '保存新密码' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

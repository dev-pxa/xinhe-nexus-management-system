import { expect, test } from '@playwright/test';

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`跨公司账号查询和独立开户页可用（${viewport.width}px）`, async ({
    page,
  }, testInfo) => {
    const mobile = viewport.width === 390;
    await page.setViewportSize(viewport);
    const verifyWidth = () =>
      expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(viewport.width);
    const source = {
      userId: 11,
      companyId: 1,
      profileId: 10,
      displayName: '测试经理',
      phone: '13800138000',
      companyName: '甲科技',
      companyStatus: 'ENABLED',
      status: 'ENABLED',
    };
    let added = false;
    await page.route('**/api/auth/current', (route) =>
      route.fulfill({
        json: {
          code: 0,
          data: {
            id: 1,
            name: '平台管理员',
            companyId: null,
            roles: ['PLATFORM_ADMIN'],
            permissions: ['*'],
          },
        },
      }),
    );
    await page.route('**/api/system/companies', (route) =>
      route.fulfill({
        json: {
          code: 0,
          data: [
            { id: 1, companyName: '甲科技', status: 'ENABLED' },
            { id: 2, companyName: '乙商贸', status: 'ENABLED' },
          ],
        },
      }),
    );
    await page.route('**/api/system/positions?*', (route) => {
      expect(new URL(route.request().url()).searchParams.get('companyId')).toBe(
        '2',
      );
      return route.fulfill({
        json: {
          code: 0,
          data: [
            {
              id: 22,
              positionName: '总经理',
              orgName: '总经办',
              status: 'ENABLED',
            },
          ],
        },
      });
    });
    await page.route('**/api/system/users/cross-company*', (route) => {
      if (route.request().method() === 'POST') {
        expect(route.request().postDataJSON()).toMatchObject({
          phone: '13800138000',
          sourceUserId: 11,
          sourceCompanyId: 1,
          sourceProfileId: 10,
          companyId: 2,
          positionId: 22,
          companyAdmin: false,
        });
        added = true;
        return route.fulfill({
          json: { code: 0, data: { id: 21, profileCopied: true } },
        });
      }
      const phone = new URL(route.request().url()).searchParams.get('phone');
      const rows = phone === source.phone ? [source] : [];
      if (added)
        rows.push({
          ...source,
          userId: 21,
          companyId: 2,
          profileId: 20,
          companyName: '乙商贸',
        });
      return route.fulfill({ json: { code: 0, data: rows } });
    });
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto('/system/cross-company-accounts');
    await page.getByPlaceholder('输入完整手机号').fill('13800138001');
    await Promise.all([
      page.waitForResponse((response) => {
        const url = new URL(response.url());
        return (
          url.pathname === '/api/system/users/cross-company' &&
          url.searchParams.get('phone') === '13800138001'
        );
      }),
      page.getByRole('button', { name: /^查\s*询$/ }).click(),
    ]);
    await expect(page.getByText('未找到该手机号对应的账号')).toBeVisible();
    expect(pageErrors).toEqual([]);
    await expect(
      page.getByRole('button', { name: '添加任职公司' }),
    ).toHaveCount(0);
    await page.getByPlaceholder('输入完整手机号').fill('13800138000');
    await page.getByRole('button', { name: /^查\s*询$/ }).click();
    const add = page.getByRole('button', { name: '添加任职公司' });
    await expect(add).toBeVisible();
    await verifyWidth();
    if (mobile) {
      await expect(page.getByRole('list', { name: '任职公司' })).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath('cross-company-accounts-mobile-390.png'),
      });
    }
    await add.click();
    await expect(page).toHaveURL(/cross-company-accounts\/new$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.reload();
    await expect(page.getByLabel('登录手机号')).toHaveValue(source.phone);
    await verifyWidth();
    if (mobile) {
      await page.screenshot({
        path: testInfo.outputPath('cross-company-create-mobile-390.png'),
      });
    }
    await page.getByRole('button', { name: '返回账号列表' }).click();
    await expect(page.getByPlaceholder('输入完整手机号')).toHaveValue(
      source.phone,
    );
    await add.click();
    await page.getByLabel('目标公司', { exact: true }).click();
    await expect(
      page
        .locator('.ant-select-item-option-disabled')
        .getByText('甲科技（已有账号）'),
    ).toBeVisible();
    await page
      .locator('.ant-select-item-option-content')
      .getByText('乙商贸', { exact: true })
      .click();
    await page.getByLabel('目标公司岗位').click();
    await page
      .locator('.ant-select-item-option-content')
      .getByText('总经办 / 总经理')
      .click();
    await page.getByRole('button', { name: '创建账号' }).click();
    await expect(page.getByText('账号和档案创建成功')).toBeVisible();
    await expect(page).toHaveURL(/cross-company-accounts$/);
    if (mobile) {
      await expect(
        page.getByRole('list', { name: '任职公司' }).getByText('乙商贸'),
      ).toBeVisible();
    } else {
      await expect(
        page.getByRole('row', { name: /乙商贸.*已建档/ }),
      ).toBeVisible();
    }
    await verifyWidth();
  });
}

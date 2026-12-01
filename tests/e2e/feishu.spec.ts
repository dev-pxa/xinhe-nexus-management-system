import { expect, test, type Page } from '@playwright/test';

// Umi dev serves a compilation page before its federated dependencies are ready.
test.beforeAll(async ({ browser, baseURL }) => {
  test.setTimeout(90000);
  const page = await browser.newPage({ baseURL });
  try {
    await page.route('**/api/auth/current', (r) =>
      r.fulfill({ json: { code: 401, data: null } }),
    );
    await expect(async () => {
      await page.goto('/login');
      await expect(page.getByPlaceholder('手机号或账号')).toBeVisible({
        timeout: 8000,
      });
    }).toPass({ timeout: 75000 });
  } finally {
    await page.close();
  }
});

const user = {
  id: 71,
  companyId: 12,
  companyName: '南方公司',
  name: '李晴',
  username: 'li',
  roles: ['COMPANY_ADMIN'],
  permissions: ['*'],
};
const companies = [
  { accountId: 70, companyId: 11, companyName: '北方公司' },
  { accountId: 71, companyId: 12, companyName: '南方公司' },
];
async function embed(
  page: Page,
  { multi = false, unbound = false, deny = false } = {},
) {
  let bound = !unbound,
    starts = 0;
  await page.route(/^https?:\/\/[^/]+\/api\//, (r) =>
    r.fulfill({ json: { code: 0, data: [] } }),
  );
  await page.route('**/api/auth/current', (r) =>
    r.fulfill({ json: { code: 0, data: user } }),
  );
  await page.addInitScript(() => {
    Object.assign(window, {
      tt: {
        requestAccess: (options: {
          appID: string;
          success: (v: { code: string }) => void;
        }) => {
          if (options.appID !== 'cli_example')
            throw new Error('App ID mismatch');
          options.success({ code: 'native-test-code' });
        },
      },
    });
  });
  await page.route('**/api/auth/feishu/native/start', (r) => {
    starts++;
    return r.fulfill({
      json: { code: 0, data: { flow: 'mock-flow', appId: 'cli_example' } },
    });
  });
  await page.route('**/api/auth/feishu/native/complete', (r) => {
    expect(r.request().postDataJSON()).toEqual({
      flow: 'mock-flow',
      code: 'native-test-code',
    });
    return r.fulfill({ json: { code: 0, data: true } });
  });
  await page.route('**/api/auth/feishu/session', (r) => {
    const { accountId, companyId } = r.request().postDataJSON();
    if (deny)
      return r.fulfill({
        status: 403,
        json: { code: 403, message: '账号已停用，请联系平台管理员' },
      });
    if (accountId) expect([accountId, companyId]).toEqual([71, 12]);
    const data = !bound
      ? { step: 'bind', name: '飞书李晴' }
      : multi && !accountId
      ? { step: 'company', companies }
      : { step: 'done', user };
    return r.fulfill({ json: { code: 0, data } });
  });
  await page.route('**/api/auth/feishu/verify', (r) => {
    expect(r.request().postDataJSON()).toMatchObject({
      identifier: '13800000001',
      password: 'example-password',
    });
    return r.fulfill({
      json: {
        code: 0,
        data: companies.map((company) => ({ ...company, name: user.name })),
      },
    });
  });
  await page.route('**/api/auth/feishu/bind', (r) => {
    expect(r.request().postDataJSON().accountId).toBe(71);
    bound = true;
    return r.fulfill({ json: { code: 0, data: true } });
  });
  return () => starts;
}
for (const width of [1280, 390]) {
  test.describe('飞书 ' + width, () => {
    test.use({
      viewport: { width, height: 850 },
      userAgent: 'Mozilla/5.0 Lark/7.30 Feishu',
    });
    test('机器人结果链接免登后打开对应申请', async ({ page }) => {
      await embed(page);
      const ref = '044e7522-65ca-4cea-a054-a5a0b54126a6';
      await page.route('**/api/approval-center/refs/' + ref, (r) =>
        r.fulfill({
          json: {
            code: 0,
            data: {
              companyName: '南方公司',
              resultOnly: true,
              task: {
                type: 'CORRECTION',
                node: 'APPROVED',
                applicantName: '李晴',
              },
              data: {
                punchType: 'IN',
                requestedPunchTime: '2026-12-01 09:00',
                reason: '出差补卡',
              },
            },
          },
        }),
      );
      await page.goto('/a/' + ref);
      await expect(page.getByText('出差补卡')).toBeVisible();
      await expect(page).toHaveURL(new RegExp('/a/' + ref + '$'));
      await expect(page.getByRole('button', { name: '审核通过' })).toHaveCount(
        0,
      );
    });
    test('工作台根地址自动以本人进入', async ({ page }) => {
      const starts = await embed(page);
      await page.goto('/');
      await expect(page).toHaveURL(/\/dashboard$/);
      expect(starts()).toBe(1);
    });
    test('客户端就绪前展示验证动效，凭证丢失后可重新进入首次绑定', async ({
      page,
    }) => {
      const starts = await embed(page, { unbound: true });
      await page.addInitScript(() => {
        Object.assign(window, {
          h5sdk: {
            ready: (callback: () => void) =>
              window.addEventListener('mock-sdk-ready', callback),
          },
        });
      });
      const complete = '**/api/auth/feishu/native/complete';
      await page.route(
        complete,
        (route) =>
          route.fulfill({
            status: 401,
            json: {
              code: 401,
              message: '当前窗口未保留本次登录凭证，请在飞书工作台重新打开应用',
            },
          }),
        { times: 1 },
      );
      await page.goto('/');
      const loading = page.getByRole('heading', { name: '正在验证飞书身份' });
      await expect(loading).toBeVisible();
      expect(starts()).toBe(0);
      const ready = () =>
        page.evaluate(() => window.dispatchEvent(new Event('mock-sdk-ready')));
      await expect(async () => {
        await ready();
        await expect(
          page.getByRole('heading', { name: '登录暂未完成' }),
        ).toBeVisible({ timeout: 500 });
      }).toPass({ timeout: 5000 });
      await expect(page.getByRole('alert')).toContainText(
        '当前窗口未保留本次登录凭证',
      );
      await page.getByRole('button', { name: '重新验证' }).click();
      await expect(loading).toBeVisible();
      await expect(async () => {
        await ready();
        await expect(page.getByLabel('手机号或账号')).toBeVisible({
          timeout: 500,
        });
      }).toPass({ timeout: 5000 });
      expect(starts()).toBe(2);
    });
    test('绑定、复用公司列表、返回深链、刷新和重新进入', async ({ page }) => {
      const starts = await embed(page, { unbound: true, multi: true });
      const target = '/oa/attendance?source=feishu#detail';
      await page.goto(target);
      await page.getByLabel('手机号或账号').fill('13800000001');
      await page.getByLabel('密码', { exact: true }).fill('example-password');
      await page.getByRole('button', { name: '验证芯河账号' }).click();
      await expect(page.getByRole('radio', { name: /北方公司/ })).toBeChecked();
      await page.getByRole('radio', { name: /南方公司/ }).check();
      await page.getByRole('button', { name: '确认绑定', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: '选择登录公司' }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
      await page.getByRole('button', { name: '南方公司' }).click();
      await expect(page).toHaveURL(
        (url) => url.pathname + url.search + url.hash === target,
      );
      await expect(
        page.getByRole('button', { name: '账号菜单' }),
      ).toContainText('李晴');
      await page.reload();
      await expect.poll(starts).toBe(2);
      await expect(page).toHaveURL(
        (url) => url.pathname + url.search + url.hash === target,
      );
      await page.goto('/');
      await expect(
        page.getByRole('button', { name: '南方公司' }),
      ).toBeVisible();
    });
    test('订单无权查看时可重选公司并保留地址', async ({ page }) => {
      const starts = await embed(page, { multi: true });
      await page.route('**/api/erp/fulfillment-orders/18', (r) =>
        r.fulfill({ status: 404, json: { code: 404, message: '订单不存在' } }),
      );
      await page.goto('/erp/orders/18?from=feishu#detail');
      await page.getByRole('button', { name: '南方公司' }).click();
      await expect(page.getByText('当前公司无法访问此订单')).toBeVisible();
      await page
        .getByRole('button', { name: '重新选择公司', exact: true })
        .click();
      await expect(
        page.getByRole('heading', { name: '选择登录公司' }),
      ).toBeVisible();
      expect(starts()).toBe(2);
    });
    test('同一设备的新飞书用户不会继承旧会话', async ({ page }) => {
      const starts = await embed(page);
      await page.goto('/');
      await expect(
        page.getByRole('button', { name: '账号菜单' }),
      ).toContainText('李晴');
      const next = {
        ...user,
        id: 81,
        name: '陈舟',
        companyId: 16,
        companyName: '新公司',
      };
      await page.route('**/api/auth/feishu/session', (r) =>
        r.fulfill({ json: { code: 0, data: { step: 'done', user: next } } }),
      );
      await page.route('**/api/auth/current', (r) =>
        r.fulfill({ json: { code: 0, data: next } }),
      );
      await page.goto('/');
      await expect(
        page.getByRole('button', { name: '账号菜单' }),
      ).toContainText('陈舟');
      expect(starts()).toBe(2);
    });
    test('业务会话未恢复时停止跳转并支持重试回原页', async ({ page }) => {
      const starts = await embed(page);
      await page.route('**/api/auth/current', (r) =>
        r.fulfill({ status: 401, json: { code: 401, message: '未登录' } }),
      );
      await page.goto('/dashboard?src=link#target');
      await expect(
        page.getByText('登录状态未能恢复，请重新验证'),
      ).toBeVisible();
      expect(starts()).toBe(1);
      await page.route('**/api/auth/current', (r) =>
        r.fulfill({ json: { code: 0, data: user } }),
      );
      await page.getByRole('button', { name: '重新验证' }).click();
      await expect(
        page.getByRole('button', { name: '账号菜单' }),
      ).toContainText('李晴');
      await expect(page).toHaveURL(/dashboard\?src=link#target$/);
    });
    test('停用账号停留在原因页', async ({ page }) => {
      await embed(page, { deny: true });
      await page.goto('/dashboard');
      await expect(
        page.getByText('账号已停用，请联系平台管理员'),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: '重新验证' }),
      ).toBeVisible();
    });
  });
  test.describe('绑定管理 ' + width, () => {
    test.use({ viewport: { width, height: 850 } });
    test('搜索、取消、确认解绑和空结果', async ({ page }) => {
      let bound = true,
        unlinks = 0;
      await page.route(/^https?:\/\/[^/]+\/api\//, (r) =>
        r.fulfill({ json: { code: 0, data: [] } }),
      );
      await page.route('**/api/auth/current', (r) =>
        r.fulfill({
          json: { code: 0, data: { ...user, roles: ['PLATFORM_ADMIN'] } },
        }),
      );
      await page.route('**/api/system/feishu-bindings**', (r) => {
        if (r.request().method() === 'DELETE') {
          unlinks++;
          bound = false;
          return r.fulfill({ json: { code: 0, data: true } });
        }
        const keyword = new URL(r.request().url()).searchParams.get('keyword');
        const rows =
          keyword === '空'
            ? []
            : [
                {
                  id: 71,
                  name: user.name,
                  username: 'li',
                  bindingId: bound ? 48 : null,
                  feishuName: '飞书李晴',
                  boundAt: '2026-11-28',
                  companies: '南方公司',
                },
              ];
        return r.fulfill({
          json: { code: 0, data: { rows, total: rows.length } },
        });
      });
      await page.goto('/system/feishu-bindings');
      await page.getByRole('button', { name: /^解\s*绑$/ }).click();
      await page.getByRole('button', { name: /取\s*消/ }).click();
      expect(unlinks).toBe(0);
      await page.getByRole('button', { name: /^解\s*绑$/ }).click();
      await page.getByRole('button', { name: '确认解绑' }).click();
      await expect(page.getByText('未绑定', { exact: true })).toBeVisible();
      expect(unlinks).toBe(1);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
      await page.getByLabel('搜索账号').fill('空');
      await page.getByLabel('搜索账号').press('Enter');
      await expect(page.locator('.ant-empty-description')).toHaveText(
        /暂无数据|No data/i,
      );
    });
  });
}

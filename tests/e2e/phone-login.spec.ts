import { expect, test } from '@playwright/test';

const employee = {
  id: 21,
  companyId: 2,
  companyName: '乙商贸有限公司',
  name: '测试经理',
  roles: ['COMPANY_USER'],
  permissions: [],
};

test('单公司账号直接进入首页，显示当前公司', async ({ page }, testInfo) => {
  let user: typeof employee | undefined;
  await page.route('**/api/auth/current', (route) =>
    route.fulfill({
      json: { code: user ? 0 : 401, data: user || null },
    }),
  );
  await page.route('**/api/auth/login', (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      identifier: '13800138000',
      password: 'Password123!',
    });
    expect(route.request().postDataJSON()).not.toHaveProperty('username');
    user = employee;
    return route.fulfill({ json: { code: 0, data: user } });
  });
  await page.goto('/login');
  const logo = page.getByRole('img', { name: '芯河智枢 Logo' });
  await expect(logo).toBeVisible();
  await expect
    .poll(() =>
      logo.evaluate((node) => (node as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.screenshot({ path: testInfo.outputPath('login-desktop.png') });
  await page
    .getByPlaceholder('手机号或账号', { exact: true })
    .fill('13800138000');
  await page.getByPlaceholder('密码', { exact: true }).fill('Password123!');
  await page.getByRole('button', { name: /^登\s*录$/ }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(
    page.getByTitle(employee.companyName, { exact: true }),
  ).toContainText(employee.name);
  await expect(
    page.getByTitle(employee.companyName, { exact: true }),
  ).toContainText(employee.companyName);
});

test('错误提示区分账号不存在和密码错误，验证后才能选择公司', async ({
  page,
}) => {
  let user: typeof employee | undefined;
  const companies = [
    { accountId: 11, companyName: '甲科技有限公司' },
    { accountId: 21, companyName: '乙商贸有限公司' },
  ];
  await page.route('**/api/auth/current', (route) =>
    route.fulfill({
      json: { code: user ? 0 : 401, data: user || null },
    }),
  );
  await page.route('**/api/auth/login', (route) => {
    const { identifier, password } = route.request().postDataJSON();
    if (identifier !== '13800138000') {
      return route.fulfill({
        status: 401,
        json: { code: 401, message: '当前用户不存在' },
      });
    }
    if (password !== 'Password123!') {
      return route.fulfill({
        status: 401,
        json: { code: 401, message: '密码错误' },
      });
    }
    return route.fulfill({
      json: { code: 0, data: { ticket: 'test-ticket', companies } },
    });
  });
  await page.route('**/api/auth/login/company', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      ticket: 'test-ticket',
      accountId: 21,
    });
    user = employee;
    return route.fulfill({ json: { code: 0, data: user } });
  });
  await page.goto('/login');
  const phone = page.getByPlaceholder('手机号或账号', { exact: true });
  const password = page.getByPlaceholder('密码', { exact: true });
  const submit = page.getByRole('button', { name: /^登\s*录$/ });
  await phone.fill('13800138001');
  await password.fill('Wrong123!');
  await submit.click();
  await expect(page.getByText('当前用户不存在', { exact: true })).toBeVisible();
  await phone.fill('13800138000');
  await submit.click();
  await expect(page.getByText('密码错误', { exact: true })).toBeVisible();
  await expect(page.getByText('选择登录公司')).toHaveCount(0);
  await password.fill('Password123!');
  await submit.click();
  await expect(
    page.getByRole('heading', { name: '选择登录公司' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: '甲科技有限公司' }),
  ).toBeVisible();
  await page.getByRole('button', { name: '乙商贸有限公司' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(
    page.getByTitle(employee.companyName, { exact: true }),
  ).toContainText(employee.companyName);
});

test('保留的管理员账号使用同一个输入框登录', async ({ page }) => {
  await page.route('**/api/auth/current', (route) =>
    route.fulfill({ json: { code: 401 } }),
  );
  let requested = false;
  await page.route('**/api/auth/login', (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      identifier: 'root',
      password: 'Admin123!',
    });
    requested = true;
    return route.fulfill({
      json: {
        code: 0,
        data: {
          ...employee,
          companyId: null,
          companyName: null,
          roles: ['PLATFORM_ADMIN'],
        },
      },
    });
  });
  await page.goto('/login');
  await expect(
    page.getByRole('button', { name: '管理员账号登录' }),
  ).toHaveCount(0);
  await page.getByPlaceholder('手机号或账号').fill('root');
  await page.getByPlaceholder('密码', { exact: true }).fill('Admin123!');
  await page.getByRole('button', { name: /^登\s*录$/ }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  expect(requested).toBe(true);
});

test('390px 选公司页显示长名称，支持返回和重新选择', async ({
  page,
}, testInfo) => {
  const companyName = '苏州辰川供应链与智能制造服务有限公司';
  const companies = [
    { accountId: 11, companyName: '苏州辰川科技有限公司' },
    { accountId: 21, companyName },
    { accountId: 31, companyName: '无锡辰川商贸有限公司' },
  ];
  let loggedIn = false;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/auth/current', (route) =>
    route.fulfill({
      json: { code: loggedIn ? 0 : 401, data: loggedIn ? employee : null },
    }),
  );
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({
      json: { code: 0, data: { ticket: 'mobile-ticket', companies } },
    }),
  );
  await page.route('**/api/auth/login/company', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      ticket: 'mobile-ticket',
      accountId: 21,
    });
    loggedIn = true;
    return route.fulfill({ json: { code: 0, data: employee } });
  });
  await page.goto('/login');
  const logo = page.getByRole('img', { name: '芯河智枢 Logo' });
  await expect(logo).toBeVisible();
  await expect
    .poll(() =>
      logo.evaluate((node) => (node as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  const login = page.getByRole('button', { name: '登录', exact: true });
  await expect(login).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.screenshot({ path: testInfo.outputPath('login-mobile-390.png') });
  const showCompanies = async () => {
    await page.getByPlaceholder('手机号或账号').fill('13800138000');
    await page.getByPlaceholder('密码', { exact: true }).fill('Password123!');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: '选择登录公司' }),
    ).toBeFocused();
  };
  await showCompanies();
  await expect(logo).toBeVisible();
  const list = page.getByRole('list', { name: '可登录公司' });
  await expect(list.getByRole('listitem')).toHaveCount(companies.length);
  await expect(list.getByRole('button', { name: companyName })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.screenshot({
    path: testInfo.outputPath('login-company-selection-mobile-390.png'),
  });
  await page.getByRole('button', { name: '返回登录' }).click();
  await expect(page.getByPlaceholder('手机号或账号')).toBeVisible();
  await showCompanies();
  const option = list.getByRole('button', { name: companyName });
  await option.focus();
  await option.press('Enter');
  await expect(page).toHaveURL(/\/dashboard/);
});

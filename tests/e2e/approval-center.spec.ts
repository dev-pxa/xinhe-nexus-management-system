import { expect, test } from '@playwright/test';
import { approvalFixture } from './approval-fixture';

const user = {
  id: 11,
  companyId: 1,
  companyName: '甲公司',
  name: '主管',
  roles: ['COMPANY_USER'],
  permissions: [],
};
test.beforeEach(async ({ page }) => {
  await page.route('**/api/approval-center/feishu-reminders', (r) =>
    r.fulfill({ json: { code: 0, data: false } }),
  );
  await page.route('**/api/auth/current', (r) =>
    r.fulfill({ json: { code: 0, data: user } }),
  );
});
for (const width of [1440, 390]) {
  test(
    '跨公司补卡，校验驳回理由、返回筛选及空状态 ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      const sent: string[] = [];
      page.on('request', (r) => {
        if (r.url().includes('/api/approval-center'))
          sent.push(r.headers()['x-xinhe-account']);
      });
      const state = await approvalFixture(
        page,
        'CORRECTION',
        {
          id: 88,
          applicantName: '林岚',
          attendanceDate: '2026-11-14',
          requestedPunchTime: '2026-11-14T09:00:00',
          reason: '外勤忘记打卡',
          punchType: 'IN',
        },
        'PENDING',
      );
      await page.goto('/approval-center?company=2&type=CORRECTION');
      await expect(
        page.getByText('乙公司', { exact: width !== 390 }).last(),
      ).toBeVisible();
      await expect(page.getByText('外勤忘记打卡')).toHaveCount(0);
      await expect(page.getByRole('table')).toHaveCount(width === 390 ? 0 : 1);
      await page.getByRole('button', { name: '去审核' }).click();
      await expect(page).toHaveURL(/approval-center\/2\/21\/CORRECTION\/88/);
      await expect(page.getByText('外勤忘记打卡')).toBeVisible();
      await expect(page.getByText('上班打卡')).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.getByRole('button', { name: /驳\s*回/ }).click();
      await expect(page.getByText('请填写驳回原因')).toBeVisible();
      expect(state.body).toBeUndefined();
      await page.getByLabel('审核意见').fill('请确认实际时间');
      await page.getByRole('button', { name: /驳\s*回/ }).click();
      await expect(page).toHaveURL(
        /approval-center\?company=2&type=CORRECTION$/,
      );
      await expect(page.getByText('没有匹配的审核事项')).toBeVisible();
      expect(state.body).toEqual({
        approve: false,
        node: 'PENDING',
        opinion: '请确认实际时间',
      });
      expect(sent.every((h) => h === '11:1')).toBeTruthy();
      await page.getByRole('button', { name: '清空筛选' }).click();
      await expect(page.getByText('当前没有待审核事项')).toBeVisible();
    },
  );
}
test('旧CRM入口、加载失败重试、同一单据已处理', async ({ page }) => {
  await approvalFixture(
    page,
    'SALES',
    { id: 23, customerName: '示例客户', totalAmount: 200, version: 3 },
    'PENDING_APPROVAL',
  );
  await page.route(
    '**/api/approval-center/tasks?type=SALES',
    (r) => r.fulfill({ status: 503, json: { message: '加载失败，请重试' } }),
    { times: 1 },
  );
  await page.route('**/SALES/23/decision', (r) =>
    r.fulfill({ status: 409, json: { message: '事项已处理' } }),
  );
  await page.goto('/crm/sales-order-approvals');
  await expect(page).toHaveURL(/approval-center\?type=SALES/);
  await page.getByRole('button', { name: /重\s*试/ }).click();
  await page.getByRole('button', { name: '去审核' }).click();
  await expect(page.getByText('示例客户')).toBeVisible();
  await page.getByRole('button', { name: '通过并同步 ERP' }).click();
  await expect(page.getByRole('main').getByText('事项已处理')).toBeVisible();
  await expect(
    page.getByRole('button', { name: '通过并同步 ERP' }),
  ).toHaveCount(0);
});

test('手机筛选公司和类型，搜索匹配项，翻页后返回原筛选页', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await approvalFixture(
    page,
    'CORRECTION',
    { id: 88, reason: '出差打卡' },
    'PENDING',
  );
  const queries: URLSearchParams[] = [];
  await page.route('**/api/approval-center/tasks*', (r) => {
    const query = new URL(r.request().url()).searchParams;
    queries.push(query);
    return r.fulfill({
      json: {
        code: 0,
        data: {
          total: 21,
          companies: [
            { id: 1, name: '甲公司' },
            { id: 2, name: '乙公司' },
          ],
          items: [
            {
              id: 88,
              companyId: 2,
              accountId: 21,
              companyName: '乙公司',
              type: 'CORRECTION',
              node: 'PENDING',
              applicantName: '林岚',
              submittedAt: '2026-11-10T09:00:00',
            },
          ],
        },
      },
    });
  });
  await page.goto('/approval-center');
  await page.getByRole('button', { name: /筛\s*选/ }).click();
  await page.getByRole('combobox', { name: '所属公司' }).click();
  await page.locator('.ant-select-item-option').getByText('乙公司').click();
  await page.getByRole('combobox', { name: '审核类型' }).click();
  await page.locator('.ant-select-item-option').getByText('补打卡申请').click();
  await page.getByLabel('搜索编号或申请人').fill('林岚');
  await page.getByLabel('搜索编号或申请人').press('Enter');
  await page.locator('.ant-pagination-item-2').click();
  await page.getByRole('button', { name: '去审核' }).click();
  await page.getByRole('button', { name: '返回审核中心' }).click();
  await expect(page.locator('.ant-pagination-item-active')).toHaveText('2');
  expect(Object.fromEntries(queries.at(-1)!)).toEqual({
    company: '2',
    type: 'CORRECTION',
    keyword: '林岚',
    page: '2',
  });
});

test('并发审核后业务返回状态变化，刷新校验并收起操作', async ({ page }) => {
  await approvalFixture(
    page,
    'CORRECTION',
    { id: 89, reason: '补卡', punchType: 'IN' },
    'PENDING',
  );
  const item = '**/api/approval-center/tasks/2/21/CORRECTION/89';
  await page.goto('/approval-center/2/21/CORRECTION/89');
  await expect(page.getByRole('button', { name: '审核通过' })).toBeVisible();
  await page.route(item, (r) =>
    r.fulfill({ status: 409, json: { message: '事项已处理或已撤回' } }),
  );
  await page.route(item + '/decision', (r) =>
    r.fulfill({ status: 400, json: { message: '申请不在待审批状态' } }),
  );
  await page.getByRole('button', { name: '审核通过' }).click();
  await expect(
    page.getByRole('main').getByText('事项已处理或已撤回'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '审核通过' })).toHaveCount(0);
});

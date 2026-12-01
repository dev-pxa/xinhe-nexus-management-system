import { expect, test } from '@playwright/test';
import { approvalFixture } from './approval-fixture';

for (const width of [1440, 390]) {
  test('公司设置、节点催办与卡片详情 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    let enabled = false;
    let failSave = true;
    let nudges = 0;
    const sample = {
      attempt: 'first',
      revision: 0,
      node: 'PENDING',
      triggerType: 'AUTOMATIC',
      time: '2026-12-01 14:32:15',
    };
    await page.route('**/api/approval-center/reminders/**', (r) =>
      r.fulfill({
        json: {
          code: 0,
          data: {
            enabled,
            revision: 0,
            records: [
              ...(nudges
                ? [
                    {
                      ...sample,
                      attempt: 'second',
                      triggerType: 'NUDGE',
                      name: '王芳',
                      status: 'FAILED',
                      time: '2026-12-01 14:35:12',
                    },
                  ]
                : []),
              { ...sample, name: '李明', status: 'SENT' },
              { ...sample, name: '陈晓', status: 'UNBOUND' },
            ],
          },
        },
      }),
    );
    const respond = (data: unknown) => ({ json: { code: 0, data } });
    await page.route('**/api/auth/current', (r) =>
      r.fulfill(
        respond({
          id: 11,
          companyId: 1,
          companyName: '甲公司',
          name: '管理员',
          roles: ['COMPANY_ADMIN'],
          permissions: ['*'],
        }),
      ),
    );
    await page.route('**/api/approval-center/feishu-reminders*', (r) => {
      if (r.request().method() === 'POST') {
        if (failSave) {
          failSave = false;
          return r.fulfill({ json: { code: 1, message: '保存失败' } });
        }
        enabled =
          new URL(r.request().url()).searchParams.get('enabled') === 'true';
      }
      return r.fulfill(respond(enabled));
    });
    await page.route('**/api/oa/attendance/correction-requests/mine', (r) =>
      r.fulfill(
        respond([
          {
            id: 88,
            attendanceDate: '2026-11-30',
            requestedPunchTime: '2026-11-30 09:00',
            status: 'PENDING',
          },
          {
            id: 89,
            attendanceDate: '2026-11-29',
            requestedPunchTime: '2026-11-29 09:00',
            status: 'APPROVED',
          },
        ]),
      ),
    );
    await page.route(
      '**/api/approval-center/reminders/CORRECTION/88?node=PENDING',
      (r) => {
        expect(r.request().method()).toBe('POST');
        nudges++;
        return r.fulfill(respond('second'));
      },
    );
    const applications = '/oa/approval/correction-requests';
    await page.goto(applications);
    await expect(page.getByText('已通过').last()).toBeAttached();
    await expect(page.getByRole('button', { name: '催一下' })).toHaveCount(0);
    await page.goto('/system/settings');
    const toggle = page.getByRole('switch', { name: '审核飞书提醒' });
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    await expect(page.getByText('保存失败')).toBeVisible();
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    await expect(toggle).toBeChecked();
    await page.goto(applications);
    const button = page.getByRole('button', { name: '催一下' });
    await expect(button).toHaveCount(1);
    await expect(button).toHaveCSS(
      'background-color',
      width === 390 ? 'rgb(237, 245, 255)' : 'rgb(32, 89, 179)',
    );
    const status = page
      .getByText('待审批', { exact: true })
      .filter({ visible: true });
    const tagBox = (await status.boundingBox())!;
    const buttonBox = (await button.boundingBox())!;
    if (width === 390)
      expect(buttonBox.y - tagBox.y - tagBox.height).toBeGreaterThanOrEqual(12);
    else
      expect(buttonBox.x - tagBox.x - tagBox.width).toBeGreaterThanOrEqual(20);
    await expect(button.locator('svg')).toBeVisible();
    if (width === 390) {
      expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    await button.click();
    await expect(page.getByText('已发起催办')).toBeVisible();
    expect(nudges).toBe(1);
    await expect(
      page
        .getByText(/飞书催办 · 发送失败.*上次已发送/)
        .filter({ visible: true }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: '提醒记录', exact: true })
      .filter({ visible: true })
      .first()
      .click();
    const drawer = page.getByRole('dialog');
    await expect(drawer.getByText('未发送 · 审核人未绑定飞书')).toBeVisible();
    await expect(drawer.getByText('排查编号 second')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.route(
      '**/api/approval-center/reminders/CORRECTION/88',
      (route) =>
        route.fulfill(
          respond({
            enabled: true,
            revision: 0,
            records: [
              {
                ...sample,
                attempt: nudges > 1 ? 'second' : 'first',
                triggerType: nudges > 1 ? 'NUDGE' : 'AUTOMATIC',
                name: '陈晓',
                status: 'UNBOUND',
              },
            ],
          }),
        ),
    );
    await page.reload();
    await expect(
      page
        .getByText(/飞书提醒 · 未发送 · 审核人未绑定飞书/)
        .filter({ visible: true }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: '催一下' })
      .filter({ visible: true })
      .click();
    await expect(
      page
        .getByText(/飞书催办 · 未发送 · 审核人未绑定飞书/)
        .filter({ visible: true }),
    ).toBeVisible();
    expect(nudges).toBe(2);

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await approvalFixture(
      page,
      'CORRECTION',
      { id: 88, reason: '临时外勤', punchType: 'IN' },
      'PENDING',
    );
    await page.goto('/approval-center/2/21/CORRECTION/88');
    await expect(page.getByText('临时外勤')).toBeVisible();
  });
}

for (const width of [1440, 390]) {
  test(
    '飞书单 ID 链接展示审核、只读结果和失效状态 ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      const ref = '044e7522-65ca-4cea-a054-a5a0b54126a6';
      await page.route('**/api/approval-center/feishu-reminders', (r) =>
        r.fulfill({ json: { code: 0, data: false } }),
      );
      await page.route('**/api/approval-center/tasks*', (r) =>
        r.fulfill({
          json: { code: 0, data: { items: [], total: 0, companies: [] } },
        }),
      );
      await page.route('**/api/approval-center/reminders/**', (r) =>
        r.fulfill({
          json: { code: 0, data: { enabled: false, revision: 0, records: [] } },
        }),
      );
      const path = '/a/' + ref;
      const endpoint = '/api/approval-center/refs/' + ref;
      await page.route('**/api/auth/current', (r) =>
        r.fulfill({
          json: {
            code: 0,
            data: {
              id: 11,
              companyId: 1,
              name: '职员',
              roles: ['COMPANY_USER'],
              permissions: [],
            },
          },
        }),
      );
      let mode: 'review' | 'result' | 'stale' = 'review';
      await page.route('**' + endpoint, (r) =>
        mode === 'stale'
          ? r.fulfill({
              status: 409,
              json: { code: 409, message: '该待办已结束或当前账号无权访问' },
            })
          : r.fulfill({
              json: {
                code: 0,
                data: {
                  companyName: '芯河科技',
                  resultOnly: mode === 'result',
                  task: {
                    type: 'CORRECTION',
                    id: 88,
                    applicantName: '李华',
                    node: mode === 'result' ? 'REJECTED' : 'PENDING',
                  },
                  data: {
                    attendanceDate: '2026-12-01',
                    requestedPunchTime: '2026-12-01 09:00',
                    punchType: 'IN',
                    reason: '外勤',
                    reviewComment: '请补充日期',
                  },
                },
              },
            }),
      );
      let decision: any;
      await page.route('**' + endpoint + '/decision', (r) => {
        decision = r.request().postDataJSON();
        return r.fulfill({ json: { code: 0, data: null } });
      });
      await page.goto(path);
      await expect(page.getByText('外勤', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: '审核通过' }).click();
      await expect.poll(() => decision?.approve).toBe(true);
      mode = 'result';
      await page.goto(path);
      await expect(page.getByText('已驳回', { exact: true })).toBeVisible();
      await expect(page.getByText('请补充日期', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: '审核通过' })).toHaveCount(
        0,
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      mode = 'stale';
      await page.reload();
      await expect(
        page
          .getByRole('main')
          .getByText('该待办已结束或当前账号无权访问', { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole('textbox')).toHaveCount(0);
    },
  );
}

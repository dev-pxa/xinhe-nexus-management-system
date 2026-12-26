import { expect, test, type Page } from '@playwright/test';

async function setupApplicant(page: Page, width: number) {
  await page.setViewportSize({ width, height: 850 });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (
      page.url() !== 'about:blank' &&
      url.origin !== new URL(page.url()).origin
    )
      return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const ok = (data: unknown) => route.fulfill({ json: { code: 0, data } });
    if (url.pathname.endsWith('/auth/current'))
      return ok({
        id: 16,
        name: '张青',
        username: 'mockreview',
        companyId: 1,
        companyName: '测试公司',
        roles: ['COMPANY_ADMIN'],
        permissions: ['*'],
      });
    if (url.pathname.endsWith('/feishu-reminders')) return ok(true);
    if (url.pathname.endsWith('/department-reviewers')) return ok(['审核员']);
    if (url.pathname.endsWith('/cc-options'))
      return ok([{ id: 7, name: '王晓', department: '研发部', bound: true }]);
    return ok([]);
  });
}

for (const width of [1280, 390]) {
  test('取消补打卡后新申请清空抄送人 ' + width, async ({ page }) => {
    await setupApplicant(page, width);
    await page.context().grantPermissions(['geolocation']);
    await page
      .context()
      .setGeolocation({ latitude: 30.2741, longitude: 120.1551, accuracy: 12 });
    await page.goto('/oa/attendance');
    const start = page.getByRole('button', { name: '申请补打卡' });
    const choose = page.getByRole('button', { name: '选择抄送人' });
    await start.click();
    await choose.click();
    await page.getByText('王晓 · 研发部', { exact: true }).click();
    await page.getByRole('button', { name: /确认选择/ }).click();
    await expect(
      page.getByRole('button', { name: '修改抄送人' }),
    ).toBeVisible();
    const dialog = page.getByRole('dialog', { name: '申请补打卡' });
    await dialog.getByRole('button', { name: /取\s*消/ }).click();
    await expect(dialog).toBeHidden();
    await start.click();
    await expect(choose).toBeVisible();
    await expect(dialog.getByText(/王晓/)).toHaveCount(0);
    await choose.click();
    await expect(
      page.getByRole('checkbox', { name: /王晓/ }),
    ).not.toBeChecked();
  });

  test('首次上传发票暂存期间可以继续输入金额 ' + width, async ({ page }) => {
    await setupApplicant(page, width);
    let release!: () => void;
    const response = new Promise<void>((resolve) => {
      release = resolve;
    });
    let doc: any = {
      id: 88,
      claimNo: 'BX-88',
      status: 'DRAFT',
      version: 0,
      items: [],
    };
    const saves: any[] = [];
    await page.route('**/api/**/expenses/88', async (route) => {
      const req = route.request();
      if (req.method() === 'PUT') {
        saves.push(req.postDataJSON());
        doc = { ...doc, ...req.postDataJSON(), version: doc.version + 1 };
        doc.items[0].id = 2;
        doc.items[1].id = 3;
        await response;
      }
      await route.fulfill({ json: { code: 0, data: doc } });
    });
    await page.route('**/api/**/attachments', (route) =>
      route.fulfill({ json: { code: 0, data: { id: 1 } } }),
    );
    await page.goto('/oa/expense/88');
    const add = page.getByRole('button', { name: '新增条目' });
    await add.click();
    await add.click();
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: 'mock.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.3'),
      });
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0].items[0].amount).toBe(0);
    const amounts = page.getByPlaceholder('请输入金额');
    await amounts.nth(1).fill('0');
    const amount = amounts.first();
    await amount.fill('123.45');
    await expect(page.getByRole('button', { name: '新增条目' })).toBeDisabled();
    release();
    await expect(page.getByText('发票上传成功')).toBeVisible();
    await expect(amount).toHaveValue('123.45');
    await expect(amount).toBeFocused();
    await expect(amounts.nth(1)).toHaveValue(/^0(\.00)?$/);
    await page.getByRole('button', { name: /暂\s*存/ }).click();
    await expect.poll(() => saves.length).toBe(2);
    expect(saves[1].items[0]).toMatchObject({ id: 2, amount: 123.45 });
    expect(saves[1].items[0]).not.toHaveProperty('rowKey');
    expect(saves[1].items[1]).toMatchObject({ id: 3, amount: 0 });
    await expect(amounts.nth(1)).toHaveValue('');
  });

  test('申请人通知已发送时抄送状态独立刷新 ' + width, async ({ page }) => {
    await setupApplicant(page, width);
    await page.route('**/api/**/expenses/88', (route) =>
      route.fulfill({
        json: {
          code: 0,
          data: {
            id: 88,
            claimNo: 'BX-88',
            applicantUserId: 16,
            status: 'APPROVED',
            version: 2,
            items: [],
          },
        },
      }),
    );
    let status = 'READY';
    await page.route('**/api/**/reminders/EXPENSE/88', (route) =>
      route.fulfill({
        json: {
          code: 0,
          data: {
            enabled: true,
            revision: 2,
            records: [
              {
                attempt: 'result',
                revision: 2,
                triggerType: 'RESULT',
                node: 'APPROVED',
                status: 'SENT',
                name: '张青',
                time: '2026-12-26 12:00:00',
              },
              {
                attempt: 'older',
                revision: 1,
                triggerType: 'CC',
                node: 'APPROVED',
                status: 'FAILED',
                name: '上轮抄送人',
                time: '2026-12-25 12:00:00',
              },
            ],
            copies: [{ name: '王晓', status }],
          },
        },
      }),
    );
    await page.goto('/oa/expense/88');
    const summary = page.getByText(/申请人结果通知 · 已发送/);
    await expect(summary).toBeVisible();
    await page.getByRole('button', { name: '提醒记录' }).click();
    await expect(page.getByText('等待发送')).toBeVisible();
    status = 'SENDING';
    await expect(page.getByText('发送中…', { exact: true })).toBeVisible();
    status = 'SENT';
    await expect(page.getByText('已发送', { exact: true })).toHaveCount(2);
    await expect(page.getByText('王晓', { exact: true })).toHaveCount(1);
    await expect(page.getByText('上轮抄送人')).toHaveCount(0);
    await expect(summary).toBeVisible();
  });

  test('报销金额留空、抄送与只读链接 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    let doc: any = {
      id: 88,
      claimNo: 'BX-88',
      status: 'DRAFT',
      version: 0,
      items: [],
      ccUserIds: [],
    };
    let fail = true,
      denied = false;
    const ref = '044e7522-65ca-4cea-a054-a5a0b54126a6';
    const options = [
      { id: 7, name: '王晓', department: '研发部', bound: true },
      { id: 8, name: '李明', department: '销售部', bound: true },
    ];
    await page.route('**/api/**', (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        path = url.pathname;
      const ok = (data: unknown) => route.fulfill({ json: { code: 0, data } });
      if (path === '/api/auth/current')
        return ok({
          id: 16,
          companyId: 1,
          companyName: '测试公司',
          name: '张青',
          roles: ['COMPANY_ADMIN'],
          permissions: ['*'],
        });
      if (path.endsWith('/feishu-reminders')) return ok(true);
      if (path.endsWith('/cc-options')) {
        if (fail) {
          fail = false;
          return route.fulfill({ json: { code: 1, message: '加载失败' } });
        }
        const q = url.searchParams.get('q') || '';
        return ok(options.filter((o) => (o.name + o.department).includes(q)));
      }
      if (path.endsWith('/expenses/88')) {
        if (req.method() === 'PUT')
          doc = { ...doc, ...req.postDataJSON(), version: doc.version + 1 };
        return ok(doc);
      }
      if (path.endsWith('/expenses/88/submit')) {
        doc.status = 'PENDING';
        return ok(null);
      }
      if (path.endsWith('/refs/' + ref))
        return denied
          ? route.fulfill({
              status: 409,
              json: { code: 409, message: '当前账号无权访问' },
            })
          : ok({
              ccOnly: true,
              resultOnly: true,
              approvedAt: '2026-12-26 12:00',
              companyName: '测试公司',
              task: {
                type: 'EXPENSE',
                id: 88,
                applicantName: '张青',
                node: 'APPROVED',
                documentNo: doc.claimNo,
                submittedAt: '2026-12-25 09:00',
              },
              data: {
                items: doc.items,
                totalAmount: 36.55,
                applicantOrgName: '研发部',
              },
            });
      if (path.includes('/reminders/'))
        return ok({ enabled: true, revision: 0, records: [] });
      return ok([]);
    });
    await page.goto('/oa/expense/88');
    await page.getByRole('button', { name: '新增条目' }).click();
    const amount = page.getByPlaceholder('请输入金额');
    await expect(amount).toHaveValue('');
    await amount.fill('12');
    await amount.clear();
    await expect(amount).toHaveValue('');
    await page
      .getByRole('button', { name: /提\s*交/ })
      .first()
      .click();
    await expect(page.getByText(/请输入大于 0/)).toBeVisible();
    await page.getByRole('button', { name: '选择抄送人' }).click();
    await page.getByRole('button', { name: /重\s*试/ }).click();
    const search = page.getByLabel('搜索抄送人');
    await search.fill('不存在');
    await expect(page.getByText('未找到匹配人员')).toBeVisible();
    await search.clear();
    await page.getByText('王晓 · 研发部', { exact: true }).click();
    await page.getByText('李明 · 销售部', { exact: true }).click();
    await page.getByRole('button', { name: /确认选择（2/ }).click();
    await page.getByRole('button', { name: /暂\s*存/ }).click();
    await expect.poll(() => doc.ccUserIds).toEqual([7, 8]);
    expect(doc.items[0].amount).toBe(0);
    await page.reload();
    await expect(amount).toHaveValue('');
    await expect(
      page.getByText('王晓 · 研发部', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: '修改抄送人' }).click();
    await page.getByRole('checkbox', { name: /李明/ }).click();
    await page.getByRole('button', { name: '确认移除' }).click();
    await page.getByRole('button', { name: /确认选择（1/ }).click();
    await amount.fill('36.55');
    await page
      .getByRole('button', { name: /提\s*交/ })
      .first()
      .click();
    await expect.poll(() => doc.status).toBe('PENDING');
    expect(doc.ccUserIds).toEqual([7]);
    expect(doc.items[0].amount).toBe(36.55);
    await expect(page.getByRole('button', { name: '修改抄送人' })).toHaveCount(
      0,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.goto('/a/' + ref);
    await expect(page.getByText('终审已通过 · 抄送只读')).toBeVisible();
    await expect(page.getByText('¥36.55').first()).toBeVisible();
    await expect(
      page.getByRole('button', { name: /驳回|审核通过|修改|编辑|催一下/ }),
    ).toHaveCount(0);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    denied = true;
    await page.reload();
    await expect(
      page.getByRole('main').getByText('当前账号无权访问'),
    ).toBeVisible();
    await expect(page.getByText('¥36.55')).toHaveCount(0);
  });
}

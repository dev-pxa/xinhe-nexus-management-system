import { expect, test, type Page } from '@playwright/test';

async function confirmAction(page: Page, name: string, color: 'red' | 'blue') {
  const button = page
    .locator('.ant-modal-confirm')
    .getByRole('button', { name, exact: true });
  await expect(button).toHaveCSS(
    'background-color',
    color === 'red' ? 'rgb(255, 77, 79)' : 'rgb(22, 119, 255)',
  );
  await button.click();
}

async function fits(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
}
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = [];
    if (path === '/api/auth/current')
      data = {
        id: 16,
        name: '测试负责人',
        companyId: 2,
        companyName: '云舟',
        roles: ['COMPANY_ADMIN'],
        permissions: [],
      };
    if (path.includes('feishu-reminders')) data = false;
    if (path.endsWith('-plan-owners'))
      data = [{ id: 27, name: '陈航', department: '销售一组' }];
    if (/rules\/\d+$/.test(path))
      data = {
        companyHolidayDates: [],
        conflicts: [],
        timeRanges: [],
        status: 'UNCONFIGURED',
        requiredPersonalHolidayCount: 0,
      };
    if (path.includes('schedule')) data = { status: 'UNCONFIGURED' };
    return route.fulfill({ json: { code: 0, data } });
  });
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
    }),
  );
});
for (const width of [1366, 390]) {
  test.describe(width + 'px', () => {
    test.use({ viewport: { width, height: 860 } });
    for (const period of ['daily', 'weekly']) {
      test(period + ' 默认本人、检索下属、全部可见和清除', async ({ page }) => {
        const requests: URL[] = [];
        await page.route('**/api/crm/' + period + '-plan-items?*', (route) => {
          requests.push(new URL(route.request().url()));
          return route.fulfill({
            json: { code: 0, data: { total: 0, items: [] } },
          });
        });
        const path = '/crm/' + period + '-plans';
        await page.goto(path);
        await expect(page.getByText('本月暂无我的计划')).toBeVisible();
        expect(requests[0].searchParams.get('ownerUserId')).toBe('16');
        expect(requests[0].searchParams.get('ownerMode')).toBe('effective');
        const open = () => page.getByLabel('按归属筛选').click({ force: true });
        if (width === 390) {
          await open();
          await page.getByPlaceholder('搜索姓名或部门').fill('销售');
        } else
          await page.getByRole('combobox', { name: '按归属筛选' }).fill('陈');
        await page.getByText('陈航 · 销售一组', { exact: true }).last().click();
        await expect(page.getByText('陈航本月暂无计划')).toBeVisible();
        expect(requests.at(-1)?.searchParams.get('ownerUserId')).toBe('27');
        await fits(page);
        await page.reload();
        await expect(page.getByText('陈航本月暂无计划')).toBeVisible();
        await page.getByText('查看全部可见计划').click();
        await expect(page.getByText('暂无计划项')).toBeVisible();
        expect(requests.at(-1)?.searchParams.has('ownerUserId')).toBeFalsy();
        await page.getByRole('button', { name: '只看本人' }).click();
        await expect(page.getByText('本月暂无我的计划')).toBeVisible();
        await fits(page);
      });
    }
    test('管理员加载失败重试、地图选点、设置多地点、停用、关闭范围', async ({
      page,
    }) => {
      let config: any = { version: 0, sites: [], enabled: false };
      let fail = true;
      await page.route('**/api/oa/attendance/range', (route) => {
        if (fail) {
          fail = false;
          return route.fulfill({ status: 500, json: { message: '加载出错' } });
        }
        if (route.request().method() === 'PUT') {
          const body = route.request().postDataJSON();
          config = { ...body, version: body.version + 1 };
        }
        return route.fulfill({ json: { code: 0, data: config } });
      });
      await page.goto('/oa/attendance-rules');
      await page.getByRole('button', { name: '打卡范围' }).click();
      await page.getByText('重新加载').click();
      await expect(page.getByText('尚未设置打卡地点')).toBeVisible();
      for (const name of ['总部', '工厂']) {
        await page.getByRole('button', { name: '新增地点' }).click();
        await page.getByPlaceholder('地点名称').fill(name);
        await page
          .getByLabel('打卡范围地图')
          .click({ position: { x: 125, y: 120 } });
        await page.getByText('300 米', { exact: true }).click();
        await expect(page.getByRole('radio', { name: '300 米' })).toBeChecked();
        await fits(page);
        await page
          .getByRole('button', {
            name: name === '总部' ? '保存并启用' : '保存地点',
          })
          .click();
        await confirmAction(
          page,
          name === '总部' ? '确认保存并启用' : '确认保存地点',
          'blue',
        );
        await expect(
          page.getByRole('article', { name }).getByText('生效中'),
        ).toBeVisible();
      }
      expect(config.sites).toHaveLength(2);
      expect(config.sites[1].radius).toBe(300);
      await page
        .getByRole('button', { name: /^停\s*用$/ })
        .last()
        .click();
      await confirmAction(page, '确认停用地点', 'red');
      await expect.poll(() => config.sites[1].enabled).toBe(false);
      await page.getByRole('switch', { name: '启用打卡范围' }).click();
      await confirmAction(page, '确认关闭打卡范围', 'red');
      await expect.poll(() => config.enabled).toBe(false);
      await expect(page.getByRole('article', { name: '总部' })).toContainText(
        '待生效',
      );
      await expect(page.getByRole('article', { name: '工厂' })).toContainText(
        '已停用',
      );
      await fits(page);
    });
    test('仅保存与启用分开、取消确认不写入、修改地点和重新启用', async ({
      page,
      context,
    }) => {
      let config: any = { version: 0, enabled: false, sites: [] };
      await context.grantPermissions(['geolocation']);
      await context.setGeolocation({
        latitude: 30,
        longitude: 120,
        accuracy: 8,
      });
      let ready!: () => void;
      const loaded = new Promise<void>((resolve) => {
        ready = resolve;
      });
      await page.route('**/api/oa/attendance/range', async (route) => {
        await loaded;
        if (route.request().method() === 'PUT') {
          const body = route.request().postDataJSON();
          config = { ...body, version: body.version + 1 };
        }
        return route.fulfill({ json: { code: 0, data: config } });
      });
      await page.goto('/oa/attendance-rules');
      const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
      const scope = page.getByRole('switch', { name: '启用打卡范围' });
      await button('打卡范围').click();
      await expect(page.getByText('正在加载打卡范围…')).toBeVisible();
      ready();
      await expect(scope).toBeDisabled();
      await button('新增地点').click();
      await page.getByLabel('地点名称').fill('测试办公室');
      await button('使用当前位置').click();
      await expect(page.getByText(/30.000000, 120.000000/)).toBeVisible();
      await expect(button('保存并启用')).toBeInViewport();
      await expect(button('仅保存')).toBeInViewport();
      expect(
        await page
          .locator('.ant-drawer-body')
          .last()
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await button('仅保存').click();
      await confirmAction(page, '确认仅保存', 'blue');
      const site = page.getByRole('article', { name: '测试办公室' });
      await expect(site).toContainText('待生效');
      expect(config.enabled).toBe(false);
      await button('编辑').click();
      await page.getByLabel('自定义半径').fill('450');
      await button('仅保存').click();
      await confirmAction(page, '确认仅保存', 'blue');
      await expect(site).toContainText('半径 450 米');
      await button('停用').click();
      await page
        .locator('.ant-modal-confirm')
        .getByRole('button', { name: /取\s*消/ })
        .click();
      expect(config.version).toBe(2);
      await button('停用').click();
      await confirmAction(page, '确认停用地点', 'red');
      await expect(scope).toBeDisabled();
      await button('启用').click();
      await confirmAction(page, '确认启用地点', 'blue');
      await expect(site).toContainText('待生效');
      await scope.click();
      await confirmAction(page, '确认开启打卡范围', 'blue');
      await expect(site).toContainText('生效中');
      await button('编辑').click();
      await page.getByText('500 米', { exact: true }).click();
      await expect(page.getByRole('radio', { name: '500 米' })).toBeChecked();
      await button('保存更改').click();
      await confirmAction(page, '确认保存更改', 'blue');
      await expect(site).toContainText('半径 500 米');
      expect(config.version).toBe(6);
      await fits(page);
    });
    test('搜索地址、保存失败重试、取消编辑和最后地点保护', async ({ page }) => {
      let attempts = 0;
      let config: any = { version: 0, sites: [], enabled: false };
      await page.route('**/api/oa/attendance/range', (r) => {
        if (r.request().method() === 'PUT') {
          if (++attempts === 1)
            return r.fulfill({
              status: 500,
              json: { message: '临时保存失败' },
            });
          config = { ...r.request().postDataJSON(), version: 1 };
        }
        return r.fulfill({ json: { code: 0, data: config } });
      });
      await page.route('https://nominatim.openstreetmap.org/search**', (r) =>
        r.fulfill({
          json: [{ display_name: '示例园区北门', lat: '31.12', lon: '121.25' }],
        }),
      );
      await page.goto('/oa/attendance-rules');
      const click = (name: string | RegExp) =>
        page
          .getByRole('button', { name, exact: typeof name === 'string' })
          .click();
      await click('打卡范围');
      await click('新增地点');
      await page.getByPlaceholder('地点名称').fill('园区');
      await page.getByPlaceholder('搜索地址').fill('北门');
      await page.getByPlaceholder('搜索地址').press('Enter');
      await expect(page.getByText(/31.120000, 121.250000/)).toBeVisible();
      await page.getByLabel('自定义半径').fill('350');
      await click('保存并启用');
      await click('确认保存并启用');
      await expect(page.getByText('临时保存失败')).toBeVisible();
      await expect(page.getByPlaceholder('地点名称')).toHaveValue('园区');
      await click('保存并启用');
      await click('确认保存并启用');
      await expect.poll(() => config.sites[0]?.radius).toBe(350);
      expect(config.sites[0].address).toBe('示例园区北门');
      await click(/^编\s*辑$/);
      await page.getByPlaceholder('地点名称').fill('未保存名称');
      await click(/^取\s*消$/);
      await expect(page.getByText('园区', { exact: true })).toBeVisible();
      await click(/^停\s*用$/);
      await expect(page.getByText(/关闭打卡范围再停用/)).toBeVisible();
      expect(attempts).toBe(2);
      await fits(page);
    });
    test('授权定位、范围内外打卡、迟到与外勤并存、明细和分页筛选', async ({
      page,
      context,
    }) => {
      await context.grantPermissions(['geolocation']);
      await context.setGeolocation({
        latitude: 30,
        longitude: 120,
        accuracy: 8,
      });
      const date = new Date().toLocaleDateString('sv-SE', {
        timeZone: 'Asia/Shanghai',
      });
      let outside = false;
      const result = () => ({
        rangeStatus: outside ? 'OUTSIDE' : 'INSIDE',
        distanceM: outside ? 620 : 30,
        radiusM: 200,
        siteName: '总部',
      });
      const day = {
        userId: 16,
        displayName: '测试负责人',
        companyId: 2,
        punchDate: date,
        punchCount: 2,
        status: 'LATE',
        outsideCount: 1,
        unknownCount: 0,
      };
      const bodies: any[] = [];
      await page.route('**/api/oa/attendance/range/preview*', (r) =>
        r.fulfill({ json: { code: 0, data: result() } }),
      );
      await page.route('**/api/oa/attendance/punch', (r) => {
        bodies.push(r.request().postDataJSON());
        return r.fulfill({
          json: { code: 0, data: { ...day, locationResult: result() } },
        });
      });
      await page.route('**/api/oa/attendance/my/punches?*', (r) =>
        r.fulfill({
          json: {
            code: 0,
            data: [
              {
                ...result(),
                id: 22,
                punchType: 'NORMAL',
                source: 'WEB',
                punchTime: date + 'T18:00:00',
              },
            ],
          },
        }),
      );
      await page.goto('/oa/attendance');
      await expect(page.getByText(/距中心 30 米/)).toBeVisible();
      await page.getByRole('button', { name: '立即打卡' }).click();
      await expect(page.getByText('打卡成功 · 正常')).toBeVisible();
      outside = true;
      await page.getByRole('button', { name: '重新定位' }).click();
      await expect(page.getByText(/超出 420 米/)).toBeVisible();
      await page.getByRole('button', { name: '立即打卡' }).click();
      await expect(page.getByText('打卡成功 · 外勤')).toBeVisible();
      expect(bodies).toHaveLength(2);
      for (const body of bodies) expect(body).not.toHaveProperty('punchType');
      expect(bodies[1].requestId).toBeTruthy();
      expect(bodies[0].requestId).not.toBe(bodies[1].requestId);
      await expect(
        page.getByText('迟到', { exact: true }).filter({ visible: true }),
      ).toBeVisible();
      await expect(
        page.getByText('外勤 1 次').filter({ visible: true }),
      ).toBeVisible();
      await fits(page);
      await page.goto('/oa/attendance/' + date);
      await expect(
        page.getByText('自动判定', { exact: true }).filter({ visible: true }),
      ).toBeVisible();
      await expect(
        page.getByText(/超出 420 米/).filter({ visible: true }),
      ).toBeVisible();
      await fits(page);
      let query: URLSearchParams | undefined;
      await page.route('**/api/oa/attendance/records?*', (r) => {
        query = new URL(r.request().url()).searchParams;
        return r.fulfill({
          json: { code: 0, data: { data: [day], total: 1 } },
        });
      });
      await page.goto('/oa/all-attendance');
      await page.getByText('全部地点', { exact: true }).click();
      await page.getByText('有外勤', { exact: true }).last().click();
      await expect.poll(() => query?.get('locationFilter')).toBe('OUTSIDE');
      expect(query?.get('page')).toBe('1');
      await fits(page);
    });
    test('申请补打卡显示地图、重试底图、切换地址并提交定位', async ({
      page,
      context,
    }) => {
      await context.grantPermissions(['geolocation']);
      await context.setGeolocation({
        latitude: 31.23,
        longitude: 121.47,
        accuracy: 10,
      });
      let fail = true;
      await page.route('https://tile.openstreetmap.org/**', (r) =>
        fail ? r.abort() : r.fallback(),
      );
      await page.route('https://nominatim.openstreetmap.org/search**', (r) =>
        r.fulfill({
          json: [
            {
              lat: '30.2741',
              lon: '120.1551',
              display_name: '杭州测试园区北门',
            },
          ],
        }),
      );
      let sent: Record<string, unknown> | undefined;
      await page.route('**/api/oa/attendance/correction-requests', (r) => {
        sent = r.request().postDataJSON();
        return r.fulfill({ json: { code: 0, data: [] } });
      });
      await page.route('**/api/oa/attendance/range/preview*', (r) =>
        r.fulfill({
          json: {
            code: 0,
            data: {
              rangeStatus: 'INSIDE',
              siteName: '测试园区',
              distanceM: 35,
              radiusM: 200,
            },
          },
        }),
      );
      await page.goto('/oa/attendance');
      await expect(page.getByRole('button', { name: '立即打卡' })).toHaveCount(
        1,
      );
      await expect(
        page.getByRole('button', { name: /上班.*打卡|下班.*打卡/ }),
      ).toHaveCount(0);
      const open = page.getByRole('button', { name: '申请补打卡' });
      await open.click();
      const modal = page.getByRole('dialog', { name: '申请补打卡' });
      await expect(modal.getByText('打卡类型')).toHaveCount(0);
      const map = modal.getByLabel('补打卡位置地图');
      await expect(modal.getByText('31.230000, 121.470000')).toBeVisible();
      await expect(modal.getByText(/底图加载失败/)).toBeVisible();
      fail = false;
      await modal.getByRole('button', { name: '重新加载地图' }).click();
      await expect(map.locator('.leaflet-tile-loaded').first()).toBeVisible();
      await expect(modal.getByText(/底图加载失败/)).toHaveCount(0);
      const submit = modal.getByRole('button', { name: '提交申请' });
      await modal.getByPlaceholder(/输入地址/).fill('杭州测试园区');
      await expect(submit).toBeDisabled();
      await modal.getByRole('button', { name: '地址定位' }).click();
      await expect(modal.getByText('30.274100, 120.155100')).toBeVisible();
      await expect(map.locator('.leaflet-tile-loaded').first()).toBeVisible();
      await expect(map.locator('.leaflet-marker-icon')).toBeVisible();
      await expect
        .poll(() =>
          map.evaluate((el) => {
            const box = el.getBoundingClientRect();
            const marker = el
              .querySelector('.leaflet-marker-icon')!
              .getBoundingClientRect();
            return (
              box.height >= 180 &&
              box.width >= 280 &&
              Math.abs(marker.x + marker.width / 2 - box.x - box.width / 2) <
                2 &&
              Math.abs(marker.y + marker.height / 2 - box.y - box.height / 2) <
                2
            );
          }),
        )
        .toBe(true);
      await modal.getByPlaceholder('请选择日期').fill('2025-11-12 17:30:00');
      await modal.getByPlaceholder('请选择日期').press('Enter');
      await modal.getByLabel('申请原因').fill('外出漏打卡');
      await expect(modal.getByText(/距中心 35 米/)).toBeVisible();
      if (width === 390) await page.setViewportSize({ width, height: 640 });
      await expect(submit).toBeInViewport();
      expect(
        await modal
          .locator('.ant-modal-body')
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await submit.click();
      await expect(modal).toBeHidden();
      expect(sent).toMatchObject({
        latitude: 30.2741,
        longitude: 120.1551,
        locationAddress: '杭州测试园区北门',
        locationSource: 'ADDRESS_SEARCH',
        requestedPunchTime: '2025-11-12 17:30:00',
        reason: '外出漏打卡',
      });
      expect(sent).not.toHaveProperty('punchType');
      await open.click();
      await expect(modal.getByText('31.230000, 121.470000')).toBeVisible();
      await expect(modal.getByPlaceholder(/输入地址/)).toHaveValue('');
      await modal.getByRole('button', { name: /取\s*消/ }).click();
      await expect(modal).toBeHidden();
      await fits(page);
    });
    test('拒绝定位不生成打卡', async ({ page }) => {
      await page.addInitScript(() => {
        navigator.geolocation.getCurrentPosition = (_ok, fail) =>
          fail?.({ code: 1 } as GeolocationPositionError);
      });
      let called = false;
      await page.route('**/api/oa/attendance/punch', (r) => {
        called = true;
        return r.abort();
      });
      await page.goto('/oa/attendance');
      await page.getByRole('button', { name: '立即打卡' }).click();
      await expect(
        page.getByText('请开启定位权限后重试').first(),
      ).toBeVisible();
      expect(called).toBeFalsy();
      await fits(page);
    });
  });
}

import { expect, Page, test } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
const screenshotDir = process.env.USAGE_SHOTS;
if (screenshotDir) mkdirSync(screenshotDir, { recursive: true });
async function user(page: Page, platform = true) {
  await page.route('**/api/auth/current', (r) =>
    r.fulfill({
      json: {
        code: 0,
        data: {
          id: 8,
          name: platform ? '平台管理员' : '广州分部管理员',
          companyId: platform ? null : 2,
          companyName: platform ? null : '广州分部',
          roles: [platform ? 'PLATFORM_ADMIN' : 'COMPANY_ADMIN'],
          permissions: [],
          mustChangePassword: false,
        },
      },
    }),
  );
  await page.route('**/api/approval-center/feishu-reminders', (r) =>
    r.fulfill({ json: { code: 0, data: false } }),
  );
}
async function check(page: Page, name: string, width: number) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(340);
  const issues = await page.evaluate(() => {
    const errors: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth)
      errors.push('document overflow');
    const visible = (e: Element) => !!e.getClientRects().length;
    for (const el of document.querySelectorAll<HTMLElement>(
      '.ai-console,.usage-placeholder,.placeholder-summary,.placeholder-breakdown,.console-frame,.console-top,.usage-overview,.overview-health,.overview-spend,.ai-usage,.usage-box,.usage-split,.usage-grid,.usage-row,.usage-records button,.usage-stats,.model-config section,.price-fields,.usage-tools,.usage-list button,.usage-ranks button,.usage-timeline section,.usage-buttons,.model-heading,.model-prices,.usage-chips,.usage-legend,.usage-scope,.model-editor .ant-modal-body,.usage-drawer .ant-drawer-body',
    )) {
      if (!visible(el)) continue;
      if (el.scrollWidth > el.clientWidth + 2)
        errors.push('overflow ' + el.className);
      const style = getComputedStyle(el);
      const boxes = [...el.children]
        .filter(
          (e) => visible(e) && getComputedStyle(e).position !== 'absolute',
        )
        .map((e) => e.getBoundingClientRect());
      if (!['flex', 'grid'].includes(style.display)) continue;
      if (el.matches('.console-frame,.ai-console')) continue;
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i],
            b = boxes[j],
            dx = Math.max(b.left - a.right, a.left - b.right),
            dy = Math.max(b.top - a.bottom, a.top - b.bottom);
          if (dx < -1 && dy < -1) errors.push('overlap ' + el.className);
          if (dy < -1 && dx >= 0 && dx + 1 < parseFloat(style.columnGap))
            errors.push('horizontal gap ' + el.className);
          if (dx < -1 && dy >= 0 && dy + 1 < parseFloat(style.rowGap))
            errors.push('vertical gap ' + el.className);
        }
      if (
        el.matches('.usage-row,.usage-tools,.model-heading') &&
        boxes.length === 2 &&
        boxes[0].bottom > boxes[1].top + 2 &&
        Math.abs(
          boxes[0].top + boxes[0].bottom - boxes[1].top - boxes[1].bottom,
        ) > 2
      )
        errors.push('alignment ' + el.className);
      if (el.matches('.usage-grid,.usage-split') && boxes.length > 1) {
        if (Math.abs(boxes[0].width - boxes[1].width) > 1)
          errors.push('unequal cards');
        if (innerWidth === 390 && Math.abs(boxes[0].left - boxes[1].left) > 1)
          errors.push('mobile columns');
        if (innerWidth >= 1280 && Math.abs(boxes[0].top - boxes[1].top) > 1)
          errors.push('desktop columns');
      }
    }
    for (const el of document.querySelectorAll<HTMLElement>(
      '.model-config section .model-hint,.model-prices b,.budget-metrics strong,.usage-stats strong',
    )) {
      if (
        visible(el) &&
        (parseFloat(getComputedStyle(el).fontSize) < 12 || el.clientHeight < 12)
      )
        errors.push('invisible ' + el.className);
    }
    for (const el of document.querySelectorAll<HTMLElement>(
      '.usage-stats strong',
    )) {
      if (
        visible(el) &&
        el.textContent?.startsWith('¥') &&
        el.offsetHeight > parseFloat(getComputedStyle(el).lineHeight) + 2
      )
        errors.push('amount wrapped ' + el.textContent);
    }
    for (const chart of document.querySelectorAll<HTMLElement>(
      '.usage-chart',
    )) {
      if (!visible(chart)) continue;
      const svg = chart.querySelector('svg');
      if (
        !svg ||
        !svg.querySelector('path') ||
        chart.clientWidth < 1 ||
        chart.clientHeight < 1
      ) {
        errors.push('missing graphic ' + chart.parentElement?.className);
        continue;
      }
      if (chart.closest('.rank-plot')) {
        const labels = [
          ...chart.closest('.ranking')!.querySelectorAll('button > *'),
        ].map((el) => el.getBoundingClientRect());
        for (const path of svg.querySelectorAll('path')) {
          const bar = path.getBoundingClientRect();
          if (!bar.width || !bar.height) continue;
          if (
            labels.some(
              (r) =>
                Math.max(bar.left - r.right, r.left - bar.right) < 0 &&
                Math.max(bar.top - r.bottom, r.top - bar.bottom) < 2,
            )
          )
            errors.push('ranking label too close to bar');
        }
      }
      const box = svg.getBoundingClientRect();
      const ticks = [...svg.querySelectorAll('text')]
        .filter((el) =>
          /^([0-9]{2}时|[0-9]{2}\/[0-9]{2})$/.test(el.textContent || ''),
        )
        .map((el) => el.getBoundingClientRect())
        .filter((rect) => rect.width > 0)
        .sort((a, b) => a.left - b.left);
      if (
        ticks.some(
          (v, i) =>
            i &&
            v.left < ticks[i - 1].right - 1 &&
            Math.abs(v.top - ticks[i - 1].top) < 2,
        )
      )
        errors.push('axis collision');
      if (ticks.some((v) => v.left < box.left - 1 || v.right > box.right + 1))
        errors.push('axis clipped');
    }
    return errors;
  });
  expect(issues, name).toEqual([]);
  if (screenshotDir)
    await page.screenshot({
      path: screenshotDir + '/' + name + '-' + width + '.png',
      animations: 'disabled',
      fullPage: !(await page
        .locator('.ant-modal:visible,.ant-drawer-content:visible')
        .count()),
    });
}
const metric = (id: any, label: string, tokens: number) => ({
  id,
  label,
  tokens,
  inputTokens: tokens * 0.9,
  outputTokens: tokens * 0.1,
  cacheBase: tokens * 0.9,
  cached: tokens * 0.54,
  requests: 100,
  turns: 85,
  p50: 1200,
  p95: 3200,
  successes: 97,
  hits: 70,
  cacheKnown: 100,
  unpriced: 0,
  missing: 0,
  fee: tokens * 0.000000612,
  savings: tokens * 0.000000378,
  jobs: 70,
  people: 12,
  retries: 2,
});
const companies = ['广州分部', '深圳分部', '东莞分部', '佛山分部'].map(
  (name, i) => metric(2 + i, name, [360, 300, 260, 220][i] * 10000),
);
const depts = ['销售一组', '客户服务部', '综合管理部', '仓储组'].map(
  (name, i) => metric(20 + i, name, [126, 108, 72, 54][i] * 10000),
);
const staff = ['林晓', '王远', '李悦', '陈晨'].map((name, i) =>
  metric(30 + i, name, [32, 24, 18, 12][i] * 10000),
);
const rec = {
  ...metric(1, '新建计划', 5000),
  fee: 0.00306,
  savings: 0.00189,
  employee: '林晓',
  company: '广州分部',
  dept: '销售一组',
  actionName: '新建计划',
  device: 'PC',
  moment: '2026-12-16 14:20:00',
  result: '成功',
  model: 'qwen3.8-flash',
  provider: '阿里云百炼',
  revision: 1,
  inputPrice: 0.8,
  outputPrice: 2.7,
  cachePrice: 0.1,
  task: 'test',
  requests: 2,
  duration: 3400,
};
async function usage(
  page: Page,
  platform = true,
  featureRows?: ReturnType<typeof metric>[],
) {
  await user(page, platform);
  let failed = false,
    empty = false,
    amount = 100,
    warning = 80,
    partial = false,
    lastIssue = '';
  await page.route('**/api/ai/usage**', async (route) => {
    const req = route.request();
    if (req.url().endsWith('/tasks/quality'))
      return route.fulfill({
        json: {
          code: 0,
          data: [
            {
              ...rec,
              issue: lastIssue,
              fee: null,
              inputTokens: null,
              outputTokens: null,
              cached: null,
            },
          ],
        },
      });
    if (req.url().includes('/tasks/'))
      return route.fulfill({ json: { code: 0, data: [rec, rec] } });
    if (req.method() === 'PUT') {
      const body = req.postDataJSON();
      expect(body.company).toBe(-1);
      amount = body.amount;
      warning = body.warning;
      return route.fulfill({ json: { code: 0, data: true } });
    }
    if (failed)
      return route.fulfill({
        status: 500,
        json: { code: 500, message: '加载失败' },
      });
    const f = req.postDataJSON(),
      scope = platform ? f.company ?? null : 2;
    lastIssue = f.issue || '';
    const t = metric(
      1,
      '用量',
      f.actions?.length
        ? 96000
        : f.employee
        ? 320000
        : f.dept
        ? 1260000
        : scope
        ? 3600000
        : 11400000,
    );
    const features =
      featureRows ??
      ['客户跟进', '新建计划', '请假申请', '查询待办'].map((name, i) =>
        metric(name, name, (t.tokens * (4 - i)) / 10),
      );
    const groups = scope == null ? companies : f.dept == null ? depts : staff;
    const trend = [];
    const hours = f.hourly;
    const days = (Date.parse(f.to) - Date.parse(f.from)) / 86400000 + 1;
    for (let i = 0; i < (hours ? 24 : days); i++) {
      const day = new Date(f.from);
      day.setUTCDate(day.getUTCDate() + i);
      trend.push({
        ...metric(
          hours ? String(i).padStart(2, '0') : day.toISOString().slice(0, 10),
          '',
          Math.ceil(t.tokens / 10000) *
            [9, 11, 10, 16, 20, 16, 18][i % 7] *
            100,
        ),
        p50: [1000, 900, 1300, 1200, 1550, 1200, 1800][i % 7],
        p95: [2200, 1800, 3000, 2400, 3450, 3000, 3800][i % 7],
        successes: [100, 98, 100, 96, 95, 100, 90][i % 7],
      });
    }
    await route.fulfill({
      json: {
        code: 0,
        data: {
          scope,
          platform,
          companies: platform
            ? [...companies, { id: 0, label: '平台公共' }]
            : [companies[0]],
          departments: depts,
          employees: staff,
          actions: features,
          models: [{ id: 'p1', label: '千问 3.8 Flash' }],
          previous: metric(1, '上期', t.tokens * 0.8),
          total: empty
            ? { ...t, requests: 0 }
            : f.issue
            ? {
                ...t,
                requests: 1,
                jobs: 1,
                turns: 1,
                missing: 1,
                unpriced: 1,
                successes: 1,
              }
            : partial
            ? { ...t, unpriced: 6, missing: 4, cacheKnown: 95, successes: 98 }
            : t,
          groups,
          features,
          trend,
          modelStats: [metric('p1', '阿里云百炼 · qwen3.8-flash', t.tokens)],
          results: [{ ...metric('超时', '超时', 0), requests: 3 }],
          issues: partial
            ? [
                '请求超时',
                '连接中断',
                '模型未返回 Token',
                'Token 用量不完整',
                '缓存用量缺失或异常',
                '费用无法核算',
              ].map((name) => ({ ...metric(name, name, 0), requests: 1 }))
            : [{ ...metric('请求超时', '请求超时', 0), requests: 3 }],
          latency: { p50: 1200, p95: 3200 },
          records: f.issue
            ? [
                {
                  ...rec,
                  task: 'quality',
                  issue: f.issue,
                  inputTokens: null,
                  outputTokens: null,
                  fee: null,
                },
              ]
            : [rec, { ...rec, actionName: '客户跟进' }],
          budget: {
            amount,
            used: 68,
            warning,
            allocations: companies.map((m, i) => ({
              ...m,
              amount: [30, 30, 25, 15][i],
              used: [27, 20, 14.5, 6.5][i],
              warning: 80,
            })),
          },
        },
      },
    });
  });
  return {
    lastIssue: () => lastIssue,
    partial: (v: boolean) => (partial = v),
    fail: (v: boolean) => (failed = v),
    empty: (v: boolean) => (empty = v),
  };
}
async function panel(page: Page, name: string) {
  const mobile = page.viewportSize()!.width <= 980;
  if (mobile) await page.getByRole('button', { name: '打开导航' }).click();
  const side = page.locator(mobile ? '.console-menu' : '.console-frame aside');
  const names: Record<string, string> = {
    总览: '平台总览',
    功能分析: '模型与功能',
  };
  await side
    .getByRole('button', { name: names[name] || name, exact: true })
    .click();
  if (mobile) await expect(side).toBeHidden();
  await expect(page.locator('.ai-usage .usage-heading')).toBeVisible();
}
for (const width of [1440, 390]) {
  test.describe('用量 ' + width, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 980 });
    });
    test('独立导航、提醒、模型跨页和工作台返回', async ({ page }) => {
      page.setDefaultTimeout(6000);
      await page.route('**/api/**', (route) =>
        route.fulfill({ json: { code: 0, data: [] } }),
      );
      await usage(page);
      await page.route('**/api/platform/ai/config', (route) =>
        route.fulfill({
          json: { code: 0, data: { version: 1, profiles: [], models: [] } },
        }),
      );
      await page.goto('/system/ai-usage');
      const menu = async (name: string) => {
        if (width === 390)
          await page.getByRole('button', { name: '打开导航' }).click();
        const side = page.locator(
          width === 390 ? '.console-menu' : '.console-frame aside',
        );
        await side.getByRole('button', { name, exact: true }).click();
        if (width === 390) await expect(side).toBeHidden();
      };
      await expect(page.locator('.usage-hero')).toBeVisible();
      if (width === 390) {
        await page.getByRole('button', { name: '用量提醒' }).click();
        await expect(page.locator('.console-notice')).toContainText(
          '3 次异常请求',
        );
        await check(page, '28-用量提醒', width);
        await page.getByText('查看质量与异常').click();
        await expect(page.locator('.usage-heading h1')).toHaveText(
          '质量与异常',
        );
        await page.getByRole('button', { name: '打开导航' }).click();
        await expect(page.locator('.console-menu')).toBeVisible();
        await check(page, '29-导航', width);
        await page.keyboard.press('Escape');
        await expect(page.locator('.console-menu')).toBeHidden();
      }
      await page.goto('/system/ai-model');
      await expect(page.locator('.console-settings h1')).toHaveText(
        '助手模型设置',
      );
      await expect(page.locator('.ant-pro-layout')).toHaveCount(0);
      await menu('缓存分析');
      await expect(page.locator('.usage-heading h1')).toHaveText('缓存分析');
      await menu('用量与费用');
      await expect(page.getByText('平台月预算')).toBeVisible();
      await expect(page).toHaveURL(/ai-usage\/budget$/);
      await menu('返回工作台');
      await expect(page).toHaveURL(/\/dashboard/);
      await expect(page.locator('.ai-workbench')).toBeVisible();
      await expect(page.locator('.ant-pro-layout')).toHaveCount(0);
      await expect(page.locator('.ai-console')).toHaveCount(0);
      await page.goBack();
      await expect(page.locator('.ai-console')).toBeVisible();
      await expect(page.locator('.ant-pro-layout')).toHaveCount(0);
    });
    test('普通用户直达用量和模型配置页均被拦截', async ({ page }) => {
      await user(page, false);
      await page.route('**/api/auth/current', (route) =>
        route.fulfill({
          json: {
            code: 0,
            data: {
              id: 19,
              companyId: 2,
              name: '员工',
              roles: [],
              permissions: [],
              mustChangePassword: false,
            },
          },
        }),
      );
      const hits: string[] = [];
      await page.route(/\/api\/(ai\/usage|platform\/ai\/config)/, (route) => {
        hits.push(route.request().url());
        return route.abort();
      });
      for (const path of [
        '/system/ai-usage',
        '/system/ai-usage/budget',
        '/system/ai-model',
      ]) {
        await page.goto(path);
        await expect(page.getByText('403')).toBeVisible();
        await expect(page.locator('.ai-console')).toHaveCount(0);
      }
      expect(hits).toEqual([]);
    });
    test('切换分析视图时骨架匹配，出错重试保留公司和日期', async ({ page }) => {
      const state = await usage(page);
      await page.goto('/system/ai-usage');
      const root = page.locator('.ai-usage');
      await root.locator('.org-chart .ranking button').first().click();
      await expect(root.locator('h1')).toHaveText('广州分部');
      await root.locator('.usage-tools .ant-select').click();
      await page
        .locator('.ant-select-item-option')
        .filter({ hasText: '近 30 天' })
        .click();
      await expect(root.locator('.usage-overview .usage-plot')).toHaveAttribute(
        'data-points',
        '30',
      );
      const requests: unknown[] = [];
      for (const [tab, title] of [
        '功能分析',
        '缓存分析',
        '调用记录',
        '质量与异常',
      ].entries()) {
        let resume!: () => void;
        const gate = new Promise<void>((resolve) => {
          resume = resolve;
        });
        await page.route(
          '**/api/ai/usage',
          async (route) => {
            requests.push(route.request().postDataJSON());
            await gate;
            await route.fallback();
          },
          { times: 1 },
        );
        await panel(page, title);
        await expect(root.locator('.usage-loading')).toBeVisible();
        await expect(root.locator('h1')).toHaveText(title);
        await check(page, '3' + tab + '-' + title + '加载中', width);
        if (tab === 3) state.fail(true);
        resume();
        await expect(root.locator('.usage-loading')).toHaveCount(0);
      }
      await expect(root.getByRole('alert')).toBeVisible();
      await expect(root.locator('.usage-scope')).toContainText('广州分部');
      await expect(root.locator('.usage-tools')).toContainText('近 30 天');
      state.fail(false);
      const retry = page.waitForRequest('**/api/ai/usage');
      await root.getByRole('button', { name: /重新加载/ }).click();
      expect((await retry).postDataJSON()).toEqual(requests.at(-1));
      await expect(root.locator('.usage-quality-stats')).toBeVisible();
      await expect(root.getByRole('alert')).toHaveCount(0);
    });
    test('趋势图图例、点选、键盘、分时下钻和占比联动', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await usage(page);
      let resume!: () => void;
      const gate = new Promise<void>((resolve) => {
        resume = resolve;
      });
      await page.route('**/api/ai/usage', async (route) => {
        await gate;
        await route.fallback();
      });
      await page.goto('/system/ai-usage');
      const root = page.locator('.ai-usage');
      await expect(
        root.getByRole('status', { name: '正在加载用量数据' }),
      ).toBeVisible();
      await expect(root.locator('.placeholder-summary .usage-box')).toHaveCount(
        4,
      );
      await expect(root.locator('.placeholder-panel')).toHaveCount(6);
      await expect(root.locator('.usage-heading h1')).toHaveText('平台总览');
      await check(page, '00-加载中', width);
      resume();
      const plot = root.locator('.usage-overview .usage-plot');
      const legend = root
        .locator('.usage-legend button')
        .filter({ hasText: '缓存命中' });
      await expect(plot.locator('svg')).toBeVisible();
      await legend.click();
      await expect(legend).toHaveAttribute('aria-pressed', 'false');
      await plot.click();
      const details = root.locator('.plot-info');
      await expect(details).toContainText('普通输入');
      await expect(details).not.toContainText('缓存命中');
      await legend.click();
      await expect(details).toContainText('缓存命中');
      await plot.press('Home');
      await expect(details).toContainText('1,026,000');
      await plot.press('ArrowRight');
      await expect(details).toContainText('1,254,000');
      await page.mouse.move(0, 0);
      await check(page, '25-查看单日', width);
      await details.getByText('查看分时').click();
      await expect(plot).toHaveAttribute('data-points', '24');
      await root.locator('.usage-tools .ant-select').first().click();
      await page
        .locator('.ant-select-item-option')
        .filter({ hasText: '近 30 天' })
        .click();
      await expect(plot).toHaveAttribute('data-points', '30');
      await check(page, '26-长时间范围', width);
      // First sector starts at 12 o'clock, covering 40% of the feature ring.
      const ring = root.locator('.usage-overview .ring svg');
      const radius = (await ring.boundingBox())!.width / 2;
      await ring.click({ position: { x: radius * 1.7, y: radius * 0.65 } });
      await expect(root.locator('.usage-chips')).toContainText('客户跟进');
      expect(errors).toEqual([]);
    });
    test('组织、实名、功能、缓存、按办理查询、错误与预算', async ({ page }) => {
      test.setTimeout(90000);
      page.setDefaultTimeout(4000);
      const state = await usage(page);
      await page.goto('/system/ai-usage');
      const root = page.locator('.ai-usage'),
        button = (n: string) =>
          root.getByRole('button', { name: n, exact: true });
      const verify = async (key: string) => {
        await expect(root.locator('.usage-heading')).toBeVisible();
        await check(page, key, width);
      };
      await expect(root.getByText('平台总览')).toBeVisible();
      await expect(root.locator('.usage-hero')).toContainText('11,400,000');
      await expect(
        page.locator('.ant-pro-layout,.ant-pro-sider,.ant-pro-page-container'),
      ).toHaveCount(0);
      await expect(
        root.locator('.usage-overview .usage-ring svg'),
      ).toBeVisible();
      await expect(
        root.locator('.overview-health .usage-chart svg'),
      ).toHaveCount(2);
      await expect(
        root.locator('.overview-spend .usage-chart svg'),
      ).toHaveCount(2);
      await expect(root.locator('.usage-hero')).toContainText('¥6.98');
      await verify('01-平台总览');
      for (const [i, detail] of ['较上期 +25%', '¥6.9768'].entries()) {
        await root.locator('.indicator').nth(i).click();
        await expect(
          page.locator('.ant-popover:visible').filter({ hasText: detail }),
        ).toBeVisible();
        await root.locator('h1').click();
      }
      await button('查看预算 ›').click();
      await expect(page.getByText('平台月预算')).toBeVisible();
      await check(page, '02-预算', width);
      await page.goBack();
      await root.locator('.usage-list button').first().click();
      await expect(root.locator('.org-chart .ranking button')).toHaveCount(4);
      await verify('03-部门');
      await root.locator('.org-chart .ranking button').first().click();
      await expect(root.getByText('林晓')).toBeVisible();
      await verify('04-员工');
      await root.locator('.usage-list button').first().click();
      await expect(root.locator('h1')).toHaveText('林晓');
      await verify('05-个人');
      await root.locator('.usage-heading .usage-tools button').click();
      await expect(page.getByText('应用筛选')).toBeVisible();
      await check(page, '06-筛选', width);
      await page.locator('.usage-drawer .ant-select').nth(3).click();
      await page
        .locator('.ant-select-item-option')
        .filter({ hasText: '新建计划' })
        .last()
        .click();
      await page.keyboard.press('Escape');
      await page.getByText('应用筛选').click();
      await expect(root.locator('.usage-chips')).toContainText('新建计划');
      await verify('07-应用筛选');
      await button('清空条件').click();
      await expect(root.locator('.usage-chips')).toHaveCount(0);
      await panel(page, '功能分析');
      if (width === 390) {
        await root.locator('.usage-sort .ant-select').click();
        await page
          .locator('.ant-select-item-option')
          .filter({ hasText: '次均消耗' })
          .click();
      } else await root.getByText('次均消耗').click();
      await expect(root.locator('.usage-ranks').first()).toContainText(
        '1,828.57 Token',
      );
      await verify('08-功能分析');
      await panel(page, '缓存分析');
      await expect(
        root.getByText('60%', { exact: true }).first(),
      ).toBeVisible();
      await expect(root.locator('.usage-stats').first()).toContainText(
        '172,800',
      );
      await expect(root.locator('.usage-stats').first()).toContainText(
        '¥0.12096',
      );
      await verify('09-缓存分析');
      await panel(page, '调用记录');
      await expect(root.getByText('按请求')).toBeVisible();
      await verify('10-调用记录');
      await root.getByText('按请求').click();
      await expect(root.locator('.usage-records')).toContainText(
        'qwen3.8-flash',
      );
      const dl = page.waitForEvent('download');
      await button('导出汇总').click();
      expect((await dl).suggestedFilename()).toContain('业务功能');
      await root.locator('.usage-records button').first().click();
      await page.locator('summary').first().click();
      await expect(page.locator('.usage-drawer')).toContainText('¥0.00612');
      await expect(page.locator('.usage-drawer')).toContainText(
        '缓存节省 ¥0.00189',
      );
      await check(page, '11-费用明细', width);
      await page.keyboard.press('Escape');
      await panel(page, '质量与异常');
      await expect(root.getByText('3.2 秒')).toBeVisible();
      await expect(root.getByText('97%', { exact: true })).toBeVisible();
      await expect(root.locator('.usage-plot svg')).toHaveCount(2);
      await expect(
        root.locator('[data-kind="latency"] .usage-legend button'),
      ).toHaveCount(2);
      await verify('12-质量');
      await root.locator('.issue-ring button').first().click();
      await expect(root.locator('.usage-chips')).toContainText('超时');
      await panel(page, '总览');
      await root.locator('.ant-select').last().click();
      await page
        .locator('.ant-select-item-option')
        .filter({ hasText: '今天' })
        .click();
      await expect(root.locator('.usage-overview .usage-plot')).toHaveAttribute(
        'data-points',
        '24',
      );
      await verify('13-分时');
      state.empty(true);
      await button('刷新数据').click();
      await expect(root.getByText('重置筛选')).toBeVisible();
      await verify('14-空态');
      state.fail(true);
      await button('重置筛选').click();
      await expect(root.getByRole('alert')).toContainText(
        '暂时无法加载用量数据',
      );
      await expect(page.locator('.ant-message-notice')).toHaveCount(0);
      await expect(root.locator('.usage-hero')).toHaveCount(0);
      await check(page, '15-错误', width);
      state.fail(false);
      state.empty(false);
      await root.getByRole('button', { name: /重新加载/ }).click();
      await expect(root.locator('.usage-hero')).toBeVisible();
      await expect(root.getByText('平台总览')).toBeVisible();
    });
    test('预算临界提醒、用量缺失和筛选范围返回', async ({ page }) => {
      const state = await usage(page);
      await page.goto('/system/ai-usage');
      await page.getByText('查看预算 ›').click();
      await page.getByText('设置预算').first().click();
      const modal = page.locator('.ant-modal');
      await modal.locator('input').first().fill('85');
      await check(page, '19-设置预算', width);
      await modal.getByRole('button', { name: /保\s*存/ }).click();
      await expect(page.getByText('已达到 80% 提醒线')).toBeVisible();
      await page.goBack();
      state.partial(true);
      await page.getByText('刷新数据').click();
      await expect(page.getByText(/次请求待核价/)).toHaveCount(0);
      await expect(page.getByText('本月预算已达到提醒线')).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      await check(page, '20-预警和缺失', width);
      await page.locator('.usage-list button').first().click();
      await page.locator('.org-chart .ranking button').first().click();
      await page.getByText('全部部门', { exact: true }).click();
      await expect(page.locator('.org-chart .ranking button')).toHaveCount(4);
      await page.locator('.usage-scope .ant-select').click();
      await page
        .locator('.ant-select-item-option')
        .filter({ hasText: '全部公司' })
        .click();
      await expect(page.locator('.ai-usage h1')).toHaveText('平台总览');
    });
    test('用量缺失仅在质量页统计，按原因追踪到请求', async ({ page }) => {
      const state = await usage(page);
      state.partial(true);
      await page.goto('/system/ai-usage');
      const root = page.locator('.ai-usage');
      const tab = (name: string) => panel(page, name);
      await expect(root.locator('.usage-hero')).toBeVisible();
      await check(page, '23-缺失用量总览', width);
      for (const name of [
        '总览',
        '功能分析',
        '缓存分析',
        '调用记录',
        '质量与异常',
      ]) {
        await tab(name);
        await expect(root.locator('.ant-alert-warning')).toHaveCount(0);
      }
      const reasons = root.locator('.issue-ring button');
      await expect(reasons).toHaveCount(6);
      await expect(root.locator('.usage-issue-note')).toContainText(
        '用量不完整 4 次 · 待核价 6 次',
      );
      await expect(root.locator('.issue-ring')).toContainText('连接中断');
      await check(page, '24-异常原因', width);
      const dl = page.waitForEvent('download');
      await root.getByText('导出汇总').click();
      const report = await dl;
      expect(report.suggestedFilename()).toContain('异常原因');
      expect(readFileSync(await report.path(), 'utf8')).toContain(
        '模型未返回 Token',
      );
      await reasons.filter({ hasText: '模型未返回 Token' }).click();
      await expect(root.locator('.usage-chips')).toContainText(
        '模型未返回 Token',
      );
      await expect(root.locator('.usage-records button')).toHaveCount(1);
      expect(state.lastIssue()).toBe('模型未返回 Token');
      await check(page, '25-按异常查看请求', width);
      await root.locator('.usage-records button').click();
      await expect(page.locator('.usage-drawer')).toContainText(
        '模型未返回 Token',
      );
      await check(page, '26-异常明细', width);
      await page.keyboard.press('Escape');
      await tab('质量与异常');
      await expect(reasons).toHaveCount(6);
      expect(state.lastIssue()).toBe('');
    });
    if (process.env.AI_USAGE_FIXTURE)
      test('Java 监控接口双端回放', async ({ page }) => {
        const fixture = JSON.parse(
          readFileSync(process.env.AI_USAGE_FIXTURE!, 'utf8'),
        );
        const stats = fixture.platform.total;
        await user(page);
        await page.route('**/api/ai/usage', (r) =>
          r.fulfill({
            json: {
              code: 0,
              data:
                r.request().postDataJSON().company != null
                  ? { ...fixture.company, platform: true }
                  : fixture.platform,
            },
          }),
        );
        await page.goto('/system/ai-usage');
        const root = page.locator('.ai-usage');
        await expect(root.locator('.usage-hero')).toContainText(
          stats.tokens.toLocaleString('zh-CN'),
        );
        await expect(root.locator('.usage-hero')).toContainText(
          '¥' + stats.fee,
        );
        await expect(root.locator('.usage-list button')).toHaveCount(2);
        await check(page, '21-接口总览', width);
        await panel(page, '质量与异常');
        await expect(root.getByText('没有异常请求')).toBeVisible();
        await check(page, '27-正常无异常', width);
        await panel(page, '缓存分析');
        await expect(
          root.getByText('40%', { exact: true }).first(),
        ).toBeVisible();
        await expect(root.locator('.usage-stats').first()).toContainText(
          '¥' + stats.savings,
        );
        await panel(page, '调用记录');
        await expect(root.locator('.usage-records button')).toHaveCount(10);
        await expect(root).toContainText(stats.requests + ' 次模型请求');
        await expect(root).not.toContainText(/undefined|NaN|\[object Object\]/);
        await page.evaluate(() => window.scrollTo(0, 0));
        await check(page, '22-接口记录', width);
        await panel(page, '总览');
        await root.locator('.usage-list button').first().click();
        await expect(root.locator('.usage-stats')).toContainText(
          fixture.company.total.tokens.toLocaleString('zh-CN'),
        );
        await expect(root).not.toContainText('平台公共');
        await panel(page, '用量与费用');
        await expect(page).toHaveURL(/budget\?company=1$/);
        await expect(root.locator('.budget-metrics')).toContainText(
          '¥' + fixture.company.budget.used,
        );
        await check(page, '接口费用页', width);
      });
    test('费用独立页、公司筛选与加载失败重试', async ({ page }) => {
      const state = await usage(page);
      let resume!: () => void;
      const gate = new Promise<void>((resolve) => (resume = resolve));
      await page.route(
        '**/api/ai/usage',
        async (route) => {
          await gate;
          await route.fallback();
        },
        { times: 1 },
      );
      await page.goto('/system/ai-usage?tab=budget');
      await expect(page.locator('.usage-loading')).toBeVisible();
      await check(page, '费用页加载中', width);
      resume();
      await expect(page).toHaveURL(/ai-usage\/budget$/);
      const root = page.locator('.budget-page');
      await expect(root.locator('h1')).toHaveText('用量与费用');
      await expect(
        page.locator('.ant-pro-layout,.usage-drawer,.ai-usage nav'),
      ).toHaveCount(0);
      await expect(root.locator('tbody tr')).toHaveCount(4);
      await check(page, '费用独立页', width);
      if (width === 390)
        await page.getByRole('button', { name: '打开导航' }).click();
      const side = page.locator(
        width === 390 ? '.console-menu' : '.console-frame aside',
      );
      await expect(side.locator('[aria-current=page]')).toHaveText(
        '用量与费用',
      );
      await expect(
        side.getByText(/公司管理|权限与成员|缓存管理|组织与岗位|系统设置/),
      ).toHaveCount(0);
      await expect(side.getByText('缓存分析')).toBeVisible();
      if (width === 390) {
        await page.keyboard.press('Escape');
        await expect(side).toBeHidden();
      }
      await root.getByLabel('搜索公司').fill('深圳');
      await expect(root.locator('tbody tr')).toHaveCount(1);
      await root.getByLabel('搜索公司').fill('不存在');
      await expect(root.getByText('没有匹配的公司')).toBeVisible();
      await root.locator('.usage-scope .ant-select').click();
      await page
        .locator('.ant-select-item-option')
        .filter({ hasText: '广州分部' })
        .click();
      await expect(page).toHaveURL(/budget\?company=2$/);
      await expect(root.getByText('公司月预算')).toBeVisible();
      await expect(root.locator('.company-budgets')).toHaveCount(0);
      state.fail(true);
      await root.getByText('刷新数据').click();
      await expect(root.getByRole('alert')).toBeVisible();
      state.fail(false);
      state.empty(true);
      await root.getByText('重新加载').click();
      await expect(root.getByText('本月暂无模型请求')).toBeVisible();
      await expect(root.locator('.usage-scope')).toContainText('广州分部');
      await panel(page, '缓存分析');
      await expect(page.locator('.ai-usage h1')).toHaveText('缓存分析');
      await expect(page.locator('.ai-usage nav')).toHaveCount(0);
    });
    test('平台公共费用独立统计，不允许单独设预算', async ({ page }) => {
      await usage(page);
      const query = page.waitForRequest('**/api/ai/usage');
      await page.goto('/system/ai-usage/budget?company=0');
      expect((await query).postDataJSON().company).toBe(0);
      await expect(page.getByText('平台公共用量')).toBeVisible();
      await expect(page.getByText('设置预算')).toHaveCount(0);
      await expect(page.locator('.usage-scope')).toContainText('平台公共');
    });
    test('公司锁定及本公司预算', async ({ page }) => {
      await usage(page, false);
      await page.goto('/system/ai-usage');
      await expect(page.locator('.org-chart .ranking button')).toHaveCount(4);
      await expect(page.getByLabel('切换公司')).toHaveCount(0);
      await check(page, '16-公司首页', width);
      if (width === 390)
        await page.getByRole('button', { name: '打开导航' }).click();
      const side = page.locator(
        width === 390 ? '.console-menu' : '.console-frame aside',
      );
      await expect(side.locator('[aria-current=page]')).toHaveText('公司总览');
      await expect(side.getByText(/组织与岗位|系统设置/)).toHaveCount(0);
      if (width === 390) {
        await page.keyboard.press('Escape');
        await expect(side).toBeHidden();
      }
      await page.getByText('查看预算 ›').click();
      await expect(page.getByText('已核价', { exact: false })).toBeVisible();
      await expect(page.getByText('设置预算')).toHaveCount(0);
      await expect(page.getByText('平台月预算')).toHaveCount(0);
    });
    test('七项配置、保存、编辑、切换及删除确认', async ({ page }) => {
      await user(page);
      const profiles: any[] = [
        {
          id: 'a',
          provider: '阿里云百炼',
          modelName: 'qwen3.8-flash',
          revision: 1,
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          hasKey: true,
          inputPrice: 0.8,
          outputPrice: 2.7,
          cachePrice: 0.1,
        },
      ];
      let activeId = 'a',
        version = 1;
      await page.route('**/api/platform/ai/config**', (route) => {
        const req = route.request(),
          v = req.method() === 'GET' ? null : req.postDataJSON();
        if (v) {
          expect(v.expectedVersion).toBe(version++);
          if (req.url().endsWith('/profiles')) {
            const { apiKey, ...rest } = v;
            profiles.push({ ...rest, id: 'b', revision: 1, hasKey: true });
          } else if (req.url().endsWith('/remove'))
            profiles.splice(
              profiles.findIndex((p) => p.id === v.id),
              1,
            );
          else if (req.method() === 'PUT') activeId = v.id;
        }
        return route.fulfill({
          json: { code: 0, data: { profiles, activeId, version } },
        });
      });
      await page.goto('/system/ai-model');
      await page.getByText('新增配置').click();
      const modal = page.locator('.model-editor');
      await expect(modal.locator('.ant-form-item')).toHaveCount(7);
      await modal.getByText('保存配置').click();
      await expect(modal.getByText('请输入模型供应商')).toBeVisible();
      for (const [i, v] of [
        '阿里云百炼',
        'https://example.com/v1',
        'fixture-only',
        'qwen3.7-flash',
        '0.2',
        '0.8',
        '0.04',
      ].entries())
        await modal.locator('input').nth(i).fill(v);
      await check(page, '17-七项配置', width);
      await modal.getByText('保存配置').click();
      await expect(page.getByText('待生效')).toBeVisible();
      await page.getByRole('button', { name: '保存模型' }).click();
      await expect(
        page.getByText('已保存，下一轮对话使用所选模型。'),
      ).toBeVisible();
      expect(activeId).toBe('b');
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(page.locator('.model-prices b')).toHaveText([
        '¥0.8',
        '¥2.7',
        '¥0.1',
        '¥0.2',
        '¥0.8',
        '¥0.04',
      ]);
      await check(page, '18-模型列表', width);
      await page
        .getByRole('button', { name: /编\s*辑/ })
        .last()
        .click();
      await expect(modal.locator('input').nth(2)).toHaveValue('');
      await modal
        .locator('input')
        .nth(1)
        .fill('https://changed.example.com/v1');
      await modal.getByText('保存配置').click();
      await expect(modal.getByText('请填写该地址的 API Key')).toBeVisible();
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: /^删\s*除$/ }).click();
      await expect(
        page
          .locator('.ant-modal-confirm-title')
          .filter({ hasText: '删除模型配置？' }),
      ).toBeVisible();
      await page
        .locator('.ant-modal-confirm')
        .getByRole('button', { name: /取\s*消/ })
        .click();
      await expect(page.locator('.ant-modal-confirm')).toHaveCount(0);
      await expect(page.locator('.model-config section')).toHaveCount(2);
      await page.getByRole('button', { name: /^删\s*除$/ }).click();
      await page.getByRole('button', { name: '确认删除' }).click();
      await expect(page.locator('.model-config section')).toHaveCount(1);
    });
  });
}

for (const width of [1440, 390]) {
  test('模型设置引导平台管理员更改初始密码 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    let reads = 0;
    await page.route('**/api/auth/current', (route) =>
      route.fulfill({
        json: {
          code: 0,
          data: {
            id: 1,
            name: '平台管理员',
            roles: ['PLATFORM_ADMIN'],
            permissions: [],
            mustChangePassword: true,
          },
        },
      }),
    );
    await page.route('**/api/approval-center/feishu-reminders', (route) =>
      route.fulfill({ json: { code: 0, data: false } }),
    );
    await page.route('**/api/platform/ai/config**', (route) => {
      reads++;
      return route.abort();
    });
    await page.goto('/system/ai-model');
    await expect(page.getByText('请先更改初始密码')).toBeVisible();
    await expect(page.getByText('新增配置')).toHaveCount(0);
    await check(page, '初始密码引导', width);
    const change = page.getByRole('button', { name: '更改密码', exact: true });
    await change.click();
    const dialog = page.getByRole('dialog', { name: '更改密码' });
    await dialog.getByLabel(/当前密码/).fill('temporary');
    await dialog.getByRole('button', { name: /取\s*消/ }).click();
    await expect(dialog).toBeHidden();
    await change.click();
    await expect(dialog.getByLabel(/当前密码/)).toHaveValue('');
    await expect(
      dialog.getByRole('button', { name: '保存新密码' }),
    ).toBeVisible();
    expect(reads).toBe(0);
    await check(page, '更改初始密码', width);
  });
}

for (const width of [1440, 1280, 1024, 390, 320]) {
  test.describe('功能占比 ' + width, () => {
    test.use({ hasTouch: width <= 390 });
    test('公司总览功能占比提示框避开圆环和总数', async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const features = [
        metric('新建普通员工账号', '新建普通员工账号', 5623),
        metric('intent', '意图识别', 5609),
        metric('query', '查询部门成员、员工所在部门与岗位', 5521),
      ];
      await usage(page, false, features);
      await page.goto('/system/ai-usage');
      const ring = page.locator('.usage-overview .ring');
      const svg = ring.locator('svg');
      await expect(ring.locator('.ring-total')).toContainText('16,753');
      await svg.evaluate((node) => node.scrollIntoView({ block: 'center' }));
      const radius = (await svg.boundingBox())!.width / 2;
      const tip = ring.locator('.ring-tip');
      for (const [index, x] of [
        [0, 1.7],
        [2, 0.3],
      ]) {
        await svg.hover({ position: { x: radius * x, y: radius * 0.65 } });
        await expect(tip).toBeVisible();
        await expect(tip).toContainText(features[index].label);
        await expect(tip.locator('strong')).toHaveText(
          index === 0 ? '5,623' : '5,521',
        );
        await expect(tip.locator('span')).toHaveText(
          index === 0 ? '33.56%' : '32.96%',
        );
        const chart = (await svg.boundingBox())!;
        const box = (await tip.boundingBox())!;
        const panel = (await page
          .locator('.usage-overview .usage-ring')
          .boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(panel.y);
        expect(box.y + box.height).toBeLessThanOrEqual(chart.y + chart.height);
        expect(
          box.x >= chart.x + chart.width ||
            box.x + box.width <= chart.x ||
            box.y >= chart.y + chart.height ||
            box.y + box.height <= chart.y,
        ).toBe(true);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(
          page.viewportSize()!.height,
        );
        if (screenshotDir)
          await page.screenshot({
            path: screenshotDir + '/功能占比-' + width + '-' + index + '.png',
          });
      }
      await page.mouse.move(0, 0);
      await expect(tip).toBeHidden();
      if (width <= 390) {
        await svg.tap({ position: { x: radius * 1.7, y: radius * 0.65 } });
        await expect(page.locator('.usage-chips')).toContainText(
          '新建普通员工账号',
        );
      }
    });
  });
}

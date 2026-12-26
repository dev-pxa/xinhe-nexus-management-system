import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import type { Action, Block, Message } from '../../src/services/aiTypes';
import matrix from '../ai-regression/UI.json';
import staffReplies from '../ai-regression/组织员工卡片.json';
const dir = process.env.AI_INTERACTION_PROOF;
const command = (
  id: string,
  label: string,
  formIds: string[] = [],
): Action => ({
  kind: 'command',
  id,
  label,
  formIds,
  handle: 'opaque-' + id,
  style: id === 'cancel' ? 'secondary' : 'primary',
});
const actions = (...actionIds: string[]): Block => ({
  id: 'buttons',
  type: 'actions',
  actionIds,
  fallback: '操作',
});
const text = (value: string): Block => ({
  id: 'text',
  type: 'text',
  text: value,
  fallback: value,
});
const message = (
  id: string,
  blocks: Block[],
  choices: Action[] = [],
  taskId = id,
): Message => ({
  id,
  taskId,
  role: 'assistant',
  conversationId: 'demo',
  createdAt: new Date().toISOString(),
  revision: 1,
  schemaVersion: 1,
  blocks,
  actions: choices,
});
const question = (id: string, q: string): Message => ({
  ...message(id, [text(q)]),
  role: 'user',
});
const receipt = message(
  'done',
  [
    {
      id: 'result',
      type: 'status',
      title: '已完成：创建计划项',
      tone: 'success',
      fallback: '创建成功',
    },
    {
      type: 'facts',
      id: 'summary',
      fallback: '业务回执',
      items: [
        { label: '记录编号', value: '123' },
        { label: '名称', value: '去南仓拿样品' },
        { label: '业务日期', value: '2026-12-15' },
      ],
    },
    actions('view', 'plans'),
  ],
  [
    {
      kind: 'navigate',
      id: 'view',
      label: '查看详情',
      routeKey: 'dailyPlan.item',
      params: { id: '123' },
    },
    {
      kind: 'compose',
      id: 'plans',
      label: '查今日待办',
      text: '我今天还有哪些事情没做完？',
      style: 'link',
    },
  ],
  't',
);
const draft = message(
  'draft',
  [
    text('请核对后创建计划项'),
    {
      id: 'facts',
      type: 'facts',
      fallback: '计划',
      items: [
        { label: '名称', value: '去南仓拿样品' },
        { label: '业务日期', value: '2026-12-15' },
        { label: '备注', value: '未填写' },
      ],
    },
    actions('confirm', 'cancel'),
  ],
  [
    command('confirm', '确认提交'),
    command('cancel', '取消'),
    command('resume', '继续这份草稿'),
  ],
  't',
);
const longList: Block = {
  id: 'list',
  type: 'records',
  previewRows: 5,
  columns: [
    { key: 'name', label: '计划名称' },
    { key: 'status', label: '状态' },
  ],
  fallback: '计划列表',
  emptyText: '没有待办',
  rows: [
    '去南仓拿样品',
    '回访青禾门窗',
    '核对合同',
    '补发票',
    '打印报价单',
    '检查货架',
    '整理资料',
    '给工地送色板',
  ].map((name, i) => ({ id: String(i), cells: { name, status: '未完成' } })),
};
const customer = message(
  'form',
  [
    text('请补充新建客户所需的信息。'),
    {
      id: 'info',
      type: 'facts',
      fallback: '客户',
      items: [{ label: '客户名称', value: '南森木业' }],
    },
    {
      id: 'data',
      type: 'form',
      fallback: '资料',
      values: {},
      fields: [
        { key: 'phone', kind: 'tel', label: '联系电话', required: true },
        { key: 'address', kind: 'text', label: '详细地址', required: true },
        {
          key: 'source',
          label: '来源渠道',
          kind: 'select',
          appearance: 'rows',
          required: true,
          options: [
            '抖音',
            '小红书',
            '老客户推荐',
            '设计师推荐',
            '材料商推荐',
            '扫楼',
            '其他',
          ].map((v) => ({ label: v, value: v })),
        },
        { key: 'note', kind: 'textarea', label: '备注' },
      ],
    },
    actions('fill', 'cancel'),
  ],
  [command('fill', '提交资料', ['data']), command('cancel', '取消')],
);
async function mount(
  page: Page,
  width: number,
  messages: Message[],
  active = false,
) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await page.addInitScript(() => localStorage.setItem('xinhe.ai.8.2', 'demo'));
  await page.route('**/api/auth/current', (r) =>
    r.fulfill({
      json: {
        code: 0,
        data: {
          id: 8,
          name: '测试管理员',
          companyId: 2,
          companyName: '广州分部',
          roles: ['COMPANY_ADMIN'],
          permissions: [],
          mustChangePassword: false,
        },
      },
    }),
  );
  await page.route('**/api/approval-center/feishu-reminders', (r) =>
    r.fulfill({ json: { code: 0, data: false } }),
  );
  const state = {
    messages,
    active,
    posts: 0,
    phase: 'query',
    action: '',
    delay: 0,
    failOnce: false,
    ids: [] as string[],
  };
  await page.route('**/api/ai/**', async (r) => {
    const ok = (data: unknown) => r.fulfill({ json: { code: 0, data } });
    const url = new URL(r.request().url()).pathname;
    if (url.endsWith('/conversations'))
      return ok([
        {
          id: 'demo',
          title: '明天去南仓拿样品',
          updatedAt: new Date().toISOString(),
        },
      ]);
    if (url.endsWith('/stop')) {
      state.active = false;
      return ok({});
    }
    if (url.endsWith('/events') && state.phase === 'offline')
      return r.fulfill({ status: 503, body: '' });
    if (url.endsWith('/events'))
      return r.fulfill({
        contentType: 'text/event-stream',
        body:
          'data: ' +
          JSON.stringify({
            schemaVersion: 1,
            runId: 'test',
            type: 'run.progress',
            phase: state.phase,
            label:
              state.phase === 'query' ? '正在查询相关记录' : '正在准备核对内容',
          }) +
          '\n\n',
      });
    if (r.request().method() === 'POST') {
      state.posts++;
      state.ids.push(r.request().postDataJSON().clientActionId);
      if (state.failOnce) {
        state.failOnce = false;
        return r.fulfill({
          json: { code: 503, message: '提交中断，请稍后再试' },
        });
      }
      state.action = r.request().postDataJSON().actionId;
      if (state.delay)
        await new Promise((done) => setTimeout(done, state.delay));
      return ok(
        state.action === 'resume' ? { ...draft, id: 'resumed' } : receipt,
      );
    }
    return ok({
      messages: state.messages,
      activeRunId: state.active ? 'test' : null,
      lastEventId: null,
    });
  });
  await page.goto('/dashboard');
  await page
    .locator(messages.length || active ? '.ai-transcript' : '.ai-welcome')
    .waitFor();
  await page.evaluate(() => document.fonts.ready);
  return state;
}
async function proof(page: Page, name: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r)),
    );
  });
  const w = page.viewportSize()!.width;
  const dims = await page.evaluate(() => ({
    scale: devicePixelRatio,
    doc: document.documentElement.scrollWidth,
    overflow: [
      ...document.querySelectorAll(
        '.ai-bubble,.ai-actions,.ai-form,.ai-records,.ai-composer',
      ),
    ]
      .filter((n) => n.scrollWidth > n.clientWidth + 1)
      .map((n) => n.className),
  }));
  expect(dims).toEqual({ scale: 1, doc: w, overflow: [] });
  const measurements = await page.evaluate(() => {
    const rect = (element: Element) => element.getBoundingClientRect();
    const buttons = Array.from(
      document.querySelectorAll('.ai-actions .ant-btn'),
    ).map(rect);
    const offsets = Array.from(
      document.querySelectorAll('.ai-form>div>label:not([hidden]):first-child'),
    ).flatMap((l) =>
      l.nextElementSibling
        ? [rect(l.nextElementSibling).top - rect(l).bottom]
        : [],
    );
    const gaps = buttons
      .slice(1)
      .flatMap((button, i) =>
        Math.abs(button.top - buttons[i].top) < 1
          ? [button.left - buttons[i].right]
          : [],
      );
    return { heights: buttons.map((b) => b.height), offsets, gaps };
  });
  for (const h of measurements.heights)
    expect(h).toBeGreaterThanOrEqual(w === 390 ? 36 : 34);
  for (const gap of measurements.gaps)
    expect(Math.abs(gap - 8)).toBeLessThanOrEqual(1);
  for (const offset of measurements.offsets)
    expect(Math.abs(offset - 4)).toBeLessThanOrEqual(1);
  if (dir) {
    mkdirSync(dir, { recursive: true });
    await page.screenshot({
      path: dir + '/' + name + '-' + w + '.png',
      animations: 'disabled',
    });
  }
}
for (const width of [1440, 390]) {
  test('历史只读、恢复和过期 ' + width, async ({ page }) => {
    const state = await mount(page, width, [
      question('q', '明天帮我去南仓拿样品。'),
      draft,
      question('u', '今天还有哪些待办？'),
      message('answer', [text('今天的计划已全部完成。')]),
    ]);
    await expect(page.getByText('草稿未提交')).toBeVisible();
    await expect(page.getByText('确认提交')).toHaveCount(0);
    await proof(page, 'history');
    await page.locator('.aui-summary').click();
    await expect(page.locator('.aui-readonly')).toContainText('未填写');
    await expect(page.getByText('确认提交')).toHaveCount(0);
    await page.getByText('继续这份草稿').click();
    await expect(page.getByText('确认提交')).toBeVisible();
    expect(state.action).toBe('resume');
    state.messages = [
      {
        ...draft,
        actions: draft.actions.map((a) => ({
          ...a,
          expiresAt: '2024-01-01T00:00:00Z',
        })),
      },
    ];
    await page.reload();
    await expect(page.getByText('操作已过期，请重新发起')).toBeVisible();
    await page.locator('.aui-summary').click();
    await expect(page.getByText('确认提交')).toHaveCount(0);
    expect(state.posts).toBe(1);
    await proof(page, 'expired');
  });
  test('提交进度、结果和快捷提问 ' + width, async ({ page }) => {
    const state = await mount(page, width, [
      question('q', '明天帮我去南仓拿样品。'),
      draft,
    ]);
    state.delay = 850;
    const btn = page.getByText('确认提交');
    await btn.click();
    await expect(btn).toBeDisabled();
    await expect(page.locator('.ai-working')).toContainText('正在提交');
    await proof(page, 'submit');
    await expect(page.getByText('已完成：创建计划项')).toBeVisible();
    await expect(page.getByText('确认提交')).toHaveCount(0);
    await page.getByText('查今日待办').click();
    await expect(page.getByLabel('对话输入')).toHaveValue(
      '我今天还有哪些事情没做完？',
    );
    await proof(page, 'receipt');
    const composer = page.getByLabel('对话输入');
    await composer.fill('顺便帮我查下明天的安排。');
    await page.getByText('查今日待办').click();
    await page.getByText('查今日待办').click();
    await expect(composer).toHaveValue(
      '顺便帮我查下明天的安排。\n我今天还有哪些事情没做完？',
    );
    expect(state.posts).toBe(1);
  });
  test('长列表定位、展开与危险清单 ' + width, async ({ page }) => {
    const state = await mount(page, width, [
      question('q', '今天还有哪些事情？'),
      message('list', [text('今天的待办'), longList]),
    ]);
    const gap = await page
      .locator('.ai-scroll')
      .evaluate(
        (el) =>
          el.querySelector('.ai-message:last-child')!.getBoundingClientRect()
            .top - el.getBoundingClientRect().top,
      );
    expect(gap).toBeGreaterThanOrEqual(-1);
    await expect(page.locator('tbody tr')).toHaveCount(5);
    await proof(page, 'list');
    await page.getByText('展开剩余 3 条').click();
    await expect(page.locator('tbody tr')).toHaveCount(8);
    await page.getByText('收起列表').click();
    await expect(page.locator('tbody tr')).toHaveCount(5);
    state.messages = [
      message(
        'delete',
        [
          text('请核对后删除以下 8 项计划'),
          longList,
          actions('confirm', 'cancel'),
        ],
        [
          { ...command('confirm', '确认提交'), style: 'danger' },
          command('cancel', '取消'),
        ],
      ),
    ];
    await page.reload();
    await expect(page.locator('tbody tr')).toHaveCount(8);
    await expect(page.locator('.aui-disclose')).toHaveCount(0);
    await proof(page, 'delete');
    await page.getByText('确认提交').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /取\s*消/ })
      .click();
    expect(state.posts).toBe(0);
  });
  test('多块表单折叠、定位和保留输入 ' + width, async ({ page }) => {
    const form = customer.blocks.find((b) => b.type === 'form')!;
    const grouped: Message = {
      ...customer,
      blocks: [
        customer.blocks[0],
        customer.blocks[1],
        {
          id: 'contact',
          type: 'group',
          title: '联系方式与来源',
          fallback: '客户资料',
          collapsible: true,
          children: [form],
        },
        actions('fill', 'cancel'),
      ],
    };
    const state = await mount(page, width, [
      question('q', '帮我登记南森木业。'),
      grouped,
    ]);
    const top = () =>
      page.locator('.ai-head').evaluate((el) => el.getBoundingClientRect().top);
    const initialTop = await top();
    const toggle = page.getByRole('button', { name: '联系方式与来源' });
    await page.getByLabel('联系电话').fill('2025550173');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByLabel('联系电话')).toHaveCount(0);
    await page.getByText('提交资料').click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByLabel('联系电话')).toHaveValue('2025550173');
    await expect(page.getByLabel('详细地址')).toBeFocused();
    await proof(page, 'group');
    expect(Math.abs((await top()) - initialTop)).toBeLessThanOrEqual(1);
    expect(state.posts).toBe(0);
  });
  test('长表单校验及键盘避让 ' + width, async ({ page }) => {
    const state = await mount(page, width, [
      question('q', '新客户南森木业，帮我登记一下。'),
      customer,
    ]);
    await page.getByText('提交资料').click();
    await expect(page.getByRole('alert')).toHaveText('请填写联系电话');
    await expect(page.getByLabel('联系电话')).toBeFocused();
    await proof(page, 'validation');
    if (width === 390) {
      await page.evaluate(() => {
        Object.defineProperty(window.visualViewport, 'height', {
          value: 488,
          configurable: true,
        });
        window.visualViewport!.dispatchEvent(new Event('resize'));
      });
      await page.getByLabel('备注').focus();
      await expect
        .poll(() =>
          page.evaluate(() => {
            const field = document.activeElement!.getBoundingClientRect(),
              area = document
                .querySelector('.ai-scroll')!
                .getBoundingClientRect();
            return (
              field.top >= area.top - 1 &&
              field.bottom <= area.bottom + 1 &&
              document.querySelector('.ai-composer')!.getBoundingClientRect()
                .bottom <= 488
            );
          }),
        )
        .toBe(true);
      await proof(page, 'keyboard');
      await page.evaluate(() => {
        delete (window.visualViewport as { height?: number }).height;
        window.visualViewport!.dispatchEvent(new Event('resize'));
      });
      await expect
        .poll(() =>
          page
            .locator('.ai-composer')
            .evaluate((el) => innerHeight - el.getBoundingClientRect().bottom),
        )
        .toBe(12);
    }
    expect(state.posts).toBe(0);
  });
  test('提交中断后保留表单并复用请求编号 ' + width, async ({ page }) => {
    const state = await mount(page, width, [
      question('q', '帮我登记南森木业。'),
      customer,
    ]);
    await page.getByLabel('联系电话').fill('2025550173');
    await page.getByLabel('详细地址').fill('科创路 12 号');
    await page.getByText('扫楼').click();
    state.failOnce = true;
    await page.getByText('提交资料').click();
    await expect(page.locator('.ai-warning')).toContainText('提交中断');
    await expect(page.getByLabel('联系电话')).toHaveValue('2025550173');
    await expect(page.getByLabel('详细地址')).toHaveValue('科创路 12 号');
    await proof(page, 'retry');
    await page.getByText('提交资料').click();
    await expect(page.locator('.ai-warning')).toHaveCount(0);
    await expect.poll(() => state.posts).toBe(2);
    expect(state.ids[0]).toBeTruthy();
    expect(state.ids[1]).toBe(state.ids[0]);
  });
  test('进度连接中断与重连 ' + width, async ({ page }) => {
    const state = await mount(
      page,
      width,
      [question('q', '查一下今天没做完的事。')],
      true,
    );
    await expect(page.locator('.ai-working')).toHaveText('正在查询相关记录');
    state.phase = 'offline';
    await expect(page.locator('.ai-working')).toHaveText('正在恢复连接');
    await proof(page, 'reconnect');
    state.phase = 'query';
    await expect(page.locator('.ai-working')).toHaveText('正在查询相关记录');
    expect(state.posts).toBe(0);
  });
  test('查询、准备、停止与上滑阅读 ' + width, async ({ page }) => {
    const history = Array.from({ length: 18 }, (_, i) =>
      message('m' + i, [text('第 ' + (i + 1) + ' 次查询已完成。')]),
    );
    const state = await mount(
      page,
      width,
      [...history, question('u', '今天还有多少活没做完？')],
      true,
    );
    await expect(page.locator('.ai-working')).toHaveText('正在查询相关记录');
    await proof(page, 'progress');
    await page.locator('.ai-scroll').evaluate((el) => (el.scrollTop = 15));
    await expect(page.getByRole('button', { name: '回到最新' })).toBeVisible();
    const jump = await page.getByText('回到最新').boundingBox();
    const area = await page.locator('.ai-scroll').boundingBox();
    expect(jump!.y + jump!.height).toBeLessThanOrEqual(area!.y);
    state.phase = 'preview';
    state.messages.push(message('new', [text('请查看最新的计划。')]));
    await expect(page.locator('.ai-working')).toHaveText('正在准备核对内容');
    await expect(page.getByText('请查看最新的计划。')).toBeAttached();
    expect(
      await page.locator('.ai-scroll').evaluate((el) => el.scrollTop),
    ).toBeLessThan(30);
    await page.getByText('回到最新').click();
    await expect(page.getByText('请查看最新的计划。')).toBeInViewport();
    await page.getByLabel('暂停生成').click();
    await expect(page.locator('.ai-working')).toHaveCount(0);
  });
}

for (const width of [1440, 390]) {
  test('业务冲突后不再显示提交或重新连接 ' + width, async ({ page }) => {
    const state = await mount(page, width, [draft]);
    await page.route('**/api/ai/tasks/*/actions', async (route) => {
      state.messages = [
        {
          ...message('stale', [
            {
              type: 'status',
              tone: 'warning',
              id: 'notice',
              fallback: '审批状态已变化',
              title: '申请已处理或审批环节已变化',
            },
          ]),
          replaces: draft.id,
        },
      ];
      await route.fulfill({
        status: 409,
        json: { code: 409, message: '事项已处理' },
      });
    });
    await page.getByText('确认提交').click();
    await expect(page.getByText('申请已处理或审批环节已变化')).toBeVisible();
    await expect(page.getByText('重新连接')).toHaveCount(0);
    await expect(page.getByText('确认提交')).toHaveCount(0);
    await proof(page, 'conflict');
    await page.reload();
    await expect(page.getByText('申请已处理或审批环节已变化')).toBeVisible();
    await expect(page.getByText('确认提交')).toHaveCount(0);
  });
  test('提交响应丢失后按请求号只读查询 ' + width, async ({ page }) => {
    const state = await mount(page, width, [draft]);
    let key = '',
      posts = 0,
      reads = 0;
    await page.route('**/api/ai/tasks/*/actions', async (route) => {
      posts++;
      key = route.request().postDataJSON().clientActionId;
      await route.abort('connectionreset');
    });
    await page.route('**/api/ai/conversations/*/actions/*', async (route) => {
      expect(
        route
          .request()
          .url()
          .endsWith('/' + key),
      ).toBeTruthy();
      reads++;
      if (reads > 1) state.messages = [receipt];
      await route.fulfill({ json: { code: 0, data: { recorded: reads > 1 } } });
    });
    await page.getByText('确认提交').click();
    await expect(page.getByText('查询提交结果')).toBeVisible();
    await expect(page.getByText('确认提交')).toBeDisabled();
    await proof(page, 'unknown');
    await page.getByText('查询提交结果').click();
    await expect(page.getByText('已完成：创建计划项')).toBeVisible();
    expect(posts).toBe(1);
    expect(reads).toBe(2);
  });
}

for (const width of [1440, 390]) {
  test('连续办理进度、独立核对与结束 ' + width, async ({ page }) => {
    const items = [
      '登记客户 · 宏达装饰',
      '添加协作人 · 周宁',
      '明天下午三点联系客户，核对门窗和五金件的报价',
    ];
    const steps = (
      completed: number,
      state: 'review' | 'waiting' | 'done',
    ): Block => ({
      id: 'progress',
      type: 'steps',
      items,
      completed,
      state,
      fallback: '办理进度',
    });
    const saved = message(
      'saved',
      [
        steps(2, 'waiting'),
        text('已添加协作人，回访尚未提交。'),
        actions('resume', 'cancel'),
      ],
      [command('resume', '继续办理'), command('cancel', '取消后续办理')],
      'chain',
    );
    const review = message(
      'review',
      [
        steps(2, 'review'),
        text('请核对明天的回访计划'),
        actions('confirm', 'cancel'),
      ],
      [command('confirm', '确认提交'), command('cancel', '取消')],
      'chain',
    );
    const done = message(
      'result',
      [steps(3, 'done'), text('已完成回访计划')],
      [],
      'chain',
    );
    const data = await mount(page, width, [saved]);
    const calls: string[] = [];
    await page.route('**/api/ai/tasks/*/actions', async (route) => {
      const body = route.request().postDataJSON();
      calls.push(body.actionId);
      const reply = {
        ...(body.actionId === 'resume' ? review : done),
        replaces: body.messageId,
      };
      data.messages = [reply];
      await route.fulfill({ json: { code: 0, data: reply } });
    });
    const progress = page.getByRole('region', { name: '办理进度' });
    await expect(progress.getByText('待继续')).toBeVisible();
    await expect(progress.locator('.is-done')).toHaveCount(2);
    expect(
      await progress.locator('li').evaluateAll((rows) =>
        rows.every((row, i) => {
          const r = row.getBoundingClientRect(),
            [icon, title, status] = Array.from(row.children).map((c) =>
              c.getBoundingClientRect(),
            );
          return (
            (!i || r.top - rows[i - 1].getBoundingClientRect().bottom >= 8) &&
            title.left - icon.right >= 5 &&
            status.left - title.right >= 5 &&
            Math.abs(status.top - title.top) < 1 &&
            row.scrollWidth <= row.clientWidth + 1
          );
        }),
      ),
    ).toBe(true);
    await proof(page, 'steps-wait');
    await page.getByText('继续办理', { exact: true }).click();
    await expect(progress.getByText('待核对')).toBeVisible();
    expect(calls).toEqual(['resume']);
    await proof(page, 'steps-review');
    await page.getByText('确认提交', { exact: true }).click();
    await expect(progress.getByText('已完成 3 / 3')).toBeVisible();
    expect(calls).toEqual(['resume', 'confirm']);
    await expect(page.getByText('确认提交', { exact: true })).toHaveCount(0);
    await proof(page, 'steps-done');
  });
}

for (const width of [1440, 390]) {
  test('请求未送达后重新核对不自动重提 ' + width, async ({ page }) => {
    const data = await mount(page, width, [draft]);
    let posts = 0;
    await page.route('**/api/ai/tasks/*/actions', async (route) => {
      posts++;
      await route.abort('connectionreset');
    });
    await page.route('**/api/ai/conversations/*/actions/*', async (route) => {
      await route.fulfill({ json: { code: 0, data: { recorded: false } } });
    });
    await page.route(
      '**/api/ai/conversations/*/actions/*/recheck',
      async (route) => {
        expect(route.request().postDataJSON()).toEqual({ messageId: draft.id });
        data.messages = [
          {
            ...draft,
            id: 'check-again',
            replaces: draft.id,
            blocks: [
              text('原提交未生效，请重新核对。'),
              ...draft.blocks.slice(1),
            ],
          },
        ];
        await route.fulfill({ json: { code: 0, data: { checked: true } } });
      },
    );
    await page.getByText('确认提交').click();
    await expect(page.getByText('确认提交')).toBeDisabled();
    await page.getByText('重新核对', { exact: true }).click();
    await expect(page.getByText('原提交未生效，请重新核对。')).toBeVisible();
    await expect(page.getByText('确认提交')).toBeEnabled();
    expect(posts).toBe(1);
    await proof(page, 'recheck');
  });
}

// Sanitized replies captured from AssistantFlowTest.staffScenarios.
const staffSamples = staffReplies as unknown as Record<string, Message>;
function staffCard(id: string) {
  const original = staffSamples[id];
  return message(id, original.blocks, original.actions, 'staff');
}
for (const width of [1440, 390]) {
  test('组织员工 · 同名选择、调岗与二次核对 ' + width, async ({ page }) => {
    const state = await mount(page, width, [
      question('u', '把陈晨调到采购组，岗位选验收岗位2。'),
      staffCard('ORG02'),
    ]);
    let calls = 0;
    await page.route('**/api/ai/tasks/staff/actions', async (route) => {
      const data = route.request().postDataJSON();
      expect(data.actionId).toBe(calls === 0 ? 'choose' : 'confirm');
      if (calls === 0) expect(data.inputs.choice.value).toBeTruthy();
      calls++;
      await route.fulfill({
        json: { code: 0, data: staffCard(calls === 1 ? 'ORG03' : 'ORG04') },
      });
    });
    const box = page.locator('.ai-message.assistant').last();
    await expect(box).toContainText('采购组');
    await box.getByText(/仓储组/).click();
    await proof(page, 'staff-pick');
    await box.getByText('下一步').click();
    await expect(box).toContainText('核对调岗信息');
    await proof(page, 'staff-position');
    await box.getByText('确认提交').click();
    const modal = page.locator('.ant-modal-confirm');
    await expect(modal).toContainText('确认调岗');
    await proof(page, 'staff-modal');
    await modal.getByRole('button', { name: /取\s*消/ }).click();
    await expect(modal).toBeHidden();
    expect(calls).toBe(1);
    await box.getByText('确认提交').click();
    await modal.getByText('确认调岗').click();
    await expect(box).toContainText('已完成');
    await expect(box).not.toContainText('确认提交');
    expect(calls).toBe(2);
    await proof(page, 'staff-receipt');
    state.messages = [staffCard('ORG01')];
    await page.reload();
    await expect(box).toContainText('员工查询');
    await proof(page, 'staff-directory');
  });
  test(
    '组织员工 · 入职只生成邀请，按需复制有效链接 ' + width,
    async ({ page }) => {
      const copies: string[] = [];
      await page.exposeFunction('writeClipboard', (url: string) =>
        copies.push(url),
      );
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            writeText: (
              window as Window & { writeClipboard?: Clipboard['writeText'] }
            ).writeClipboard,
          },
        });
      });
      await mount(page, width, [staffCard('ORG05')]);
      let reads = 0;
      await page.route('**/api/ai/tasks/staff/actions', async (route) => {
        expect(route.request().postDataJSON().actionId).toBe('confirm');
        await route.fulfill({ json: { code: 0, data: staffCard('ORG06') } });
      });
      await page.route(
        '**/api/hr/onboarding/invitations/123/link',
        async (route) => {
          reads++;
          if (reads === 4) {
            await route.fulfill({
              status: 409,
              json: { code: 409, message: '表单已过期，请重新生成链接' },
            });
            return;
          }
          await route.fulfill({
            json: {
              code: 0,
              data: reads <= 2 ? { token: 'test-link-456' } : {},
            },
          });
        },
      );
      const box = page.locator('.ai-message.assistant').last();
      await box
        .getByRole('button', { name: '生成入职链接', exact: true })
        .click();
      const modal = page.locator('.ant-modal-confirm');
      await expect(modal).toContainText('不会直接创建用户');
      await modal.getByText('确认生成').click();
      await expect(box).toContainText('尚未创建账号');
      await proof(page, 'staff-invite');
      expect(reads).toBe(0);
      const button = box.getByRole('button', { name: '复制入职链接' });
      await button.click();
      const url = new URL('/onboarding/test-link-456', page.url()).href;
      await expect.poll(() => copies).toEqual([url]);
      await expect(box).not.toContainText('test-link-456');
      await page.evaluate(() => {
        navigator.clipboard.writeText = async () => {
          throw Error('denied');
        };
      });
      await button.click();
      await expect(page.getByLabel('入职链接', { exact: true })).toHaveValue(
        url,
      );
      await modal.getByRole('button', { name: /关\s*闭/ }).click();
      await expect(modal).toBeHidden();
      await button.click();
      await expect(page.getByText(/无法获取入职链接/)).toBeVisible();
      await button.click();
      await expect(page.getByText('表单已过期，请重新生成链接')).toBeVisible();
      expect(copies).toEqual([url]);
    },
  );
  test('组织员工 · 账号、权限、负责人及资料变更 ' + width, async ({ page }) => {
    test.setTimeout(60000);
    const state = await mount(page, width, [staffCard('ORG05')]);
    for (const [id, word, ok] of [
      ['ORG05', '新建入职人员', '确认生成'],
      ['ORG08', '停用员工账号', '确认停用'],
      ['ORG10', '启用员工账号', '确认启用'],
      ['ORG12', '设置部门负责人', '确认设置'],
      ['ORG14', '追加岗位权限', '确认授权'],
      ['ORG16', '修改当前公司用户资料', '确认修改'],
    ]) {
      if (id !== 'ORG05') {
        state.messages = [staffCard(id)];
        await page.reload();
      }
      const box = page.locator('.ai-message.assistant').last();
      await expect(box).toContainText(word);
      await expect(box).not.toContainText(
        /ENABLED|DISABLED|COMPANY_USER|13812349\d{3}/,
      );
      await proof(page, 'staff-' + id);
      await box
        .getByRole('button', {
          name: id === 'ORG05' ? '生成入职链接' : '确认提交',
          exact: true,
        })
        .click();
      const modal = page.locator('.ant-modal-confirm');
      await expect(modal).toContainText(ok);
      await modal.getByRole('button', { name: /取\s*消/ }).click();
      await expect(modal).toBeHidden();
      expect(state.posts).toBe(0);
    }
  });
}

for (const width of [1440, 390]) {
  test('组织员工 · 快捷入口及组织负责人保留 ' + width, async ({ page }) => {
    await mount(page, width, []);
    await expect(page.getByRole('button', { name: '查员工' })).toBeVisible();
    await proof(page, 'staff-welcome');
    const org = {
      id: 7,
      companyId: 2,
      orgCode: 'ORG007',
      orgPath: '/7/',
      orgName: '仓储组',
      orgLevel: 1,
      managerUserId: 42,
      managerName: '夏雨',
      status: 'ENABLED',
      effectiveEnabled: 1,
      version: 3,
    };
    await page.route('**/api/system/org-units/tree*', (r) =>
      r.fulfill({ json: { code: 0, data: [org] } }),
    );
    await page.route('**/api/system/positions*', (r) =>
      r.fulfill({ json: { code: 0, data: [] } }),
    );
    await page.route('**/api/system/org-units/7', (r) =>
      r.fulfill({ json: { code: 0, data: null } }),
    );
    await page.goto('/system/organization');
    await expect(
      page.getByText(/负责人.*夏雨/).filter({ visible: true }),
    ).toBeVisible();
    await proof(page, 'staff-organization');
    await page.getByRole('button', { name: '编辑组织' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(
      '当前个人负责人为夏雨，改用岗位时需确认更换。',
    );
    const put = page.waitForRequest(
      (r) => r.method() === 'PUT' && r.url().endsWith('/org-units/7'),
    );
    await dialog.locator('.ant-modal-footer .ant-btn-primary').click();
    expect((await put).postDataJSON().managerUserId).toBe(42);
    await expect(dialog).toBeHidden();
  });
}

for (const width of [1440, 390]) {
  test('全屏助手 · 页面切换、返回与草稿 ' + width, async ({ page }) => {
    await mount(page, width, []);
    const screen = page.locator('.ai-workbench');
    const checkScreen = async () => {
      await expect(
        page.locator('.ant-pro-layout,.ant-pro-sider,.ant-pro-global-header'),
      ).toHaveCount(0);
      await expect
        .poll(() =>
          screen.evaluate((node) => {
            const r = node.getBoundingClientRect();
            return [
              r.left,
              r.top,
              innerWidth - r.right,
              innerHeight - r.bottom,
              document.documentElement.scrollHeight - innerHeight,
              document.documentElement.scrollWidth - innerWidth,
              getComputedStyle(node).borderRadius,
              getComputedStyle(node).backgroundImage.includes('gradient'),
            ];
          }),
        )
        .toEqual([0, 0, 0, 0, 0, 0, '0px', true]);
    };
    await checkScreen();
    await proof(page, 'full-welcome');
    const input = page.getByLabel('对话输入');
    await input.fill('看看明天有哪些安排');
    await proof(page, 'full-ready');
    await page.getByRole('button', { name: '应用导航' }).click();
    const nav = page.getByRole('navigation', { name: '业务页面' });
    await nav.getByText('系统管理').click();
    await expect(nav.getByText('公司管理', { exact: true })).toHaveCount(0);
    await expect(nav.getByText('组织与岗位')).toBeVisible();
    await expect(nav.getByText('助手模型设置')).toHaveCount(0);
    await proof(page, 'full-apps');
    await page.route('**/api/system/org-units/tree*', (r) =>
      r.fulfill({ json: { code: 0, data: [] } }),
    );
    await page.route('**/api/system/positions*', (r) =>
      r.fulfill({ json: { code: 0, data: [] } }),
    );
    await nav.getByRole('link', { name: '组织与岗位' }).click();
    await expect(page).toHaveURL(/\/system\/organization$/);
    await expect(page.locator('.ant-pro-layout').first()).toBeVisible();
    await page.goBack();
    await expect(input).toHaveValue('看看明天有哪些安排');
    await checkScreen();
    await page.setViewportSize({ width: 320, height: 568 });
    await checkScreen();
    await expect(page.getByRole('button', { name: '账号菜单' })).toBeInViewport(
      { ratio: 1 },
    );
  });
  test('全屏助手 · 发送、暂停与恢复输入 ' + width, async ({ page }) => {
    const state = await mount(page, width, []);
    let stops = 0;
    await page.route('**/api/ai/conversations/demo/messages', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      state.messages.push(question('ask', route.request().postDataJSON().text));
      state.active = true;
      return route.fulfill({
        json: { code: 0, data: { runId: 'test', taskId: 'job' } },
      });
    });
    await page.route('**/api/ai/runs/test/stop', async (route) => {
      stops++;
      state.messages.push(message('stopped', [text('已停止本轮处理。')]));
      return route.fallback();
    });
    const send = page.getByRole('button', { name: '发送消息' });
    await expect(send).toBeDisabled();
    await page.getByLabel('对话输入').fill('帮我查查今天还有哪些计划没做？');
    await expect(send.locator('svg path')).toHaveCount(1);
    const initial = await send.boundingBox();
    await send.click();
    const pause = page.getByRole('button', { name: '暂停生成' });
    await expect(pause).toBeEnabled();
    await expect(pause.locator('svg rect')).toHaveCount(2);
    await expect(page.locator('.ai-working')).toHaveText('正在查询相关记录');
    expect(await pause.boundingBox()).toEqual(initial);
    await proof(page, 'full-generating');
    await pause.click();
    await expect(page.getByText('已停止本轮处理。')).toBeVisible();
    await expect(send).toBeDisabled();
    expect(stops).toBe(1);
    await page.getByLabel('对话输入').fill('那明天呢？');
    await expect(send).toBeEnabled();
    await proof(page, 'full-stopped');
  });
}

// Each row is independently addressable by the same ID used in the release plan.
for (const [id, title] of Object.entries(matrix)) {
  const n = Number(id.slice(3));
  for (const width of n >= 22 && n <= 26 ? [390, 375, 320] : [1440, 390]) {
    test(id + ' ' + title + ' ' + width, async ({ page }) => {
      const input = page.getByLabel('对话输入');
      const send = page.getByLabel('发送消息');
      const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
      const work = page.locator('.ai-workbench');
      const query = question('q', '看看今天还剩几件事');
      const cards: Record<number, Message[]> = {
        2: [query, receipt],
        8: [query],
        9: [draft],
        10: [customer],
        11: [receipt],
        12: [staffCard('ORG02')],
        13: [message('long', [text('南仓样品编号' + 'A132ZY'.repeat(90))])],
        14: [message('list', [longList])],
        18: [draft, query, message('answer', [text('没有待办')])],
        22: [customer],
        25: Array.from({ length: 26 }, (_, i) =>
          message('m' + i, [text('第 ' + (i + 1) + ' 条待办已完成')]),
        ),
        26: [customer],
        27: [draft],
        28: [draft],
        29: [query],
        30: [
          {
            ...draft,
            actions: draft.actions.map((a) => ({
              ...a,
              expiresAt: '2024-01-01T00:00:00Z',
            })),
          },
        ],
      };
      const state = await mount(
        page,
        width,
        cards[n] || [],
        n === 8 || n === 29,
      );
      const viewport = async () => {
        await expect
          .poll(() =>
            work.evaluate((el) => {
              const r = el.getBoundingClientRect();
              return [
                r.x,
                r.y,
                innerWidth - r.right,
                innerHeight - r.bottom,
                getComputedStyle(el).backgroundImage.includes('gradient'),
              ];
            }),
          )
          .toEqual([0, 0, 0, 0, true]);
        await expect(input).toBeInViewport({ ratio: 1 });
      };
      const drawer = page.locator('.ant-drawer-content:visible');
      if (n >= 15 && n <= 17) await button('历史会话').click();
      if (n === 19 || n === 21) {
        if (n === 21) await input.fill('明天去南仓');
        await button('应用导航').click();
        await expect(
          page.getByRole('navigation', { name: '业务页面' }),
        ).toBeVisible();
      }
      switch (n) {
        case 1:
        case 2:
          await viewport();
          await expect(page.locator('.ant-pro-layout')).toHaveCount(0);
          break;
        case 3:
          await page.setViewportSize({
            width: width === 1440 ? 768 : 320,
            height: 640,
          });
          await viewport();
          await expect(button('账号菜单')).toBeInViewport({ ratio: 1 });
          break;
        case 4:
          await page.setViewportSize({ width, height: 480 });
          await viewport();
          break;
        case 5:
          await input.fill('   ');
          await expect(send).toBeDisabled();
          break;
        case 6:
          await input.fill('南仓');
          await input.dispatchEvent('keydown', {
            key: 'Enter',
            isComposing: true,
            keyCode: 229,
          });
          await expect(input).toHaveValue('南仓');
          expect(state.posts).toBe(0);
          break;
        case 7:
          await input.fill('明早');
          await input.press('Shift+Enter');
          await input.pressSequentially('9:30');
          await expect(input).toHaveValue('明早\n9:30');
          break;
        case 8:
          await expect(button('暂停生成').locator('svg rect')).toHaveCount(2);
          await button('暂停生成').click();
          await input.fill('明天呢');
          await expect(send).toBeEnabled();
          expect(state.active).toBe(false);
          break;
        case 9:
          await expect(page.getByText('未填写')).toBeVisible();
          await expect(page.locator('.ai-actions button')).toHaveCount(2);
          break;
        case 10:
          await page.getByText('提交资料').click();
          await expect(page.getByLabel('联系电话')).toBeFocused();
          expect(state.posts).toBe(0);
          break;
        case 11:
          await expect(page.locator('.ai-status.success')).toBeVisible();
          expect(
            await page
              .locator('.ai-status.success svg')
              .first()
              .evaluate(
                (el) =>
                  getComputedStyle(el).fill ===
                  getComputedStyle(el.closest('.ai-status')!).color,
              ),
          ).toBe(true);
          break;
        case 12:
          await expect(work).toContainText('采购组');
          await page.getByText(/仓储组/).click();
          expect(state.posts).toBe(0);
          break;
        case 13:
          await expect(work).toContainText('A132ZY'.repeat(90));
          break;
        case 14:
          await page.getByText('展开剩余 3 条').click();
          await expect(page.locator('tbody tr')).toHaveCount(8);
          break;
        case 15:
          await expect(drawer.locator('.ai-date-toggle')).toHaveAttribute(
            'aria-expanded',
            'true',
          );
          await expect(drawer).toContainText('明天去南仓');
          break;
        case 16:
          await drawer.locator('.ai-date-toggle').click();
          await expect(drawer.locator('.ai-date-toggle')).toHaveAttribute(
            'aria-expanded',
            'false',
          );
          await expect(drawer).not.toContainText('明天去南仓');
          break;
        case 17:
          await drawer.getByLabel(/删除会话/).click();
          await page
            .locator('.ant-modal-confirm')
            .getByRole('button', { name: /取\s*消/ })
            .click();
          await expect(drawer).toContainText('明天去南仓');
          break;
        case 18:
          await page.locator('.aui-summary').click();
          await expect(page.locator('.aui-readonly')).toContainText('未填写');
          await expect(page.getByText('确认提交')).toHaveCount(0);
          break;
        case 19:
          await drawer.getByText('系统管理').click();
          await expect(drawer).toContainText('组织与岗位');
          await expect(drawer).not.toContainText('助手模型设置');
          break;
        case 20:
          await button('账号菜单').click();
          await expect(page.getByText(/退出登录/).first()).toBeVisible();
          break;
        case 21:
          await page.keyboard.press('Escape');
          await expect(drawer).toHaveCount(0);
          await expect(input).toHaveValue('明天去南仓');
          break;
        case 22:
          await page.evaluate(() => {
            Object.defineProperty(window.visualViewport, 'height', {
              value: 488,
              configurable: true,
            });
            window.visualViewport!.dispatchEvent(new Event('resize'));
          });
          await page.getByLabel('备注').focus();
          await expect
            .poll(() =>
              page
                .locator('.ai-composer')
                .evaluate((el) => el.getBoundingClientRect().bottom),
            )
            .toBeLessThanOrEqual(488);
          break;
        case 23:
          await page.setViewportSize({ width, height: 568 });
          await input.fill('帮我列个清单');
          await expect(send).toBeInViewport({ ratio: 1 });
          break;
        case 24:
          await input.fill('明天回访');
          await page.setViewportSize({ width: width * 2, height: width });
          await viewport();
          await expect(input).toHaveValue('明天回访');
          break;
        case 25:
          await expect(page.getByText('第 26 条待办已完成')).toBeInViewport();
          await page.locator('.ai-scroll').evaluate((el) => (el.scrollTop = 5));
          await page.getByRole('button', { name: '回到最新' }).click();
          await expect(page.getByText('第 26 条待办已完成')).toBeInViewport();
          break;
        case 26:
          await page.getByLabel('备注').fill('晚点联系');
          await page.getByText('提交资料').click();
          await expect(page.getByLabel('备注')).toHaveValue('晚点联系');
          break;
        case 27:
          state.delay = 2500;
          await page.getByText('确认提交').click();
          await expect(page.getByText('确认提交')).toBeDisabled();
          await expect(page.locator('.ai-working')).toContainText('正在提交');
          await expect.poll(() => state.posts).toBe(1);
          break;
        case 28:
          state.failOnce = true;
          await page.getByText('确认提交').click();
          await expect(page.locator('.ai-warning')).toContainText('提交中断');
          await expect(page.getByText('确认提交')).toBeEnabled();
          break;
        case 29:
          state.phase = 'offline';
          await expect(page.locator('.ai-working')).toHaveText('正在恢复连接');
          expect(state.posts).toBe(0);
          break;
        case 30:
          await expect(page.getByText('操作已过期，请重新发起')).toBeVisible();
          await expect(page.getByText('确认提交')).toHaveCount(0);
          break;
      }
      await proof(page, id + '-from' + width);
    });
  }
}

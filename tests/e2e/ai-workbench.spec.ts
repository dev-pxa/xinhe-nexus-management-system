import { expect, test, type Page } from '@playwright/test';
import type { Message } from '../../src/services/aiTypes';

async function login(page: Page, admin = false) {
  await page.route('**/api/auth/current', (route) =>
    route.fulfill({
      json: {
        code: 0,
        data: {
          id: 8,
          name: '陈雨',
          companyId: admin ? null : 2,
          companyName: '芯河科技',
          roles: [admin ? 'PLATFORM_ADMIN' : 'COMPANY_ADMIN'],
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
for (const width of [1280, 390]) {
  test('助手工作台和多轮表单 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await login(page);
    const conv = 'conversation-one',
      task = 'task-one';
    let run: string | null = null,
      requests = 0,
      submits = 0;
    const messages: Message[] = [];
    const message = (
      id: string,
      role: Message['role'],
      blocks: Message['blocks'],
      actions: Message['actions'] = [],
    ): Message => ({
      id,
      role,
      blocks,
      actions,
      conversationId: conv,
      taskId: task,
      createdAt: new Date().toISOString(),
      schemaVersion: 1,
      revision: 1,
    });
    const preview = message(
      'form',
      'assistant',
      [
        {
          id: 'text',
          type: 'text',
          text: '请补充计划名称',
          fallback: '请补充计划名称',
        },
        {
          id: 'form1',
          type: 'form',
          fallback: '名称',
          fields: [
            { kind: 'text', key: 'name', label: '计划名称', required: true },
          ],
          values: {},
        },
        { id: 'btns', type: 'actions', fallback: '操作', actionIds: ['fill'] },
      ],
      [
        {
          id: 'fill',
          kind: 'command',
          label: '提交资料',
          handle: 'opaque',
          formIds: ['form1'],
        },
      ],
    );
    await page.route('**/api/ai/**', async (route) => {
      const path = new URL(route.request().url()).pathname,
        method = route.request().method();
      const ok = (data: unknown) => route.fulfill({ json: { code: 0, data } });
      if (path.endsWith('/conversations'))
        return ok(
          method === 'POST'
            ? { id: conv }
            : requests
            ? [{ id: conv, title: '帮我建一条每日计划' }]
            : [],
        );
      if (path.endsWith('/messages') && method === 'GET')
        return ok({ messages, activeRunId: run, lastEventId: null });
      if (path.endsWith('/messages')) {
        requests++;
        const v = route.request().postDataJSON();
        messages.push(
          message('user', 'user', [
            { id: 'u', type: 'text', fallback: v.text, text: v.text },
          ]),
        );
        run = 'r';
        return ok({ runId: run, taskId: task });
      }
      if (path.endsWith('/events')) {
        await new Promise((r) => setTimeout(r, 120));
        if (run) {
          messages.push(preview);
          run = null;
        }
        return route.fulfill({
          contentType: 'text/event-stream',
          body:
            'data: ' +
            JSON.stringify({
              schemaVersion: 1,
              runId: 'r',
              type: 'message.snapshot',
              seq: 1,
              message: preview,
            }) +
            '\n\n',
        });
      }
      if (path.endsWith('/actions')) {
        const v = route.request().postDataJSON();
        expect(v.handle).toBe('opaque');
        expect(v.inputs.form1.name).toBe('回访星河科技');
        submits++;
        const next = message('next', 'assistant', [
          {
            id: 's',
            type: 'status',
            tone: 'info',
            title: '请核对后创建计划项',
            fallback: '预览',
          },
          {
            id: 'facts',
            type: 'facts',
            fallback: '摘要',
            items: [{ label: '名称', value: v.inputs.form1.name }],
          },
        ]);
        messages.push(next);
        return ok(next);
      }
      return route.abort();
    });
    await page.goto('/dashboard');
    await expect(
      page.getByRole('heading', { name: '你好，我是芯河助手' }),
    ).toBeVisible();
    await page.getByRole('button', { name: '建每日计划', exact: true }).click();
    await expect(page.getByText('请补充计划名称')).toBeVisible();
    await page.getByRole('button', { name: '提交资料' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: '请填写计划名称' }),
    ).toBeVisible();
    await page.getByRole('textbox', { name: '计划名称' }).fill('回访星河科技');
    await page.getByRole('button', { name: '提交资料' }).click();
    await expect(page.getByText('请核对后创建计划项')).toBeVisible();
    expect(submits).toBe(1);
    await page.reload();
    await expect(page.getByText('请核对后创建计划项')).toBeVisible();
    await expect(page.getByRole('button', { name: '提交资料' })).toHaveCount(0);
    await expect(page.getByText('历史卡片 · 仅供查看')).toBeVisible();
    await page.locator('.aui-summary').click();
    await expect(page.getByRole('button', { name: '提交资料' })).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: '计划名称' })).toHaveCount(
      0,
    );
    expect(submits).toBe(1);
    await page.getByRole('button', { name: '历史会话' }).click();
    await page.getByRole('button', { name: '新会话', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: '你好，我是芯河助手' }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
  test('平台管理员切换及测试模型 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await login(page, true);
    let active = 'qwen3.7-flash';
    let tested = false;
    await page.route('**/api/platform/ai/config**', (route) => {
      const r = route.request();
      if (r.url().endsWith('/test')) {
        tested = true;
        return route.fulfill({ json: { code: 0, data: true } });
      }
      if (r.method() === 'PUT') {
        const v = r.postDataJSON();
        expect(v.expectedVersion).toBe(1);
        active = v.modelId;
      }
      return route.fulfill({
        json: {
          code: 0,
          data: {
            models: ['qwen3.7-flash', 'qwen3.8-flash'],
            activeModel: active,
            version: 1,
          },
        },
      });
    });
    await page.goto('/system/ai-model');
    await page.getByRole('radio', { name: 'qwen3.8-flash' }).check();
    await page.getByRole('button', { name: '测试连接' }).click();
    await expect(page.getByText('连接成功')).toBeVisible();
    expect(tested).toBe(true);
    await page.getByRole('button', { name: '保存模型' }).click();
    await expect(
      page.getByText('已保存，下一轮对话使用所选模型。'),
    ).toBeVisible();
    expect(active).toBe('qwen3.8-flash');
  });
}

for (const width of [1280, 390]) {
  test('会话读取恢复、空记录及删除确认 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await login(page);
    const id = 'saved';
    await page.addInitScript(() =>
      localStorage.setItem('xinhe.ai.8.2', 'saved'),
    );
    let fail = true,
      writes = 0;
    const view: Message = {
      schemaVersion: 1,
      id: 'preview',
      conversationId: id,
      taskId: 't',
      role: 'assistant',
      createdAt: '2026-12-01',
      revision: 1,
      blocks: [
        {
          type: 'records',
          id: 'empty',
          columns: [{ key: 'name', label: '名称' }],
          rows: [],
          emptyText: '没有符合条件的记录',
          fallback: '结果',
        },
        {
          type: 'facts',
          id: 'f',
          items: [{ label: '当前记录', value: '回访安排' }],
          fallback: '摘要',
        },
        { type: 'actions', id: 'a', actionIds: ['delete'], fallback: '操作' },
      ],
      actions: [
        {
          id: 'delete',
          kind: 'command',
          handle: 'ticket',
          label: '确认提交',
          style: 'danger',
          formIds: [],
        },
      ],
    };
    await page.route('**/api/ai/**', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (fail) {
        fail = false;
        return route.fulfill({
          status: 503,
          json: { code: 503, message: '工作台连接中断' },
        });
      }
      if (path.endsWith('/conversations'))
        return route.fulfill({
          json: { code: 0, data: [{ id, title: '回访安排' }] },
        });
      if (path.endsWith('/actions')) {
        writes++;
        return route.fulfill({
          json: {
            code: 0,
            data: {
              ...view,
              id: 'done',
              blocks: [
                {
                  id: 'ok',
                  type: 'status',
                  tone: 'success',
                  title: '已删除回访安排',
                  fallback: '已删除',
                },
              ],
              actions: [],
            },
          },
        });
      }
      return route.fulfill({
        json: { code: 0, data: { messages: [view], activeRunId: null } },
      });
    });
    await page.goto('/dashboard');
    await expect(
      page.getByRole('alert').filter({ hasText: '工作台连接中断' }),
    ).toBeVisible();
    await page.getByRole('button', { name: '重新连接' }).click();
    await expect(page.getByText('没有符合条件的记录')).toBeVisible();
    const remove = page
      .getByRole('log')
      .getByRole('button', { name: '确认提交', exact: true });
    await remove.click();
    await expect(page.getByRole('dialog')).toContainText('回访安排');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /取\s*消/ })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(writes).toBe(0);
    await remove.click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: '确认删除' })
      .click();
    await expect(page.getByText('已删除回访安排')).toBeVisible();
    expect(writes).toBe(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

for (const width of [1440, 390]) {
  test('按北京时间分组、折叠与删除历史 ' + width, async ({ page }) => {
    await login(page);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const now = Date.parse('2026-12-08T00:15:00+08:00');
    await page.clock.setFixedTime(new Date(now));
    let rows = [
      '核对客户跟进',
      '更新每日计划',
      '查询本周待办',
      '查看上周计划',
    ].map((title, i) => ({
      id: 'history-' + i,
      title,
      updatedAtMs: now - i * 86400000,
    }));
    await page.route('**/api/ai/conversations**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (route.request().method() === 'DELETE') {
        const old = rows.length;
        rows = path.endsWith('/conversations')
          ? []
          : rows.filter((r) => !path.endsWith('/' + r.id));
        return route.fulfill({ json: { code: 0, data: old - rows.length } });
      }
      return route.fulfill({
        json: {
          code: 0,
          data: path.endsWith('/messages')
            ? { messages: [], activeRunId: null }
            : rows,
        },
      });
    });
    await page.goto('/dashboard');
    const historyPanel = page.getByRole('dialog', { name: '历史会话' });
    await page.getByRole('button', { name: '历史会话', exact: true }).click();
    for (const day of ['今天', '昨天', '前天'])
      await expect(
        historyPanel.getByRole('button', { name: new RegExp(day) }),
      ).toHaveAttribute('aria-expanded', 'true');
    const older = historyPanel.getByRole('button', { name: /2026-12-05/ });
    await expect(older).toHaveAttribute('aria-expanded', 'false');
    await expect(
      historyPanel.getByRole('button', { name: '查看上周计划', exact: true }),
    ).toHaveCount(0);
    if (process.env.AI_HISTORY_SCREENSHOTS)
      await page.screenshot({
        path: process.env.AI_HISTORY_SCREENSHOTS + '/history-' + width + '.png',
        animations: 'disabled',
      });
    await older.click();
    await historyPanel
      .getByRole('button', { name: '删除会话：查看上周计划', exact: true })
      .click();
    await page
      .getByRole('dialog', { name: '删除这条会话？' })
      .getByRole('button', { name: /取\s*消/ })
      .click();
    expect(rows.length).toBe(4);
    await historyPanel
      .getByRole('button', { name: '删除会话：查看上周计划', exact: true })
      .click();
    await page
      .getByRole('dialog', { name: '删除这条会话？' })
      .getByRole('button', { name: '删除会话', exact: true })
      .click();
    await expect(older).toHaveCount(0);
    await historyPanel.getByRole('button', { name: '清空历史' }).click();
    const clear = page.getByRole('dialog', { name: '清空全部历史会话？' });
    await expect(clear).toContainText('3 条会话');
    await clear.getByRole('button', { name: '清空历史' }).click();
    await page.getByRole('button', { name: '历史会话', exact: true }).click();
    await expect(historyPanel.getByText('暂无历史对话')).toBeVisible();
    await expect(
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).resolves.toBe(true);
  });
}

for (const width of [1440, 390]) {
  test('选择记录、全选和取消全选 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await login(page);
    await page.addInitScript(() =>
      localStorage.setItem('xinhe.ai.8.2', 'picker'),
    );
    const options = [
      { label: '跟进样品 · 未完成', value: '12' },
      { label: '安排回访 · 已完成', value: '24' },
    ];
    const message: Message = {
      schemaVersion: 1,
      id: 'select',
      role: 'assistant',
      conversationId: 'picker',
      taskId: 'task',
      createdAt: new Date().toISOString(),
      revision: 1,
      blocks: [
        {
          type: 'form',
          id: 'choices',
          fallback: '选择记录',
          fields: [
            {
              key: 'targets',
              label: '选择计划项',
              kind: 'select',
              multiple: true,
              appearance: 'rows',
              required: true,
              options,
            },
          ],
          values: {},
        },
        {
          type: 'actions',
          id: 'buttons',
          fallback: '操作',
          actionIds: ['chooseTargets'],
        },
      ],
      actions: [
        {
          id: 'chooseTargets',
          kind: 'command',
          label: '继续',
          handle: 'test',
          formIds: ['choices'],
        },
      ],
    };
    let submitted: unknown;
    await page.route('**/api/ai/**', (r) => {
      const path = new URL(r.request().url()).pathname;
      let data: unknown = { messages: [message], activeRunId: null };
      if (path.endsWith('/conversations'))
        data = [{ id: 'picker', title: '选择记录' }];
      if (path.endsWith('/actions')) {
        submitted = r.request().postDataJSON().inputs.choices.targets;
        data = {
          ...message,
          id: 'next',
          blocks: [
            {
              id: 'ok',
              type: 'text',
              text: '已选 1 条',
              fallback: '已选 1 条',
            },
          ],
          actions: [],
        };
      }
      return r.fulfill({ json: { code: 0, data } });
    });
    await page.goto('/dashboard');
    await page.getByRole('button', { name: '全选', exact: true }).click();
    await expect(page.getByText('已选 2 / 2')).toBeVisible();
    await page.getByRole('button', { name: '取消全选' }).click();
    await expect(page.getByText('已选 0 / 2')).toBeVisible();
    await page.getByRole('checkbox', { name: '安排回访 · 已完成' }).check();
    await expect(page.getByText('已选 1 / 2')).toBeVisible();
    await page.getByRole('button', { name: /^继\s*续$/ }).click();
    await expect.poll(() => submitted).toEqual(['24']);
  });
}

for (const width of [1280, 390]) {
  test('发送响应只清理已发送的输入 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await login(page);
    let release!: () => void;
    const waitForResponse = new Promise<void>((resolve) => {
      release = resolve;
    });
    let posts = 0;
    const thread = {
      id: 'existing',
      title: '之前的计划',
      updatedAtMs: Date.now(),
    };
    await page.route('**/api/ai/**', async (route) => {
      const { pathname } = new URL(route.request().url());
      const ok = (data: unknown) => route.fulfill({ json: { code: 0, data } });
      if (pathname.endsWith('/conversations')) return ok([thread]);
      if (pathname.endsWith('/messages')) {
        if (route.request().method() === 'GET')
          return ok({ messages: [], activeRunId: null });
        posts++;
        await waitForResponse;
        return ok({ runId: 'r', taskId: 't' });
      }
      return route.fulfill({ contentType: 'text/event-stream', body: '' });
    });
    await page.goto('/dashboard');
    const composer = page.getByRole('textbox', { name: '对话输入' });
    const send = page.getByRole('button', { name: '发送消息' });
    await expect(
      page.getByRole('button', { name: '新建对话', exact: true }),
    ).toBeEnabled();
    await composer.fill('空白会话草稿');
    await page.getByRole('button', { name: '历史会话', exact: true }).click();
    await page
      .getByRole('dialog', { name: '历史会话' })
      .getByRole('button', { name: thread.title, exact: true })
      .click();
    await expect(composer).toHaveValue('');
    await composer.fill('密码是test-only-123');
    await send.click();
    await expect(page.getByRole('alert')).toContainText('请移除密码');
    expect(posts).toBe(0);
    expect(
      await page.evaluate(() =>
        sessionStorage.getItem('xinhe.ai.8.2.input.existing'),
      ),
    ).toBeNull();
    await composer.fill('第一条');
    await send.click();
    await expect.poll(() => posts).toBe(1);
    await composer.fill('第二条');
    release();
    await expect(send).toBeEnabled();
    await expect(composer).toHaveValue('第二条');
    await page.getByRole('button', { name: '新建对话', exact: true }).click();
    await expect(composer).toHaveValue('空白会话草稿');
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
  });

  test('创建会话期间编辑的草稿迁移到新会话 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await login(page);
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    let creating = false;
    await page.route('**/api/ai/**', async (route) => {
      const { pathname } = new URL(route.request().url());
      const ok = (data: unknown) => route.fulfill({ json: { code: 0, data } });
      if (pathname.endsWith('/conversations')) {
        if (route.request().method() === 'GET') return ok([]);
        creating = true;
        await pending;
        return ok({ id: 'created' });
      }
      if (pathname.endsWith('/messages'))
        return ok(
          route.request().method() === 'GET'
            ? { messages: [], activeRunId: null }
            : { runId: 'r', taskId: 't' },
        );
      return route.fulfill({ contentType: 'text/event-stream', body: '' });
    });
    await page.goto('/dashboard');
    const composer = page.getByRole('textbox', { name: '对话输入' });
    const send = page.getByRole('button', { name: '发送消息' });
    await expect(
      page.getByRole('button', { name: '新建对话', exact: true }),
    ).toBeEnabled();
    await composer.fill('Token 是什么？');
    await send.click();
    await expect.poll(() => creating).toBe(true);
    await composer.fill('请帮我查本周用量');
    release();
    await expect(send).toBeEnabled();
    await expect(composer).toHaveValue('请帮我查本周用量');
    expect(
      await page.evaluate(() =>
        sessionStorage.getItem('xinhe.ai.8.2.input.created'),
      ),
    ).toBe('请帮我查本周用量');
    expect(
      await page.evaluate(() => sessionStorage.getItem('xinhe.ai.8.2.input.')),
    ).toBeNull();
  });

  test('会话被其他窗口删除后结束重连 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await login(page);
    await page.addInitScript(() =>
      localStorage.setItem('xinhe.ai.8.2', 'removed'),
    );
    let polls = 0,
      streams = 0;
    await page.route('**/api/ai/**', async (route) => {
      const { pathname } = new URL(route.request().url());
      const ok = (data: unknown) => route.fulfill({ json: { code: 0, data } });
      if (pathname.endsWith('/conversations'))
        return ok([
          { id: 'removed', title: '即将删除', updatedAtMs: Date.now() },
        ]);
      if (pathname.endsWith('/messages') && ++polls === 1)
        return ok({ messages: [], activeRunId: 'lost' });
      if (pathname.endsWith('/events')) streams++;
      return route.fulfill({
        status: 404,
        json: { code: 404, message: '找不到这段对话' },
      });
    });
    await page.goto('/dashboard');
    await expect(
      page.getByRole('alert').filter({ hasText: '该会话已删除' }),
    ).toBeVisible();
    await page.getByRole('textbox', { name: '对话输入' }).fill('可以继续发送');
    await expect(page.getByRole('button', { name: '发送消息' })).toBeEnabled();
    expect(
      await page.evaluate(() => localStorage.getItem('xinhe.ai.8.2')),
    ).toBeNull();
    await page.waitForTimeout(1450);
    expect({ polls, streams }).toEqual({ polls: 2, streams: 1 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  });
}

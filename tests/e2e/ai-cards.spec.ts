import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Message } from '../../src/services/aiTypes';

const source = process.env.AI_CARD_FIXTURES;
const out = process.env.AI_CARD_PROOF;
async function checkSuccessIcon(page: Page, message: Message) {
  if (!message.blocks.some((b) => b.type === 'status' && b.tone === 'success'))
    return;
  const status = page.locator('.ai-status.success').first();
  const icon = status.locator('strong > .aui-icon svg');
  await expect(icon).toBeVisible();
  const green = await status.evaluate((el) => getComputedStyle(el).color);
  await expect(icon).toHaveCSS('color', green);
  await expect(icon).toHaveCSS('fill', green);
}

async function mount(
  page: Page,
  width: number,
  read: () => Message,
  submit?: (body: any) => Message,
) {
  // Replay exported messages at capture time. Expired drafts are covered separately.
  const captured = Date.parse(read().createdAt);
  if (Number.isFinite(captured)) await page.clock.setFixedTime(captured);
  await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
  await page.addInitScript(() => localStorage.setItem('xinhe.ai.8.2', 'cases'));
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
  await page.route('**/api/ai/**', (r) => {
    const url = new URL(r.request().url()).pathname;
    const data = url.endsWith('/conversations')
      ? [
          {
            id: 'cases',
            title: '对话组件验收',
            updatedAt: new Date().toISOString(),
          },
        ]
      : url.endsWith('/actions')
      ? submit?.(r.request().postDataJSON())
      : { messages: [read()], activeRunId: null };
    return r.fulfill({ json: { code: 0, data } });
  });
  await page.goto('/dashboard');
  await page.locator('.ai-message.assistant .ai-bubble').waitFor();
}
const sample: Message = {
  id: 'original',
  schemaVersion: 1,
  revision: 1,
  role: 'assistant',
  conversationId: 'cases',
  taskId: 'cases',
  createdAt: new Date().toISOString(),
  actions: [
    {
      kind: 'navigate',
      id: 'view',
      label: '查看详情',
      routeKey: 'dailyPlan.item',
      params: { id: '1' },
    },
  ],
  blocks: [
    {
      type: 'records',
      id: 'rows',
      fallback: '待办',
      columns: [{ key: 'status', label: '状态' }],
      rows: [{ id: 'r', cells: { status: '未完成' }, actionIds: ['view'] }],
      emptyText: '暂无',
    },
  ],
};
for (const width of [1440, 390]) {
  test('A3 状态详情间距 ' + width, async ({ page }) => {
    await mount(page, width, () => sample);
    const status = await page
      .getByText('未完成', { exact: true })
      .boundingBox();
    const button = await page
      .getByRole('button', { name: '查看详情' })
      .boundingBox();
    const distance =
      width === 390
        ? button!.y - status!.y - status!.height
        : button!.x - status!.x - status!.width;
    if (out) {
      mkdirSync(out, { recursive: true });
      await page.screenshot({ path: out + '/A3-' + width + '.png' });
      writeFileSync(
        out + '/A3-' + width + '.json',
        JSON.stringify({ status, button, distance }),
      );
    }
    expect(Math.abs(distance - (width === 390 ? 6 : 16))).toBeLessThanOrEqual(
      1,
    );
  });
  test('未知内容降级不能误提交 ' + width, async ({ page }) => {
    const m: Message = {
      ...sample,
      blocks: [
        { type: 'unavailable', id: 'unknown', fallback: '请重新查看' } as any,
        { id: 'a', type: 'actions', actionIds: ['confirm'], fallback: '提交' },
      ],
      actions: [
        { kind: 'command', id: 'confirm', label: '确认提交', handle: 'test' },
      ],
    };
    await mount(page, width, () => m);
    await expect(page.getByText('请重新查看')).toBeVisible();
    await expect(page.getByRole('button', { name: '确认提交' })).toBeDisabled();
  });
  test('Java 卡片快照逐态量距 ' + width, async ({ page }) => {
    test.skip(!source, '用 DeskToolsTest -Dai.fixtures=... 导出的消息运行');
    test.setTimeout(150000);
    const messages: Record<string, Message> = JSON.parse(
      readFileSync(source!, 'utf8'),
    );
    expect(Object.keys(messages)).toHaveLength(28);
    let current = messages['01'];
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await mount(page, width, () => current);
    const results: Record<string, unknown> = {};
    if (out) mkdirSync(out, { recursive: true });
    for (const id of Object.keys(messages).sort()) {
      current = messages[id];
      if (id !== '01') await page.reload();
      await page.locator('.aui-heading').first().waitFor();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r())),
        );
      });
      await checkSuccessIcon(page, current);
      const measurements = await page
        .locator('.ai-message.assistant .ai-bubble')
        .evaluate((el, phone) => {
          const style = getComputedStyle(el);
          const rect = (e: Element) => e.getBoundingClientRect();
          const gap = (e: Element) =>
            rect(e).top - rect(e.previousElementSibling!).bottom;
          const issues: string[] = [];
          function check(label: string, value: number, target: number) {
            if (Math.abs(value - target) > 1)
              issues.push(label + ' ' + value + ' / ' + target);
          }
          const overflow = Array.from(el.querySelectorAll('*'))
            .filter(
              (e) =>
                e.clientWidth > 0 &&
                e.scrollWidth > e.clientWidth + 1 &&
                !e.matches(
                  'input,textarea,.ant-select-selection-item,.ant-select-selection-search,.ant-select-selection-wrap',
                ),
            )
            .map((e) => e.className.toString());
          if (
            el.scrollWidth > el.clientWidth + 1 ||
            document.documentElement.scrollWidth > innerWidth ||
            overflow.length
          )
            issues.push('横向溢出 ' + overflow.join(','));
          const padding = [
            style.paddingTop,
            style.paddingRight,
            style.paddingBottom,
            style.paddingLeft,
          ].map((x) => parseFloat(x));
          padding.forEach((v, i) =>
            check(
              'padding' + i,
              v,
              i % 2 ? (phone ? 12 : 19) : phone ? 13 : 17,
            ),
          );
          const buttons = Array.from(el.querySelectorAll('.ai-actions'));
          const actionGaps = buttons
            .filter((e) => e.previousElementSibling)
            .map(gap);
          actionGaps.forEach((v) => check('操作区间距', v, phone ? 13 : 16));
          for (const e of buttons) {
            const children = [...e.children];
            children.forEach((b, i) => {
              if (rect(b).height < (phone ? 36 : 34)) issues.push('按钮太小');
              if (i && Math.abs(rect(b).y - rect(children[i - 1]).y) < 3) {
                check(
                  '按钮间距',
                  rect(b).left - rect(children[i - 1]).right,
                  8,
                );
                check('按钮顶部', rect(b).y, rect(children[i - 1]).y);
                check('按钮底部', rect(b).bottom, rect(children[i - 1]).bottom);
              }
            });
          }
          const filterGaps: number[] = [];
          for (const ctl of el.querySelectorAll('.aui-filters>div+div')) {
            const before = rect(ctl.previousElementSibling!),
              after = rect(ctl);
            if (after.left >= before.right) {
              filterGaps.push(after.left - before.right);
              check('横排筛选器间距', after.left - before.right, 8);
              check(
                '横排筛选器垂直中心',
                after.top + after.height / 2,
                before.top + before.height / 2,
              );
            } else {
              filterGaps.push(after.top - before.bottom);
              check('纵排筛选器间距', after.top - before.bottom, 8);
              check('筛选器左对齐', after.left, before.left);
              check('筛选器右对齐', after.right, before.right);
            }
          }
          for (const label of el.querySelectorAll(
            '.ai-form>div>label:not([hidden]):first-child',
          )) {
            const ctl = label.nextElementSibling;
            if (ctl)
              check('标签到输入框', rect(ctl).top - rect(label).bottom, 4);
          }
          for (const icon of el.querySelectorAll('.aui-check input')) {
            const a = rect(icon),
              b = rect(icon.nextElementSibling!);
            check('勾选框与文字中心', a.y + a.height / 2, b.y + b.height / 2);
          }
          for (const tr of el.querySelectorAll('tr')) {
            const th = tr.closest('table')!.querySelectorAll('th');
            if (!phone)
              tr.querySelectorAll('td').forEach((cell, i) =>
                check('表格列对齐', rect(cell).x, rect(th[i]).x),
              );
          }
          const bars = el.querySelectorAll('.aui-bar');
          for (const bar of bars) {
            check('进度条左对齐', rect(bar).left, rect(bars[0]).left);
            check(
              '进度数字右对齐',
              rect(bar.lastElementChild!).right,
              rect(bars[0].lastElementChild!).right,
            );
            const row = bar.closest('tr');
            if (phone && row?.children.length === 3) {
              check(
                '成员和完成数上对齐',
                rect(row.children[0]).y,
                rect(row.children[1]).y,
              );
              check(
                '完成数及百分比右对齐',
                rect(row.children[1]).right,
                rect(bar).right,
              );
            }
          }
          const formGaps = [
            ...el.querySelectorAll('.ai-form:not(.aui-filters)>div+div'),
          ].map(gap);
          formGaps.forEach((v) => check('表单行距', v, phone ? 8 : 10));
          for (const e of el.querySelectorAll('.aui-heading strong'))
            check(
              '标题字号',
              parseFloat(getComputedStyle(e).fontSize),
              phone ? 16 : 17,
            );
          for (const e of el.querySelectorAll('.aui-heading'))
            check(
              '标题下距',
              parseFloat(getComputedStyle(e).marginBottom),
              phone ? 10 : 12,
            );
          for (const e of el.querySelectorAll(
            '.aui-heading .aui-icon,.ai-actions .aui-icon',
          )) {
            const a = rect(e),
              b = rect(e.parentElement!);
            if (Math.abs(a.y + a.height / 2 - b.y - b.height / 2) > 2)
              issues.push('图标居中');
          }
          for (const e of el.querySelectorAll('.aui-circle')) {
            check('直径', rect(e).width, phone ? 72 : 94);
            const center = rect(e.querySelector('strong')!);
            check(
              '圆心横坐标',
              center.x + center.width / 2,
              rect(e).x + rect(e).width / 2,
            );
            check(
              '圆心纵坐标',
              center.y + center.height / 2,
              rect(e).y + rect(e).height / 2,
            );
            check(
              '圆环间距',
              rect(e.nextElementSibling!).x - rect(e).right,
              phone ? 12 : 20,
            );
          }
          for (const e of el.querySelectorAll(
            '.aui-list:not(.compact,.card) .aui-unit',
          )) {
            for (const p of ['paddingTop', 'paddingBottom'] as const)
              check(
                '行内距',
                parseFloat(getComputedStyle(e)[p]),
                phone ? 10 : 11,
              );
          }
          for (const group of el.querySelectorAll(
            '.ai-facts,.ai-form:not(.aui-filters)',
          )) {
            const cols = group.querySelectorAll(
              group.classList.contains('ai-facts') ? 'dd' : ':scope>div',
            );
            cols.forEach((c) => {
              check('左对齐', rect(c).x, rect(cols[0]).x);
              check('右对齐', rect(c).right, rect(cols[0]).right);
            });
          }
          if (
            /\b(true|false|PENDING|ONLINE|VISIT|undefined|NaN)\b|\[object Object\]/.test(
              el.textContent ?? '',
            )
          )
            issues.push('原始值');
          return {
            x: rect(el).x,
            y: rect(el).y,
            width: el.clientWidth,
            height: el.clientHeight,
            padding,
            actionGaps,
            formGaps,
            filterGaps,
            issues,
          };
        }, width === 390);
      results[id] = measurements;
      if (out) {
        await page.screenshot({
          path: out + '/' + id + '-' + width + '.png',
          animations: 'disabled',
        });
        if (measurements.height > 500) {
          await page.locator('.ai-scroll').evaluate((e) => {
            e.style.height = e.scrollHeight + 'px';
            e.style.overflow = 'visible';
            e.scrollTop = 0;
            for (let p = e.parentElement; p; p = p.parentElement) {
              p.style.overflow = 'visible';
              p.style.height = 'auto';
              p.style.maxHeight = 'none';
            }
          });
          await page.locator('.ai-message.assistant .ai-bubble').screenshot({
            path: out + '/' + id + '-' + width + '-full.png',
            animations: 'disabled',
          });
        }
      }
      expect.soft(measurements.issues, id).toEqual([]);
    }
    if (out)
      writeFileSync(
        out + '/layout-' + width + '.json',
        JSON.stringify(results, null, 2),
      );
    expect(errors).toEqual([]);
  });
  test('联合办理取消勾选，隐藏字段不随表单提交 ' + width, async ({ page }) => {
    test.skip(!source, '需要 Java 快照');
    const m = JSON.parse(readFileSync(source!, 'utf8'));
    let submitted: any;
    await mount(
      page,
      width,
      () => m['09'],
      (body) => {
        submitted = body;
        return m['09b'];
      },
    );
    await page.getByRole('checkbox', { name: '同时创建关联计划' }).uncheck();
    await expect(page.getByLabel('计划名称')).toHaveCount(0);
    if (out)
      await page.screenshot({
        path: out + '/09-unchecked-' + width + '.png',
        animations: 'disabled',
      });
    await page.getByRole('button', { name: '下一步' }).click();
    await expect.poll(() => submitted?.inputs?.follow?.createPlan).toBe(false);
    expect(submitted.inputs.plan).toBeUndefined();
  });
}

for (const width of [1440, 390]) {
  test('快筛原卡更新、从草稿移除需确认 ' + width, async ({ page }) => {
    test.skip(!source, '需要 Java 快照');
    const m = JSON.parse(readFileSync(source!, 'utf8'));
    let message = m['03'],
      calls: any[] = [];
    await mount(
      page,
      width,
      () => message,
      (body) => {
        calls.push(body);
        const next = body.actionId === 'filter' ? m['03b'] : m['04e'];
        return { ...next, replaces: body.messageId, revision: 2 };
      },
    );
    await page.getByText('指派给我', { exact: true }).click();
    await expect.poll(() => calls[0]?.inputs?.filters?.direction).toBe('in');
    await expect(page.locator('.aui-heading')).toHaveCount(1);
    message = m['04'];
    await page.reload();
    await page
      .getByRole('button', { name: /移\s*除/ })
      .nth(1)
      .click();
    await expect(page.getByRole('dialog')).toContainText('中午去看样品');
    await page.getByRole('button', { name: '确认移除' }).click({ trial: true });
    await expect(page.getByRole('dialog')).toHaveCSS('opacity', '1');
    await page.getByRole('dialog').evaluate(async (node) => {
      await Promise.all(
        node
          .getAnimations({ subtree: true })
          .map((a) => a.finished.catch(() => {})),
      );
    });
    if (out)
      await page.screenshot({
        path: out + '/04-modal-' + width + '.png',
        animations: 'disabled',
      });
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /取\s*消/ })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(calls.length).toBe(1);
    await page
      .getByRole('button', { name: /移\s*除/ })
      .nth(1)
      .click();
    await page.getByRole('button', { name: '确认移除' }).click();
    await expect(page.locator('.aui-unit')).toHaveCount(2);
    expect(calls[1].actionId).toBe('remove:1');
  });
}
for (const width of [320, 768]) {
  test('长文本不溢出、枚举和异常格式降级 ' + width, async ({ page }) => {
    const long = '客户回访'.repeat(12) + 'ABC123'.repeat(12);
    const m: Message = {
      ...sample,
      blocks: [
        { id: 'h', type: 'heading', title: '客户核对', fallback: '核对' },
        {
          id: 'long',
          type: 'facts',
          fallback: '客户',
          items: [
            { label: '客户名称', value: long },
            { label: '状态', value: 'UNKNOWN_STATUS', format: 'status' },
            { label: '备注', value: null },
            { label: '确认', value: true },
            { label: '详情', value: '{"id":"abc"}' },
          ],
        },
        { id: 'a', type: 'actions', actionIds: ['view'], fallback: '详情' },
      ],
    };
    await mount(page, width, () => m);
    const b = page.locator('.ai-bubble');
    for (const t of ['未知状态', '未填写', '是', '内容暂不可用', long])
      await expect(b).toContainText(t);
    expect(
      await b.evaluate((e) => e.scrollWidth - e.clientWidth),
    ).toBeLessThanOrEqual(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
}

// Inputs captured by AssistantFlowTest with a simulated model and isolated real business database.
for (const width of [1440, 390]) {
  test('一期 14 组业务消息双端回放 ' + width, async ({ page }) => {
    const file = process.env.AI_LEGACY_FIXTURES;
    test.skip(!file, '需要 AssistantFlowTest 的 ai.legacy 输出');
    test.setTimeout(100000);
    const messages: Record<string, Message> = JSON.parse(
      readFileSync(file!, 'utf8'),
    );
    expect(
      new Set(Object.keys(messages).map((id) => id.split('-')[0])).size,
    ).toBe(14);
    let current = messages['A1-V1'];
    const report: Record<string, unknown> = {};
    await mount(page, width, () => current);
    for (const [key, message] of Object.entries(messages)) {
      current = message;
      if (key !== 'A1-V1') await page.reload();
      const bubble = page.locator('.ai-message.assistant .ai-bubble');
      await bubble.waitFor();
      await page.evaluate(() => document.fonts.ready);
      await checkSuccessIcon(page, current);
      const result = await bubble.evaluate((el) => {
        const rect = (e: Element) => e.getBoundingClientRect();
        const distances = Array.from(
          el.querySelectorAll('td:has(.ai-row-actions)'),
        ).map((td) => {
          const status = rect(td.querySelector('.aui-cell')!),
            button = rect(td.querySelector('button')!);
          return innerWidth === 390
            ? button.top - status.bottom
            : button.left - status.right;
        });
        return {
          x: rect(el).x,
          y: rect(el).y,
          width: el.clientWidth,
          height: el.clientHeight,
          overflow: Math.max(
            el.scrollWidth - el.clientWidth,
            document.documentElement.scrollWidth - innerWidth,
          ),
          distances,
          buttons: Array.from(el.querySelectorAll('.ai-actions button')).map(
            (e) => e.textContent?.replace(/\s/g, ''),
          ),
        };
      });
      report[key] = result;
      expect.soft(result.overflow, key).toBeLessThanOrEqual(1);
      if (current.actions.some((a) => a.id === 'confirm'))
        expect
          .soft(result.buttons, key)
          .toEqual([key === 'F1-V2' ? '生成入职链接' : '确认提交', '取消']);
      if (key === 'A3-V1') {
        expect(result.distances.length).toBeGreaterThan(0);
        for (const dist of result.distances)
          expect
            .soft(Math.abs(dist - (width === 390 ? 6 : 16)), key)
            .toBeLessThanOrEqual(1);
      }
      await expect
        .soft(bubble, key)
        .not.toContainText(
          /\b(true|false|ENABLED|PENDING|ONLINE|VISIT|undefined|NaN)\b|\[object Object\]|"\w+":/,
        );
      if (out) {
        mkdirSync(out, { recursive: true });
        await page.screenshot({
          path: out + '/' + key + '-' + width + '.png',
          animations: 'disabled',
        });
        if (result.height > 500) {
          await page.locator('.ai-scroll').evaluate((e) => {
            e.style.height = e.scrollHeight + 'px';
            e.style.overflow = 'visible';
            e.scrollTop = 0;
            for (let p = e.parentElement; p; p = p.parentElement) {
              p.style.overflow = 'visible';
              p.style.height = 'auto';
              p.style.maxHeight = 'none';
            }
          });
          await bubble.screenshot({
            path: out + '/' + key + '-' + width + '-full.png',
            animations: 'disabled',
          });
        }
      }
    }
    if (out)
      writeFileSync(
        out + '/legacy-' + width + '.json',
        JSON.stringify(report, null, 2),
      );
  });
}

for (const width of [1440, 390]) {
  for (const oa of [false, true]) {
    test(
      (oa ? '第 6 项 · OA 申请与审批 ' : '第 5 项 · 16 个办理场景与复制正文 ') +
        width,
      async ({ page }) => {
        const src = oa
          ? process.env.AI_OA_FIXTURES
          : process.env.AI_EXPANSION_FIXTURES;
        test.skip(
          !src,
          oa
            ? '需要 OaCardsTest 的 ai.oa.fixtures 快照'
            : '需要 AssistantFlowTest 的 ai.expansion 快照',
        );
        test.setTimeout(90000);
        const messages: Record<string, Message> = JSON.parse(
          readFileSync(src!, 'utf8'),
        );
        expect(Object.keys(messages)).toHaveLength(oa ? 18 : 16);
        let current = messages['01'],
          calls = 0;
        await page
          .context()
          .grantPermissions(['clipboard-read', 'clipboard-write']);
        await mount(
          page,
          width,
          () => current,
          () => {
            calls++;
            return current;
          },
        );
        const folder = oa
          ? process.env.AI_OA_PROOF
          : process.env.AI_EXPANSION_PROOF;
        if (folder) mkdirSync(folder, { recursive: true });
        const results: Record<string, unknown> = {};
        for (const key of Object.keys(messages).sort()) {
          current = messages[key];
          if (key !== '01') await page.reload();
          const el = page.locator('.ai-message.assistant .ai-bubble');
          await expect(el).toBeVisible();
          await page.evaluate(async () => {
            await document.fonts.ready;
            await Promise.all([...document.images].map((img) => img.decode()));
            await new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r)),
            );
          });
          await checkSuccessIcon(page, current);
          const layout = await el.evaluate((card) => {
            const rect = (e: Element) => e.getBoundingClientRect();
            const scroll = rect(document.querySelector('.ai-scroll')!);
            const buttons = [...card.querySelectorAll('.ai-actions .ant-btn')]
              .filter((b) => !b.classList.contains('ant-btn-link'))
              .map(rect);
            const aligned = [...card.querySelectorAll('.ai-facts>div dd')].map(
              (b) => rect(b).left,
            );
            const blocks = [...card.children].filter((e) => rect(e).height > 0);
            const phone = innerWidth === 390;
            const blockGaps = blocks.slice(1).map((e, i) => {
              const prev = blocks[i];
              let expected = phone ? 10 : 12;
              if (e.matches('.ai-actions')) expected = phone ? 13 : 16;
              else if (
                e.matches('.aui-heading') &&
                !prev.matches('.ai-status,.aui-list.compact')
              )
                expected = phone ? 16 : 18;
              const from = prev.matches('.aui-progress')
                ? prev.querySelector('.aui-circle')!
                : prev;
              return {
                pair: prev.className + ' → ' + e.className,
                gap: rect(e).top - rect(from).bottom,
                expected,
              };
            });
            return {
              blockGaps,
              overflow: Math.max(
                document.documentElement.scrollWidth - innerWidth,
                ...[
                  card,
                  ...card.querySelectorAll(
                    '.ai-actions,.ai-records,.aui-heading,.ai-form,.aui-unit,.ai-facts',
                  ),
                ].map((b) => b.scrollWidth - b.clientWidth),
              ),
              align: aligned.length
                ? Math.max(...aligned) - Math.min(...aligned)
                : 0,
              buttonHeights: buttons.map((r) => r.height),
              gaps: buttons
                .slice(1)
                .flatMap((r, i) =>
                  Math.abs(r.top - buttons[i].top) < 1
                    ? [r.left - buttons[i].right]
                    : [],
                ),
              fieldGaps: [
                ...card.querySelectorAll(
                  '.ai-form>div>label:not([hidden]):first-child',
                ),
              ].map((b) => rect(b.nextElementSibling!).top - rect(b).bottom),
              long: rect(card).bottom > scroll.bottom + 1,
              width: rect(card).width,
              height: rect(card).height,
              dpr: devicePixelRatio,
            };
          });
          results[key] = layout;
          for (const { gap, pair, expected } of layout.blockGaps)
            expect
              .soft(Math.abs(gap - expected), key + ' ' + pair)
              .toBeLessThanOrEqual(1);
          expect.soft(layout.dpr, key).toBe(1);
          expect.soft(layout.overflow, key).toBeLessThanOrEqual(1);
          expect.soft(layout.align, key).toBeLessThanOrEqual(1);
          for (const h of layout.buttonHeights)
            expect.soft(h, key).toBeGreaterThanOrEqual(width === 390 ? 36 : 34);
          for (const g of layout.gaps)
            expect.soft(Math.abs(g - 8), key).toBeLessThanOrEqual(1);
          for (const g of layout.fieldGaps)
            expect.soft(Math.abs(g - 4), key).toBeLessThanOrEqual(1);
          await expect
            .soft(el, key)
            .not.toContainText(
              /\b(true|false|PENDING|ONLINE|VISIT|undefined|NaN|CRITICAL|ROUTINE|IMPORTANT|URGENT|SICK|PERSONAL|CORRECTION|MISSING_IN|MISSING_OUT|PENDING_FINAL|PENDING_MANAGER)\b|\[object Object\]/,
            );
          if (oa) {
            for (const row of await el
              .locator('.aui-row-buttons button')
              .all()) {
              const box = await row.boundingBox();
              expect(box?.height).toBeGreaterThanOrEqual(
                width === 390 ? 36 : 34,
              );
            }
          }
          if (current.actions.some((a) => a.id === 'confirm'))
            expect(
              (await el.locator('.ai-actions button').allTextContents()).map(
                (t) => t.replace(/\s/g, ''),
              ),
            ).toEqual(
              oa && ['12', '15'].includes(key)
                ? ['确认提交', '修改抄送人', '取消']
                : ['确认提交', '取消'],
            );
          const modal = key === '09' || (oa && key === '04');
          if (modal) {
            if (folder && oa)
              await page.screenshot({
                path: folder + '/' + key + '-' + width + '-preview.png',
                animations: 'disabled',
              });
            await page.getByText('确认提交').click();
            const dialog = page.getByRole('dialog');
            await expect(dialog).toBeVisible();
            await expect(dialog).toHaveCSS('opacity', '1');
            await dialog.evaluate(async (node) => {
              await new Promise(requestAnimationFrame);
              await Promise.all(
                node
                  .getAnimations({ subtree: true })
                  .filter(
                    (x) =>
                      x.effect?.getComputedTiming().iterations !== Infinity,
                  )
                  .map((x) => x.finished.catch(() => {})),
              );
            });
            await expect(dialog).toContainText(
              oa ? (key === '04' ? '确认驳回' : '确认同意') : '确认转交',
            );
          }
          if (folder) {
            await page.screenshot({
              path: folder + '/' + key + '-' + width + '.png',
              animations: 'disabled',
            });
            if (layout.long && !modal) {
              await page
                .locator('.ai-scroll')
                .evaluate((s) => (s.scrollTop = s.scrollHeight));
              await page.screenshot({
                path: folder + '/' + key + '-' + width + '-bottom.png',
                animations: 'disabled',
              });
            }
          }
          if (modal)
            await page
              .getByRole('dialog')
              .getByRole('button', { name: /取\s*消/ })
              .click();
          if (!oa && key === '15') {
            await page.getByText('复制总结').click();
            const content = current.blocks.find((b) => b.type === 'text');
            expect(content?.type).toBe('text');
            await expect
              .poll(() => page.evaluate(() => navigator.clipboard.readText()))
              .toBe(content?.type === 'text' ? content.text : '');
          }
        }
        expect(calls).toBe(0);
        if (folder)
          writeFileSync(
            folder + '/layout-' + width + '.json',
            JSON.stringify(results, null, 2),
          );
      },
    );
  }
}

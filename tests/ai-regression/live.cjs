// Run only against an isolated local tenant, with an explicit opt-in to writes.
const fs = require('fs'),
  path = require('path'),
  http = require('http'),
  { chromium, expect } = require('@playwright/test');
const data = require('./catalog.cjs'),
  cases = Object.fromEntries(data.byId);
const out = process.env.AI_OUTPUT,
  password = process.env.AI_TEST_PASSWORD,
  api = Number(process.env.AI_LOCAL_PORT);
if (!out || !password || !api || process.env.AI_TEST_ISOLATED !== 'yes')
  throw Error('仅限隔离测试实例，需要显式设置环境变量');
const dir = path.join(out, '截图'),
  record = path.join(out, 'steps.json'),
  dist = path.resolve(__dirname, '../../dist');
fs.mkdirSync(dir, { recursive: true });
const round = Number(process.env.AI_ROUND || 1);
const steps = fs.existsSync(record) ? JSON.parse(fs.readFileSync(record)) : [],
  last = {};
for (const s of steps) {
  if ((s.round || 1) !== round) throw Error('每轮必须分开保存');
  last[s.group] = s.conversation;
}
const proxy = http.createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname;
  if (name.startsWith('/api/')) {
    const upstream = http.request(
      {
        hostname: '127.0.0.1',
        port: api,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: '127.0.0.1:' + api },
      },
      (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      },
    );
    upstream.on('error', () => {
      res.writeHead(502);
      res.end();
    });
    req.pipe(upstream);
    return;
  }
  let file = path.resolve(dist, '.' + name);
  if (
    !file.startsWith(dist + '/') ||
    !fs.existsSync(file) ||
    !fs.statSync(file).isFile()
  )
    file = path.join(dist, 'index.html');
  res.setHeader(
    'content-type',
    {
      js: 'text/javascript',
      css: 'text/css',
      html: 'text/html',
      png: 'image/png',
      svg: 'image/svg+xml',
      webp: 'image/webp',
    }[file.split('.').pop()] || 'application/octet-stream',
  );
  fs.createReadStream(file).pipe(res);
});
(async () => {
  await new Promise((r) => proxy.listen(0, '127.0.0.1', r));
  const baseURL = 'http://127.0.0.1:' + proxy.address().port;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({
      baseURL,
      deviceScaleFactor: 1,
      timezoneId: 'Asia/Shanghai',
    });
    const login = await (
      await ctx.request.post('/api/auth/login', {
        data: {
          identifier: process.env.AI_TEST_ACCOUNT || 'COMP00000009',
          password,
        },
      })
    ).json();
    if (
      login.data?.companyName !== (process.env.AI_TEST_COMPANY || '广州分部') ||
      login.data.mustChangePassword
    )
      throw Error('测试账号不可用');
    const storage = 'xinhe.ai.' + login.data.id + '.' + login.data.companyId;
    const page = await ctx.newPage();
    page.setDefaultTimeout(8500);
    await page.goto('/dashboard');
    await page.locator('.ai-composer textarea').waitFor();
    const sizes = data.viewports;
    const bubble = () =>
      page.locator('.ai-message.assistant .ai-bubble').last();
    let current = '',
      group = '',
      cid = '',
      run = '';
    async function open(g, reset = false) {
      group = g;
      cid = reset ? '' : last[g] || '';
      await page.evaluate(
        ([k, v]) => {
          if (v) localStorage.setItem(k, v);
          else localStorage.removeItem(k);
        },
        [storage, cid],
      );
      await page.reload();
      await page.locator('.ai-composer textarea').waitFor();
      if (cid) await bubble().waitFor();
      else
        await page
          .locator('.ai-message.assistant')
          .first()
          .waitFor({ state: 'detached' });
    }
    async function save(input, side) {
      const seq = 1 + steps.filter((s) => s.caseId === current).length,
        id = current + '-' + String(seq).padStart(2, '0');
      const row = {
        id,
        caseId: current,
        round,
        version: data.version,
        group,
        conversation: cid,
        input,
        run,
        side,
        when: new Date().toISOString(),
        sizes: {},
      };
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          );
          const sc = document.querySelector('.ai-scroll');
          sc.scrollTop = sc.scrollHeight;
        });
        const m = await bubble().evaluate((el) => {
          const r = el.getBoundingClientRect(),
            sc = el.closest('.ai-scroll').getBoundingClientRect(),
            green = el.querySelector('.ai-status.success svg');
          return {
            text: el.innerText,
            buttons: [...el.querySelectorAll('button')]
              .filter((b) => !b.disabled)
              .map((b) => b.innerText),
            width: Math.round(r.width),
            height: Math.round(r.height),
            overflow: Math.max(
              el.scrollWidth - el.clientWidth,
              document.documentElement.scrollWidth - innerWidth,
            ),
            topClipped: r.top < sc.top - 1,
            green: green
              ? getComputedStyle(green).fill ===
                getComputedStyle(green.closest('.ai-status')).color
              : null,
          };
        });
        row.reply = m.text;
        row.buttons = m.buttons;
        delete m.text;
        delete m.buttons;
        row.sizes[width] = m;
        const file = path.join(dir, id + '-' + width);
        await page.screenshot({ path: file + '.png', animations: 'disabled' });
        if (m.topClipped) {
          await page.evaluate(() => {
            const sc = document.querySelector('.ai-scroll');
            window.restoreQA = [];
            for (let p = sc; p && p !== document.body; p = p.parentElement) {
              window.restoreQA.push([p, p.style.cssText]);
              p.style.maxHeight = 'none';
              p.style.height = 'auto';
              p.style.overflow = 'visible';
            }
            sc.scrollTop = 0;
          });
          await bubble().screenshot({
            path: file + '-full.png',
            // The mobile account header is fixed and can overlap a tall locator screenshot.
            style:
              'body *:not(.ai-bubble, .ai-bubble *) { visibility: hidden !important; } .ai-bubble, .ai-bubble * { visibility: visible !important; }',
            animations: 'disabled',
          });
          await page.evaluate(() => {
            for (const [p, txt] of window.restoreQA) p.style.cssText = txt;
            window.scrollTo(0, 0);
          });
        }
      }
      steps.push(row);
      fs.writeFileSync(record, JSON.stringify(steps, null, 2));
      console.log(
        id,
        side,
        input,
        '=>',
        row.reply.replace(/\s+/g, ' ').slice(0, 245),
        JSON.stringify(row.buttons).slice(0, 90),
      );
    }
    for (const cmd of JSON.parse(process.env.AI_COMMANDS)) {
      const [k, ...actions] = cmd;
      current = k;
      if (!cases[k]) throw Error(k);
      const scenario = cases[k];
      let g =
        steps.findLast((s) => s.caseId === k)?.group || scenario.conversation;
      for (const op of actions) {
        if (typeof op === 'number' || op?.resume) {
          g =
            scenario.turnConversations?.[(op?.resume || op) - 1] ??
            scenario.conversation;
        }
        if (group !== g) await open(g);
        run = '';
        const side = sizes[steps.length % 2][0];
        await page.setViewportSize({
          width: side,
          height: side === 390 ? 844 : 900,
        });
        if (op === '@new') {
          await open(g, true);
          continue;
        }
        if (typeof op === 'object' && !op.confirm) {
          if (op.filter) {
            const result = page.waitForResponse(
              (r) =>
                r.url().endsWith('/actions') && r.request().method() === 'POST',
            );
            await bubble()
              .locator('label')
              .filter({ hasText: op.filter })
              .first()
              .click();
            const j = await (await result).json();
            if (j.code !== 0) throw Error(j.message);
            await expect(page.locator('.ai-composer textarea')).toBeEnabled();
            await save('切换 ' + op.filter, side);
            continue;
          }
          if (op.row)
            await bubble()
              .locator('label')
              .filter({ hasText: op.row })
              .first()
              .click();
          if (op.resume) {
            const text = cases[k].current[op.resume - 1];
            await expect(page.locator('.ai-message.user').last()).toHaveText(
              text,
            );
            if (await page.locator('.ai-working').count()) {
              for (const [width, height] of sizes) {
                await page.setViewportSize({ width, height });
                await page.screenshot({
                  path: path.join(dir, k + '-waiting-' + width + '.png'),
                  animations: 'disabled',
                });
              }
            }
            await expect(page.locator('.ai-working')).toHaveCount(0, {
              timeout: 195000,
            });
            const state = await (
              await ctx.request.get(
                '/api/ai/conversations/' + cid + '/messages',
                {
                  headers: {
                    'X-Xinhe-Account':
                      login.data.id + ':' + login.data.companyId,
                  },
                },
              )
            ).json();
            run = state.data.messages.at(-1).runId;
            if (!run) throw Error('无对应轮次');
            await save(text, op.side || side);
            continue;
          }
          if (op.fill)
            await bubble().getByLabel(op.fill, { exact: true }).fill(op.value);
          if (op.check !== undefined)
            await bubble().getByRole('checkbox').first().setChecked(op.check);
          if (op.select) {
            const ctl = bubble()
              .locator('.ant-select')
              .nth(op.index || 0);
            await ctl.click();
            await page
              .locator('.ant-select-dropdown:visible .ant-select-item-option')
              .filter({ hasText: op.select })
              .first()
              .click();
          }
          await save(
            op.row
              ? '选择 ' + op.row
              : op.fill
              ? op.fill + ' ' + op.value
              : op.select
              ? '选择 ' + op.select
              : '勾选 ' + op.check,
            side,
          );
          continue;
        }
        const label =
          typeof op === 'number'
            ? cases[k].current[op - 1]
            : op?.confirm
            ? op.confirm === '确认生成'
              ? '@生成入职链接'
              : '@确认提交'
            : op;
        if (!label) throw Error('无对应问题');
        if (label.startsWith('@')) {
          const [action, n] = label.slice(1).split('#');
          const btn = (
            action === '继续这份草稿'
              ? page
                  .locator('.ai-message.assistant .ai-bubble')
                  .filter({ hasText: '请核对后删除计划项' })
                  .last()
              : bubble()
          )
            .getByRole('button', {
              name: new RegExp('^' + Array.from(action).join('\\s*') + '$'),
            })
            .nth(Number(n || 1) - 1);
          await expect(btn).toBeVisible({ timeout: 8000 });
          // Wait for linked fields to hydrate before checking the review, never
          // fill a missing value on behalf of the model.
          if (k === 'S09' && action === '下一步') {
            const card = bubble();
            await expect(card.locator('textarea').first()).toHaveValue(/\S/);
            if (await card.getByRole('checkbox').first().isChecked()) {
              await expect(
                card.getByLabel('计划名称', { exact: true }),
              ).toHaveValue(/\S/);
              await expect(
                card.getByLabel('下次联系时间', { exact: true }),
              ).toHaveValue(/15:00/);
            }
          }
          await expect(btn).toBeEnabled({ timeout: 5000 });
          if (
            (action === '确认提交' &&
              (/删除|清空/.test(await bubble().innerText()) ||
                (!op.confirm && /停用/.test(await bubble().innerText())))) ||
            /删除|清空|审核通过|驳回/.test(action)
          )
            throw Error('此测试集禁止实际删除和审批');
          if (
            action === '确认提交' &&
            (['查询', '取消', '拦截', '预览'].includes(scenario.mode) ||
              ['A5', 'X1', 'G23'].includes(scenario.source || k))
          )
            throw Error('本组只核对或取消');
          if (action === '生成入职链接' && op.confirm !== '确认生成')
            throw Error('生成入职链接需要核对测试对象并二次确认');
          if (op.confirm) {
            if (
              scenario.module !== 'ORG' ||
              scenario.mode !== '提交' ||
              !Array.isArray(op.match) ||
              !op.match.length ||
              !op.match.every((x) => typeof x === 'string' && x.trim()) ||
              !/^确认(调岗|修改|生成|设置|授权|启用|停用)$/.test(op.confirm)
            )
              throw Error('需要核对指定测试对象与二次确认动作');
            for (const match of op.match)
              await expect(bubble()).toContainText(match);
          }
          const waitAction = () =>
            page.waitForResponse(
              (r) =>
                r.url().endsWith('/actions') && r.request().method() === 'POST',
              { timeout: 14000 },
            );
          let result;
          if (op.confirm || action === '移除') await btn.click();
          else [result] = await Promise.all([waitAction(), btn.click()]);
          if (op.confirm) {
            const modal = page.locator('.ant-modal-confirm');
            await expect(modal).toContainText(op.confirm);
            await save('二次核对 ' + op.confirm, side);
            [result] = await Promise.all([
              waitAction(),
              modal
                .getByRole('button', { name: op.confirm, exact: true })
                .click(),
            ]);
          }
          if (action === '移除') {
            await page
              .getByRole('button', { name: '确认移除' })
              .click({ trial: true });
            await save('移除前核对', side);
            [result] = await Promise.all([
              waitAction(),
              page.getByRole('button', { name: '确认移除' }).click(),
            ]);
          }
          const j = await result.json();
          if (j.code !== 0) {
            await page
              .locator('.ai-warning')
              .waitFor({ timeout: 3000 })
              .catch(() => {});
            await save(label, side);
            steps.at(-1).error = j.message;
            fs.writeFileSync(record, JSON.stringify(steps, null, 2));
            console.log('请求失败', j.message);
            break;
          }
          await page.waitForLoadState('domcontentloaded');
        } else {
          const input = page.locator('.ai-composer textarea');
          await input.fill(label);
          const result = page.waitForResponse(
            (r) =>
              r.url().endsWith('/messages') && r.request().method() === 'POST',
            { timeout: 15000 },
          );
          await input.press('Enter');
          const r = await result;
          const j = await r.json();
          if (!j.data?.runId) throw Error(j.message);
          run = j.data.runId;
          cid = r.url().split('/').at(-2);
          last[g] = cid;
          await expect(page.locator('.ai-message.user').last()).toContainText(
            label,
            { timeout: 10000 },
          );
          await expect(page.locator('.ai-working')).toHaveCount(0, {
            timeout: 195000,
          });
        }
        await expect(page.locator('.ai-message').last()).toHaveClass(
          /assistant/,
          { timeout: 15000 },
        );
        await expect(page.locator('.ai-composer textarea')).toBeEnabled();
        await save(label, side);
      }
    }
  } finally {
    await browser.close();
    proxy.close();
  }
})().catch((err) => {
  console.error(err.message.slice(0, 900));
  process.exit(1);
});

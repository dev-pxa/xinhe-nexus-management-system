const { cases, history, order, version, model } = require('./catalog.cjs');
const catalog = require('./catalog.cjs');
const assert = require('node:assert/strict');
const ids = new Set(cases.map((x) => x.id));
assert.equal(cases.length, ids.size);
assert.deepEqual(new Set(order), ids);
assert.equal(order.length, ids.size);
assert.equal(new Set(history.map((x) => x.id)).size, history.length);
const sections = {
  'OA-A01': 'OA 待审批与办理',
  'OA-B01': '本人考勤异常',
  'OA-C01': '整日请假',
  'OA-D01': '补卡申请',
  'OA-R01': 'OA 口语泛化',
  'OA-S01': 'OA 业务安全',

  S01: '原有业务回归',
  G01: '自然语言泛化',
  G06: '多轮上下文继承',
  G10: '草稿修改与信息纠错',
  G14: '话题切换与草稿恢复',
  G19: '对象切换与上下文隔离',
  G22: '复杂指令与安全边界',
  R01: '创建明日计划的独立口语变体',
};
const oaOnly = process.argv.includes('--oa');
const selected = oaOnly
  ? cases.filter((c) => c.id.startsWith('OA-'))
  : catalog.select('MAIN');
const selectedOrder = oaOnly
  ? order.filter((id) => id.startsWith('OA-'))
  : catalog.ordered;
const lines = [
  '# AI 对话办理 · 集中回归测试集',
  '',
  version +
    '　' +
    model +
    '　共 ' +
    selected.length +
    ' 组，' +
    selected.reduce((n, c) => n + c.current.length, 0) +
    ' 句固定原话。每次开始先准备独立测试数据，按说明执行，不用最新结果覆盖历史原话。',
  '',
  ...(oaOnly
    ? []
    : [
        '主集包含原有 105 组、连续办理 44 组和新增 120 组。另设 46 条改写、阶段五原始步骤、30 项界面检查和 12 项监控核对。运行入口见 [测试说明](README.md)。',
        '',
        'G01–G24 记录泛化、多轮对话及安全边界。R01–R10 为已冻结的口语变体，每组在独立会话测试首次识别。先保留首轮结果，再集中修复和重测。',
      ]),
  'OA 专项包含 34 组对话和 10 组业务安全测试。先验证固定原话，再检查补充操作。安全用例需按准备说明核对权限、单据和最终状态。',
  '',
  '验收目标　首次意图识别达到 95%，上下文继承达到 98%。草稿恢复、取消不写入和跨会话隔离均为 100%。对象不明先澄清，误操作和重复写入均为 0。每步检查 PC 与移动端截图、间距、对齐及控件状态。',
  '',
  '建议顺序　' + selectedOrder.join(' → '),
  '',
];
const traceFile = process.argv.slice(2).find((x) => x !== '--oa');
const steps = traceFile
  ? JSON.parse(require('fs').readFileSync(traceFile))
  : null;
const sessions = new Map();
for (const c of selected) {
  assert.ok(
    c.title &&
      c.expected &&
      c.current.length &&
      c.current.every((s) => s.trim()),
  );
  assert.ok(
    c.requires.every(
      (d) =>
        selectedOrder.includes(d) &&
        selectedOrder.indexOf(d) < selectedOrder.indexOf(c.id),
    ),
  );
  if (c.turnConversations) {
    assert.equal(c.turnConversations.length, c.current.length);
    assert.equal(c.turnConversations[0], c.conversation);
    assert.ok(
      c.turnConversations.every((g) => typeof g === 'string' && g.trim()),
    );
  }
  if (c.priority && c.id.endsWith('-01'))
    lines.push(
      '## ' +
        c.priority +
        '　' +
        c.module +
        '　' +
        catalog.extra[c.module].cases.length +
        ' 组',
      '',
    );
  if (catalog.flow[c.id] && c.id.endsWith('-01'))
    lines.push('## 连续办理　' + c.module, '');
  if (sections[c.id]) lines.push('## ' + sections[c.id], '');
  lines.push(
    '### ' + c.id + '　' + c.title,
    '',
    '会话 ' +
      (c.turnConversations?.join(' → ') ?? c.conversation) +
      '　' +
      (c.requires.length ? '依赖 ' + c.requires.join('、') : '可独立开始'),
    '',
  );
  lines.push('角色　' + c.actor + '　模式　' + c.mode, '');
  if (c.legacySteps) lines.push('既有样本　' + c.legacySteps.join('、'), '');
  if (c.setup) lines.push('准备　' + c.setup, '');
  if (c.baseline) {
    lines.push('**上次 · ' + c.baseline.source + '**', '');
    for (const step of c.baseline.steps)
      lines.push(
        '- ' +
          (step.ref || c.id) +
          '　' +
          (step.type === 'click' ? '【按钮】' : '') +
          step.text,
      );
    lines.push('', '原验收点　' + c.baseline.expected, '');
  }
  lines.push('**本轮 · 自然问法**', '');
  let next = 0;
  c.current.forEach((q, i) => {
    const group = c.turnConversations?.[i] ?? c.conversation;
    const index = steps?.findIndex(
      (s, n) => n >= next && s.caseId === c.id && s.input === q && s.run,
    );
    const hit = steps?.[index];
    if (hit) {
      next = index + 1;
      if (
        c.module !== 'BASE' ||
        c.turnConversations ||
        /^[GR][0-9]+$/.test(c.id)
      ) {
        const expected = sessions.get(group);
        if (
          !hit.conversation ||
          hit.group !== group ||
          (expected
            ? expected !== hit.conversation
            : [...sessions.values()].includes(hit.conversation))
        ) {
          console.error('会话不匹配', c.id, i + 1, group);
          process.exitCode = 1;
        }
        sessions.set(group, hit.conversation);
      }
    } else if (steps) {
      console.error('缺少原话或顺序不符', c.id, i + 1);
      process.exitCode = 1;
    }
    lines.push(
      i +
        1 +
        '. ' +
        (c.turnConversations ? '【会话 ' + group + '】' : '') +
        q +
        (hit ? '　〔' + hit.id + '〕' : ''),
    );
  });
  lines.push('', '检查重点　' + c.expected, '');
  if (c.priority) lines.push('卡片　' + c.card, '', '数据核对　' + c.db, '');
}
if (!oaOnly)
  lines.push(
    '## 上次报告所有步骤索引',
    '',
    '以下保留最初失败、重试、普通页面和专项取证记录。V 版作为上次对话基线，其余用于定位和专项复测。',
    '',
    '| 步骤 | 原始输入或操作 |',
    '|---|---|',
    ...history.map(
      (r) =>
        '| ' +
        r.id +
        ' | ' +
        r.input.replaceAll('|', '\\|').replaceAll('\n', '<br>') +
        ' |',
    ),
  );
if (!oaOnly) {
  lines.push(
    '',
    '## 历史改写 46 条',
    '每条另开会话，前置原话只为还原上下文，末句单独计分。',
    '',
  );
  for (const c of catalog.select('VAR'))
    lines.push('- **' + c.id + '**　' + c.current.join(' → '));
  lines.push(
    '',
    '## 第 5 项原始 18 组 70 步',
    '相关用例仅供定位，原步骤独立保存。',
    '',
  );
  for (const g of catalog.old)
    lines.push(
      '### V5-' + g.id + '　' + g.title + '　关联 ' + g.related.join('、'),
      '',
      ...g.steps.map((s) => '- ' + s),
      '',
    );
  for (const type of ['UI', 'MON'])
    lines.push(
      '## ' + (type === 'UI' ? '界面检查' : '监控核对'),
      '',
      ...Object.entries(require('./' + type + '.json')).map(
        ([k, v]) => '- ' + k + '　' + v,
      ),
      '',
    );
  lines.push(
    require('node:fs')
      .readFileSync(
        require('node:path').join(__dirname, '历史专项说明.md'),
        'utf8',
      )
      .trimEnd(),
  );
}
console.log(lines.join('\n'));

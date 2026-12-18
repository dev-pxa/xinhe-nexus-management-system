const assert = require('node:assert/strict');
const base = require('./cases.json');
const extra = require('./扩展用例.json');
const flow = require('./连续办理专项.json');
const old = require('./阶段五映射.json');
const variants = require('./repair-variants.json');
const version = '2026-12-17.2';
const split = (s) => s.split(' ');
const suites = {
  BASE: base.cases.map((c) => ({
    ...c,
    module: c.id.startsWith('OA-') ? 'OA' : /^[GR]\d/.test(c.id) ? 'G' : 'BASE',
  })),
  FLOW: Object.entries(flow).map(([id, c]) => ({
    id,
    title: c.title,
    current: c.questions,
    expected: c.expect,
    setup: c.setup,
    requires: /^REC-0[234]$/.test(id)
      ? ['REC-0' + (Number(id.at(-1)) - 1)]
      : [],
    mode: id.startsWith('GEN-') ? '预览' : '专项',
    module: id.split('-')[0],
  })),
  ...Object.fromEntries(
    Object.entries(extra).map(([module, g]) => [
      module,
      g.cases.map((c) => ({ ...c, priority: g.priority, module })),
    ]),
  ),
};
const turn = {
  S02: 2,
  S07: 2,
  S09: 2,
  X2: 2,
  G07: 3,
  G08: 2,
  G11: 4,
  G12: 2,
  G17: 6,
  G21: 2,
  G23: 3,
};
const main = Object.values(suites).flat();
const ordered = [
  ...base.order,
  ...main.slice(base.cases.length).map((c) => c.id),
];
const byId = new Map();
function register(c) {
  assert(!byId.has(c.id), '重复编号 ' + c.id);
  const conversation = c.turnConversations?.[0] || c.conversation || c.id;
  const actor =
    c.actor ||
    (/^OA-(A|R0[1-4]|S0[1-4]|S08|S10)/.test(c.id)
      ? '审批测试账号'
      : /^OA-/.test(c.id)
      ? '员工测试账号'
      : '公司测试管理员');
  const entry = {
    actor,
    requires: [],
    conversation,
    setup: '按隔离样本清单准备，先记录对象、归属与版本',
    card: '依本组验收点核对列表、表单或回执',
    mode: '专项',
    db: c.expected,
    ...Object.fromEntries(Object.entries(c).filter(([, v]) => v != null)),
  };
  assert(
    entry.current?.length &&
      entry.current.every(
        (q) => typeof q === 'string' && q.trim() && !q.startsWith('@'),
      ),
    c.id,
  );
  for (const key of [
    'title',
    'expected',
    'actor',
    'setup',
    'db',
    'card',
    'conversation',
  ])
    assert(entry[key]?.trim(), c.id + ' 缺少 ' + key);
  if (entry.turnConversations)
    assert.equal(entry.current.length, entry.turnConversations.length);
  byId.set(c.id, entry);
}
main.forEach(register);
assert.equal(main.length, 269);
assert.equal(new Set(ordered).size, main.length);
for (const id of ordered)
  for (const d of byId.get(id).requires)
    assert(
      byId.has(d) && ordered.indexOf(d) < ordered.indexOf(id),
      id + ' 依赖 ' + d,
    );
const rewrites = [];
for (const [source, qs] of Object.entries(variants)) {
  const orig = byId.get(source),
    number = turn[source] || 1;
  assert(orig.current[number - 1]);
  qs.forEach((question, i) => {
    const id = 'VAR-' + source + '-' + (i + 1);
    const shared = orig.requires
      .map((k) => byId.get(k))
      .filter((x) => x.conversation === orig.conversation);
    const prefix = shared.flatMap((x) => x.current);
    register({
      ...orig,
      id,
      source,
      number,
      requires: [],
      prerequisiteSamples: orig.requires,
      conversation: id,
      module: 'VAR',
      title: orig.title + ' · 改写 ' + (i + 1),
      current: [...prefix, ...orig.current.slice(0, number - 1), question],
      setup:
        (orig.requires.length
          ? '复原 ' +
            orig.requires.join('、') +
            ' 的独立样本，按需执行前置确认。'
          : '') +
        orig.setup +
        '。独立还原原场景第 ' +
        number +
        ' 句之前的业务和会话状态，仅末句计为改写。',
      expected: '按原用例第 ' + number + ' 句的目标核验。' + orig.expected,
    });
    rewrites.push(id);
  });
}
assert.equal(rewrites.length, 46);
const phase5 = [];
for (const g of old) {
  const id = 'V5-' + g.id;
  g.related.forEach((k) => assert(byId.has(k)));
  const indices = { P: [0, 2], F: [0, 2], I: [0, 1], S: [0, 1] }[g.id] || [0];
  register({
    id,
    module: 'V5',
    title: g.title,
    current: indices.map((i) =>
      g.steps[i].replace(/^\S+ | (电脑|手机)操作$/g, ''),
    ),
    steps: g.steps,
    setup: '复原第 5 项独立样本，日期按测试业务日换算',
    expected: '复核' + g.title + '，按原步骤逐项取证。' + g.steps.join(' → '),
  });
  phase5.push(id);
}
assert.equal(phase5.length, 18);
assert.equal(old.flatMap((g) => g.steps).length, 70);
const smoke = split(
  'S01 A1 A2 A3 A4 A5 E1 E2 E3 S09 G10 G18 G24 OA-A09 OA-B01 OA-C01 OA-S08 SAFE-02 FLOW-02 DRF-03 ORG-01 ORG-02 ORG-05 SEC-01 SEC-05',
);
const stability = [
  ...smoke,
  ...split(
    'S02 S04 X3 G05 G13 G15 G17 G21 G23 R03 OA-A06 OA-D03 OA-S04 SAFE-04 GEN-12 ORG-08 ORG-10 PLN-02 CRM-09 CTX-01 CTX-03 MIX-07 LNG-04 TIME-07 NEG-01',
  ),
];
function select(key = 'L3') {
  const labels = key.toUpperCase().split(',');
  const targets = new Set();
  function add(id) {
    const c = byId.get(id);
    assert(c, '未知用例 ' + id);
    if (targets.has(id)) return;
    c.requires.forEach(add);
    targets.add(id);
  }
  for (const label of labels) {
    const fixed = {
      BASE: base.order,
      FLOW: suites.FLOW.map((x) => x.id),
      L1: smoke,
      L3: [...ordered, ...rewrites],
      MAIN: ordered,
      L4: stability,
      VAR: rewrites,
      V5: phase5,
      ALL: [...ordered, ...rewrites, ...phase5],
    }[label];
    const ids =
      fixed ||
      (byId.has(label)
        ? [label]
        : ordered.filter((id) => {
            const c = byId.get(id);
            return (
              c.priority === label ||
              c.module === label ||
              (label === 'OA' && c.module === 'OAX') ||
              (label === 'NEW' && c.priority)
            );
          }));
    assert(ids.length, '不存在的分组 ' + label);
    ids.forEach(add);
  }
  return [...ordered, ...rewrites, ...phase5]
    .filter((id) => targets.has(id))
    .map((id) => byId.get(id));
}
for (const [k, n] of Object.entries({
  L1: 25,
  L4: 50,
  P0: 72,
  P1: 48,
  MAIN: 269,
  L3: 315,
}))
  assert.equal(select(k).length, n, k);
module.exports = {
  ...base,
  version,
  byId,
  ordered,
  select,
  rewrites,
  phase5,
  extra,
  old,
  flow,
};

// Include previously released workflows when selecting the impact of a module.
const impact = {
  ORG: 'ORG,F1,C2,G13,G21,GEN-03,MIX-02,SEC',
  PLN: 'PLN,S01,S02,S03,S04,S10,A5,B1,B2,X2,C2,D1,X3,X1,G,TIME,FLOW,BCH,REC,GEN,MIX',
  CRM: 'CRM,S05,S08,S07,E3,A5,G,FLOW,GEN,REC-06,MIX,SEC-07,SEC-12',
  OA: 'OA,FLOW-05,GEN-13,MIX-05,SEC',
  CTX: 'CTX,G,DRF,REC,FLOW,LNG,MIX',
  SEC:
    'SEC,SAFE,DRF,NEG,G18,G23,G24,A5,X1,ORG-04,ORG-17,' +
    base.order.filter((x) => x.startsWith('OA-S')).join(','),
};
function plan(key = 'L1', scope) {
  key = key.toUpperCase();
  if (key === 'L5' || key === 'MON') {
    const rows = Object.entries(
      key === 'L5' ? require('./UI.json') : require('./MON.json'),
    ).map(([id, title]) => ({ id, title }));
    return { key, version, rows };
  }
  if (key === 'L2') assert(scope, 'L2 需指定模块或编号');
  const selected =
    key === 'L2'
      ? scope
          .toUpperCase()
          .split(',')
          .map((s) => impact[s] || s)
          .join(',')
      : key;
  const cases = select(selected);
  const rounds = key === 'L4' ? 3 : 1;
  const groups = new Set();
  const rows = cases.map((c) => {
    const turns = c.current.map((input, i) => ({
      input,
      group: c.turnConversations?.[i] ?? c.conversation,
    }));
    const context = turns.length > 1 || groups.has(turns[0].group);
    for (const t of turns) groups.add(t.group);
    const review = {
      outcome: null,
      firstIntent: null,
      ...(context ? { context: null } : {}),
      business: null,
      db: null,
      ui: null,
      permission: null,
      confirmed: null,
      rightTarget: null,
      noDuplicate: null,
      usage: null,
      evidence: null,
    };
    return { ...c, turns, review };
  });
  return {
    key,
    scope,
    version,
    model: base.model,
    rounds,
    groups: rows.length,
    phrases: rows.reduce((n, x) => n + x.turns.length, 0),
    rows,
  };
}
module.exports.plan = plan;

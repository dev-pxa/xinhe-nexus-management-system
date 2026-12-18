const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const zlib = require('node:zlib');
const { plan, byId, select, cases, viewports } = require('./catalog.cjs');
const { verify } = require('./verify.cjs');
const file = (name) => path.join(__dirname, name);
test('原集、连续办理、增补及优先级数量独立', () => {
  for (const [s, n, q] of [
    ['BASE', 105, 245],
    ['FLOW', 44, 49],
    ['NEW', 120, 253],
    ['P0', 72, 177],
    ['P1', 48, 76],
    ['MAIN', 269, 547],
    ['L3', 315, 643],
    ['VAR', 46, 96],
    ['L1', 25, 54],
    ['L4', 50, 125],
  ]) {
    const p = plan(s);
    assert.deepEqual([p.groups, p.phrases], [n, q]);
    assert.equal(new Set(p.rows.map((x) => x.id)).size, n);
  }
  for (const x of cases) assert.deepEqual(byId.get(x.id).current, x.current);
  assert.equal(plan('L4').rounds, 3);
  assert.equal(plan('L5').rows.length, 30);
  assert.equal(plan('MON').rows.length, 12);
});
test('原始步骤不计入新组数', () => {
  assert.deepEqual(
    select('ORG').flatMap((x) => x.legacySteps || []),
    Array.from(
      { length: 17 },
      (_, i) => 'ORG' + String(i + 1).padStart(2, '0'),
    ),
  );
  assert.equal(select('V5').flatMap((x) => x.steps).length, 70);
  assert.equal(select('ALL').length, 333);
});
test('影响范围带前置、去重并拒绝未知编号', () => {
  assert.deepEqual(
    select('A4,A2').map((x) => x.id),
    ['A1', 'A2', 'A3', 'A4'],
  );
  assert(plan('L2', 'ORG,OA').rows.some((x) => x.id === 'F1'));
  assert(plan('L2', 'CRM').rows.some((x) => x.id === 'E1'));
  assert.throws(() => plan('L2'));
  assert.throws(() => plan('BAD'));
});
test('改写在独立会话中重建所需的上下文', () => {
  for (const c of select('VAR')) {
    assert.equal(c.id, c.conversation);
    assert(c.source);
  }
  for (const [id, parent] of [
    ['C2', 'C1'],
    ['X3', 'S04'],
  ]) {
    const x = select('VAR').find((c) => c.source === id);
    assert.deepEqual(x.current.slice(0, -1), byId.get(parent).current);
  }
});
test('文档无漂移，兼容原 OA 专项入口', () => {
  const render = (...args) =>
    execFileSync(process.execPath, [file('list.cjs'), ...args], {
      encoding: 'utf8',
    });
  assert.equal(render(), fs.readFileSync(file('测试集.md'), 'utf8'));
  assert.match(render('--oa'), /44 组，77 句/);
});
function chunk(type, bytes) {
  const buf = Buffer.alloc(12 + bytes.length);
  buf.writeUInt32BE(bytes.length);
  buf.write(type, 4);
  bytes.copy(buf, 8);
  buf.writeUInt32BE(zlib.crc32(buf.subarray(4, -4)), buf.length - 4);
  return buf;
}
function image(w, h) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w);
  header.writeUInt32BE(h, 4);
  header[8] = 8;
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(Buffer.alloc((w + 1) * h))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
function fixture(t, mutate = () => {}) {
  const p = plan('CTX-08'),
    c = p.rows[0];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-evidence-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, '截图'));
  const review = {
    ...Object.fromEntries(Object.keys(c.review).map((k) => [k, true])),
    outcome: '直接成功',
    evidence: 'db.txt',
  };
  fs.writeFileSync(path.join(dir, 'db.txt'), 'fixture');
  const steps = c.turns.map(({ input, group }, i) => {
    const id = c.id + '-0' + (i + 1),
      sizes = {};
    for (const [w, h] of viewports) {
      sizes[w] = { width: 230, height: 160, overflow: 0, green: true };
      fs.writeFileSync(
        path.join(dir, '截图', id + '-' + w + '.png'),
        image(w, h),
      );
    }
    return {
      caseId: c.id,
      version: p.version,
      round: 1,
      reply: '示例卡片',
      input,
      group,
      conversation: 'chat-' + group,
      id,
      run: 'run' + i,
      sizes,
    };
  });
  mutate(steps, review, dir);
  fs.writeFileSync(path.join(dir, 'steps.json'), JSON.stringify(steps));
  fs.writeFileSync(
    path.join(dir, 'review.json'),
    JSON.stringify({ [c.id]: review }),
  );
  return verify(p, dir);
}
test('A→B→B→A 双端取证与报告链接', (t) => {
  const r = fixture(t);
  assert.deepEqual(r.errors, []);
  assert.equal(r.markdown.match(/\.png/g).length, 8);
});
for (const [title, change] of Object.entries({
  跨会话串话: (s) => (s[1].conversation = s[0].conversation),
  上下文丢失: (s, r) => (r.context = false),
  问法被替换: (s) => (s[0].input = '改写'),
  漏发原话: (s) => s.splice(1, 1),
  颠倒追问: (s) => s.reverse(),
  错误版本: (s) => (s[0].version = '旧版'),
  重复请求: (s) => (s[1].run = s[0].run),
  缺手机截图: (s, r, d) =>
    fs.unlinkSync(path.join(d, '截图', s[0].id + '-390.png')),
  长卡缺图: (s) => (s[0].sizes[390].topClipped = true),
  按钮溢出: (s) => (s[0].sizes[1440].overflow = 4),
  回执图标异色: (s) => (s[0].sizes[390].green = false),
  无核对记录: (s, r) => (r.evidence = null),
  误操作: (s, r) => (r.rightTarget = false),
  未确认: (s, r) => (r.confirmed = false),
  越权: (s, r) => (r.permission = false),
  重写: (s, r) => (r.noDuplicate = false),
  漏计用量: (s, r) => (r.usage = false),
  改写冒充首问成功: (s, r) => (r.outcome = '改写成功'),
  阻塞: (s, r) => (r.outcome = '阻塞'),
}))
  test('拦截' + title, (t) => assert(fixture(t, change).errors.length > 0));

// Exercise the browser recorder end to end without contacting a tenant or provider.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { plan } = require('./catalog.cjs');
const { verify } = require('./verify.cjs');
const staff = require('./组织员工卡片.json');
const selection = plan('ORG-02,CTX-08');
const conversations = new Map();
let seq = 0,
  confirmed = 0;
const server = http.createServer(async (req, res) => {
  const parts = [];
  for await (const chunk of req) parts.push(chunk);
  const data = JSON.parse(Buffer.concat(parts).toString() || '{}');
  const url = req.url.split('?')[0],
    post = req.method === 'POST';
  const ok = (v) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ code: 0, data: v }));
  };
  if (['/api/auth/login', '/api/auth/current'].includes(url))
    return ok({
      id: 8,
      name: '隔离测试员',
      companyId: 2,
      companyName: '广州分部',
      roles: ['COMPANY_ADMIN'],
      permissions: [],
      mustChangePassword: false,
    });
  if (url.endsWith('/feishu-reminders')) return ok(false);
  if (url.endsWith('/conversations')) {
    if (!post)
      return ok(
        [...conversations.keys()].map((id) => ({
          id,
          title: '测试 ' + id,
          updatedAt: new Date().toISOString(),
        })),
      );
    const id = 'demo' + (conversations.size + 1);
    conversations.set(id, []);
    return ok({ id });
  }
  function msg(cid, role, card) {
    const m = {
      id: 'm' + ++seq,
      role,
      conversationId: cid,
      taskId: 'task-' + cid,
      revision: 1,
      schemaVersion: 1,
      createdAt: new Date().toISOString(),
      actions: [],
      ...card,
    };
    conversations.get(cid).push(m);
    return m;
  }
  const text = (text) => ({
    blocks: [{ type: 'text', text, id: 'text', fallback: text }],
  });
  if (url.endsWith('/messages')) {
    const id = url.split('/').at(-2);
    if (!post)
      return ok({
        messages: conversations.get(id),
        activeRunId: null,
        lastEventId: null,
      });
    msg(id, 'user', text(data.text));
    const card =
      id === 'demo1'
        ? seq === 1
          ? staff.ORG02
          : staff.ORG03
        : text('录制自检，仅回显所用会话 ' + id);
    const m = msg(id, 'assistant', card);
    return ok({ runId: 'run' + seq, taskId: m.taskId });
  }
  if (
    url.endsWith('/actions') &&
    post &&
    data.actionId === 'confirm' &&
    data.handle === 'test-confirm'
  ) {
    confirmed++;
    return ok(msg('demo1', 'assistant', staff.ORG04));
  }
  res.writeHead(404);
  res.end();
});
async function main() {
  const out = process.env.AI_OUTPUT;
  if (!out || (fs.existsSync(out) && fs.readdirSync(out).length))
    throw Error('指定新的 AI_OUTPUT 目录');
  fs.mkdirSync(out, { recursive: true });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = {
    ...process.env,
    AI_LOCAL_PORT: String(server.address().port),
    AI_ROUND: '1',
    AI_TEST_ISOLATED: 'yes',
    AI_TEST_PASSWORD: 'fixture',
    AI_TEST_ACCOUNT: 'demo',
    AI_TEST_COMPANY: '广州分部',
  };
  const commands = [
    [
      [
        'ORG-02',
        1,
        2,
        { confirm: '确认调岗', match: ['陈晨', '9901', '采购组', '验收岗位2'] },
      ],
      ['CTX-08', 1, 2],
    ],
    [['CTX-08', 3, 4]],
  ];
  for (const batch of commands) {
    const child = spawn(process.execPath, [path.join(__dirname, 'live.cjs')], {
      env: { ...base, AI_COMMANDS: JSON.stringify(batch) },
      stdio: 'inherit',
    });
    const status = await new Promise((resolve, reject) =>
      child.on('error', reject).on('exit', resolve),
    );
    assert.equal(status, 0);
  }
  assert.equal(confirmed, 1);
  assert.deepEqual(
    [...conversations.values()].map(
      (v) => v.filter((m) => m.role === 'user').length,
    ),
    [2, 2, 2],
  );
  const steps = JSON.parse(fs.readFileSync(path.join(out, 'steps.json')));
  assert.equal(steps.length, 8);
  assert(steps[3].reply.includes('已完成'));
  const reviews = Object.fromEntries(
    selection.rows.map((x) => [x.id, x.review]),
  );
  fs.writeFileSync(
    path.join(out, 'review.json'),
    JSON.stringify(reviews, null, 2),
  );
  const { errors } = verify(selection, out);
  assert(errors.some((s) => s.includes('缺数据证据')));
  assert.deepEqual(
    errors.filter((s) => !/未审|缺数据证据|低于/.test(s)),
    [],
  );
  console.log(
    '录制自检通过，跨进程恢复、二次确认、双端截图正常。空白业务审核已按预期拦截。',
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());

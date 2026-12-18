const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { plan } = require('./catalog.cjs');
const { verify } = require('./verify.cjs');
const [command, suite = 'L1', scope] = process.argv.slice(2);
const env = process.env;
const root = path.resolve(__dirname, '../..');
const output = () => {
  if (!env.AI_OUTPUT) throw Error('需指定独立 AI_OUTPUT 目录');
  return path.resolve(env.AI_OUTPUT);
};
const script = (file) => path.join(__dirname, file);
const json = (o) => JSON.stringify(o, null, 2) + '\n';
function run(exe, args) {
  const r = spawnSync(exe, args, { stdio: 'inherit', env, cwd: root });
  if (r.error) throw r.error;
  process.exitCode = r.status ?? 1;
}
function main() {
  if (command === 'rehearse')
    return run(process.execPath, [script('rehearse.cjs')]);
  if (command === 'check')
    return run(process.execPath, ['--test', script('suite.test.cjs')]);
  if (command === 'history')
    return run('python3', [script('history.py'), ...process.argv.slice(3)]);
  if (command === 'list')
    return run(process.execPath, [
      script('list.cjs'),
      ...process.argv.slice(3),
    ]);
  if (command === 'ui' || command === 'isolated') {
    const out = output();
    env.AI_INTERACTION_PROOF = path.join(out, '交互');
    const args = ['exec', 'playwright', 'test', 'ai-interactions'];
    if (command === 'ui') args.push('-g', 'UI-');
    else {
      const fixtures = path.resolve(
        env.AI_FIXTURE_DIR ||
          path.join(root, '../xinhe-nexus/xinhe-management/target/ai269'),
      );
      for (const [key, file] of Object.entries({
        AI_USAGE_FIXTURE: 'usage',
        AI_CARD_FIXTURES: 'fixtures',
        AI_LEGACY_FIXTURES: 'legacy',
        AI_OA_FIXTURES: 'oa',
        AI_EXPANSION_FIXTURES: 'expansion',
        AI_METER: 'meter',
        AI_STAFF: 'staff',
      })) {
        const src = path.join(fixtures, file + '.json');
        if (!fs.existsSync(src)) throw Error('请先生成本次后端隔离样本 ' + src);
        const data = JSON.parse(fs.readFileSync(src, 'utf8'));
        if (
          !Object.keys(data).length ||
          (file === 'meter' && data.length !== 6) ||
          (file === 'staff' && Object.keys(data).length !== 17)
        )
          throw Error('隔离样本不完整 ' + file);
        env[key] = src;
      }
      for (const key of [
        'AI_HISTORY_SCREENSHOTS',
        'AI_CARD_PROOF',
        'AI_OA_PROOF',
        'AI_EXPANSION_PROOF',
        'USAGE_SHOTS',
      ])
        env[key] = path.join(out, key);
      args.push(
        'ai-cards',
        'ai-workbench',
        'ai-usage',
        'account-menu',
        'crm-daily-plan-items',
      );
    }
    return run('pnpm', [
      ...args,
      '--fully-parallel',
      '--workers=3',
      '--output=' + path.join(out, 'playwright'),
    ]);
  }
  if (!['plan', 'init', 'verify', 'live'].includes(command))
    throw Error(
      '可用命令 check | rehearse | list | history | ui | isolated | plan/init/live/verify L1、L2 模块、L3、L4 等',
    );
  const selection = plan(suite, scope);
  if (command === 'plan') return process.stdout.write(json(selection));
  if (!selection.rounds) throw Error('界面及监控请执行 ui 或 isolated');
  const dir = output(),
    file = path.join(dir, 'plan.json');
  function roundDir(round) {
    return selection.rounds === 1 ? dir : path.join(dir, 'round-' + round);
  }
  if (command === 'init') {
    fs.mkdirSync(dir, { recursive: true });
    if (fs.readdirSync(dir).length) throw Error('请使用全新目录');
    fs.writeFileSync(file, json(selection), { flag: 'wx' });
    for (let r = 1; r <= selection.rounds; r++) {
      fs.mkdirSync(roundDir(r), { recursive: true });
      fs.writeFileSync(
        path.join(roundDir(r), 'review.json'),
        json(Object.fromEntries(selection.rows.map((c) => [c.id, c.review]))),
        { flag: 'wx' },
      );
    }
    return;
  }
  if (fs.readFileSync(file, 'utf8') !== json(selection))
    throw Error('执行计划或版本变化，请保留原目录并重新初始化');
  if (command === 'verify') {
    const result = verify(selection, dir);
    fs.writeFileSync(path.join(dir, '验收报告.md'), result.markdown);
    console.log(
      result.metrics,
      result.outcomes,
      '问题数',
      result.errors.length,
    );
    if (result.errors.length) process.exitCode = 1;
    return;
  }
  const r = Number(env.AI_ROUND || 1);
  if (!Number.isInteger(r) || r < 1 || r > selection.rounds)
    throw Error('无效轮次');
  env.AI_OUTPUT = roundDir(r);
  const commands = JSON.parse(env.AI_COMMANDS || '[]');
  if (!commands.length) throw Error('请指定已核对步骤 AI_COMMANDS');
  for (const [id, ...ops] of commands) {
    const c = selection.rows.find((c) => c.id === id);
    if (
      !c ||
      !ops.length ||
      ops.some((o) => typeof o === 'number' && !c.current[o - 1])
    )
      throw Error('不在当前计划或问题编号无效 ' + id);
  }
  run(process.execPath, [script('live.cjs')]);
}
main();

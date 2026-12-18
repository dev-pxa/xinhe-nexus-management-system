const fs = require('node:fs');
const path = require('node:path');
const { viewports } = require('./catalog.cjs');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
function png(file, width, height) {
  if (!fs.existsSync(file)) return false;
  const b = fs.readFileSync(file);
  let offset = 8,
    hasPixels = false;
  while (offset + 12 <= b.length) {
    const n = b.readUInt32BE(offset),
      next = offset + n + 12;
    if (
      next > b.length ||
      require('node:zlib').crc32(b.subarray(offset + 4, next - 4)) !==
        b.readUInt32BE(next - 4)
    )
      return false;
    if (b.toString('ascii', offset + 4, offset + 8) === 'IDAT' && n > 0)
      hasPixels = true;
    offset = next;
  }
  return (
    offset === b.length &&
    hasPixels &&
    b.toString('ascii', 12, 16) === 'IHDR' &&
    b.length > 45 &&
    b.toString('hex', 0, 8) === '89504e470d0a1a0a' &&
    b.toString('ascii', b.length - 8, b.length - 4) === 'IEND' &&
    (!width || (b.readUInt32BE(16) === width && b.readUInt32BE(20) === height))
  );
}
function verify(plan, dir) {
  if (!plan.rounds) throw Error('UI 和 MON 由隔离套件验收');
  const errors = [],
    links = [],
    outcomes = {},
    metrics = {},
    runs = new Set(),
    sessions = new Set(),
    included = new Set(plan.rows.map((x) => x.id));
  const report = [
    '# ' + plan.key + '　办理回归',
    '',
    plan.version +
      ' · ' +
      plan.model +
      ' · 每轮 ' +
      plan.groups +
      ' 组 · ' +
      plan.rounds +
      ' 轮',
    '',
  ];
  const add = (k, v) => {
    const m = (metrics[k] ??= { pass: 0, count: 0 });
    m.count++;
    if (v === true) m.pass++;
  };
  for (let round = 1; round <= plan.rounds; round++) {
    const prefix = plan.rounds > 1 ? 'round-' + round + '/' : '';
    const get = (file) => {
      const source = path.join(dir, prefix, file);
      if (!fs.existsSync(source)) {
        errors.push('缺少 ' + prefix + file);
        return file === 'steps.json' ? [] : {};
      }
      return read(source);
    };
    const trace = get('steps.json'),
      reviews = get('review.json');
    const mapping = new Map(),
      ids = new Set(),
      actual = new Map();
    let previous = -1;
    for (const s of trace) {
      if (
        !included.has(s.caseId) ||
        s.version !== plan.version ||
        s.round !== round ||
        typeof s.id !== 'string' ||
        !s.id.startsWith(s.caseId + '-') ||
        !/^[A-Z0-9-]+$/.test(s.id) ||
        ids.has(s.id)
      ) {
        errors.push('无效步骤或版本 ' + s.caseId);
        continue;
      }
      ids.add(s.id);
      const steps = actual.get(s.caseId) ?? [];
      steps.push(s);
      actual.set(s.caseId, steps);
      if (s.run) {
        if (runs.has(s.run)) errors.push(s.id + ' 重复轮次');
        runs.add(s.run);
      }
      if (!s.conversation || !s.group || !s.input || !s.reply || s.error)
        errors.push(s.id + ' 回包不完整或请求失败');
      if (!mapping.has(s.group)) {
        if (sessions.has(s.conversation)) errors.push(s.id + ' 跨组或跨轮串话');
        mapping.set(s.group, s.conversation);
        sessions.add(s.conversation);
      }
      if (mapping.get(s.group) !== s.conversation)
        errors.push(s.id + ' 意外换会话');
      const screenshots = [];
      for (const [w, h] of viewports) {
        const m = s.sizes?.[w];
        if (
          !m ||
          !(m.width > 0 && m.height > 0 && m.overflow <= 0) ||
          m.green === false
        )
          errors.push(s.id + ' 布局 ' + w);
        for (const suffix of m?.topClipped ? ['', '-full'] : ['']) {
          const file = prefix + '截图/' + s.id + '-' + w + suffix + '.png';
          if (!png(path.join(dir, file), suffix ? 0 : w, h))
            errors.push(file + ' 缺图或尺寸不符');
          else
            screenshots.push(
              '[' + w + (suffix ? ' 长卡' : '') + '](' + file + ')',
            );
        }
      }
      links.push(
        '| ' + round + ' | ' + s.id + ' | ' + screenshots.join(' · ') + ' |',
      );
    }
    report.push(
      '## 第 ' + round + ' 轮',
      '',
      '| 编号 | 场景 | 结论 | 数据依据 |',
      '|---|---|---|---|',
    );
    for (const c of plan.rows) {
      const steps = actual.get(c.id) ?? [],
        q = steps.filter((s) => s.run);
      const review = reviews[c.id] || {};
      const index = trace.indexOf(steps[0]);
      if (index <= previous) errors.push(c.id + ' 未执行或顺序错误');
      if (steps.length) previous = trace.indexOf(steps.at(-1));
      if (c.steps && steps.length < c.steps.length)
        errors.push(c.id + ' 缺少原始操作步骤');
      let pos = 0;
      for (const s of steps) {
        if (!c.turns.some((t) => t.group === s.group))
          errors.push(s.id + ' 会话路由错误');
      }
      for (const t of c.turns) {
        while (pos < q.length && q[pos].input !== t.input) pos++;
        if (!q[pos] || q[pos].group !== t.group)
          errors.push(c.id + ' 缺原话或路由不符 ' + t.input.slice(0, 8));
        pos++;
      }
      if (
        q[0]?.input !== c.current[0] ||
        (q.length > c.current.length && review.outcome === '直接成功')
      )
        errors.push(c.id + ' 补救不能代替首问');
      const ok = ['直接成功', '补充成功', '纠正成功', '改写成功'];
      const category = [...ok, '失败', '阻塞'].includes(review.outcome)
        ? review.outcome
        : '未审';
      outcomes[category] = (outcomes[category] || 0) + 1;
      if (!ok.includes(category)) errors.push(c.id + ' ' + category);
      if (
        ['纠正成功', '改写成功'].includes(category) &&
        review.firstIntent !== false
      )
        errors.push(c.id + ' 首问结果与补救冲突');
      for (const key of Object.keys(c.review)) {
        if (key === 'outcome' || key === 'evidence') continue;
        add(key, review[key]);
        if (
          typeof review[key] !== 'boolean' ||
          (!review[key] && !['firstIntent', 'context'].includes(key))
        )
          errors.push(c.id + ' ' + key + ' 未通过或未审');
      }
      const ev = review.evidence;
      const valid =
        typeof ev === 'string' &&
        /^[\w.\u4e00-\u9fa5/-]+$/.test(ev) &&
        !ev.includes('..') &&
        !path.isAbsolute(ev) &&
        !ev.startsWith('截图/') &&
        !['review.json', 'steps.json'].includes(ev) &&
        fs.statSync(path.join(dir, prefix, ev), { throwIfNoEntry: false })
          ?.size > 0 &&
        fs.statSync(path.join(dir, prefix, ev)).isFile();
      if (!valid) errors.push(c.id + ' 缺数据证据');
      report.push(
        '| ' +
          c.id +
          ' | ' +
          c.title +
          ' | ' +
          category +
          ' | ' +
          (valid ? '[核对记录](' + prefix + ev + ')' : '待补') +
          ' |',
      );
    }
    report.push('');
  }
  for (const [k, m] of Object.entries(metrics)) {
    const target = { firstIntent: 95, context: 98 }[k] ?? 100;
    if (m.pass * 100 < target * m.count)
      errors.push(k + ' 低于 ' + target + '%');
  }
  const names = {
    firstIntent: '首次意图',
    context: '上下文继承',
    business: '办理正确',
    db: '数据库核对',
    permission: '权限',
    confirmed: '确认保护',
    ui: '双端界面',
    rightTarget: '操作对象',
    noDuplicate: '无重复',
    usage: '用量与费用',
  };
  const summary = Object.entries(metrics).map(
    ([k, v]) =>
      '- ' +
      names[k] +
      '　' +
      v.pass +
      ' / ' +
      v.count +
      '　' +
      ((100 * v.pass) / v.count).toFixed(2) +
      '%',
  );
  report.splice(
    4,
    0,
    errors.length ? '**未通过**' : '**通过**',
    '',
    ...summary,
    '',
    ...Object.entries(outcomes).map(([k, n]) => '- ' + k + '　' + n),
    '',
    '## 待处理',
    '',
    ...(errors.length ? errors.map((s) => '- ' + s) : ['无']),
    '',
  );
  report.push(
    '## 双端证据',
    '',
    '| 轮次 | 步骤 | 截图 |',
    '|---|---|---|',
    ...links,
    '',
  );
  return { errors, outcomes, metrics, markdown: report.join('\n') };
}
module.exports = { verify };

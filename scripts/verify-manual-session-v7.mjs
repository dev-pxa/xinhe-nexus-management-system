// 在前端项目根目录运行 node scripts/verify-manual-session-v7.mjs。
import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const chapters = [
  '系统使用操作手册大纲',
  '系统简介',
  '登录与账号基础操作',
  '系统管理',
  'OA协同办公',
  'CRM客户销售',
  '审核中心',
];
const links = [],
  headings = new Map(),
  images = [];
const content = [];
for (const [index, title] of chapters.entries()) {
  const file = title + '.md',
    md = await readFile(file, 'utf8');
  content.push(md);
  assert.equal((md.match(/^# /gm) || []).length, 1, file);
  assert(
    !/TODO|待补截图|占位截图|全部归属|团队计划查看权限|上述五类事项/.test(md),
    file,
  );
  const anchors = new Set(),
    numbers = new Set();
  let level = 0;
  for (const [, h, name] of md.matchAll(/^(#+) (.+)$/gm)) {
    assert(h.length <= level + 1, file + ' / ' + name);
    level = h.length;
    anchors.add(
      name
        .toLowerCase()
        .replace(/[^\p{Letter}\p{Number} _-]/gu, '')
        .replaceAll(' ', '-'),
    );
    const n = name.match(/^(\d+(?:\.\d+)+) /)?.[1];
    if (n) {
      assert(!numbers.has(n), file + ' / ' + n);
      if (index) assert(n.startsWith(index + '.'), file + ' / ' + n);
      numbers.add(n);
    }
  }
  headings.set(file, anchors);
  for (const block of md.trim().split(/\n\s*\n/)) {
    const lines = block.split('\n');
    if (block.startsWith('|')) {
      assert(
        lines.length >= 3 && /^\|[ :|-]+\|$/.test(lines[1]),
        file + lines[0],
      );
      for (const line of lines)
        assert.equal(
          line.split('|').length,
          lines[0].split('|').length,
          file + line,
        );
    }
    if (/^\d+\. /.test(block))
      for (const [i, line] of lines
        .filter((item) => !item.startsWith(' '))
        .entries())
        assert(line.startsWith(i + 1 + '. '), file + line);
  }
  for (const [, image, alt, link] of md.matchAll(
    /(!?)\[([^\]]*)\]\(([^)]+)\)/g,
  )) {
    if (/^https?:/.test(link)) continue;
    const [target, anchor] = link.split('#'),
      local = path.normalize(target || file);
    await stat(local);
    if (anchor) links.push([local, anchor]);
    if (image) {
      assert(alt && !/dom-source/.test(local), local);
      images.push(local);
    }
  }
}
for (const [file, anchor] of links)
  assert(headings.get(file)?.has(anchor), file + '#' + anchor);
const manifest = JSON.parse(
  await readFile('docs/images/manual-session-v7-manifest.json', 'utf8'),
);
assert.equal(manifest.length, 38);
for (const { name, file, raw, viewport, notes } of manifest) {
  assert(notes.length >= 2 && notes.length <= 4, name);
  if (name.startsWith('mobile-')) assert.equal(viewport.width, 390);
  for (const p of [raw, file]) {
    const buf = await readFile(p);
    assert.equal(buf.toString('hex', 0, 8), '89504e470d0a1a0a', p);
    assert.equal(
      buf.readUInt32BE(16),
      viewport.width + (p === raw ? 0 : 318),
      p,
    );
    assert.equal(buf.readUInt32BE(20), viewport.height, p);
  }
  assert(images.includes(file), file);
}
for (const [dir, count] of Object.entries({
  'dom-v7': 29,
  'mobile-v7': 9,
  'diagrams-v7': 6,
  'feishu-v7': 2,
})) {
  const folder = 'docs/images/' + dir;
  const png = (await readdir(folder)).filter((f) => f.endsWith('.png'));
  assert.equal(png.length, count, folder);
  for (const file of png) assert(images.includes(folder + '/' + file), file);
}
for (const [i, phrases] of [
  [2, ['请先修改初始密码', '当前公司无权执行此操作']],
  [3, ['确认移除', '普通员工在同一家公司', '负责人岗位']],
  [
    4,
    [
      '确认保存并启用',
      '确认关闭打卡范围',
      '立即打卡',
      '每次都在范围内',
      '自动判定',
      '管理员补录',
    ],
  ],
  [5, ['全部可见', '只看本人', '查看该计划', '通过并同步 ERP']],
  [6, ['ERP 销售订单', '第一份成功提交的决定生效', '总金额', '¥0.00', '或签']],
]) {
  for (const s of phrases)
    assert(content[i].includes(s), chapters[i] + ' / ' + s);
}
const v7 = images.filter((p) => p.includes('-v7/'));
console.log({
  manuals: content.length,
  anchors: links.length,
  images: images.length,
  unique: new Set(images).size,
  v7: v7.length,
  v7Unique: new Set(v7).size,
  screens: manifest.length,
  markers: manifest.reduce((n, m) => n + m.notes.length, 0),
});

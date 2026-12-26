// 从结构化步骤排版流程图。卡片文字对应 FeishuApprovalSender.copy 的演示数据。
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
const flows = {
  'expense-input': [
    '我的报销',
    '金额可以稍后填，提交前逐条核对',
    [
      ['新增条目', '选择费用类型', '金额框默认留空', '顶部合计可以是 ¥0.00'],
      [
        '先上传发票',
        '新条目会先自动暂存',
        '上传时可继续填金额',
        '完成后再保存最新修改',
      ],
      [
        '先填写金额',
        '输入实际费用',
        '上传对应发票或附件',
        '还有费用就再新增条目',
      ],
      ['提交前检查', '日期、地点齐全，每条金额都大于 0 吗？'],
      ['未填或为 0', '按提示返回对应条目补填', '再检查全部明细'],
      ['已填完整', '核对合计和整单抄送名单', '点「提交」进入审核'],
    ],
    '暂存只保存草稿，不会发起审核或发送抄送。',
  ],
  'cc-detail': [
    '终审抄送',
    '从选择同事到只读查看',
    [
      ['申请人', '选择抄送人', '按姓名或部门勾选同事', '确认选择后提交申请'],
      ['审核中', '等待最终决定', '初审通过仍需终审时', '暂不发送抄送'],
      ['已结束', '核对最终结果', '直接终审与单级办结', '都看整张申请的结果'],
      ['发送条件', '最终通过、已选收件人、公司已开启提醒'],
      ['驳回或撤回', '不向同事发送抄送', '重提时复核本轮名单'],
      ['符合发送条件', '逐人检查任职与飞书绑定', '有效收件人点「查看详情」'],
    ],
    '本人登录后只读查看。不能编辑、审批或打开附件，转发不授予权限。',
  ],
};
const style = `*{box-sizing:border-box}body{margin:0;font:21px/1.55 'PingFang SC',sans-serif;color:#1c354f}main{padding:36px 42px 32px;background:#f5f8fc;width:1120px}h1{margin:0 0 25px;font-size:35px;line-height:1.35;letter-spacing:1px}small{display:block;font-size:17px;color:#1e609e;font-weight:600;letter-spacing:2px;margin-bottom:5px}.row{display:flex;align-items:stretch;gap:36px}section{position:relative;flex:1;background:white;border-radius:13px;border:1px solid #d4e0f0;padding:18px 20px}b{display:block;color:#185698;font-size:19px}strong{display:block;font-weight:600;font-size:23px;margin-top:4px}p{margin:5px 0 0;color:#485e77;font-size:19px}i{position:absolute;right:-36px;top:39%;width:36px;text-align:center;font:26px system-ui;color:#5080af}.or{font-size:16px;top:45%;font-weight:bold}.check{background:#e0ecfc;display:flex;justify-content:center;align-items:center;gap:30px;border-radius:11px;padding:14px 10px;font-weight:600}.arr{font:24px/34px system-ui;color:#467db1;display:flex;justify-content:space-around}.green,.red{display:flex;align-items:center;gap:22px}.green{background:#e2f6ed;border-color:#b3e4cb}.red{background:#fff0e9;border-color:#f6d2bd}.red b{color:#a34524}.green b{color:#116a48}.green p,.red p{margin:0;color:#233c50}footer{margin-top:22px;color:#415971;font-size:19px;padding-left:16px;border-left:4px solid #3077c1}table{width:100%;border-spacing:0;background:white;overflow:hidden;border-radius:12px;font-size:20px}th,td{text-align:left;padding:16px 18px;border-bottom:1px solid #e2eaf3}th{background:#1b4c83;color:white;font-weight:500}td:first-child{font-weight:600}td.y{color:#116a48;background:#def6eb;font-weight:600}td.n{color:#99501e;background:#fff5eb}.card{width:510px;background:#f1f5fa;padding:24px}.card section{padding:0;overflow:hidden;margin-top:14px}.card header{background:#dcf4e8;color:#126947;padding:16px 20px;font-weight:600;font-size:22px}.card p{margin:20px;color:#182a3e;font-size:18px}.card div{background:#2261db;color:white;text-align:center;margin:22px 20px;padding:10px;border-radius:8px;font-size:18px}`;
const out = 'docs/images/';
for (const dir of ['diagrams-v8', 'feishu-v8'])
  await mkdir(out + dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({
    deviceScaleFactor: 1.5,
    viewport: { width: 1160, height: 920 },
  });
  async function save(file, body) {
    await page.setContent(
      '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>' +
        style +
        '</style>' +
        body +
        '</html>',
    );
    await page.evaluate(() => document.fonts.ready);
    await page.locator('main').screenshot({ path: out + file + '.png' });
  }
  for (const [name, [topic, title, rows, hint]] of Object.entries(flows)) {
    const [a, b, c, d, e, f] = rows;
    const box = (r, more) =>
      '<section><b>' +
      r[0] +
      '</b><strong>' +
      r[1] +
      '</strong><p>' +
      r.slice(2).join('<br>') +
      '</p>' +
      more +
      '</section>';
    const end = (r, cl) =>
      '<section class="' +
      cl +
      '"><b>' +
      r[0] +
      '</b><p>' +
      r.slice(1).join('<br>') +
      '</p></section>';
    await save(
      'diagrams-v8/' + name,
      '<main><small>' +
        topic +
        '</small><h1>' +
        title +
        '</h1><div class="row">' +
        box(a, '<i>→</i>') +
        box(b, name === 'cc-detail' ? '<i>→</i>' : '<i class="or">或</i>') +
        box(c, '') +
        '</div><div class="arr">↓</div><div class="check"><b>' +
        d[0] +
        '</b>' +
        d[1] +
        '</div><div class="arr"><span>↓</span><span>↓</span></div><div class="row">' +
        end(e, 'red') +
        end(f, 'green') +
        '</div><footer>' +
        hint +
        '</footer></main>',
    );
  }
  const lane = (a, b, c, tone = '') =>
    '<div class="lane ' +
    tone +
    '"><b>' +
    a +
    '</b><em>→</em><span>' +
    b +
    '</span><em>→</em><span>' +
    c +
    '</span></div>';
  const lanes =
    '<style>.lane{display:grid;grid-template-columns:225px 40px 1fr 40px 1.1fr;align-items:center;border:1px solid #dde7f0;background:white;border-radius:10px;margin-top:10px;padding:15px 18px;gap:5px}.lane b{font-size:21px}.lane em{font:24px system-ui;color:#467db1;text-align:center}.pass{background:#e0f6ec;border-color:#b8e2cc}.pass b{color:#126b49}.stop{background:#fff0e8;border-color:#f9d5c2}.stop b{color:#a0432c}.lane span{font-size:20px}.check{margin-top:12px}.split{text-align:center;color:#467db1;font:26px/1.4 system-ui}</style>';
  await save(
    'diagrams-v8/reminder-flow',
    lanes +
      '<main><small>飞书审核提醒</small><h1>一张申请会通知谁？</h1>' +
      lane('提交申请', '当前审核人收到待审卡', '点「去审核」核对原单') +
      lane('申请人点「催一下」', '当前审核人收到催办卡', '继续处理同一张单') +
      '<div class="split">↓</div><div class="check">审核人作出决定后，按整张申请的状态分流</div>' +
      lane('初审通过，仍待终审', '终审人收到待审卡', '等待终审，暂不抄送') +
      lane(
        '整张申请最终通过',
        '申请人点「查看申请」',
        '抄送人点「查看详情」',
        'pass',
      ) +
      lane(
        '任一节点驳回',
        '申请人点「查看申请」',
        '查看驳回意见，不发抄送',
        'stop',
      ) +
      '<footer>公司开启提醒后，只有最终通过才会通知本轮选定的抄送人。两类结果消息分别发送。</footer></main>',
  );
  await save(
    'diagrams-v8/troubleshooting',
    lanes +
      '<main><small>消息排查</small><h1>没有收到飞书提醒，先查哪一步？</h1>' +
      '<div class="check">先核对所属公司及提醒开关，再按未收到的消息类型检查</div>' +
      lane('待审或催办', '是否轮到这位审核人', '核对当前节点，待审时可催办') +
      lane('申请人结果', '是否已经通过或驳回', '查「申请人结果通知」') +
      lane(
        '终审抄送',
        '是否最终通过且名单中有此人',
        '核对有效任职与飞书绑定',
        'pass',
      ) +
      '<div class="split">↓</div><div class="check">打开「提醒记录」，逐人核对状态</div>' +
      lane('等待发送或重试', '稍候查看自动更新', '超时可刷新，刷新不会重发') +
      lane(
        '失败或结果待确认',
        '记录单号、收件人和时间',
        '交管理员核查，不重复提交',
        'stop',
      ) +
      '<footer>已发送表示飞书已受理，无法据此确认对方已读。没有记录入口时，请管理员协助。</footer></main>',
  );
  await save(
    'feishu-v8/cc-approved-card',
    '<main class="card"><small>飞书卡片示意　·　演示数据</small><section><header>【抄送】费用报销已通过</header><p>沈川的费用报销已通过终审，无需您处理。</p><p>所属公司　云舟科技（演示）<br>通过时间　2026-12-24 16:30</p><div>查看详情</div></section></main>',
  );
} finally {
  await browser.close();
}

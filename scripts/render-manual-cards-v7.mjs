// 按 FeishuApprovalSender.card 的字段制作静态教学示例，不调用飞书发送接口。
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
const out = 'docs/images/feishu-v7';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ deviceScaleFactor: 1.5 });
  const cards = {
    nudge: [
      'orange',
      '费用报销 · 催办提醒',
      '沈川提醒您处理这份费用报销，当前待初审。',
    ],
    sales: ['blue', '销售订单待审核', '沈川的销售订单已进入审核，请您处理。'],
    auto: ['blue', '费用报销待初审', '沈川的费用报销已进入初审，请您处理。'],
    approved: ['green', '费用报销已通过', '您的费用报销已完成审批。'],
    rejected: [
      'red',
      '费用报销已驳回',
      '您的费用报销在部门初审时已被驳回，请查看审批意见。',
    ],
  };
  for (const [name, examples] of Object.entries({
    'nudge-card': ['nudge', 'sales'],
    'card-examples': ['auto', 'approved', 'rejected'],
  })) {
    await page.setViewportSize({
      width: examples.length * 385 + 28,
      height: 425,
    });
    function render(k) {
      const [color, title, summary] = cards[k];
      const sales = k === 'sales',
        result = ['approved', 'rejected'].includes(k);
      const rows = [
        ['所属公司', '云舟科技（演示）'],
        sales ? ['单据编号', 'CRM-SO-00000018'] : ['报销单号', 'BX-202612-018'],
      ];
      if (!result) rows.push(['总金额', sales ? '¥2,400.00' : '¥186.00']);
      rows.push(
        result
          ? ['处理时间', '2026-12-24 11:20:00']
          : ['提交时间', '2026-12-24 10:20:00'],
      );
      return (
        '<section><header class="' +
        color +
        '">' +
        title +
        '</header><p>' +
        summary +
        '</p>' +
        rows
          .map(
            ([label, value]) => '<div><b>' + label + '</b>' + value + '</div>',
          )
          .join('') +
        '<footer>' +
        (result ? '查看申请' : '去审核') +
        '</footer></section>'
      );
    }
    await page.setContent(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
*{box-sizing:border-box}body{margin:0;background:#f0f4f9;font:16px/1.55 "PingFang SC",sans-serif;color:#1f2937;padding:20px 24px 24px}main{display:flex;gap:20px}aside{font-size:15px;letter-spacing:1px;color:#495e79;margin-bottom:13px}section{width:365px;height:340px;background:white;border:1px solid #dce4ef;border-radius:14px;overflow:hidden;display:flex;flex-direction:column}header{padding:12px 20px;font-weight:600;font-size:19px}.blue{background:#e0ebff;color:#1451b9}.red{background:#ffebeb;color:#a42937}.green{background:#ddf5e8;color:#117147}.orange{background:#fff0d9;color:#a24b03}p{margin:16px 20px 8px;min-height:50px}div{margin:2px 20px}b{display:inline-block;width:94px}footer{margin:auto 20px 19px;background:#215cdf;color:#fff;text-align:center;padding:8px;border-radius:7px}</style><aside>飞书卡片内容示意　·　演示数据</aside><main>${examples
      .map(render)
      .join('')}</main></html>`);
    await page.screenshot({ path: out + '/' + name + '.png', fullPage: true });
  }
} finally {
  await browser.close();
}

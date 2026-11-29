// 安装依赖后启动新版前端，设置 MANUAL_APP_URL 指向该地址，运行 node scripts/capture-manual-session-v4.mjs。
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { capture } from './capture-manual-session-v3.mjs';

const baseUrl = process.env.MANUAL_APP_URL || 'http://127.0.0.1:18384';
const sourceDir = 'docs/images/dom-source-v4';
const center = '/approval-center';
const companies = [
  { id: 1, name: '演示科技有限公司' },
  { id: 2, name: '演示商贸有限公司' },
];
const user = {
  id: 11,
  name: '演示经理',
  companyId: 1,
  companyName: companies[0].name,
  roles: ['COMPANY_ADMIN'],
  permissions: ['*'],
};
const inputs = [
  ['CORRECTION', 1, '林岚', 'PENDING'],
  ['EXPENSE', 2, '周宁', 'REVIEWING', 'BX-202611-008'],
  ['LEAVE', 1, '陆青', 'PENDING_FINAL'],
  ['PROFILE', 1, '许言', 'PENDING'],
  ['SALES', 1, '沈川', 'PENDING_APPROVAL', 'XS-202611-012'],
];
const rows = inputs.map(
  ([type, companyId, applicantName, node, documentNo], i) => ({
    id: i + 101,
    type,
    companyId,
    companyName: companies[companyId - 1].name,
    accountId: companyId === 2 ? 21 : 11,
    applicantName,
    node,
    documentNo,
    submittedAt: '2026-11-26T' + String(9 + i).padStart(2, '0') + ':15:00',
  }),
);
const details = {
  CORRECTION: {
    attendanceDate: '2026-11-25',
    requestedPunchTime: '2026-11-25T09:05:00',
    punchType: 'IN',
    locationAddress: '研发园区 · 客户服务中心',
    reason: '上午到客户现场培训，申请补录上班打卡。',
  },
  EXPENSE: {
    version: 3,
    applicantOrgName: '运营部',
    totalAmount: 186,
    items: [
      {
        id: 301,
        expenseCategory: 'TRANSPORT',
        expenseDate: '2026-11-25',
        expenseLocation: '杭州',
        amount: 186,
        remark: '客户现场培训往返交通费',
      },
    ],
    attachments: [
      {
        id: 401,
        itemId: 301,
        fileName: '培训交通凭证（示例）.pdf',
        contentType: 'application/pdf',
      },
    ],
    approvalNodes: [
      {
        id: 1,
        reviewerName: '运营主管',
        status: 'APPROVED',
        actedAt: '2026-11-26 10:30',
      },
      { id: 2, reviewerName: '演示经理', status: 'PENDING' },
    ],
  },
  LEAVE: {
    leaveType: 'PERSONAL',
    departmentName: '研发部',
    startDate: '2026-11-27',
    endDate: '2026-11-28',
    leaveDays: 1,
    reason: '因个人事务申请事假。',
    days: [
      { date: '2026-11-27', dayType: 'WORKDAY' },
      { date: '2026-11-28', dayType: 'PERSONAL_HOLIDAY' },
    ],
    applicantName: '陆青',
    submittedAt: '2026-11-26T11:15:00',
    status: 'PENDING_FINAL',
    managerName: '研发主管',
    managerActedAt: '2026-11-26T11:30:00',
    managerComment: '工作已完成交接。',
    finalReviewerName: '演示经理',
  },
  PROFILE: {
    beforeData: { address: '演示园区 A 区', emergencyContactRelation: '父亲' },
    afterData: { address: '演示园区 B 区', emergencyContactRelation: '母亲' },
  },
  SALES: {
    version: 2,
    customerName: '青禾培训中心（示例）',
    salespersonName: '沈川',
    phone: '—',
    shippingAddress: '演示园区 · 培训中心',
    totalAmount: 2400,
    remark: '培训室配套器材',
    lines: [
      {
        id: 1,
        productCode: 'CP-018',
        productName: '教学展示台',
        model: 'T2',
        specification: '标准款',
        quantity: 2,
        unitPrice: 1200,
        amount: 2400,
      },
    ],
  },
};
function pathFor(row) {
  return [row.companyId, row.accountId, row.type, row.id].join('/');
}
function detailUrl(type) {
  return center + '/' + pathFor(rows.find((r) => r.type === type));
}
async function installFixtures(page) {
  const pending = new Set(rows.map((r) => r.id));
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const { pathname, searchParams: q } = new URL(req.url());
    const ok = (data) => route.fulfill({ json: { code: 0, data } });
    if (pathname === '/api/auth/current') return ok(user);
    if (pathname === '/api/oa/attendance/leave-requests') return ok([]);
    if (pathname === '/api/approval-center/tasks') {
      const items = rows.filter(
        (r) =>
          pending.has(r.id) &&
          (!q.has('company') || String(r.companyId) === q.get('company')) &&
          (!q.has('type') || r.type === q.get('type')),
      );
      return ok({ items, total: items.length, companies });
    }
    for (const row of rows) {
      const endpoint = '/api/approval-center/tasks/' + pathFor(row);
      if (pathname === endpoint && pending.has(row.id))
        return ok({
          task: row,
          data: details[row.type],
          companyName: row.companyName,
        });
      if (
        pathname === endpoint + '/decision' &&
        req.method() === 'POST' &&
        row.type === 'EXPENSE' &&
        req.postDataJSON().approve &&
        pending.delete(row.id)
      )
        return ok(null);
    }
    return route.fulfill({
      status: 404,
      json: { code: 404, message: '演示接口未配置' },
    });
  });
}
const T = (page, text) => page.getByText(text, { exact: true });
const B = (page, name) =>
  page.getByRole(
    'button',
    /^[\u4e00-\u9fff]{2}$/.test(name)
      ? { name: new RegExp('^' + name[0] + '\\s*' + name[1] + '$') }
      : { name, exact: true },
  );
const field = (page, label) =>
  page.locator('.ant-descriptions-item').filter({
    has: page
      .locator('.ant-descriptions-item-label')
      .getByText(label, { exact: true }),
  });
const companyFilter = (p) =>
  p
    .locator('.approval-filters .ant-select')
    .filter({ has: p.getByRole('combobox', { name: '所属公司' }) });
const typeFilter = (p) =>
  p
    .locator('.approval-filters .ant-select')
    .filter({ has: p.getByRole('combobox', { name: '审核类型' }) });
const receiptRow = (p) => p.getByRole('row', { name: /BX-202611-008/ });
const scenarios = [
  [
    'approval-navigation',
    '/oa/approval/leave-requests',
    null,
    [
      [
        '审核人从一级菜单进入审核中心',
        (p) => p.getByRole('link', { name: /审核中心/ }),
      ],
      [
        '员工仍在 OA 内发起请假申请',
        (p) => p.getByRole('menuitem', { name: '请假申请', exact: true }),
      ],
      [
        '补打卡申请进度在这里查询',
        (p) => p.getByRole('menuitem', { name: '补打卡申请', exact: true }),
      ],
    ],
  ],
  [
    'approval-tasks',
    center,
    null,
    [
      ['查看账号当前登录的公司', (p) => B(p, '账号菜单')],
      ['按事项所属公司筛选', companyFilter],
      [
        '核对该笔报销所属的公司',
        (p) =>
          receiptRow(p).getByRole('cell', {
            name: companies[1].name,
            exact: true,
          }),
      ],
      [
        '从该行进入对应审核详情',
        (p) => receiptRow(p).getByRole('button', { name: '去审核' }),
      ],
    ],
  ],
  [
    'approval-correction',
    detailUrl('CORRECTION'),
    null,
    [
      ['核对员工申请的打卡时间', (p) => field(p, '申请打卡时间')],
      ['查看申请位置和补录原因', (p) => field(p, '申请原因')],
      [
        '不同意时在审核意见中填写原因',
        (p) => p.getByRole('textbox', { name: '审核意见' }),
      ],
    ],
  ],
  [
    'approval-expense',
    detailUrl('EXPENSE'),
    null,
    [
      ['核对事项所属公司', (p) => T(p, companies[1].name)],
      ['核对报销总额与费用明细', (p) => field(p, '报销总额')],
      ['点击凭证文件名可查看附件', (p) => B(p, '培训交通凭证（示例）.pdf')],
    ],
  ],
  [
    'approval-leave',
    detailUrl('LEAVE'),
    null,
    [
      ['核对假别和申请日期', (p) => field(p, '请假日期')],
      [
        '休息日单列显示，注意实际工作日天数',
        (p) =>
          p
            .getByRole('listitem')
            .filter({ has: p.locator('time[datetime="2026-11-28"]') }),
      ],
      [
        '核对本次轮到的审批人及前序意见',
        (p) => T(p, '直属上级初审 · 研发主管 · 已通过'),
      ],
    ],
    { tall: true },
  ],
  [
    'approval-profile',
    detailUrl('PROFILE'),
    null,
    [
      [
        '查看本次提交修改的档案字段',
        (p) => p.getByRole('row', { name: /居住地址/ }),
      ],
      [
        '逐项核对原值和新值后审核',
        (p) => p.getByRole('row', { name: /联系人关系/ }),
      ],
    ],
  ],
  [
    'approval-sales',
    detailUrl('SALES'),
    async (p) => {
      await B(p, '通过并同步 ERP').scrollIntoViewIfNeeded();
    },
    [
      ['核对商品数量、单价和小计', (p) => field(p, '小计')],
      [
        '填写本次订单审核意见',
        (p) => p.getByRole('textbox', { name: '审核意见' }),
      ],
      ['同意后通过并同步 ERP', (p) => B(p, '通过并同步 ERP')],
    ],
    { tall: true },
  ],
  [
    'approval-return',
    center + '?company=2',
    async (p) => {
      await B(p, '去审核').click();
      await B(p, '审核通过').click();
      await T(p, '没有匹配的审核事项').waitFor();
      await p.locator('.ant-message-notice').waitFor({ state: 'hidden' });
    },
    [
      ['提交后仍登录原公司', (p) => B(p, '账号菜单')],
      ['返回列表时保留乙公司筛选', companyFilter],
      ['本笔已移出待办，可清空筛选查看其他公司事项', (p) => B(p, '清空筛选')],
    ],
  ],
  [
    'approval-tasks',
    center,
    null,
    [
      ['点筛选可按公司、类型或日期查找', (p) => B(p, '筛选')],
      [
        '在报销卡片核对所属公司及申请人',
        (p) => T(p, '演示商贸有限公司 · 周宁'),
      ],
      [
        '点击进入报销审核详情',
        (p) =>
          p
            .locator('.approval-record')
            .filter({ hasText: 'BX-202611-008' })
            .getByRole('button', { name: '去审核' }),
      ],
    ],
    { mobile: true },
  ],
  [
    'approval-filters',
    center,
    async (p) => B(p, '筛选').click(),
    [
      ['选择要查看的任职公司', companyFilter],
      ['按审核类型进一步缩小范围', typeFilter],
      ['可选择申请日期的起点', (p) => p.getByPlaceholder('开始日期')],
    ],
    { mobile: true },
  ],
  [
    'approval-detail',
    detailUrl('CORRECTION'),
    async (p) => {
      await p
        .getByRole('textbox', { name: '审核意见' })
        .fill('请补充培训签到时间。');
      await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    },
    [
      [
        '写清需要申请人补充的内容',
        (p) => p.getByRole('textbox', { name: '审核意见' }),
      ],
      ['确认理由后点驳回', (p) => B(p, '驳回')],
      ['同意补录时点审核通过', (p) => B(p, '审核通过')],
    ],
    { mobile: true },
  ],
];

const browser = await chromium.launch();
const selected = new Set(process.argv.slice(2));
const manifest = [];
let failures = 0;
try {
  for (const dir of [sourceDir, 'docs/images/dom-v4', 'docs/images/mobile-v4'])
    await mkdir(dir, { recursive: true });
  for (const scenario of scenarios) {
    const mobile = !!scenario[4]?.mobile;
    const filename = (mobile ? 'mobile-' : '') + scenario[0];
    if (selected.size && !selected.has(filename)) continue;
    try {
      manifest.push(
        await capture(browser, scenario, mobile, {
          installFixtures,
          baseUrl,
          sourceDir,
          version: 'v4',
        }),
      );
    } catch (error) {
      failures++;
      console.error(filename, error.message);
    }
  }
  if (failures || manifest.length !== (selected.size || scenarios.length))
    throw Error('截图清单不完整');
  if (!selected.size)
    await writeFile(
      'docs/images/manual-session-v4-manifest.json',
      JSON.stringify(manifest, null, 2) + '\n',
    );
} finally {
  await browser.close();
}

// 在前端项目根目录运行 node scripts/capture-manual-session-v8.mjs。所有业务请求均在浏览器内拦截。
import { chromium } from '@playwright/test';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { capture } from './capture-manual-session-v3.mjs';
const baseUrl = process.env.MANUAL_APP_URL || 'http://127.0.0.1:18384';
const root = 'docs/images',
  sourceDir = root + '/dom-source-v8',
  dest = root + '/dom-v8';
const companyName = '云舟科技（演示）',
  department = '销售部';
const managers = ['林岚', '周宁', '陈阳'].map((name, i) => ({
  id: 11 + i,
  name,
}));
const names = managers.map((m) => m.name),
  group = names.join('、') + '（任一人审批）';
const member = { id: 16, name: '沈川', department };
const day = '2026-12-24',
  submittedAt = '2026-12-24T10:20:00',
  claimNo = 'BX-202612-018';
const point = { latitude: 31.23041, longitude: 121.4737 },
  site = {
    ...point,
    name: '上海总部',
    address: '上海市黄浦区人民广场',
    radius: 200,
    enabled: true,
  };
const range = (out = true) => ({
  rangeStatus: out ? 'OUTSIDE' : 'INSIDE',
  siteName: site.name,
  radiusM: 200,
  distanceM: out ? 620 : 36,
  rangeRevision: 2,
});
const correction = {
  id: 101,
  attendanceDate: day,
  requestedPunchTime: day + 'T08:50:00',
  punchType: 'NORMAL',
  locationAddress: '上海总部',
  reason: '到岗后漏打卡',
  status: 'APPROVED',
  reviewerName: '周宁',
  reviewedAt: day + 'T11:20:00',
  reviewComment: '已核实到岗时间',
  ...point,
};
const order = {
  version: 1,
  customerName: '青禾培训中心（示例）',
  salespersonName: member.name,
  phone: '—',
  shippingAddress: '演示园区培训中心',
  totalAmount: 2400,
  remark: '培训器材',
  lines: [
    {
      id: 1,
      productCode: 'CP-018',
      productName: '教学展示台',
      model: 'T2',
      specification: '标准款',
      unitPrice: 1200,
      quantity: 2,
      amount: 2400,
    },
  ],
};
const expense = {
  version: 1,
  claimNo,
  totalAmount: 186,
  applicantOrgName: department,
  items: [
    {
      id: 301,
      expenseCategory: 'TRANSPORT',
      expenseDate: day,
      expenseLocation: '上海',
      amount: 186,
      remark: '客户培训往返交通费',
    },
  ],
  attachments: [
    {
      id: 401,
      itemId: 301,
      fileName: '交通凭证（示例）.pdf',
      contentType: 'application/pdf',
    },
  ],
  approvalNodes: [
    {
      id: 1,
      approvalRound: 1,
      nodeType: 'DEPARTMENT_MANAGER',
      reviewerName: group,
      status: 'PENDING',
    },
    {
      id: 2,
      approvalRound: 1,
      nodeType: 'FINAL_APPROVER',
      reviewerName: '演示财务',
      status: 'PENDING',
    },
  ],
};
const leave = {
  id: 103,
  applicantName: member.name,
  departmentName: department,
  leaveType: 'PERSONAL',
  leaveDays: 1,
  reason: '办理个人事务',
  startDate: '2026-12-28',
  endDate: '2026-12-28',
  managerName: group,
  finalReviewerName: '演示管理员',
  status: 'PENDING_MANAGER',
  submittedAt,
  days: [{ date: '2026-12-28', dayType: 'WORKDAY' }],
};
const text = (v) => (p) =>
  p.getByText(v, { exact: typeof v === 'string' }).filter({ visible: true });
const btn = (v) => (p) =>
  p.getByRole('button', { name: v, exact: false }).filter({ visible: true });
const label = (v) => (p) =>
  p.getByLabel(v, { exact: true }).filter({ visible: true });
const css = (v) => (p) => p.locator(v).filter({ visible: true });
const wait = (ms) => (p) => p.waitForTimeout(ms);
const click = (loc) => (p) => loc(p).click();
const chain =
  (...fs) =>
  async (p) => {
    for (const f of fs) await f(p);
  };
let shots = [];
function add(key, path, prep, notes, opt = {}) {
  shots.push([key, path, prep, notes, { key, ...opt }]);
}
const mapWait = async (p) => {
  await p.locator('.leaflet-marker-icon').first().waitFor();
  await p.locator('.leaflet-tile-loaded').first().waitFor({ timeout: 16000 });
  await p.waitForTimeout(1300);
};
const apply = chain(click(btn('申请补打卡')), async (p) => {
  const m = p.getByRole('dialog', { name: '申请补打卡' });
  const dt = m.getByPlaceholder('请选择日期');
  await dt.fill(day + ' 08:50:00');
  await dt.press('Enter');
  await m.getByLabel('申请原因').fill('到岗后漏打卡');
  await m.getByText(/距中心 36 米/).waitFor();
  await mapWait(p);
  await m.locator('.ant-modal-body').evaluate((e) => (e.scrollTop = 0));
});

const people = ['吴晴', '陈晓', '刘源', '高远'].map((name, i) => ({
  id: 30 + i,
  name,
  department: ['销售部', '财务部', '行政部', '市场部'][i],
  bound: i !== 2,
}));
const ids = [30, 31],
  ccNames = people.slice(0, 2).map((p) => p.name),
  time = '2026-12-24 16:30:00';
const detailUrl = '/a/044e7522-65ca-4cea-a054-a5a0b54126a6';
const aiCard = {
  id: '12',
  role: 'assistant',
  taskId: 'cases',
  createdAt: day + 'T18:19:00+08:00',
  revision: 1,
  conversationId: 'cases',
  schemaVersion: 1,
  blocks: [
    {
      id: 'heading',
      type: 'heading',
      icon: 'approval',
      title: '核对请假申请',
      subtitle: '沈川',
    },
    {
      id: 'facts',
      type: 'facts',
      items: [
        ['抄送人', ccNames.join('、')],
        ['假种', '事假'],
        ['请假日期', '2026-12-28'],
        ['应出勤日', '1 天'],
        ['审批人', '林岚 → 演示管理员'],
        ['申请原因', '办理个人事务'],
      ].map(([label, value]) => ({ label, value })),
    },
    {
      id: 'actions',
      type: 'actions',
      actionIds: ['confirm', 'editCopies', 'cancel'],
    },
  ],
  actions: ['confirm', 'editCopies', 'cancel'].map((id, i) => ({
    id,
    label: ['确认提交', '修改抄送人', '取消'][i],
    kind: 'command',
    style: i ? 'secondary' : 'primary',
    formIds: [],
    handle: id,
    expiresAt: day + 'T18:49:00+08:00',
  })),
};
async function fixtures(p, s) {
  const approved = s.key === 'cc-history',
    enabled = s.key !== 'cc-disabled';
  await p.clock.install({ time: new Date(day + 'T18:20:00+08:00') });
  await p.context().grantPermissions(['geolocation']);
  await p.context().setGeolocation({ ...point, accuracy: 8 });
  await p.addInitScript(() => localStorage.setItem('xinhe.ai.16.1', 'cases'));
  await p.route('**/api/**', async (r) => {
    const path = new URL(r.request().url()).pathname.slice(5);
    const ok = (data) => r.fulfill({ json: { code: 0, data } });
    if (path === 'auth/current')
      return ok({
        ...member,
        ...(s.reader ? people[0] : {}),
        username: 'demo',
        companyName,
        companyId: 1,
        roles: ['COMPANY_USER'],
        permissions: [
          'crm:sales-order:create',
          'crm:sales-order:view',
          'crm:customer:view',
          'erp:sales-return:create',
          'erp:sales-order:view',
          'erp:fulfillment:view',
          'erp:sales-return:view',
        ],
      });
    if (path.startsWith('ai/'))
      return ok(
        path.endsWith('/conversations')
          ? [{ id: 'cases', title: '请假申请', updatedAt: aiCard.createdAt }]
          : { messages: [aiCard], activeRunId: null },
      );
    if (path.endsWith('/cc-options')) return ok(people);
    if (path.endsWith('feishu-reminders')) return ok(enabled);
    if (path.includes('/reminders/'))
      return ok({
        enabled,
        revision: 1,
        records: approved
          ? [
              {
                name: member.name,
                time,
                triggerType: 'RESULT',
                node: 'APPROVED',
                attempt: 'result',
                revision: 1,
                status: 'SENT',
              },
            ]
          : [],
        copies: approved
          ? [
              { name: ccNames[0], time, status: 'SENT' },
              {
                name: ccNames[1],
                attempts: 1,
                status: s.mobile ? 'SENDING' : 'READY',
              },
            ]
          : [],
      });
    if (path.includes('/refs/')) {
      if (!s.reader)
        return r.fulfill({
          status: 409,
          json: { code: 409, message: '该待办已结束或当前账号无权访问' },
        });
      const profile = s.key === 'cc-profile-masked';
      return ok({
        companyName,
        ccOnly: true,
        resultOnly: true,
        approvedAt: time,
        task: {
          node: 'APPROVED',
          submittedAt,
          type: profile ? 'PROFILE' : 'EXPENSE',
          id: 102,
          documentNo: profile ? null : claimNo,
          applicantName: member.name,
        },
        data: profile
          ? {
              beforeData: {
                idNumber: '**************1024',
                emergencyContactPhone: '*******1234',
              },
              afterData: {
                idNumber: '**************3186',
                emergencyContactPhone: '*******6789',
              },
              reviewComment: '已核对变更信息',
            }
          : {
              items: expense.items,
              totalAmount: 186,
              applicantOrgName: department,
              approvalNodes: expense.approvalNodes.map((n, i) => ({
                ...n,
                status: 'APPROVED',
                reviewerName: i ? '演示财务' : '周宁',
                actedAt: i ? time : day + ' 11:20:00',
              })),
            },
      });
    }
    if (path.endsWith('leave-requests/preview'))
      return ok({
        ...leave,
        conflictDates: [],
        ...(s.key === 'leave-date-preview'
          ? {
              days: ['PERSONAL_HOLIDAY', 'COMPANY_HOLIDAY', 'WORKDAY'].map(
                (dayType, i) => ({ date: '2026-12-' + (26 + i), dayType }),
              ),
            }
          : {}),
      });
    if (path === 'oa/expenses/102') {
      const initial = [
        'oa-employee-expense-edit',
        'expense-empty',
        'expense-date-picker',
        'oa-expense-pdf-preview',
      ].includes(s.key);
      return ok({
        ...expense,
        id: 102,
        applicantUserId: 16,
        applicantName: member.name,
        approvalRound: 1,
        status: approved ? 'APPROVED' : 'DRAFT',
        ccUserIds: approved || s.key === 'expense-preview' ? ids : [],
        items: initial
          ? [
              {
                id: 301,
                expenseCategory: 'TRANSPORT',
                amount: 0,
                ...(s.key === 'oa-expense-pdf-preview'
                  ? { expenseLocation: '上海', expenseDate: day }
                  : {}),
              },
            ]
          : s.key === 'expense-amount-error'
          ? [
              { ...expense.items[0], amount: 36.55 },
              {
                ...expense.items[0],
                id: 302,
                expenseCategory: 'MEAL',
                amount: 0,
              },
            ]
          : expense.items,
        attachments:
          initial && s.key !== 'oa-expense-pdf-preview'
            ? []
            : expense.attachments.map((a) => ({
                ...a,
                attachmentKind: 'INVOICE',
              })),
        approvalNodes: expense.approvalNodes.map((n, i) =>
          approved
            ? {
                ...n,
                status: 'APPROVED',
                reviewerName: i ? '演示财务' : '周宁',
                actedAt: i ? time : day + ' 11:20:00',
              }
            : { ...n, preview: true },
        ),
      });
    }
    if (path.endsWith('department-reviewers')) return ok(names);
    if (path.endsWith('/range/preview')) return ok(range(false));
    if (path.endsWith('/my-schedule'))
      return ok({
        status: 'WORKDAY',
        startTime: '09:00',
        endTime: '18:00',
        flexibleMinutes: 30,
      });
    if (path.endsWith('/correction-requests/mine'))
      return ok([{ ...correction, ccNames, ccUserIds: ids }]);
    if (path.endsWith('sales-order-products'))
      return ok([{ ...order.lines[0], status: 'ENABLED' }]);
    if (path.endsWith('sales-orders/18'))
      return ok({
        ...order,
        customerId: 6,
        lines: [{ ...order.lines[0], productId: 1 }],
      });
    if (path.endsWith('customers/mine'))
      return ok([
        { id: 6, customerNo: 'KH-018', customerName: order.customerName },
      ]);
    if (path.includes('fulfillment-orders/'))
      return ok({
        ...order,
        orderNo: 'SO-202612-018',
        lines: order.lines.map((l) => ({ ...l, warehouseName: '上海仓' })),
      });
    if (path === 'hr/profiles/me')
      return ok({
        id: 16,
        candidateName: member.name,
        departmentName: department,
        positionName: '客户经理',
        educations: [],
      });
    return ok([]);
  });
}
const pick = chain(
  click(btn('选择抄送人')),
  click(text('吴晴 · 销售部')),
  click(text('陈晓 · 财务部')),
  wait(360),
);
const choose = chain(pick, click(btn(/确认选择/)), wait(440));
const scroll = (loc) => async (p) => {
  await loc(p).evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(390);
};
const end = async (p) => {
  await p
    .getByRole('dialog')
    .locator('.ant-modal-body')
    .evaluate((e) => (e.scrollTop = e.scrollHeight));
  await p.waitForTimeout(300);
};
const cc = ['可按需要通知同事。', btn('选择抄送人')],
  change = ['在这里调整已选名单。', btn('修改抄送人')];
const amount = (p) => p.getByPlaceholder('请输入金额').first();
const ex = '/oa/expense/102',
  tall = { tall: true },
  mobile = { mobile: true };
add(
  'correction',
  '/oa/attendance',
  apply,
  [
    ['确认预计审批人。', text(/预计审批人/)],
    ['核对地点和蓝点。', label('补打卡位置地图')],
    cc,
  ],
  tall,
);
add(
  'correction-end',
  '/oa/attendance',
  chain(apply, choose, end),
  [
    ['写清漏打卡原因。', label('申请原因')],
    change,
    ['核对后提交。', btn('提交申请')],
  ],
  mobile,
);
add('progress', '/oa/approval/correction-requests', wait(870), [
  ['查看本次抄送名单。', text(/抄送人.*吴晴/)],
  ['核对审批状态。', text('已通过')],
  ['查看实际处理人。', text('周宁')],
]);
for (const key of ['leave-create', 'leave-preview', 'leave-date-preview']) {
  add(
    key,
    '/oa/approval/leave-requests',
    async (p) => {
      await btn('发起请假申请')(p).click();
      if (key === 'leave-create') return;
      for (const d of ['开始日期', '结束日期']) {
        const loc = p.getByPlaceholder(d);
        await loc.fill(
          key === 'leave-date-preview' && d === '开始日期'
            ? '2026-12-26'
            : '2026-12-28',
        );
        await loc.press('Enter');
        await p.waitForTimeout(360);
      }
      if (key === 'leave-preview') {
        await label('请假原因')(p).fill('办理个人事务');
        await choose(p);
      }
    },
    key === 'leave-create'
      ? [['按需上传证明。', btn('选择附件')], cc]
      : key === 'leave-preview'
      ? [
          ['核对实际天数。', text(/申请范围/)],
          ['这是审批人。', text(/直属上级初审.*林岚/)],
          change,
        ]
      : [
          ['三天中仅一天计入请假。', text(/申请范围/)],
          ['绿色日期不计入请假。', text(/个人假 · 不计入请假/)],
          cc,
        ],
    tall,
  );
}
add(
  'oa-employee-expense-edit',
  ex,
  null,
  [
    ['还可继续添加费用。', btn('新增条目')],
    ['金额默认留空。', amount],
    ['整张单共用一份名单。', btn('选择抄送人')],
  ],
  tall,
);
add(
  'expense-empty',
  ex,
  scroll(amount),
  [
    ['直接输入费用金额。', amount],
    ['也可以先上传发票。', btn(/^上传发票$/)],
  ],
  mobile,
);
add(
  'expense-date-picker',
  ex,
  chain(click(label('费用日期')), wait(380)),
  [
    ['可选今天或更早的日期。', label('费用日期')],
    [
      '今天之后的日期不可选。',
      css('.ant-picker-cell-today .ant-picker-cell-inner'),
    ],
  ],
  tall,
);
add(
  'oa-expense-pdf-preview',
  ex,
  null,
  [
    ['可以稍后填金额。', amount],
    ['申请人可预览已上传的凭证。', btn(/预览发票/)],
    cc,
  ],
  tall,
);
add(
  'expense-preview',
  ex,
  scroll(btn(/^提\s*交$/)),
  [
    change,
    ['核对预计审批顺序。', text('审核流转（预计）')],
    ['点击提交后进入审批。', btn(/^提\s*交$/)],
  ],
  tall,
);
add(
  'expense-amount-error',
  ex,
  chain(
    click(btn(/^提\s*交$/)),
    wait(350),
    scroll((p) => p.getByPlaceholder('请输入金额').nth(1)),
  ),
  [
    ['提示指出需要修改的条目。', text(/请输入大于 0 的金额/)],
    ['在这一行补填实际金额。', (p) => p.getByPlaceholder('请输入金额').nth(1)],
  ],
  { height: 1820 },
);
add(
  'oa-profile-change-form',
  '/account/profile',
  chain(scroll(btn('提交审批')), choose, scroll(btn('提交审批'))),
  [
    ['核对本次需要变更的字段。', btn('新增教育经历')],
    change,
    ['核对无误再提交。', btn('提交审批')],
  ],
);
add('cc-disabled', ex, scroll(btn('选择抄送人')), [
  cc,
  ['请公司管理员核对提醒开关。', text(/本公司未开启飞书/)],
]);
for (const opt of [{}, mobile]) {
  add(
    'cc-picker',
    ex,
    pick,
    [
      ['搜索姓名或部门。', label('搜索抄送人')],
      ['未绑定的同事暂不可选。', text(/刘源.*未绑定/)],
      ['核对人数后确认。', btn(/确认选择/)],
    ],
    opt,
  );
  add(
    'cc-history',
    ex,
    async (p) => {
      await btn(/^提醒记录$/)(p).click();
      await p.waitForTimeout(500);
      if (opt.mobile) {
        await p.clock.fastForward(92000);
        await wait(500)(p);
      }
    },
    [
      ['查看本轮抄送结果。', text('终审抄送')],
      opt.mobile
        ? ['刷新只会查询状态。', btn('刷新抄送状态')]
        : ['该收件人还在等待重试。', text('等待重试')],
      ['这里是申请人本人的通知。', text('申请人结果通知')],
    ],
    opt,
  );
}
add('cc-remove', ex, chain(pick, click(btn('清空')), wait(420)), [
  ['核对准备移除的人数。', text(/确认移除 2 名/)],
  ['移除后还需确认选择。', btn('确认移除')],
]);
add(
  'crm-order-cc',
  '/crm/sales-orders/18/edit',
  chain(scroll(btn('选择抄送人')), choose, scroll(btn('修改抄送人'))),
  [
    ['在其他信息中选人。', text('其他信息')],
    change,
    ['提交前还要核对订单总价。', text('订单总价')],
  ],
);
add(
  'erp-return-cc',
  '/erp/orders/18/return',
  async (p) => {
    await p.getByRole('spinbutton').fill('1');
    await label('退货原因')(p).fill('客户退回一台未使用的展示台');
    await choose(p);
  },
  [
    ['先写明退货原因。', label('退货原因')],
    change,
    ['审核通过后通知同事。', btn('提交退货申请')],
  ],
);
add(
  'cc-readonly',
  detailUrl,
  wait(760),
  [
    ['先看只读标识。', text('终审已通过 · 抄送只读')],
    ['核对所属公司和申请人。', text('沈川')],
    ['凭证不随抄送提供。', text('抄送不包含附件')],
  ],
  { mobile: true, reader: true, height: 1060 },
);
add(
  'cc-profile-masked',
  detailUrl,
  wait(720),
  [
    ['此处仅供查看。', text('终审已通过 · 抄送只读')],
    ['只展示变更项。', text('证件号码')],
    ['联系电话也会脱敏。', text('联系人电话')],
  ],
  { reader: true },
);
add(
  'cc-unavailable',
  detailUrl,
  wait(3600),
  [
    [
      '请核对是否使用收件人本人的账号。',
      (p) => p.getByRole('main').getByText(/当前账号无权/),
    ],
    ['核对后可重试。', btn('重新加载')],
  ],
  mobile,
);
add(
  'ai-cc',
  '/dashboard',
  wait(1040),
  [
    ['核对本次申请的名单。', text('吴晴、陈晓')],
    ['需要调整时回到表单。', btn('修改抄送人')],
    ['最后再确认。', btn('确认提交')],
  ],
  mobile,
);

const selected = process.argv.slice(2);
const queue = shots.filter(
  ([key]) => !selected.length || selected.includes(key),
);
for (const d of [sourceDir, dest, root + '/mobile-v8'])
  await mkdir(d, { recursive: true });
const b = await chromium.launch({
  channel: process.env.MANUAL_CHROME || 'chrome',
  args: ['--disable-gpu', '--disable-accelerated-2d-canvas'],
});
const manifest = [];
try {
  await Promise.all(
    [1, 2, 3].map(async () => {
      while (queue.length) {
        const shot = queue.shift();
        const mobile = !!shot[4].mobile;
        const file = mobile
          ? root + '/mobile-v8/mobile-' + shot[0] + '.png'
          : dest + '/' + shot[0] + '.png';
        await rm(file, { force: true });
        try {
          manifest.push(
            await capture(b, shot, mobile, {
              version: 'v8',
              sourceDir,
              baseUrl,
              installFixtures: async (p, s) => {
                await fixtures(p, s);
                if (process.env.MANUAL_DEBUG)
                  p.on('domcontentloaded', () =>
                    setTimeout(async () => {
                      try {
                        console.log(
                          s.key,
                          (await p.locator('body').innerText()).slice(-330),
                        );
                      } catch {}
                    }, 2800),
                  );
              },
            }),
          );
        } catch (e) {
          console.error('FAILED', shot[0], e.message.slice(0, 350));
          process.exitCode = 1;
        }
      }
    }),
  );
} finally {
  await b.close();
}
if (!selected.length && !process.exitCode)
  await writeFile(
    root + '/manual-session-v8-manifest.json',
    JSON.stringify(
      manifest.sort((a, b) => a.name.localeCompare(b.name)),
      null,
      2,
    ) + '\n',
  );

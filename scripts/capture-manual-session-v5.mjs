// 在前端项目根目录执行；MANUAL_APP_URL 可指向其他本地前端端口。
import { chromium } from '@playwright/test';
import { mkdir, rename } from 'node:fs/promises';
import { capture } from './capture-manual-session-v3.mjs';

const baseUrl = process.env.MANUAL_APP_URL || 'http://localhost:8000';
const sourceDir = 'docs/images/dom-source-v5';
const dest = 'docs/images/dom-v5';
const user = {
  id: 16,
  name: '演示员工',
  username: 'demo_employee',
  companyId: 1,
  companyName: '演示科技有限公司',
  roles: ['COMPANY_USER'],
  permissions: [],
};
const submittedAt = '2026-11-30T10:00:00';
const claim = {
  id: 88,
  claimNo: 'BX-202611300001',
  applicantName: user.name,
  applicantUserId: user.id,
  applicantOrgName: '运营部',
  totalAmount: 128,
  status: 'REVIEWING',
  currentNodeName: '最终审批',
  submittedAt,
  approvalRound: 1,
  version: 3,
  items: [
    {
      id: 301,
      expenseCategory: 'TRANSPORT',
      expenseDate: '2026-11-29',
      expenseLocation: '杭州',
      amount: 128,
      remark: '客户现场培训往返交通费',
    },
  ],
  attachments: [],
  approvalNodes: [
    {
      id: 1,
      approvalRound: 1,
      nodeType: 'DIRECT_MANAGER',
      reviewerName: '演示主管',
      status: 'APPROVED',
      actedAt: '2026-11-30 11:00',
      opinion: '费用属实',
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
  id: 10,
  applicantName: user.name,
  departmentName: '运营部',
  leaveType: 'PERSONAL',
  startDate: '2026-12-03',
  endDate: '2026-12-03',
  leaveDays: 1,
  reason: '因个人事务申请事假。',
  managerName: '演示主管',
  finalReviewerName: '演示管理员',
  status: 'PENDING_FINAL',
  submittedAt,
  managerActedAt: '2026-11-30T11:00:00',
  managerComment: '工作已交接',
  days: [{ date: '2026-12-03', dayType: 'WORKDAY' }],
  canWithdraw: true,
};
const ref = '044e7522-65ca-4cea-a054-a5a0b54126a6';
async function installFixtures(page, scenario) {
  const responses = {
    '/api/auth/current': scenario.admin
      ? {
          ...user,
          name: '演示管理员',
          roles: ['COMPANY_ADMIN'],
          permissions: ['*'],
        }
      : user,
    '/api/approval-center/feishu-reminders': true,
    '/api/oa/expenses/88': claim,
    '/api/oa/attendance/leave-requests': [leave],
    '/api/oa/attendance/leave-requests/10': leave,
    ['/api/approval-center/refs/' + ref]: {
      companyName: user.companyName,
      resultOnly: true,
      task: {
        id: 88,
        type: 'EXPENSE',
        node: 'REJECTED',
        documentNo: claim.claimNo,
        applicantName: user.name,
        submittedAt,
      },
      data: {
        ...claim,
        approvalNodes: [
          claim.approvalNodes[0],
          {
            ...claim.approvalNodes[1],
            status: 'REJECTED',
            actedAt: '2026-12-01 09:30',
            opinion: '请补充交通费用凭证后重新提交。',
          },
        ],
      },
    },
  };
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'GET' && Object.hasOwn(responses, path))
      return route.fulfill({ json: { code: 0, data: responses[path] } });
    return route.fulfill({
      status: 404,
      json: { code: 404, message: '演示接口未配置' },
    });
  });
}
const exact = (p, text) => p.getByText(text, { exact: true });
const nudge = (p) => p.getByRole('button', { name: '催一下' });
const center = async (locator) => {
  await locator.waitFor();
  await locator.evaluate((el) =>
    el.scrollIntoView({ block: 'center', behavior: 'instant' }),
  );
};
const flowNotes = [
  ['在审核流转中查看各节点的处理进度', (p) => exact(p, '审核流转')],
  ['点击当前节点旁的「催一下」提醒审核人', nudge],
];
const scenarios = [
  [
    'feishu-settings',
    '/system/settings',
    null,
    [
      ['进入「飞书」页签', (p) => p.getByRole('tab', { name: '飞书' })],
      [
        '打开审核飞书提醒；图中开关已开启',
        (p) => p.getByRole('switch', { name: '审核飞书提醒', checked: true }),
      ],
    ],
    { admin: true },
  ],
  ...[false, true].map((mobile) => [
    'expense-nudge',
    '/oa/expense/88',
    async (p) => center(nudge(p)),
    flowNotes,
    { mobile },
  ]),
  [
    'leave-two-stage-nudge',
    '/oa/approval/leave-requests',
    async (p) => {
      await p
        .getByRole('table')
        .getByRole('button', { name: '查看详情' })
        .click();
      await center(nudge(p));
    },
    flowNotes,
  ],
  [
    'applicant-result',
    '/a/' + ref,
    async (p) => {
      await exact(p, '已驳回').waitFor();
      if (await p.getByRole('button', { name: '审核通过' }).count())
        throw Error('结果存在审核操作');
    },
    [
      ['核对本人的申请处理结果', (p) => exact(p, '已驳回')],
      [
        '在审批记录阅读审核人填写的理由',
        (p) =>
          p.locator('p').filter({ hasText: '请补充交通费用凭证后重新提交。' }),
      ],
    ],
    { tall: true },
  ],
];
const browser = await chromium.launch();
try {
  for (const dir of [sourceDir, dest, 'docs/images/mobile-v5'])
    await mkdir(dir, { recursive: true });
  for (const scenario of scenarios) {
    const mobile = !!scenario[4]?.mobile;
    const shot = await capture(browser, scenario, mobile, {
      baseUrl,
      sourceDir,
      installFixtures,
      version: 'v5',
    });
    if (mobile) await rename(shot.file, dest + '/' + shot.name + '.png');
  }
} finally {
  await browser.close();
}

// 在前端仓库根目录运行；仅拦截此浏览器上下文中的 API。
import { chromium } from '@playwright/test';
import { mkdir, rename } from 'node:fs/promises';
import { capture } from './capture-manual-session-v3.mjs';

const baseUrl = process.env.MANUAL_APP_URL || 'http://localhost:8000';
const sourceDir = 'docs/images/dom-source-v6';
const dest = 'docs/images/dom-v6';
const user = {
  id: 16,
  name: '演示员工',
  companyId: 1,
  companyName: '演示科技有限公司',
  username: 'demo_employee',
  roles: ['COMPANY_USER'],
  permissions: [],
};
const submittedAt = '2026-12-01T10:00:00';
const claim = {
  id: 88,
  claimNo: 'BX-202612010018',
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
      expenseDate: '2026-11-30',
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
      actedAt: '2026-12-01 14:32',
      opinion: '费用属实',
    },
    {
      id: 2,
      approvalRound: 1,
      nodeType: 'FINAL_APPROVER',
      reviewerName: '演示财务、演示经理',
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
  managerActedAt: '2026-12-01T14:32:00',
  managerComment: '工作已交接',
  days: [{ date: '2026-12-03', dayType: 'WORKDAY' }],
  canWithdraw: true,
};
const ref = '044e7522-65ca-4cea-a054-a5a0b54126a6';
const attempt1 = '145ef852-0011-4c47-8321-780000000001';
const attempt2 = '145ef852-0011-4c47-8321-780000000002';
function event(name, status, changes = {}) {
  return {
    attempt: attempt1,
    revision: 1,
    node: 'REVIEWING',
    triggerType: 'AUTOMATIC',
    name,
    status,
    time: '2026-12-01 14:32:00',
    ...changes,
  };
}
async function installFixtures(page, scene) {
  const current = scene.mobile
    ? {
        ...claim,
        approvalNodes: [
          claim.approvalNodes[0],
          { ...claim.approvalNodes[1], reviewerName: '演示财务' },
        ],
      }
    : claim;
  const initial = scene.mobile
    ? [event('演示财务', 'UNBOUND')]
    : [event('演示财务', 'SENT'), event('演示经理', 'UNBOUND')];
  const nudge = {
    attempt: attempt2,
    triggerType: 'NUDGE',
    time: '2026-12-01 14:45:00',
  };
  const history =
    scene.drawer && !scene.mobile
      ? [
          event('演示财务', 'FAILED', nudge),
          event('演示经理', 'UNBOUND', nudge),
          ...initial,
        ]
      : initial;
  const result = event(user.name, 'SENT', {
    attempt: 'result',
    node: 'REJECTED',
    triggerType: 'RESULT',
    time: '2026-12-01 15:08:00',
  });
  const data = {
    '/api/auth/current': user,
    '/api/approval-center/feishu-reminders': true,
    '/api/oa/expenses/88': current,
    '/api/approval-center/reminders/EXPENSE/88': {
      enabled: true,
      revision: 1,
      records: [...(scene.result ? [result] : []), ...history],
    },
    '/api/approval-center/reminders/LEAVE/10': {
      enabled: true,
      revision: 0,
      records: [
        event('演示管理员', 'SENT', { node: 'PENDING_FINAL', revision: 0 }),
        event('演示主管', 'SENT', {
          node: 'PENDING_MANAGER',
          revision: 0,
          attempt: 'previous',
          time: submittedAt,
        }),
      ],
    },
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
        companyId: user.companyId,
      },
      data: {
        ...claim,
        status: 'REJECTED',
        approvalNodes: [
          claim.approvalNodes[0],
          {
            ...claim.approvalNodes[1],
            reviewerName: '演示财务',
            status: 'REJECTED',
            actedAt: '2026-12-01 15:08',
            opinion: '请补充交通费用凭证后重新提交。',
          },
        ],
      },
    },
  };
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.request().method() === 'GET' && Object.hasOwn(data, path)
      ? route.fulfill({ json: { code: 0, data: data[path] } })
      : route.fulfill({
          status: 404,
          json: { code: 404, message: '演示接口未配置' },
        });
  });
}
const button = (p, name) => p.getByRole('button', { name, exact: true });
const summary = (p, text) => p.getByRole('status').filter({ hasText: text });
const exact = (p, text) => p.getByText(text, { exact: true });
const center = async (loc) => {
  await loc.waitFor();
  await loc.evaluate((el) =>
    el.scrollIntoView({ block: 'center', behavior: 'instant' }),
  );
};
const unbound = '未发送 · 审核人未绑定飞书';
const split = '1 人已发送，1 人未发送';
const scenarios = [
  ...[false, true].map((mobile) => [
    'expense-nudge',
    '/oa/expense/88',
    async (p) => center(summary(p, mobile ? unbound : split)),
    [
      [
        mobile
          ? '核对未发送的原因和收件人。'
          : '本次自动提醒有一人已发送、一人未发送。',
        (p) => summary(p, mobile ? unbound : split),
      ],
      ['点「提醒记录」查看各人的发送情况。', (p) => button(p, '提醒记录')],
      [
        mobile
          ? '审核人完成绑定后，可再点「催一下」。'
          : '申请人可在当前待审节点催办。',
        (p) => p.getByRole('button', { name: /催一下$/ }),
      ],
    ],
    { mobile },
  ]),
  [
    'leave-two-stage-nudge',
    '/oa/approval/leave-requests',
    async (p) => {
      await button(p.getByRole('table'), '查看详情').click();
      await center(summary(p, '飞书提醒 · 已发送'));
    },
    [
      [
        '初审已通过，可展开过去的提醒记录。',
        (p) =>
          p
            .locator('.ant-timeline-item')
            .filter({ hasText: '工作已交接' })
            .getByRole('button', { name: '提醒记录' }),
      ],
      ['核对终审节点的飞书提醒状态。', (p) => summary(p, '飞书提醒 · 已发送')],
      [
        '在待终审节点提醒本次审核人。',
        (p) => p.getByRole('button', { name: /催一下$/ }),
      ],
    ],
  ],
  [
    'applicant-result',
    '/a/' + ref,
    async (p) => center(summary(p, '申请人结果通知 · 已发送')),
    [
      ['这是该申请的审批结果。', (p) => exact(p, '已驳回')],
      [
        '这是发送给申请人的结果消息。',
        (p) => summary(p, '申请人结果通知 · 已发送'),
      ],
    ],
    { result: true },
  ],
  ...[false, true].map((mobile) => [
    'reminder-history',
    '/oa/expense/88',
    async (p) => {
      await center(summary(p, mobile ? unbound : '上次已发送'));
      await button(p, '提醒记录').click();
    },
    mobile
      ? [
          [
            '在手机底部查看本次自动提醒。',
            (p) => p.getByRole('dialog').getByText(/自动提醒$/),
          ],
          [
            '核对未绑定人员及未发送原因。',
            (p) => exact(p.getByRole('dialog'), unbound),
          ],
          [
            '请收件人从本人飞书进入芯河并绑定账号。点关闭返回节点。',
            (p) => p.getByRole('dialog').locator('button.ant-drawer-close'),
          ],
        ]
      : [
          [
            '先查看最近一次申请人催办的结果。',
            (p) => p.getByRole('dialog').getByText(/申请人催办$/),
          ],
          [
            '联系管理员时，可复制本次排查编号。',
            (p) =>
              p
                .getByRole('dialog')
                .getByText('排查编号 ' + attempt2, { exact: true }),
          ],
          [
            '向下查看上一次自动提醒及每位收件人的结果。',
            (p) => p.getByRole('dialog').getByText(/自动提醒$/),
          ],
        ],
    { mobile, drawer: true },
  ]),
];
const browser = await chromium.launch();
try {
  for (const dir of [sourceDir, dest, 'docs/images/mobile-v6'])
    await mkdir(dir, { recursive: true });
  for (const scenario of scenarios) {
    const mobile = !!scenario[4]?.mobile;
    const shot = await capture(browser, scenario, mobile, {
      baseUrl,
      sourceDir,
      version: 'v6',
      installFixtures,
    });
    if (mobile) await rename(shot.file, dest + '/' + shot.name + '.png');
  }
} finally {
  await browser.close();
}

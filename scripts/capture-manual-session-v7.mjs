// 在前端项目根目录运行 node scripts/capture-manual-session-v7.mjs。所有业务请求均在浏览器内拦截。
import { chromium } from '@playwright/test';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { capture } from './capture-manual-session-v3.mjs';
const baseUrl = process.env.MANUAL_APP_URL || 'http://127.0.0.1:18082';
const root = 'docs/images',
  sourceDir = root + '/dom-source-v7',
  dest = root + '/dom-v7';
const companyName = '云舟科技（演示）',
  department = '销售部';
const managers = ['林岚', '周宁', '陈阳'].map((name, i) => ({
  id: 11 + i,
  name,
}));
const names = managers.map((m) => m.name),
  group = names.join('、') + '（任一人审批）';
const member = { id: 16, name: '沈川', department };
const position = (i, positionName, members) => ({
  id: i,
  orgUnitId: 8,
  orgName: department,
  positionCode: 'D0' + i,
  positionName,
  members,
  userCount: members.length,
  permissionCount: 8,
  status: 'ENABLED',
  version: 1,
});
const jobs = [
  position(1, '销售总监', [managers[0]]),
  position(2, '销售副总监', managers.slice(1)),
  position(3, '销售主管', []),
  position(4, '客户经理', [member]),
];
const org = {
  id: 8,
  orgCode: 'ORG-008',
  orgLevel: 1,
  orgPath: '/8/',
  orgName: department,
  managerPositions: jobs
    .slice(0, 2)
    .map((j) => ({ id: j.id, name: j.positionName })),
  managerPositionIds: [1, 2],
  managers,
  status: 'ENABLED',
  effectiveEnabled: 1,
  version: 1,
};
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
const sites = [
  site,
  {
    ...site,
    name: '浦东分部',
    longitude: 121.506,
    latitude: 31.231,
    radius: 300,
    address: '上海市浦东新区陆家嘴',
  },
];
const range = (out = true) => ({
  rangeStatus: out ? 'OUTSIDE' : 'INSIDE',
  siteName: site.name,
  radiusM: 200,
  distanceM: out ? 620 : 36,
  rangeRevision: 2,
});
const record = {
  companyId: 1,
  userId: 16,
  displayName: member.name,
  userName: member.name,
  orgName: department,
  orgUnitName: department,
  punchDate: day,
  punchCount: 2,
  status: 'NORMAL',
  outsideCount: 1,
  unknownCount: 0,
  firstPunchTime: day + 'T08:50:00',
  lastPunchTime: day + 'T18:10:00',
  workStartTime: '09:00',
  workEndTime: '18:00',
};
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
const details = {
  CORRECTION: {
    ...correction,
    reviewerName: null,
    reviewedAt: null,
    reviewComment: null,
    status: 'PENDING',
  },
  EXPENSE: expense,
  LEAVE: leave,
  PROFILE: {},
  SALES: order,
  ERP: order,
};
const tasks = Object.keys(details).map((type, i) => ({
  id: 101 + i,
  companyId: 1,
  companyName,
  accountId: 11,
  submittedAt,
  applicantName: member.name,
  type,
  node: i >= 4 ? 'PENDING_APPROVAL' : i === 2 ? 'PENDING_MANAGER' : 'PENDING',
  documentNo: [null, claimNo, null, null, 'CRM-SO-00000018', 'APP-00000028'][i],
}));
const taskPath = (t) => '/1/11/' + t.type + '/' + t.id;
const plans = (weekly, owner) =>
  [
    ...(!owner || owner === 11 ? ['核对本周销售进度', '确认培训安排'] : []),
    ...(!owner || owner === 16 ? ['准备客户验收材料'] : []),
  ].map((name, i, a) => ({
    id: i + 1,
    name,
    sourceDate: weekly ? '2026-12-21' : day,
    displayDate: weekly ? '2026-12-21' : day,
    dayTotal: a.length,
    dayCompleted: 0,
    priority: ['CRITICAL', 'IMPORTANT', 'URGENT'][i],
    ownerName: name.startsWith('准备') ? member.name : names[0],
    canComplete: true,
    canEdit: true,
    completed: false,
    customerName: order.customerName,
    customerNo: 'KH-018',
  }));
async function fixtures(p, scene) {
  const me = scene.staff ? member : managers[0];
  await p.clock.install({ time: new Date('2026-12-24T18:20:00+08:00') });
  await p.context().grantPermissions(['geolocation']);
  await p.context().setGeolocation({ ...point, accuracy: 8 });
  await p.route('**/api/**', async (r) => {
    const req = r.request(),
      u = new URL(req.url()),
      path = u.pathname.replace('/api/', '');
    const respond = (data) => r.fulfill({ json: { code: 0, data } });
    if (path.endsWith('leave-requests/preview'))
      return respond({ ...leave, conflictDates: [] });
    if (path === 'oa/expenses/102')
      return respond({
        ...expense,
        id: 102,
        status: 'DRAFT',
        applicantUserId: 16,
        applicantName: member.name,
        approvalNodes: expense.approvalNodes.map((n) => ({
          ...n,
          preview: true,
        })),
      });
    if (req.method() !== 'GET' && !path.endsWith('/range/preview'))
      return respond({ id: 18, planDate: day });
    if (path === 'auth/current')
      return respond({
        ...me,
        username: 'demo',
        companyName,
        companyId: 1,
        roles: scene.staff || scene.lead ? ['COMPANY_USER'] : ['COMPANY_ADMIN'],
        permissions: scene.staff
          ? [
              'crm:sales-order:create',
              'crm:sales-order:view',
              'crm:customer:view',
            ]
          : scene.lead
          ? [
              'crm:plan:view',
              'crm:plan:create',
              'crm:plan:edit',
              'oa:attendance:correction:review',
              'crm:sales-order:approve',
              'erp:sales-order:approve',
            ]
          : ['*'],
      });
    if (path === 'system/org-units/tree')
      return respond([
        scene.personal
          ? {
              ...org,
              managerUserId: 11,
              managerName: names[0],
              managerPositionIds: [],
              managerPositions: [],
              managers: managers.slice(0, 1),
            }
          : org,
      ]);
    if (path === 'system/positions') return respond(jobs);
    if (path === 'system/users')
      return respond([
        {
          ...member,
          displayName: member.name,
          orgName: department,
          status: 'ENABLED',
        },
      ]);
    if (path.includes('feishu-reminders')) return respond(false);
    if (path.includes('/reminders/'))
      return respond({ enabled: false, revision: 1, records: [] });
    if (path.endsWith('department-reviewers')) return respond(names);
    if (path === 'approval-center/tasks')
      return respond({
        items: tasks,
        total: tasks.length,
        companies: [{ id: 1, name: companyName }],
      });
    const t = tasks.find((t) => path === 'approval-center/tasks' + taskPath(t));
    if (t) {
      if (scene.expired)
        return r.fulfill({
          status: 409,
          json: {
            code: 409,
            message: '事项已处理、已撤回或当前账号无审核权限',
          },
        });
      const data = { ...details[t.type], candidateNames: group };
      if (scene.final) {
        data.candidateNames = undefined;
        data.approvalNodes = [
          {
            ...expense.approvalNodes[0],
            reviewerName: '周宁',
            status: 'APPROVED',
            actedAt: day + 'T11:20:00',
            opinion: '费用属实',
          },
          expense.approvalNodes[1],
        ];
      }
      return respond({
        companyName,
        task: scene.final ? { ...t, node: 'REVIEWING' } : t,
        data,
      });
    }
    if (path.endsWith('/range'))
      return respond({
        version: 2,
        enabled: !scene.off,
        sites,
        updatedBy: '林岚',
        effectiveAt: day + 'T08:00:00',
      });
    if (path.endsWith('/range/preview')) return respond(range(!scene.inside));
    if (path.endsWith('/my-schedule'))
      return respond({
        status: 'WORKDAY',
        startTime: '09:00',
        endTime: '18:00',
        flexibleMinutes: 30,
      });
    if (path.match(/rules\/\d+$/))
      return respond({
        status: 'UNCONFIGURED',
        companyHolidayDates: [],
        timeRanges: [],
        conflicts: [],
        requiredPersonalHolidayCount: 0,
      });
    if (path.endsWith('/my')) return respond([record]);
    if (path.endsWith('/records'))
      return respond({ data: [record], total: 1, page: 1, pageSize: 20 });
    if (path.endsWith('/punches'))
      return respond(
        [record.firstPunchTime, record.lastPunchTime].map((punchTime, i) => ({
          ...point,
          latitude: point.latitude + (i ? 0.00558 : 0.00032),
          ...range(!!i),
          id: i + 1,
          punchType: 'NORMAL',
          punchTime,
          source: i ? 'WEB' : 'CORRECTION',
          locationAccuracy: 8,
          locationAddress: i ? '客户培训中心' : '上海总部',
        })),
      );
    if (path.endsWith('/correction-requests/mine'))
      return respond([correction]);
    if (path.endsWith('-plan-owners'))
      return respond([
        member,
        { id: 17, name: '吴晴', department: '销售一组' },
      ]);
    if (path.endsWith('/assignment-options'))
      return respond({ canAssign: true, employees: [member] });
    if (path.endsWith('-plan-items')) {
      const items = plans(
        path.includes('weekly'),
        Number(u.searchParams.get('ownerUserId')),
      );
      return respond({ total: items.length, items });
    }
    if (path.endsWith('customers/mine'))
      return respond([
        { id: 6, customerNo: 'KH-018', customerName: order.customerName },
      ]);
    return respond([]);
  });
  p.on('pageerror', (e) => console.error(scene.key, e.message));
}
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
const orgUrl = '/system/organization',
  edit = click(btn('编辑组织')),
  picker = click(btn('选择负责人岗位'));
add('org', orgUrl, null, [
  ['选中要设置的部门。', css('.ant-tree-title')],
  ['核对负责人岗位和在岗人员。', text(/林岚、周宁、陈阳/)],
  ['进入编辑组织。', btn('编辑组织')],
]);
add(
  'org-create',
  orgUrl,
  async (p) => {
    await btn(/新\s*建$/)(p).click();
    await label('组织名称')(p).fill('销售一组');
  },
  [
    ['填写新部门名称。', label('组织名称')],
    [
      '先确认所属的上级组织。',
      (p) =>
        p
          .locator('.ant-modal .ant-form-item')
          .filter({ hasText: '上级组织' })
          .locator('.ant-select-selector'),
    ],
    ['创建后分配岗位，再编辑负责人。', btn('创建组织')],
  ],
);
add('managers', orgUrl, edit, [
  ['可按岗位名称或编码搜索并多选。', css('.ant-modal .ant-select-multiple')],
  ['两岗三人，同一人只计一次。', text(/2 个岗位，共 3 名负责人/)],
  ['核对后保存。', btn('保存修改')],
]);
add(
  'jobs',
  orgUrl,
  chain(edit, picker),
  [
    [
      '输入岗位名称或编码缩小范围。',
      (p) => p.getByPlaceholder('搜索岗位名称或编码'),
    ],
    [
      '空岗没有可接单人员。',
      (p) =>
        p.locator('.ant-drawer-content').getByText('销售主管', { exact: true }),
    ],
    ['确认选择后回表单保存。', btn('确定选择')],
  ],
  { mobile: true },
);
add(
  'remove',
  orgUrl,
  chain(edit, async (p) => {
    await css('.ant-modal .ant-select-multiple')(p).hover();
    await css('.ant-modal .ant-select-clear')(p).click();
  }),
  [
    ['核对移除数量与影响。', text(/移除全部 2 个负责人岗位/)],
    ['确认后仍需在组织表单保存。', btn('确认移除')],
  ],
);
add(
  'replace',
  orgUrl,
  chain(edit, async (p) => {
    await css('.ant-modal .ant-select-multiple .ant-select-selector')(
      p,
    ).click();
    await css('.ant-select-item-option-content')(p)
      .filter({ hasText: 'D01' })
      .click();
    await p.keyboard.press('Escape');
    await btn('保存修改')(p).click();
  }),
  [
    ['先确认是否要替换原个人负责人。', text('改用负责人岗位？')],
    ['确认后保存新的岗位设置。', btn('确认更换')],
  ],
  { personal: true },
);
const rule = '/oa/attendance-rules',
  openRange = click(btn('打卡范围'));
add('rule', rule, null, [
  ['从考勤规则进入打卡范围。', btn('打卡范围')],
  ['年份只影响年度规则。', (p) => p.locator('.ant-picker').first()],
]);
add('sites', rule, openRange, [
  ['核对公司范围总开关。', label('启用打卡范围')],
  ['新增地点时需要名称、中心和半径。', btn('新增地点')],
  ['在已有地点旁编辑或停用。', text('上海总部')],
]);
const mapWait = async (p) => {
  await p.locator('.leaflet-marker-icon').first().waitFor();
  await p.locator('.leaflet-tile-loaded').first().waitFor({ timeout: 16000 });
  await p.waitForTimeout(1300);
};
add(
  'radius',
  rule,
  chain(
    openRange,
    async (p) => {
      await btn('编辑')(p).first().click();
    },
    mapWait,
  ),
  [
    ['核对地图中心和覆盖区域。', label('打卡范围地图')],
    ['半径可填写 50–2000 米的整数。', label('自定义半径')],
    ['仅保存不会启动判定。', btn('仅保存')],
    ['所有待生效地点会一起生效。', btn('保存并启用')],
  ],
  { off: true },
);
add(
  'radius-phone',
  rule,
  chain(
    openRange,
    async (p) => {
      await btn('编辑')(p).first().click();
    },
    mapWait,
  ),
  [
    ['检查中心点和蓝圈。', label('打卡范围地图')],
    ['按需要调整半径。', label('自定义半径')],
  ],
  { mobile: true, off: true },
);
add(
  'site-stop',
  rule,
  chain(openRange, async (p) => {
    await btn('停用')(p).first().click();
  }),
  [
    ['确认停用的是目标地点。', text('停用地点？')],
    ['确认后立即影响后续打卡。', btn('确认停用地点')],
  ],
);
const my = '/oa/attendance',
  all = '/oa/all-attendance';
for (const [key, inside, mobile] of [
  ['punch', false, true],
  ['inside', true, true],
  ['attendance', true, false],
]) {
  add(
    key,
    my,
    null,
    [
      [
        inside ? '定位在范围内。' : '范围外仍可打卡。',
        text(inside ? /距中心 36 米/ : /超出 420 米/),
      ],
      ['上班、下班都点这里。', btn('立即打卡')],
      ['地点统计与出勤状态分开看。', text('外勤 1 次')],
    ],
    { inside, mobile, staff: true },
  );
}
add(
  'punch-detail',
  my + '/' + day,
  null,
  [
    ['核对外勤记录的距离和半径。', text(/超出 420 米/)],
    [
      '可查看本次打卡坐标。',
      (p) =>
        p
          .getByRole('link', { name: '查看地图' })
          .filter({ visible: true })
          .last(),
    ],
  ],
  { staff: true },
);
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
add(
  'correction',
  my,
  apply,
  [
    ['同一环节任一人可处理。', text(/预计审批人/)],
    ['填写实际漏打卡的时间。', label('补打卡时间')],
    ['核对地点和地图中心蓝点。', label('补打卡位置地图')],
  ],
  { inside: true, staff: true },
);
add(
  'correction-end',
  my,
  chain(apply, async (p) =>
    p
      .getByRole('dialog')
      .locator('.ant-modal-body')
      .evaluate((e) => (e.scrollTop = e.scrollHeight)),
  ),
  [
    ['按申报时间核对位置预判。', text(/补卡申报/)],
    ['写清漏打卡原因。', label('申请原因')],
    ['确认后提交申请。', btn('提交申请')],
  ],
  { mobile: true, inside: true, staff: true },
);
add(
  'progress',
  '/oa/approval/correction-requests',
  null,
  [
    ['查看本次申请状态。', text('已通过')],
    ['这里记录实际处理人。', text('周宁')],
  ],
  { staff: true },
);
add('all', all, null, [
  [
    '按地点状态筛选打卡记录。',
    css('div[aria-label=按打卡地点筛选] .ant-select-selector'),
  ],
  ['核对外勤次数。', text('外勤 1 次')],
  ['有补录权限时可以录入。', btn('录入打卡')],
]);
add(
  'filter',
  all,
  async (p) => {
    await css('div[aria-label=按打卡地点筛选] .ant-select-selector')(p).click({
      force: true,
    });
    await p.waitForTimeout(500);
  },
  [
    ['找出有外勤记录的日期。', text('有外勤')],
    ['查找含未判定打卡的日期。', text('含未判定')],
  ],
);
add(
  'admin',
  all,
  chain(click(btn('录入打卡')), wait(2500)),
  [
    ['选择要补录的人员。', text('人员')],
    ['管理员补录仍需指定类型。', text('打卡类型')],
    ['检查补录时间。', text('打卡时间')],
  ],
  { tall: true },
);
for (const freq of ['daily', 'weekly']) {
  const url = '/crm/' + freq + '-plans';
  add(
    freq,
    url + (freq === 'weekly' ? '?ownerUserId=16' : ''),
    null,
    [
      [
        freq === 'daily'
          ? '从菜单进入默认只看本人。'
          : '当前正在查看沈川的计划。',
        css('.ant-select-selector'),
      ],
      [
        freq === 'daily' ? '按当前月份查看计划项。' : '回到自己的周计划。',
        freq === 'daily' ? css('.ant-picker') : btn('只看本人'),
      ],
    ],
    { lead: true },
  );
  add(
    freq + '-phone',
    url + (freq === 'daily' ? '' : '?scope=all'),
    freq === 'daily'
      ? async (p) => {
          await btn('按归属筛选')(p).click();
        }
      : null,
    freq === 'daily'
      ? [
          ['输入姓名或部门。', (p) => p.getByPlaceholder('搜索姓名或部门')],
          ['查看权限范围内的计划。', btn('全部可见')],
          ['也可只选一位成员。', btn(/沈川/)],
        ]
      : [
          ['当前查看全部可见计划。', btn('按归属筛选')],
          ['切回本人。', btn('只看本人')],
        ],
    { mobile: true, lead: true },
  );
}
add(
  'search',
  '/crm/weekly-plans',
  async (p) => {
    await css('.ant-select-selector')(p).click();
    await p.getByRole('combobox', { name: '按归属筛选' }).fill('销售');
    await p.waitForTimeout(500);
  },
  [
    ['可按部门或姓名搜索。', css('.ant-select-selector')],
    ['选择要查看的员工。', text('沈川 · 销售部')],
  ],
  { lead: true },
);
add(
  'assigned',
  '/crm/daily-plans',
  async (p) => {
    await btn('新增计划项')(p).click();
    await label('计划名称')(p).fill('准备客户验收材料');
    await p.getByRole('switch', { name: '指派给下级员工' }).click();
    await p.getByRole('combobox', { name: '被指派人' }).press('ArrowDown');
    await p
      .locator('.ant-select-item-option-content')
      .filter({ hasText: '沈川' })
      .click();
    await btn('保存并继续新增')(p).click();
  },
  [
    ['归属变更时可直接查看刚保存的计划。', btn('查看该计划')],
    ['继续填写下一条计划。', label('计划名称')],
  ],
  { lead: true },
);
add(
  'order-create',
  '/crm/sales-orders/new?customerId=6',
  null,
  [
    ['先核对预计审批人。', text(/预计审批人/)],
    ['核对订单后再提交。', btn('提交审核')],
  ],
  { staff: true },
);
for (const [key, type, field, action, opt] of [
  ['review-correction', 'CORRECTION', '自动判定', '审核通过', {}],
  ['review-leave', 'LEAVE', '请假信息', '审核通过', {}],
  ['review-expense', 'EXPENSE', '报销总额', '审核通过', {}],
  ['review-sales', 'SALES', '订单金额', '通过并同步 ERP', {}],
  ['review-erp', 'ERP', '订单金额', '审核通过', {}],
  ['review-final', 'EXPENSE', '周宁', '审核通过', { final: true }],
]) {
  const route =
    '/approval-center' + taskPath(tasks.find((t) => t.type === type));
  const notes = [
    [
      opt.final ? '核对初审实际处理人。' : '核对当前部门审批人。',
      text(opt.final ? /周宁/ : '部门审批人'),
    ],
  ];
  if (!opt.final) notes.push(['核对本次申请的关键信息。', text(field)]);
  notes.push([
    type === 'SALES' ? '通过后同步到 ERP。' : '核对无误后点此通过。',
    btn(action),
  ]);
  add(key, route, null, notes, { tall: true, lead: !opt.final, ...opt });
}
add(
  'expired',
  '/approval-center/1/11/CORRECTION/101',
  null,
  [
    ['可能已由同一环节其他人处理。', css('.ant-alert-message')],
    ['返回列表核对当前待办。', btn('返回审核中心')],
  ],
  { expired: true, lead: true, mobile: true },
);
add(
  'types',
  '/approval-center',
  async (p) => {
    await btn(/筛\s*选/)(p).click();
    await p.waitForTimeout(550);
    await css('div[aria-label=审核类型] .ant-select-selector')(p).click({
      force: true,
    });
    await p.waitForTimeout(480);
  },
  [
    [
      'CRM 销售订单选这一项。',
      (p) =>
        p
          .locator('.ant-select-dropdown')
          .getByText('销售订单', { exact: true }),
    ],
    [
      'ERP 内部订单选这一项。',
      (p) =>
        p
          .locator('.ant-select-dropdown')
          .getByText('ERP 销售订单', { exact: true }),
    ],
  ],
  { mobile: true },
);
add(
  'leave-preview',
  '/oa/approval/leave-requests',
  async (p) => {
    await btn('发起请假申请')(p).click();
    for (const d of ['开始日期', '结束日期']) {
      const loc = p.getByPlaceholder(d);
      await loc.fill('2026-12-28');
      await loc.press('Enter');
      await p.waitForTimeout(350);
    }
  },
  [
    ['先确认实际请假天数。', text(/申请范围/)],
    ['同一环节只需一人审批。', text(/直属上级初审.*林岚/)],
    ['核对下一环节。', text(/公司顶层管理员终审.*演示管理员/)],
  ],
  { staff: true, tall: true },
);
add(
  'expense-preview',
  '/oa/expense/102',
  async (p) => {
    await text('审核流转（预计）')(p).scrollIntoViewIfNeeded();
  },
  [
    ['草稿中可预览审核流转。', text('审核流转（预计）')],
    ['核对候选负责人。', text(/直属部门负责人审批.*林岚/)],
    ['确认预计终审人。', text(/最终审批.*演示财务/)],
  ],
  { staff: true, tall: true },
);
const selected = process.argv.slice(2);
const queue = shots.filter(
  ([key]) => !selected.length || selected.includes(key),
);
for (const d of [sourceDir, dest, root + '/mobile-v7'])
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
          ? root + '/mobile-v7/mobile-' + shot[0] + '.png'
          : dest + '/' + shot[0] + '.png';
        await rm(file, { force: true });
        try {
          manifest.push(
            await capture(b, shot, mobile, {
              version: 'v7',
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
                    }, 2150),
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
    root + '/manual-session-v7-manifest.json',
    JSON.stringify(
      manifest.sort((a, b) => a.name.localeCompare(b.name)),
      null,
      2,
    ) + '\n',
  );

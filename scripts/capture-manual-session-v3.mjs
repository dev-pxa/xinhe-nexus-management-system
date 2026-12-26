import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const url = process.env.MANUAL_APP_URL || 'http://127.0.0.1:18080';
const rawDir = 'docs/images/dom-source-v3';
const phone = '13900000000';
const name = '演示经理';
const company = {
  id: 1,
  companyName: '演示科技有限公司',
  companyCode: 'DEMO-A',
  channelLevel: 1,
  status: 'ENABLED',
  version: 1,
};
const other = {
  id: 2,
  companyName: '演示商贸有限公司',
  companyCode: 'DEMO-B',
  channelLevel: 2,
  status: 'ENABLED',
  version: 1,
};
const companyUser = {
  id: 11,
  name,
  companyId: company.id,
  companyName: company.companyName,
  roles: ['COMPANY_ADMIN'],
  permissions: ['*'],
};
const platform = {
  id: 1,
  name: '演示平台管理员',
  roles: ['PLATFORM_ADMIN'],
  permissions: ['*'],
};
const position = {
  id: 22,
  orgUnitId: 12,
  positionName: '业务负责人',
  orgName: '经营部',
  status: 'ENABLED',
};
const profile = {
  id: 10,
  userId: 11,
  candidateName: name,
  phone,
  email: 'demo@example.invalid',
  departmentName: '总经办',
  positionName: '总经理',
  phoneLocked: true,
  gender: 'MALE',
  idNumber: '未展示',
  educations: [],
};
const baseRow = {
  userId: 11,
  companyId: 1,
  profileId: 10,
  displayName: name,
  phone,
  companyName: company.companyName,
  companyStatus: 'ENABLED',
  status: 'ENABLED',
  departmentName: '总经办',
  positionName: '总经理',
};
const addedRow = {
  ...baseRow,
  userId: 21,
  companyId: 2,
  profileId: 20,
  companyName: other.companyName,
  departmentName: position.orgName,
  positionName: position.positionName,
};
const choices = [
  {
    accountId: 11,
    companyId: 1,
    companyName: company.companyName,
    positionName: '总经理',
  },
  {
    accountId: 21,
    companyId: 2,
    companyName: other.companyName,
    positionName: position.positionName,
  },
];
const duplicate = '该手机号已存在。如需添加任职公司，请联系平台管理员。';
const B = (p, name) =>
  p.getByRole('button', { name, exact: typeof name === 'string' });
const T = (p, text) => p.getByText(text, { exact: true });
const L = (p, label) => p.getByLabel(label, { exact: true });
const D = (p, name) => p.getByRole('dialog', { name, exact: true });

async function fixtures(page, scenario) {
  let added = scenario.added;
  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const method = route.request().method();
    let data = [];
    let status = 200;
    let message = '操作成功';
    switch (pathname) {
      case '/api/auth/current':
        data = scenario.public
          ? null
          : scenario.platform
          ? platform
          : companyUser;
        break;
      case '/api/auth/login':
        data = { ticket: 'manual-demo', companies: choices };
        break;
      case '/api/auth/switch-accounts':
        data = choices;
        break;
      case '/api/system/companies':
        data =
          method === 'POST'
            ? {
                companyCode: 'DEMO-B',
                administratorUsername: 'DEMO-B',
                administratorPhone: phone,
                initialPassword: '••••••••',
              }
            : [company, other];
        break;
      case '/api/system/users':
        if (method === 'POST') {
          status = 409;
          message = duplicate;
        } else
          data = [
            { ...baseRow, id: 11, companyAdmin: false, email: profile.email },
          ];
        break;
      case '/api/system/users/cross-company':
        if (method === 'POST') {
          added = true;
          data = { id: 21, profileCopied: true };
        } else data = added ? [baseRow, addedRow] : [baseRow];
        break;
      case '/api/system/positions':
        data = [position];
        break;
      case '/api/system/org-units/tree':
        data = [{ id: 12, orgName: '经营部', name: '经营部', children: [] }];
        break;
      case '/api/public/onboarding/forms/manual-demo':
        data = {
          candidateName: name,
          companyName: company.companyName,
          departmentName: '经营部',
          positionName: position.positionName,
          status: 'PENDING',
          expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
        };
        break;
      case '/api/hr/onboarding/invitations':
        data = [
          {
            id: 1,
            candidateName: name,
            departmentName: '总经办',
            positionName: '总经理',
            status: 'SUBMITTED',
            profileId: 10,
            profileStatus: 'CREATED',
            accountStatus: 'CREATED',
            submittedAt: '2026-11-29T09:00:00',
          },
        ];
        break;
      case '/api/hr/onboarding/employees/10':
      case '/api/hr/profiles/me':
        data = profile;
        break;
      case '/api/oa/attendance/records':
        data = {
          data: [
            {
              id: 1,
              userId: 11,
              displayName: name,
              orgName: '总经办',
              punchDate: '2026-11-25',
              firstPunchTime: '2026-11-25T09:00:00',
              lastPunchTime: '2026-11-25T18:00:00',
              punchCount: 2,
              status: 'NORMAL',
            },
          ],
          total: 1,
        };
        break;
      case '/api/system/users/11/permissions':
        data = {
          effectivePermissions: [],
          inheritedPermissions: [],
          directPermissions: [],
        };
        break;
      default:
        if (method !== 'GET')
          throw new Error(`Unexpected fixture mutation: ${method} ${pathname}`);
    }
    return route.fulfill({
      status,
      json: { code: status === 200 ? 0 : status, message, data },
    });
  });
}

const showMenu = (p) => B(p, '账号菜单').click();
async function showSwitch(p) {
  await showMenu(p);
  await B(p, '切换账号').click();
  await p.getByRole('button', { name: /演示商贸有限公司.*进入/ }).waitFor();
}
async function logInToChoices(p) {
  await p.getByPlaceholder('手机号或账号').fill(phone);
  await p.getByPlaceholder('密码', { exact: true }).fill('DemoPassword123!');
  await B(p, '登录').click();
  await p.getByRole('heading', { name: '选择登录公司' }).waitFor();
}
async function query(p) {
  await p.getByPlaceholder('输入完整手机号').fill(phone);
  await B(p, '查询').click();
  await B(p, '添加任职公司').waitFor();
}
async function addAppointment(p) {
  await query(p);
  await B(p, '添加任职公司').click();
  await B(p, '创建账号').waitFor();
}
async function prepareAppointment(p) {
  await addAppointment(p);
  const choose = p.getByRole('combobox', { name: /目标公司$/ });
  await choose.click();
  await p
    .locator('.ant-select-item-option-content')
    .getByText(other.companyName, { exact: true })
    .click();
  await p.getByRole('combobox', { name: /目标公司岗位/ }).click();
  await p
    .locator('.ant-select-item-option-content')
    .getByText('经营部 / 业务负责人', { exact: true })
    .click();
}

const loginNotes = [
  [
    '在同一个输入框填写手机号或保留的管理员账号',
    (p) => p.getByPlaceholder('手机号或账号'),
  ],
  ['填写账号密码', (p) => p.getByPlaceholder('密码', { exact: true })],
  ['点击登录', (p) => B(p, '登录')],
];
const choiceNotes = [
  ['点击要进入的公司', (p) => B(p, company.companyName)],
  ['需要重新输入账号时返回登录', (p) => B(p, /返回登录$/)],
];
const menuNotes = [
  ['前往个人档案查看或修改资料', (p) => B(p, '查看个人档案')],
  ['打开独立的更改密码表单', (p) => B(p, '更改密码')],
  ['查看可切换的账号', (p) => B(p, '切换账号')],
  ['结束当前登录', (p) => B(p, '退出登录')],
];
const switchNotes = [
  [
    '当前账号在列表中标明且不可重复进入',
    (p) => p.getByRole('button', { name: /演示科技有限公司.*当前账号/ }),
  ],
  [
    '选中可进入的公司账号',
    (p) => p.getByRole('button', { name: /演示商贸有限公司.*进入/ }),
  ],
  ['登录另一个账号时返回登录页', (p) => B(p, '使用其他账号登录')],
];
const profileNotes = [
  ['修改姓名或邮箱等基础信息', (p) => p.getByRole('textbox', { name: /姓名/ })],
  ['已关联的登录手机号按提示联系平台管理员修改', (p) => L(p, '手机号')],
  ['点击保存基础信息', (p) => B(p, '保存基础信息')],
];
const crossNotes = [
  ['输入完整手机号并查询', (p) => p.getByPlaceholder('输入完整手机号')],
  [
    '核对查询到的任职公司和档案状态',
    (p) =>
      p
        .getByRole('cell', { name: '已建档', exact: true })
        .or(
          p
            .getByRole('list', { name: '任职公司' })
            .getByText('已建档', { exact: true }),
        ),
  ],
  ['进入添加任职公司的独立页面', (p) => B(p, '添加任职公司')],
];
const addNotes = [
  ['选择目标公司', (p) => p.getByRole('combobox', { name: /目标公司$/ })],
  [
    '选择来源账号与档案',
    (p) => p.getByRole('combobox', { name: /来源账号与档案/ }),
  ],
  [
    '选择目标公司的岗位',
    (p) => p.getByRole('combobox', { name: /目标公司岗位/ }),
  ],
  ['核对后创建账号', (p) => B(p, '创建账号')],
];
const scenarios = [
  ['system-login', '/login', null, loginNotes, { public: true, both: true }],
  [
    'login-company-choice',
    '/login',
    logInToChoices,
    choiceNotes,
    { public: true, both: true },
  ],
  ['account-menu', '/dashboard', showMenu, menuNotes, { both: true }],
  ['account-switch', '/dashboard', showSwitch, switchNotes, { both: true }],
  ['oa-personal-profile', '/oa/profile', null, profileNotes, { both: true }],
  [
    'account-password',
    '/dashboard',
    async (p) => {
      await showMenu(p);
      await B(p, '更改密码').click();
    },
    [
      ['填写当前密码和新密码', (p) => D(p, '更改密码').getByLabel(/当前密码/)],
      ['再次输入新密码', (p) => D(p, '更改密码').getByLabel(/确认新密码/)],
      ['保存后使用新密码重新登录', (p) => B(p, '保存新密码')],
    ],
  ],
  [
    'account-switch-unsaved',
    '/oa/profile',
    async (p) => {
      await p.getByRole('textbox', { name: /姓名/ }).fill('演示编辑');
      await showSwitch(p);
      await p.getByRole('button', { name: /演示商贸有限公司.*进入/ }).click();
    },
    [
      ['返回保留当前编辑', (p) => B(p, '继续编辑')],
      ['确认丢弃未保存内容后切换', (p) => B(p, '仍要切换')],
    ],
  ],
  [
    'cross-company-accounts',
    '/system/cross-company-accounts',
    query,
    crossNotes,
    { platform: true, both: true },
  ],
  [
    'cross-company-add',
    '/system/cross-company-accounts',
    prepareAppointment,
    addNotes,
    { platform: true, both: true },
  ],
  [
    'cross-company-added',
    '/system/cross-company-accounts',
    async (p) => {
      await prepareAppointment(p);
      await B(p, '创建账号').click();
      await p.getByRole('row', { name: /演示商贸有限公司/ }).waitFor();
    },
    [
      [
        '列表新增目标公司账号',
        (p) => p.getByRole('row', { name: /演示商贸有限公司/ }),
      ],
      ['按需进入更换登录手机号', (p) => B(p, '更换登录手机号')],
    ],
    { platform: true },
  ],
  [
    'cross-company-phone',
    '/system/cross-company-accounts',
    async (p) => {
      await query(p);
      await B(p, '更换登录手机号').click();
    },
    [
      ['核对更换手机号的影响', (p) => D(p, '更换登录手机号').locator('p')],
      [
        '输入全系统未占用的新号码',
        (p) => D(p, '更换登录手机号').getByLabel(/新手机号/),
      ],
    ],
    { platform: true, added: true },
  ],
  [
    'company-create',
    '/system/companies',
    (p) => B(p, /创建公司$/).click(),
    [
      ['填写公司名称', (p) => D(p, '创建公司').getByLabel(/公司名称/)],
      [
        '可选填管理员手机号',
        (p) => D(p, '创建公司').getByLabel('管理员手机号'),
      ],
    ],
    { platform: true },
  ],
  [
    'company-create-success',
    '/system/companies',
    async (p) => {
      await B(p, /创建公司$/).click();
      const dialog = D(p, '创建公司');
      await dialog.getByLabel(/公司名称/).fill(other.companyName);
      await L(dialog, '管理员手机号').fill(phone);
      await dialog.getByRole('button', { name: /确\s*定/ }).click();
    },
    [
      [
        '核对系统生成的管理员账号',
        (p) => D(p, '公司创建成功').getByText(/管理员账号/),
      ],
      [
        '核对可选的登录手机号',
        (p) => D(p, '公司创建成功').getByText(/登录手机号/),
      ],
      [
        '初始密码仅在成功提示中展示',
        (p) => D(p, '公司创建成功').getByText(/^初始密码：/),
      ],
    ],
    { platform: true },
  ],
  [
    'system-users',
    '/system/users',
    null,
    [
      [
        '按姓名或手机号核对用户',
        (p) => p.getByRole('row', { name: /演示经理/ }),
      ],
      ['进入新建用户', (p) => B(p, /新建用户$/)],
    ],
  ],
  [
    'system-user-new',
    '/system/users',
    (p) => B(p, /新建用户$/).click(),
    [
      ['填写用户姓名', (p) => D(p, '新建用户').getByLabel(/用户姓名/)],
      ['填写未占用的手机号', (p) => D(p, '新建用户').getByLabel(/手机号/)],
      ['选择用户的岗位', (p) => D(p, '新建用户').getByLabel(/岗位/)],
    ],
  ],
  [
    'phone-duplicate',
    '/system/users',
    async (p) => {
      await B(p, /新建用户$/).click();
      const d = D(p, '新建用户');
      await d.getByLabel(/用户姓名/).fill('演示人员');
      await d.getByLabel(/手机号/).fill(phone);
      await d.getByRole('switch').click();
      await d.getByRole('button', { name: /确\s*定/ }).click();
    },
    [
      ['重号时按提示联系平台管理员处理跨公司开户', (p) => T(p, duplicate)],
      ['核对填写的手机号', (p) => D(p, '新建用户').getByLabel(/手机号/)],
    ],
  ],
  [
    'employee-onboarding',
    '/onboarding/manual-demo',
    async (p) => {
      await p
        .locator('.ant-card-small')
        .filter({ has: T(p, '账号设置') })
        .scrollIntoViewIfNeeded();
    },
    [
      ['登记有效手机号作为登录账号', (p) => p.locator('input#phone')],
      [
        '设置登录密码和确认密码',
        (p) =>
          p
            .locator('.ant-card-small')
            .filter({ has: p.getByText('账号设置', { exact: true }) }),
      ],
    ],
    { public: true, tall: true },
  ],
  [
    'employee-profile',
    '/system/employees',
    (p) => p.getByRole('button', { name: /查看档案/ }).click(),
    [
      [
        '核对员工姓名和目标公司的岗位',
        (p) => D(p, '人员档案').getByText(name, { exact: true }),
      ],
      [
        '确认档案里的联系方式',
        (p) => D(p, '人员档案').getByText(phone, { exact: true }),
      ],
    ],
  ],
  [
    'all-attendance',
    '/oa/all-attendance',
    null,
    [
      ['按姓名或手机号搜索', (p) => p.getByPlaceholder('姓名或手机号')],
      ['核对考勤员工和组织', (p) => p.getByRole('row', { name: /演示经理/ })],
    ],
  ],
  [
    'manual-user-permissions',
    '/system/permissions',
    (p) => T(p, '用户权限配置').click(),
    [
      ['进入用户权限配置', (p) => T(p, '用户权限配置')],
      [
        '核对用户姓名所在的条目',
        (p) => p.getByRole('heading', { name, exact: true }),
      ],
    ],
  ],
];

function escape(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

async function addMark(locator, index) {
  await locator.waitFor({ state: 'visible', timeout: 4500 });
  const count = await locator.count();
  if (count !== 1) throw Error(`标注目标数量 ${count}`);
  const box = await locator.boundingBox();
  const { width, height } = locator.page().viewportSize();
  if (
    !box ||
    box.width < 2 ||
    box.height < 2 ||
    box.x < 0 ||
    box.y < 0 ||
    box.x + box.width > width + 1 ||
    box.y + box.height > height + 1
  ) {
    throw Error(`标注超出截图范围 ${JSON.stringify(box)}`);
  }
  await locator.evaluate((element, index) => {
    element.style.outline = '2px solid #1677ff';
    element.style.outlineOffset = '1px';
    const rect = element.getBoundingClientRect();
    const layer = document.querySelector('[data-manual-marks]');
    const badge = document.createElement('span');
    badge.textContent = String(index);
    Object.assign(badge.style, {
      position: 'fixed',
      left: `${rect.right - 18}px`,
      top: `${Math.max(2, rect.top - 8)}px`,
      zIndex: '2147483647',
      background: '#1677ff',
      color: '#fff',
      border: '2px solid white',
      borderRadius: '100%',
      width: '21px',
      height: '21px',
      textAlign: 'center',
      font: 'bold 12px/17px system-ui',
      pointerEvents: 'none',
    });
    layer.appendChild(badge);
    const marker = badge.getBoundingClientRect();
    if (
      Math.abs(marker.left - (rect.right - 18)) > 1 ||
      Math.abs(marker.top - Math.max(2, rect.top - 8)) > 1
    )
      throw Error(`编号 ${index} 与标注目标错位`);
  }, index);
}

export async function capture(
  browser,
  [key, route, prepare, notes, scenario = {}],
  mobile,
  {
    installFixtures = fixtures,
    baseUrl = url,
    version = 'v3',
    sourceDir = rawDir,
  } = {},
) {
  const filename = (mobile ? 'mobile-' : '') + key;
  const viewport = {
    width: mobile ? 390 : 1280,
    height: scenario.height ?? (mobile ? 844 : scenario.tall ? 1200 : 900),
  };
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    await installFixtures(page, scenario);
    await page.goto(baseUrl + route, { waitUntil: 'domcontentloaded' });
    if (prepare) await prepare(page);
    for (const [, locate] of notes)
      await locate(page).waitFor({ state: 'visible', timeout: 5000 });
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({
      content:
        '* { animation-duration: 1ms !important; animation-delay: 0ms !important; transition-duration: 1ms !important; transition-delay: 0ms !important; }',
    });
    await page.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      const finiteAnimations = document
        .getAnimations()
        .filter((animation) =>
          Number.isFinite(animation.effect?.getComputedTiming().endTime),
        );
      await Promise.allSettled(
        finiteAnimations.map((animation) => animation.finished),
      );
      await new Promise(requestAnimationFrame);
    });
    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    if (mobile && overflows) throw Error('移动页面横向溢出');
    if (key === 'system-user-new' || key === 'phone-duplicate') {
      const hint = D(page, '新建用户').getByText(/^初始密码：/);
      await hint.evaluate((element) => {
        element.textContent = '初始密码：已隐藏';
      });
    }
    const raw = path.join(sourceDir, filename + '.png');
    await page.screenshot({ path: raw });
    await page.evaluate(() => {
      const layer = document.createElement('div');
      layer.dataset.manualMarks = '';
      layer.setAttribute('popover', 'manual');
      Object.assign(layer.style, {
        position: 'fixed',
        inset: '0',
        margin: '0',
        padding: '0',
        border: '0',
        background: 'transparent',
        overflow: 'visible',
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      });
      document.documentElement.appendChild(layer);
      layer.showPopover();
    });
    for (let i = 0; i < notes.length; i++)
      await addMark(notes[i][1](page), i + 1);
    await page.waitForTimeout(90);
    const marked = await page.screenshot();
    const file = path.join(
      'docs/images',
      mobile ? 'mobile-' + version : 'dom-' + version,
      filename + '.png',
    );
    const rail = await context.newPage({
      viewport: { width: viewport.width + 318, height: viewport.height },
    });
    await rail.setViewportSize({
      width: viewport.width + 318,
      height: viewport.height,
    });
    await rail.setContent(
      `<style>*{box-sizing:border-box}body{margin:0;display:flex;font:15px/1.6 system-ui;color:#182c43;background:#f2f6fa}aside{flex:0 0 318px;padding:22px}h2{font-size:20px;margin:0 0 16px}p{display:flex;gap:10px;padding:12px;margin:0 0 10px;background:white;border:1px solid #d7e4f1;border-radius:8px;overflow-wrap:anywhere}b{flex:none;border-radius:50%;width:22px;height:22px;background:#1677ff;color:white;text-align:center}small{color:#526a82}</style><img width="${
        viewport.width
      }" height="${
        viewport.height
      }" src="data:image/png;base64,${marked.toString(
        'base64',
      )}"><aside><h2>操作说明</h2>${notes
        .map(
          ([text], i) => `<p><b>${i + 1}</b><span>${escape(text)}</span></p>`,
        )
        .join('')}<small>隔离接口演示数据${
        mobile ? ' · 390 CSS px' : ''
      }</small></aside>`,
    );
    // Chrome 调整标注页视口后需等待合成完成，防止首屏内容重复出现在底部。
    await rail.evaluate(() => document.images[0].decode());
    await rail.waitForTimeout(400);
    await rail.screenshot({ path: file });
    console.log('captured', filename);
    return {
      name: filename,
      file,
      raw,
      viewport,
      notes: notes.map(([text]) => text),
    };
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch();
  const manifest = [];
  const failures = [];
  const selected = new Set(process.argv.slice(2));
  try {
    for (const dir of [rawDir, 'docs/images/dom-v3', 'docs/images/mobile-v3'])
      await mkdir(dir, { recursive: true });
    for (const scenario of scenarios) {
      for (const mobile of scenario[4]?.both ? [false, true] : [false]) {
        const key = (mobile ? 'mobile-' : '') + scenario[0];
        if (selected.size && !selected.has(key)) continue;
        try {
          manifest.push(await capture(browser, scenario, mobile));
        } catch (error) {
          failures.push(key);
          console.error(key, error.message);
        }
      }
    }
    const manifestPath = path.join(
      root,
      'docs/images/manual-session-v3-manifest.json',
    );
    if (!selected.size && !failures.length)
      await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    if (failures.length) {
      console.error('Failed:', failures.join(', '));
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();

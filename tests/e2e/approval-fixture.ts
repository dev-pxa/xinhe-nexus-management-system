import { Page } from '@playwright/test';

export async function approvalFixture(
  page: Page,
  type: string,
  detail: Record<string, any>,
  node: string,
) {
  const task = {
    type,
    id: detail.id,
    accountId: 21,
    companyId: 2,
    companyName: '乙公司',
    documentNo: detail.claimNo,
    applicantName: detail.applicantName || '李青',
    node,
    submittedAt: '2026-11-18T09:00:00',
  };
  const path = '/api/approval-center/tasks';
  await page.route(
    '**/api/approval-center/reminders/' + type + '/' + detail.id + '?company=*',
    (route) =>
      route.fulfill({
        json: { code: 0, data: { enabled: false, revision: 0, records: [] } },
      }),
  );
  const item = path + '/2/21/' + type + '/' + detail.id;
  const state = { body: undefined as Record<string, unknown> | undefined };
  await page.route('**' + path + '*', (route) =>
    route.fulfill({
      json: {
        code: 0,
        data: {
          items: state.body ? [] : [task],
          total: state.body ? 0 : 1,
          companies: [{ id: 2, name: '乙公司' }],
        },
      },
    }),
  );
  await page.route('**' + item, (route) =>
    route.fulfill({
      json: { code: 0, data: { task, data: detail, companyName: '乙公司' } },
    }),
  );
  await page.route('**' + item + '/decision', (route) => {
    state.body = route.request().postDataJSON();
    return route.fulfill({ json: { code: 0, data: null } });
  });
  return state;
}

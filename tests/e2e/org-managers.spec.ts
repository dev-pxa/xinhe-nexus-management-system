import { expect, test } from '@playwright/test';

for (const width of [1366, 390]) {
  test(
    '负责人岗位多选、人员去重、空岗提示和移除确认 ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 880 });
      const org = {
        id: 8,
        orgName: '销售部',
        orgCode: 'SALES',
        orgLevel: 1,
        orgPath: '/8/',
        status: 'ENABLED',
        version: 1,
        managerPositionIds: [1],
      };
      const people = [
        { id: 1, name: '张三' },
        { id: 2, name: '李四' },
        { id: 3, name: '王五' },
      ];
      const jobs = ['总监', '副总监', '主管'].map((positionName, i) => ({
        id: i + 1,
        positionName,
        positionCode: 'D0' + (i + 1),
        orgUnitId: 8,
        status: 'ENABLED',
        members: i === 0 ? [people[0]] : i === 1 ? people : [],
      }));
      let writes = 0;
      await page.route('**/api/**', async (route) => {
        const r = route.request(),
          path = new URL(r.url()).pathname;
        let data: unknown = [];
        if (path === '/api/auth/current')
          data = {
            id: 16,
            name: '管理员',
            companyId: 2,
            companyName: '云舟',
            roles: ['COMPANY_ADMIN'],
            permissions: [],
          };
        if (path.includes('feishu-reminders')) data = false;
        if (path.endsWith('/org-units/tree'))
          data = [
            {
              ...org,
              managerPositions: jobs
                .filter((j) => org.managerPositionIds.includes(j.id))
                .map((j) => ({ id: j.id, name: j.positionName })),
              managers: org.managerPositionIds.includes(2)
                ? people
                : [people[0]],
            },
          ];
        if (path.endsWith('/positions')) data = jobs;
        if (r.method() === 'PUT' && path.endsWith('/org-units/8')) {
          org.managerPositionIds = r.postDataJSON().managerPositionIds;
          writes++;
        }
        await route.fulfill({ json: { code: 0, data } });
      });
      await page.goto('/system/organization');
      const edit = page
        .getByRole('button', { name: '编辑组织' })
        .filter({ visible: true });
      await edit.click();
      const modal = page.locator('.ant-modal').filter({ hasText: '保存修改' });
      await expect(modal.getByText(/1 个岗位，共 1 名负责人/)).toBeVisible();
      if (width === 390) {
        await modal.getByRole('button', { name: '选择负责人岗位' }).click();
        const drawer = page.locator('.ant-drawer-content');
        await drawer.getByPlaceholder('搜索岗位名称或编码').fill('D02');
        await drawer.getByRole('checkbox', { name: /副总监/ }).check();
        await drawer.getByPlaceholder('搜索岗位名称或编码').clear();
        await drawer.getByRole('checkbox', { name: /主管/ }).check();
        await drawer.getByRole('button', { name: '确定选择' }).click();
      } else {
        await modal
          .locator('.ant-select-multiple .ant-select-selector')
          .click();
        for (const code of ['D02', 'D03']) {
          await modal.getByRole('combobox', { name: '负责人岗位' }).fill(code);
          await page
            .locator('.ant-select-item-option-content')
            .filter({ hasText: code })
            .click();
        }
        await page.keyboard.press('Escape');
      }
      await expect(modal.getByText(/3 个岗位，共 3 名负责人/)).toBeVisible();
      await expect(modal.getByText('暂无在岗人员')).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        )
        .toBe(true);
      const save = modal.getByRole('button', { name: '保存修改' });
      await expect(save).toHaveCSS('background-color', 'rgb(23, 102, 170)');
      await save.click();
      await expect.poll(() => org.managerPositionIds).toEqual([1, 2, 3]);
      await expect(modal).toBeHidden();
      await edit.click();
      await expect(modal.getByText(/3 个岗位，共 3 名负责人/)).toBeVisible();
      if (width === 390) {
        await modal.getByRole('button', { name: '选择负责人岗位' }).click();
        const drawer = page.locator('.ant-drawer-content');
        for (const box of await drawer.getByRole('checkbox').all())
          await box.uncheck();
        await drawer.getByRole('button', { name: '确定选择' }).click();
      } else {
        await modal.locator('.ant-select-multiple').hover();
        await modal.locator('.ant-select-clear').click();
      }
      const confirm = page.locator('.ant-modal-confirm');
      await expect(confirm).toContainText('移除全部 3 个负责人岗位');
      await expect(confirm.getByRole('button', { name: '确认移除' })).toHaveCSS(
        'background-color',
        'rgb(255, 77, 79)',
      );
      await confirm.getByRole('button', { name: /取\s*消/ }).click();
      await expect(confirm).toBeHidden();
      await expect(modal.getByText(/3 个岗位，共 3 名负责人/)).toBeVisible();
      expect(writes).toBe(1);
    },
  );
}

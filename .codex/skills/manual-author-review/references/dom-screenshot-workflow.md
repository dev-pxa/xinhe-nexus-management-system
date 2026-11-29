# DOM 精确截图与标注规范

## 适用条件

页面能通过浏览器打开且 Playwright 可以访问 DOM 时，必须采用本规范。只有远程桌面、Canvas、视频帧或无法访问 DOM 的第三方页面才允许使用视觉定位；使用降级方案时要明确说明并增加人工复核。

## 从手册步骤设计截图

从真实操作流程反推截图清单，检查以下节点是否需要配图：

1. 入口：菜单、列表、页面标题。
2. 操作：新建、编辑、查询、审批等触发按钮。
3. 填写：必填字段、关键选项、上传区域。
4. 确认：保存、提交、通过、驳回及影响提示。
5. 结果：列表状态、详情节点、成功提示或失败处理。

一张图通常标 2–4 个重点。目标超过 4 个、跨越多个视口或说明过长时拆图，不要为了减少图片数量压缩信息。

## 定位器优先级

按稳定性优先选择：

1. `getByTestId()` 或项目约定的稳定测试属性。
2. `getByRole()` 配合可访问名称。
3. `getByLabel()`、`getByPlaceholder()`。
4. `getByText(text, { exact: true })`。
5. 限定在明确弹窗、卡片、工具栏或表格内的稳定 CSS 选择器。

不要使用像素坐标、窗口比例或图片模板匹配作为 DOM 可用页面的主要定位方式。不要随意用 `first()` 或 `nth()` 掩盖重复匹配；文本重复时应缩小定位范围。

每个目标至少执行以下校验：

```js
const count = await locator.count();
if (count !== 1) throw new Error(`目标匹配数量异常：${count}`);
await locator.waitFor({ state: 'visible' });
const box = await locator.boundingBox();
if (!box || box.width < 2 || box.height < 2) throw new Error('目标没有可见区域');
if (
  box.x < 0 ||
  box.y < 0 ||
  box.x + box.width > viewport.width ||
  box.y + box.height > viewport.height
) throw new Error('目标超出当前截图范围');
```

## 页面状态准备

- 每张图使用明确角色和路由进入，等待页面主体和网络请求稳定。
- 截图前完成菜单展开、弹窗打开、筛选输入或详情进入，并关闭动画。
- 不为截图提交新增、删除、审批、密码修改等有业务副作用的动作。
- 需要草稿、附件或审批数据时先校验数据存在；缺少数据时使用真实空状态、准备可回滚测试数据或报告阻塞，不伪造业务结果。
- 使用测试账号和脱敏数据，避免姓名、手机号、证件号、密钥和生产数据进入截图。

## 元素描边和编号

优先直接修改真实元素样式，不要根据估算坐标另画矩形：

```js
await locator.evaluate((element, { index, tone }) => {
  const color = tone === 'warning' ? '#F97316' : '#1677FF';
  element.style.outline = `3px solid ${color}`;
  element.style.outlineOffset = '3px';
  element.style.borderRadius ||= '4px';

  const rect = element.getBoundingClientRect();
  const badge = document.createElement('div');
  badge.textContent = String(index);
  Object.assign(badge.style, {
    position: 'fixed',
    zIndex: '2147483647',
    left: `${Math.max(4, rect.left + 4)}px`,
    top: `${Math.max(4, rect.top + 4)}px`,
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#fff',
    background: color,
    border: '2px solid #fff',
    boxShadow: '0 1px 6px rgba(0,0,0,.35)',
    font: '700 16px/1 Arial, sans-serif',
    pointerEvents: 'none',
  });
  document.body.appendChild(badge);
}, { index, tone });
```

蓝色表示普通操作，橙色表示风险、限制或需要特别核对的操作。编号贴在元素内部边缘，不能超出图片或遮挡关键字段内容。

## 右侧说明栏

推荐业务截图使用 `1280×800`，成品增加约 `360px` 说明栏，形成 `1640×800`：

- 编号与页面中的编号完全一致。
- 使用完整动作短句，如“选择需要补录的人员”，不要只写字段名。
- 使用 `overflow-wrap:anywhere` 等规则自动换行，禁止文字超框。
- 说明卡按阅读顺序排列并保留固定间距，不根据目标纵坐标强行排布。
- 默认不画从说明栏跨到控件的长箭头。只有编号无法清晰对应时才使用不交叉的短引线。

在独立 Playwright 页面中将原截图和说明栏合成，避免加宽业务页面后触发响应式布局变化。

## 滚动规则

滚动必须发生在添加任何编号之前：

```js
await section.scrollIntoViewIfNeeded();
await page.evaluate(() => window.scrollBy(0, -70));
// 此后不得滚动，再统一校验并标注当前视口内的所有目标。
```

编号通常使用 `position: fixed`。标注后滚动会导致编号留在原位置、真实元素移动，因此标注函数内部不得调用 `scrollIntoViewIfNeeded()`。后续目标不在当前视口时必须拆图。

## 文件组织与缓存

推荐结构：

```text
docs/images/
├── dom-source-v1/   # 未标注原图
└── dom-v1/          # 标注成品
```

重新设计标注规范时创建 `dom-v2` 并更新 Markdown 引用。不要只覆盖同名旧图，否则浏览器、CDN 或飞书可能继续显示缓存版本。

文件名要体现模块、角色和页面状态，例如：

- `oa-employee-correction-modal.png`
- `oa-admin-attendance-entry.png`
- `system-position-new-modal.png`

## 自动化与人工验收

截图脚本应逐项输出成功文件名，任一任务失败时最终返回非零状态。至少检查：

- 手册中每个图片引用都存在，且没有继续引用旧版本目录。
- 图片尺寸统一，编号数量与说明数量一致。
- 全量脚本能从头运行成功，失败项没有复用旧图。
- 抽检登录、导航、表单弹窗、表格、长页面和权限密集页面。
- 描边、编号、右侧文案与实际控件逐项对应，没有文字截断或敏感信息。

每张图片下的图注要写明使用角色、页面状态、编号含义和必要限制。空列表必须说明是空状态；测试账号缺少档案、附件或审批数据时要如实描述，不能把空状态写成存在操作按钮。

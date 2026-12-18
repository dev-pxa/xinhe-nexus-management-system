import ManualLink from '@/components/ManualLink';
import { AppstoreOutlined } from '@ant-design/icons';
import {
  Link,
  useAccessMarkedRoutes,
  useAppData,
  type IRoute,
} from '@umijs/max';
import { Button, Drawer, Menu, type MenuProps } from 'antd';
import { useMemo, useState } from 'react';

type MenuRoute = ReturnType<typeof useAppData>['clientRoutes'][number] & {
  name?: string;
  hideInMenu?: boolean;
  originPath?: string;
  icon?: React.ReactNode;
  access?: string;
};

// Umi marks access on the supplied tree in place. Keep the shared router untouched.
function copyMenu(routes: MenuRoute[]): IRoute[] {
  return routes
    .filter(
      (r) => r.name && !r.hideInMenu && !r.redirect && r.path !== '/dashboard',
    )
    .map(({ id, name, path, originPath, access, icon, children }) => ({
      id,
      absPath: originPath || path || '',
      name,
      path: originPath || path || '',
      access,
      icon,
      children: children && copyMenu(children),
    }));
}

function itemsFor(routes: IRoute[]): NonNullable<MenuProps['items']> {
  const items: NonNullable<MenuProps['items']> = [];
  for (const route of routes) {
    if (route.unaccessible || !route.path) continue;
    const children = route.children?.length
      ? itemsFor(route.children)
      : undefined;
    if (children && !children.length) continue;
    items.push({
      key: route.path,
      icon: route.icon,
      label: children ? route.name : <Link to={route.path}>{route.name}</Link>,
      children,
    });
  }
  return items;
}

export default function AppSwitcher() {
  const [open, setOpen] = useState(false);
  const { clientRoutes } = useAppData();
  const tree = useMemo(
    () =>
      copyMenu(
        clientRoutes.find((r) => r.id === 'ant-design-pro-layout')?.children ||
          [],
      ),
    [clientRoutes],
  );
  const routes = useAccessMarkedRoutes(tree);
  return (
    <>
      <Button
        aria-label="应用导航"
        title="切换应用"
        className="ai-app-switch"
        aria-expanded={open}
        aria-haspopup="dialog"
        icon={<AppstoreOutlined />}
        onClick={() => setOpen(true)}
      >
        <span className="ai-nav-label">应用导航</span>
      </Button>
      <Drawer
        placement="left"
        title="应用导航"
        width="min(86vw, 340px)"
        open={open}
        onClose={() => setOpen(false)}
        className="ai-app-drawer"
        footer={<ManualLink />}
      >
        <nav aria-label="业务页面">
          <Menu
            mode="inline"
            selectable={false}
            items={itemsFor(routes)}
            onClick={() => setOpen(false)}
          />
        </nav>
      </Drawer>
    </>
  );
}

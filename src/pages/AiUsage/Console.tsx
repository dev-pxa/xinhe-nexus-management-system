import {
  ArrowLeftOutlined,
  BarChartOutlined,
  BellOutlined,
  ExclamationCircleOutlined,
  FileTextOutlined,
  HomeOutlined,
  MenuOutlined,
} from '@ant-design/icons';
import { history, useAccess } from '@umijs/max';
import { Badge, ConfigProvider, Drawer } from 'antd';
import { useState, type ReactNode } from 'react';
import './console.less';
import { SymbolIcon } from './Symbols';

export const budgetUrl = (company?: number) =>
  '/system/ai-usage/budget' + (company == null ? '' : '?company=' + company);

type Props = {
  children: ReactNode;
  active?: number | 'budget';
  select?: (tab: number) => void;
  company?: number;
  warning?: boolean;
  problems?: number;
};

export function Console({
  children,
  active,
  select,
  company,
  warning,
  problems,
}: Props) {
  const { isPlatformAdmin } = useAccess();
  const [menu, showMenu] = useState(false);
  const [notice, showNotice] = useState(false);
  function go(tab: number) {
    showMenu(false);
    showNotice(false);
    if (select) select(tab);
    else history.push('/system/ai-usage' + (tab ? '?tab=' + tab : ''));
  }
  function showBudget() {
    showMenu(false);
    showNotice(false);
    if (active !== 'budget') history.push(budgetUrl(company));
  }
  const links = [
    {
      icon: <HomeOutlined />,
      name: isPlatformAdmin ? '平台总览' : '公司总览',
      tab: 0,
    },
    { icon: <SymbolIcon name="layers" />, name: '模型与功能', tab: 1 },
    { icon: <BarChartOutlined />, name: '用量与费用', tab: 'budget' as const },
    { icon: <SymbolIcon name="database" />, name: '缓存分析', tab: 2 },
    { icon: <FileTextOutlined />, name: '调用记录', tab: 3 },
    { icon: <ExclamationCircleOutlined />, name: '质量与异常', tab: 4 },
  ];
  const sidebar = (
    <div className="console-links">
      <div className="console-logo">
        <i aria-hidden="true" />
        AI 用量与费用
      </div>
      {links.map((l) => (
        <button
          type="button"
          key={l.name}
          aria-label={l.name}
          aria-current={active === l.tab ? 'page' : undefined}
          onClick={() => (l.tab === 'budget' ? showBudget() : go(l.tab))}
        >
          {l.icon}
          {l.name}
          {l.tab === 'budget' && warning && <Badge dot color="#ff924b" />}
        </button>
      ))}
      <button
        className="console-back"
        aria-label="返回工作台"
        type="button"
        onClick={() => history.push('/dashboard')}
      >
        <ArrowLeftOutlined />
        返回工作台
      </button>
    </div>
  );
  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#0967ff',
          colorText: '#0b1836',
          colorBorder: '#cbd9ec',
          borderRadius: 7,
          colorBgLayout: '#f4f8ff',
          controlHeight: 36,
        },
        components: { Button: { defaultShadow: '0 1px 2px #16387006' } },
      }}
    >
      <div className="ai-console">
        <div className="console-frame">
          <aside aria-label="用量导航">{sidebar}</aside>
          <header className="console-top">
            <button
              type="button"
              aria-label="打开导航"
              onClick={() => showMenu(true)}
            >
              <MenuOutlined />
            </button>
            AI 用量与费用
            <button
              type="button"
              aria-label="用量提醒"
              onClick={() => showNotice(true)}
            >
              <Badge dot color="#0967ff" count={warning || problems ? 1 : 0}>
                <BellOutlined />
              </Badge>
            </button>
          </header>
          {children}
        </div>
      </div>
      <Drawer
        placement="left"
        width={252}
        open={menu}
        onClose={() => showMenu(false)}
        className="console-menu"
        closable={false}
        destroyOnHidden
      >
        {sidebar}
      </Drawer>
      <Drawer
        placement="right"
        width="min(365px,94vw)"
        title="用量提醒"
        open={notice}
        onClose={() => showNotice(false)}
        className="console-notice"
      >
        {warning && <p>本月预算已达到提醒线</p>}
        {problems != null && (
          <p>
            {problems
              ? '当前范围有 ' + problems.toLocaleString('zh-CN') + ' 次异常请求'
              : '当前范围没有异常请求'}
          </p>
        )}
        {active !== 'budget' && (
          <button type="button" onClick={showBudget}>
            查看用量与费用
          </button>
        )}
        <button type="button" onClick={() => go(4)}>
          查看质量与异常
        </button>
      </Drawer>
    </ConfigProvider>
  );
}

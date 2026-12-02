import { CalendarOutlined } from '@ant-design/icons';
import { theme } from 'antd';
import type { CSSProperties, ReactNode } from 'react';
import styles from './workspace.less';

export default function PlanHeader({
  title,
  action,
  compact = false,
  plain = false,
}: {
  title: string;
  action?: ReactNode;
  compact?: boolean;
  plain?: boolean;
}) {
  const { token } = theme.useToken();
  return (
    <header
      className={`${styles.header} ${
        plain ? styles.plain : compact ? styles.compact : ''
      }`}
      style={
        {
          '--plan-header-border': token.colorBorderSecondary,
          '--plan-header-surface': token.colorBgContainer,
          '--plan-header-text': token.colorTextHeading,
          '--plan-header-icon-bg': token.colorPrimaryBg,
          '--plan-header-icon': token.colorPrimaryText,
        } as CSSProperties
      }
    >
      <div className={styles.heading}>
        {!plain && (
          <span className={styles.icon} aria-hidden="true">
            <CalendarOutlined />
          </span>
        )}
        <h1>{title}</h1>
      </div>
      {action && <div className={styles.action}>{action}</div>}
    </header>
  );
}

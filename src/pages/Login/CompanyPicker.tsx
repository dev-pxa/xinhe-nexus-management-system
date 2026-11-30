import xinheLogo from '@/assets/xinhe-logo.png';
import type { CompanyChoice } from '@/services/feishu';
import {
  ApartmentOutlined,
  ArrowLeftOutlined,
  BankOutlined,
  LoadingOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { Button } from 'antd';
import { useEffect, useRef } from 'react';
import styles from './index.less';

export function Brand() {
  return (
    <div className={styles.brand}>
      <img src={xinheLogo} alt="芯河智枢 Logo" width={44} height={44} />
      <span>芯河智枢</span>
    </div>
  );
}

export function CompanyPicker({
  companies,
  selecting,
  choose,
  back,
}: {
  companies: CompanyChoice[];
  selecting?: number;
  choose: (id: number, companyId?: number | null) => void;
  back: () => void;
}) {
  const selectionTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    selectionTitle.current?.focus();
  }, []);
  return (
    <section aria-labelledby="company-choice-title">
      <Brand />
      <header className={styles.selectionHeader}>
        <h1 id="company-choice-title" ref={selectionTitle} tabIndex={-1}>
          选择登录公司
        </h1>
        <p>该账号关联 {companies.length} 家公司，请选择本次进入的公司。</p>
      </header>
      <ul className={styles.companyList} aria-label="可登录公司">
        {companies.map(({ accountId, companyId, companyName }) => (
          <li key={accountId + ':' + (companyId ?? '')}>
            <button
              type="button"
              className={styles.companyOption}
              onClick={() => void choose(accountId, companyId)}
              aria-busy={selecting === accountId}
              disabled={selecting !== undefined}
            >
              <span className={styles.companyIcon} aria-hidden="true">
                {companyName ? <BankOutlined /> : <ApartmentOutlined />}
              </span>
              <span className={styles.companyName}>
                {companyName || '平台管理'}
              </span>
              <span className={styles.companyAction} aria-hidden="true">
                {selecting === accountId ? (
                  <LoadingOutlined />
                ) : (
                  <RightOutlined />
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <footer className={styles.selectionFooter}>
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          disabled={selecting !== undefined}
          onClick={back}
        >
          返回登录
        </Button>
      </footer>
    </section>
  );
}

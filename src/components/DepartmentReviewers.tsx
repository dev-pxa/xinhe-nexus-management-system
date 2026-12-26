import { request } from '@umijs/max';
import { Alert } from 'antd';
import { useEffect, useState } from 'react';

export default function DepartmentReviewers({
  type,
}: {
  type: 'CORRECTION' | 'SALES' | 'ERP';
}) {
  const [names, setNames] = useState<string[]>();
  useEffect(() => {
    let active = true;
    request<API.ApiResponse<string[]>>(
      '/api/approval-center/department-reviewers',
      { params: { type }, skipErrorHandler: true },
    )
      .then(({ data }) => {
        if (active && Array.isArray(data)) setNames(data);
      })
      .catch(() => {
        /* Submission rechecks the current route. */
      });
    return () => {
      active = false;
    };
  }, [type]);
  if (!names) return null;
  return (
    <Alert
      type={names.length ? 'info' : 'warning'}
      showIcon
      style={{ marginBottom: 12, overflowWrap: 'anywhere' }}
      message={
        names.length
          ? '预计审批人　' +
            names.join('、') +
            (names.length > 1 ? '（任一人审批）' : '')
          : '未找到具备审批权限的负责人，请联系管理员配置。'
      }
    />
  );
}

import { api, errorText } from '@/pages/ApprovalCenter/tasksApi';
import { useModel } from '@umijs/max';
import { useCallback, useEffect, useState } from 'react';

const endpoint = '/api/approval-center/feishu-reminders';

export default function useApprovalReminders(): {
  enabled?: boolean;
  error?: string;
  save: (enabled: boolean) => Promise<void>;
  reload: () => void;
} {
  const { initialState } = useModel('@@initialState');
  const user = initialState?.currentUser;
  const scope = user?.companyId ? user.companyId + ':' + user.id : '';
  const [result, setResult] = useState<{
    scope: string;
    enabled?: boolean;
    error?: string;
  }>();
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    let active = true;
    setResult(undefined);
    if (scope)
      api<boolean>(endpoint)
        .then((enabled) => {
          if (active) setResult({ scope, enabled });
        })
        .catch((e) => {
          if (active) setResult({ scope, error: errorText(e) });
        });
    return () => {
      active = false;
    };
  }, [scope, revision]);
  const save = async (enabled: boolean) => {
    await api(endpoint + '?enabled=' + enabled, { method: 'POST' });
    setResult({ scope, enabled });
  };
  return { ...(result?.scope === scope ? result : {}), save, reload };
}

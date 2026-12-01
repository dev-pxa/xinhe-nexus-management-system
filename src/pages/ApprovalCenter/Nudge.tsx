import { BellOutlined } from '@ant-design/icons';
import { useModel } from '@umijs/max';
import { Button, message } from 'antd';
import { useRef, useState } from 'react';
import styles from './Nudge.less';
import { api, errorText, type Kind } from './tasksApi';

export default function Nudge({
  kind,
  id,
  node,
}: {
  kind: Kind;
  id: number;
  node: string;
}) {
  const { enabled } = useModel('approvalReminders');
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  if (!enabled) return null;
  async function send() {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    try {
      await api(
        '/api/approval-center/reminders/' +
          kind +
          '/' +
          id +
          '?node=' +
          encodeURIComponent(node),
        { method: 'POST' },
      );
      message.success('已发起催办');
    } catch (e) {
      message.error(errorText(e));
    } finally {
      busy.current = false;
      setSending(false);
    }
  }
  return (
    <span className={styles.placement}>
      <Button
        className={styles.nudge}
        type="primary"
        icon={<BellOutlined aria-hidden="true" />}
        loading={sending}
        onClick={send}
      >
        {sending ? '催办中' : '催一下'}
      </Button>
    </span>
  );
}

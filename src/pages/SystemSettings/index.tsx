import { PageContainer } from '@ant-design/pro-components';
import { useModel } from '@umijs/max';
import {
  Alert,
  Button,
  Card,
  message,
  Space,
  Spin,
  Switch,
  Tabs,
  Typography,
} from 'antd';
import { useState } from 'react';
import { errorText } from '../ApprovalCenter/tasksApi';

export default function SystemSettings() {
  const { enabled, error, reload, save } = useModel('approvalReminders');
  const [saving, setSaving] = useState(false);
  async function change(value: boolean) {
    setSaving(true);
    try {
      await save(value);
      message.success(value ? '已开启审核飞书提醒' : '已关闭审核飞书提醒');
    } catch (e) {
      message.error(errorText(e));
    } finally {
      setSaving(false);
    }
  }
  return (
    <PageContainer title="系统设置">
      <Card>
        <Tabs
          items={[
            {
              key: 'feishu',
              label: '飞书',
              children: error ? (
                <Alert
                  type="error"
                  message={error}
                  action={<Button onClick={reload}>重试</Button>}
                />
              ) : enabled === undefined ? (
                <Spin />
              ) : (
                <>
                  <Space size="middle">
                    <Typography.Text strong>审核飞书提醒</Typography.Text>
                    <Switch
                      aria-label="审核飞书提醒"
                      checked={enabled}
                      loading={saving}
                      onChange={change}
                    />
                  </Space>
                  <Typography.Paragraph
                    type="secondary"
                    style={{ marginTop: 8 }}
                  >
                    开启后，提交申请或进入下一审核节点时会自动提醒当前审核人。申请人可点击「催一下」，并在审批通过或驳回后收到结果提醒。
                  </Typography.Paragraph>
                </>
              ),
            },
          ]}
        />
      </Card>
    </PageContainer>
  );
}

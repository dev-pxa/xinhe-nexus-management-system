import { data } from '@/services/ai';
import { Alert, Form, InputNumber, Modal } from 'antd';
import { useState } from 'react';
import { base, Budget } from './metrics';

export function BudgetEditor({
  target,
  close,
  refresh,
}: {
  target: Budget;
  close: () => void;
  refresh: () => void;
}) {
  const [form] = Form.useForm();
  const [saving, lock] = useState(false);
  const [failed, fail] = useState(false);
  return (
    <Modal
      width={400}
      title={'设置预算 · ' + target.label}
      open
      onCancel={close}
      okText="保存"
      cancelText="取消"
      onOk={() => form.submit()}
      confirmLoading={saving}
    >
      <Form
        form={form}
        initialValues={{ amount: target.amount, warning: target.warning ?? 80 }}
        layout="vertical"
        onFinish={async (values) => {
          lock(true);
          try {
            await data(base + '/budget', 'PUT', {
              company: target.id,
              ...values,
            });
            close();
            refresh();
          } catch {
            fail(true);
          } finally {
            lock(false);
          }
        }}
      >
        <Form.Item
          label="月预算（元）"
          name="amount"
          rules={[
            {
              required: true,
              type: 'number',
              min: 0.01,
              message: '请输入月预算',
            },
          ]}
        >
          <InputNumber style={{ width: '100%' }} min={0.01} precision={2} />
        </Form.Item>
        <Form.Item
          label="提醒比例（%）"
          name="warning"
          rules={[
            {
              required: true,
              type: 'number',
              min: 1,
              max: 100,
              message: '请输入提醒比例',
            },
          ]}
        >
          <InputNumber
            style={{ width: '100%' }}
            min={1}
            max={100}
            precision={0}
          />
        </Form.Item>
        {failed && <Alert type="error" message="未能保存，请重试" />}
      </Form>
    </Modal>
  );
}

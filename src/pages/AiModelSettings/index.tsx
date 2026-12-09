import { data } from '@/services/ai';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Button, Card, Radio, Space, Spin, Tag } from 'antd';
import { useEffect, useState } from 'react';
type Settings = { activeModel: string; version: number; models: string[] };
const path = '/api/platform/ai/config';
export default function AiModelSettings() {
  const [cfg, setCfg] = useState<Settings>();
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);
  const load = async () => {
    try {
      const c = await data<Settings>(path);
      setCfg(c);
      setModel(c.activeModel);
    } catch {
      setFailed(true);
      setNote('无法读取平台配置');
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const apply = async (test: boolean) => {
    if (!cfg) return;
    setBusy(true);
    setNote('');
    try {
      const payload = { modelId: model, expectedVersion: cfg.version };
      if (test) await data(path + '/test', 'POST', { modelId: model });
      else {
        const next = await data<Settings>(path, 'PUT', payload);
        setCfg(next);
        setModel(next.activeModel);
      }
      setFailed(false);
      setNote(test ? '连接成功' : '已保存，下一轮对话使用所选模型。');
    } catch (e: any) {
      setFailed(true);
      setNote(e?.response?.data?.message || '请求失败，请重试');
      if (e?.response?.status === 409) await load();
    } finally {
      setBusy(false);
    }
  };
  return (
    <PageContainer title="助手模型设置">
      <Card title="全局对话模型" style={{ maxWidth: 700 }}>
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          <span>所有公司的助手使用此模型。切换后，从下一轮对话起生效。</span>
          {cfg ? (
            <Radio.Group
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                setNote('');
              }}
              disabled={busy}
            >
              <Space direction="vertical">
                {cfg.models.map((m) => (
                  <Radio key={m} value={m}>
                    {m}{' '}
                    {m === cfg.activeModel && <Tag color="blue">当前生效</Tag>}
                  </Radio>
                ))}
              </Space>
            </Radio.Group>
          ) : (
            !note && <Spin />
          )}
          {note && (
            <Alert
              showIcon
              type={failed ? 'error' : 'success'}
              message={note}
            />
          )}
          <Space wrap>
            {cfg ? (
              <>
                <Button disabled={busy} onClick={() => void apply(true)}>
                  测试连接
                </Button>
                <Button
                  type="primary"
                  disabled={busy || model === cfg.activeModel}
                  onClick={() => void apply(false)}
                >
                  保存模型
                </Button>
              </>
            ) : (
              <Button onClick={() => void load()}>重新加载</Button>
            )}
          </Space>
        </Space>
      </Card>
    </PageContainer>
  );
}

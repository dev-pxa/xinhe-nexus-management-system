import { ChangePasswordModal } from '@/components/AccountMenu';
import { data } from '@/services/ai';
import { getAuthenticatedUser } from '@/services/authState';
import { SafetyCertificateOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Space,
  Spin,
  Tag,
} from 'antd';
import { useEffect, useState } from 'react';
import { Console } from '../AiUsage/Console';
import './style.less';

type Profile = {
  id: string;
  provider: string;
  baseUrl: string;
  modelName: string;
  hasKey: boolean;
  revision: number;
  inputPrice: number;
  outputPrice: number;
  cachePrice: number;
};
type Settings = {
  activeModel: string;
  activeId?: string;
  version: number;
  models: string[];
  profiles?: Profile[];
};
const path = '/api/platform/ai/config';
const prices = [
  ['inputPrice', '输入单价'],
  ['outputPrice', '输出单价'],
  ['cachePrice', '缓存命中单价'],
] as const;
export default function AiModelSettings() {
  const [passwordOpen, setPasswordOpen] = useState(false);
  if (!getAuthenticatedUser()?.mustChangePassword)
    return <ModelConfiguration />;
  return (
    <Console>
      <main className="console-settings">
        <h1>助手模型设置</h1>
        <Card className="model-password">
          <SafetyCertificateOutlined
            className="model-password-icon"
            aria-hidden="true"
          />
          <div>
            <h2>请先更改初始密码</h2>
            <p>
              模型配置由所有公司共用。更改密码并重新登录后，即可管理模型和 API
              Key。
            </p>
            <Button type="primary" onClick={() => setPasswordOpen(true)}>
              更改密码
            </Button>
          </div>
        </Card>
        <ChangePasswordModal
          open={passwordOpen}
          onClose={() => setPasswordOpen(false)}
        />
      </main>
    </Console>
  );
}

function ModelConfiguration() {
  const [cfg, set] = useState<Settings>(),
    [selected, select] = useState(''),
    [busy, lock] = useState(false),
    [note, notify] = useState(''),
    [failed, error] = useState(false);
  const [editing, edit] = useState<Partial<Profile>>(),
    [form] = Form.useForm();
  const active = cfg?.activeId || cfg?.activeModel;
  const profiles =
    cfg?.profiles ??
    (cfg?.models || []).map(
      (modelName) => ({ modelName, id: modelName } as Profile),
    );
  const target = profiles.find((x) => x.id === selected);
  function accept(c: Settings) {
    set(c);
    select(c.activeId || c.activeModel);
  }
  async function run(
    action: 'load' | 'test' | 'activate' | 'save' | 'remove',
    values?: any,
    id?: string,
  ) {
    lock(true);
    notify('');
    try {
      if (action === 'load') accept(await data<Settings>(path));
      else if (action === 'test') {
        // Allow the backend's two-minute model timeout to return its own error.
        await data(
          path + '/test',
          'POST',
          {
            id: cfg?.profiles ? selected : undefined,
            modelId: target?.modelName,
          },
          { timeout: 125_000 },
        );
        notify('连接成功');
      } else {
        const c = await data<Settings>(
          path +
            (action === 'save'
              ? '/profiles'
              : action === 'remove'
              ? '/remove'
              : ''),
          action === 'activate' ? 'PUT' : 'POST',
          {
            expectedVersion: cfg?.version,
            id:
              action === 'save'
                ? editing?.id
                : action === 'remove'
                ? id
                : cfg?.profiles
                ? selected
                : undefined,
            modelId: action === 'activate' ? target?.modelName : undefined,
            ...values,
          },
        );
        accept(c);
        edit(undefined);
        form.resetFields();
        if (action === 'save' && !editing?.id && c.profiles)
          select(
            c.profiles.find((p) => !profiles.some((x) => p.id === x.id))?.id ||
              c.activeId!,
          );
        notify(
          action === 'activate'
            ? '已保存，下一轮对话使用所选模型。'
            : action === 'remove'
            ? '已删除配置，历史用量仍保留。'
            : editing?.id === active
            ? '配置已保存，下一轮对话生效。'
            : '配置已保存，选择并保存模型后生效。',
        );
      }
      error(false);
    } catch (e: any) {
      error(true);
      notify(e?.response?.data?.message || '请求失败，请重试');
      if (e?.response?.status === 409) {
        edit(undefined);
        form.resetFields();
        try {
          accept(await data<Settings>(path));
        } catch {
          set(undefined);
        }
      }
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    void run('load');
  }, []);
  function open(p: Partial<Profile>) {
    notify('');
    edit(p);
    form.resetFields();
    form.setFieldsValue({ ...p, apiKey: '' });
  }
  return (
    <Console>
      <main className="console-settings">
        <h1>助手模型设置</h1>
        <Card className="model-config">
          <div className="model-heading">
            <h3>全局对话模型</h3>
            <Button
              type="primary"
              disabled={busy || !cfg}
              onClick={() => open({})}
            >
              新增配置
            </Button>
          </div>
          <div className="model-hint">
            所有公司共用一条生效配置。单价单位为元 / 百万
            Token，修改价格只影响后续请求。
          </div>
          {cfg ? (
            <Radio.Group
              value={selected}
              disabled={busy}
              onChange={(e) => {
                select(e.target.value);
                notify('');
              }}
            >
              {profiles.map((p) => (
                <section
                  key={p.id}
                  className={selected === p.id ? 'selected' : ''}
                >
                  <div className="model-heading">
                    <Radio value={p.id} aria-label={p.modelName}>
                      <b>{p.modelName}</b>
                    </Radio>
                    {active === p.id ? (
                      <Tag color="blue">当前生效</Tag>
                    ) : selected === p.id ? (
                      <Tag>待生效</Tag>
                    ) : null}
                  </div>
                  {p.provider && (
                    <>
                      <div className="model-hint">
                        {p.provider}　·　版本 {p.revision}　·　
                        {p.hasKey ? '密钥已配置' : '尚未配置密钥'}
                      </div>
                      <div className="model-url">{p.baseUrl}</div>
                      <div className="model-prices">
                        {prices.map(([k, title]) => (
                          <div key={k}>
                            <span>{title}</span>
                            <b>¥{p[k]}</b>
                          </div>
                        ))}
                      </div>
                      <Space wrap>
                        <Button disabled={busy} onClick={() => open(p)}>
                          编辑
                        </Button>
                        {active !== p.id && (
                          <Button
                            danger
                            disabled={busy}
                            onClick={() =>
                              Modal.confirm({
                                title: '删除模型配置？',
                                content:
                                  '将删除 ' +
                                  p.provider +
                                  ' 的 ' +
                                  p.modelName +
                                  ' 配置，历史计费记录保留。',
                                okText: '确认删除',
                                cancelText: '取消',
                                okButtonProps: { danger: true },
                                onOk: () => run('remove', undefined, p.id),
                              })
                            }
                          >
                            删除
                          </Button>
                        )}
                      </Space>
                    </>
                  )}
                </section>
              ))}
            </Radio.Group>
          ) : failed ? (
            <Button onClick={() => run('load')}>重新加载</Button>
          ) : (
            <Spin />
          )}
          {note && !editing && (
            <Alert
              showIcon
              type={failed ? 'error' : 'success'}
              message={note}
            />
          )}
          {cfg && (
            <Space wrap>
              <Button disabled={busy || !target} onClick={() => run('test')}>
                测试连接
              </Button>
              <Button
                type="primary"
                disabled={busy || !target || selected === active}
                onClick={() => run('activate')}
              >
                保存模型
              </Button>
            </Space>
          )}
        </Card>
        <Modal
          className="model-editor"
          title={editing?.id ? '编辑模型配置' : '新增模型配置'}
          open={!!editing}
          onCancel={() => {
            if (!busy) {
              edit(undefined);
              form.resetFields();
            }
          }}
          confirmLoading={busy}
          okText="保存配置"
          cancelText="取消"
          onOk={() => form.submit()}
          maskClosable={false}
        >
          <Form
            form={form}
            layout="vertical"
            requiredMark={false}
            onFinish={(v) => run('save', v)}
            autoComplete="off"
          >
            <Form.Item
              label="模型供应商"
              name="provider"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: '请输入模型供应商',
                },
              ]}
            >
              <Input maxLength={48} placeholder="如 阿里云百炼" />
            </Form.Item>
            <Form.Item
              label="baseUrl"
              name="baseUrl"
              rules={[
                { required: true, message: '请输入接口地址' },
                {
                  validator: (_, v) =>
                    v === editing?.baseUrl || /^https:\/\/[^?#@\s]+$/.test(v)
                      ? Promise.resolve()
                      : Promise.reject('请输入 HTTPS 地址'),
                },
              ]}
            >
              <Input
                maxLength={512}
                placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
              />
            </Form.Item>
            <Form.Item
              label="API Key"
              name="apiKey"
              dependencies={['baseUrl']}
              rules={[
                ({ getFieldValue }) => ({
                  validator: (_, v) =>
                    v?.trim() ||
                    (editing?.hasKey &&
                      editing.baseUrl === getFieldValue('baseUrl'))
                      ? Promise.resolve()
                      : Promise.reject('请填写该地址的 API Key'),
                }),
              ]}
            >
              <Input.Password
                autoComplete="new-password"
                placeholder={
                  editing?.hasKey
                    ? '留空保留原密钥，更换地址需重新输入'
                    : '仅用于服务端调用'
                }
              />
            </Form.Item>
            <Form.Item
              label="模型名称"
              name="modelName"
              rules={[
                {
                  required: true,
                  pattern: /^[a-zA-Z0-9_./:-]{1,64}$/,
                  message: '请填写正确的模型名称',
                },
              ]}
            >
              <Input maxLength={64} placeholder="如 qwen3.8-flash" />
            </Form.Item>
            <div className="model-hint">单价单位为元 / 百万 Token</div>
            <div className="price-fields">
              {prices.map(([k, label]) => (
                <Form.Item
                  key={k}
                  label={label}
                  name={k}
                  rules={[
                    {
                      required: true,
                      type: 'number',
                      min: 0,
                      max: 99999999.99999999,
                      message: '请输入有效单价',
                    },
                    {
                      validator: (_, v) =>
                        v == null || Number(v.toFixed(8)) === v
                          ? Promise.resolve()
                          : Promise.reject(new Error('最多保留 8 位小数')),
                    },
                  ]}
                >
                  <InputNumber
                    min={0}
                    step={0.01}
                    controls={false}
                    style={{ width: '100%' }}
                  />
                </Form.Item>
              ))}
            </div>
            {note && failed && <Alert type="error" message={note} />}
          </Form>
        </Modal>
      </main>
    </Console>
  );
}

import AttendanceMap from '@/components/AttendanceMap';
import {
  currentLocation,
  readRange,
  saveRange,
  type Point,
  type RangeConfig,
  type Site,
} from '@/services/attendanceRange';
import {
  AimOutlined,
  ClockCircleOutlined,
  EditOutlined,
  EnvironmentOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  RadarChartOutlined,
  SaveOutlined,
  SearchOutlined,
  ShopOutlined,
} from '@ant-design/icons';
import { useModel } from '@umijs/max';
import {
  Alert,
  Button,
  Drawer,
  Empty,
  Grid,
  Input,
  InputNumber,
  Modal,
  Radio,
  Space,
  Spin,
  Switch,
  message,
} from 'antd';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import styles from './range.less';

type Draft = {
  index: number;
  name: string;
  point?: Point;
  radius: number | null;
  address: string;
  enabled: boolean;
};
const failure = (e: any) =>
  e?.response?.data?.message || e?.message || '操作失败，请重试';
export default function RangeSettings() {
  const user = useModel('@@initialState').initialState?.currentUser;
  const desktop = Grid.useBreakpoint().md;
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<RangeConfig>();
  const [draft, setDraft] = useState<Draft>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState<'gps' | 'search'>();
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);
  const load = async () => {
    const id = ++seq.current;
    setLoading(true);
    setConfig(undefined);
    setError('');
    setDraft(undefined);
    try {
      const r = await readRange();
      if (r.code !== 0 || !r.data) throw new Error(r.message);
      if (id === seq.current) setConfig(r.data);
    } catch (e) {
      if (id === seq.current) setError(failure(e));
    } finally {
      if (id === seq.current) setLoading(false);
    }
  };
  useEffect(() => {
    seq.current++;
    setOpen(false);
    setDraft(undefined);
    setConfig(undefined);
    setLocating(undefined);
  }, [user?.companyId, user?.id]);
  if (!user?.roles?.includes('COMPANY_ADMIN') || !user.companyId) return null;
  const edit = (index: number, site?: Site) => {
    ++seq.current;
    setLocating(undefined);
    setDraft({
      index,
      point: site
        ? { latitude: site.latitude, longitude: site.longitude }
        : undefined,
      name: site?.name || '',
      address: site?.address || '',
      radius: site?.radius ?? 200,
      enabled: site?.enabled ?? true,
    });
  };
  const patch = (fields: Partial<Draft>) =>
    setDraft((d) => d && { ...d, ...fields });
  const locate = async (gps: boolean) => {
    const id = ++seq.current;
    setLocating(gps ? 'gps' : 'search');
    try {
      if (gps) {
        const { coords } = await currentLocation();
        if (id === seq.current)
          patch({
            point: { latitude: coords.latitude, longitude: coords.longitude },
            address: '当前位置',
          });
        return;
      }
      const q = draft?.address.trim();
      if (!q) throw new Error('请输入要搜索的地址');
      const response = await fetch(
        'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=zh-CN&q=' +
          encodeURIComponent(q),
        { signal: AbortSignal.timeout(10000) },
      );
      if (!response.ok) throw new Error('地址搜索暂不可用，请通过地图选点');
      const [first] = await response.json();
      if (!first) throw new Error('未找到该地址，请调整关键词');
      if (id === seq.current)
        patch({
          point: { latitude: +first.lat, longitude: +first.lon },
          address: first.display_name.slice(0, 512),
        });
    } catch (e) {
      if (id === seq.current) message.error(failure(e));
    } finally {
      if (id === seq.current) setLocating(undefined);
    }
  };
  const confirm = (
    next: RangeConfig,
    action: string,
    summary: string,
    tone: 'primary' | 'danger' = 'primary',
  ) => {
    if (next.enabled && !next.sites.some((s) => s.enabled)) {
      message.warning('请先添加有效地点，或先关闭打卡范围再停用最后一个地点');
      return;
    }
    Modal.confirm({
      title: action + '？',
      content: (
        <>
          <div className={styles.confirmSummary}>
            {user.companyName} · {summary}
          </div>
          {next.enabled
            ? '确认后立即应用于后续打卡。'
            : '范围关闭期间仍需定位，不区分外勤。'}
          历史记录不变。
        </>
      ),
      okText: '确认' + action,
      okButtonProps: { danger: tone === 'danger' },
      cancelText: '取消',
      maskClosable: false,
      onOk: async () => {
        setSaving(true);
        try {
          const r = await saveRange(next);
          if (r.code !== 0 || !r.data) throw new Error(r.message);
          setConfig(r.data);
          setDraft(undefined);
          message.success('打卡范围已保存');
        } catch (e) {
          message.error(failure(e));
          if ((e as any)?.response?.status === 409)
            setError('配置已变更，请重新加载后再编辑');
        } finally {
          setSaving(false);
        }
      },
    });
  };
  const save = (enable: boolean) => {
    if (!draft || !config) return;
    const { point, name, radius, address, enabled, index } = draft;
    if (
      !name.trim() ||
      !point ||
      !radius ||
      !Number.isInteger(radius) ||
      radius < 50 ||
      radius > 2000
    ) {
      message.warning('请填写名称、选择中心点并输入 50–2000 米的整数半径');
      return;
    }
    const sites = [...config.sites];
    sites[index] = {
      ...point,
      name: name.trim(),
      radius,
      address: address.trim(),
      enabled,
    };
    confirm(
      { ...config, enabled: enable, sites },
      enable && !config.enabled ? '保存并启用' : saveLabel,
      name.trim() +
        ' · 半径 ' +
        radius +
        ' 米' +
        (!enabled
          ? '（保持停用）'
          : enable && !config.enabled
          ? '，同时开启公司的范围判定'
          : ''),
    );
  };
  const close = () => {
    ++seq.current;
    setLocating(undefined);
    setDraft(undefined);
    setOpen(false);
  };
  const activeCount = config?.sites.filter((site) => site.enabled).length ?? 0;
  const adding = draft?.index === config?.sites.length;
  const canEnable = config && !config.enabled && draft?.enabled;
  const saveLabel = canEnable ? '仅保存' : adding ? '保存地点' : '保存更改';
  const cancel = () => {
    ++seq.current;
    setLocating(undefined);
    setDraft(undefined);
  };
  return (
    <>
      <Button
        aria-label="打卡范围"
        className={styles.entry}
        icon={<EnvironmentOutlined />}
        onClick={() => {
          setOpen(true);
          void load();
        }}
      >
        打卡范围
      </Button>
      <Drawer
        width={desktop ? 880 : '100%'}
        title={
          <div className={styles.header}>
            <span>
              {draft && !error
                ? adding
                  ? '新增地点'
                  : '编辑地点'
                : '打卡范围'}
            </span>
            <span title={user.companyName}>
              <ShopOutlined /> {user.companyName}
            </span>
          </div>
        }
        open={open}
        onClose={close}
        closable={!saving}
        maskClosable={!saving}
        keyboard={!saving}
        destroyOnHidden
        styles={{
          body: { padding: desktop ? 24 : 14, background: '#f5f7fb' },
          footer: { padding: 0 },
        }}
        footer={
          config &&
          draft &&
          !error && (
            <div className={styles.footer}>
              <Button
                type="text"
                aria-label="取消"
                disabled={saving}
                onClick={cancel}
              >
                取消
              </Button>
              <Button
                icon={<SaveOutlined />}
                aria-label={saveLabel}
                type={canEnable ? 'default' : 'primary'}
                disabled={!!locating || saving}
                onClick={() => save(config.enabled)}
              >
                {saveLabel}
              </Button>
              {canEnable && (
                <Button
                  type="primary"
                  icon={<PlayCircleOutlined />}
                  aria-label="保存并启用"
                  disabled={!!locating || saving}
                  onClick={() => save(true)}
                >
                  保存并启用
                </Button>
              )}
            </div>
          )
        }
      >
        <Spin spinning={loading || saving}>
          {error ? (
            <Alert
              showIcon
              type="error"
              message={error}
              action={<Button onClick={load}>重新加载</Button>}
            />
          ) : loading ? (
            <div className={styles.loading}>正在加载打卡范围…</div>
          ) : (
            config &&
            (draft ? (
              <div className={styles.editor}>
                <div className={styles.fields}>
                  <label htmlFor="range-name">地点名称</label>
                  <Input
                    id="range-name"
                    placeholder="地点名称，如上海总部"
                    value={draft.name}
                    maxLength={64}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                  <div className={styles.addressLabel}>
                    <label htmlFor="range-address">打卡中心</label>
                    <Button
                      type="link"
                      icon={<AimOutlined />}
                      aria-label="使用当前位置"
                      loading={locating === 'gps'}
                      disabled={locating === 'search'}
                      onClick={() => void locate(true)}
                    >
                      使用当前位置
                    </Button>
                  </div>
                  <Space.Compact block>
                    <Input
                      id="range-address"
                      placeholder="搜索地址或在地图上选点"
                      value={draft.address}
                      disabled={!!locating}
                      maxLength={512}
                      onChange={(e) =>
                        patch({ address: e.target.value, point: undefined })
                      }
                      onPressEnter={() => void locate(false)}
                    />
                    <Button
                      className={styles.search}
                      aria-label="搜索地址"
                      icon={<SearchOutlined />}
                      disabled={locating === 'gps'}
                      loading={locating === 'search'}
                      onClick={() => void locate(false)}
                    >
                      搜索
                    </Button>
                  </Space.Compact>
                </div>
                <div className={styles.preview}>
                  <div className={styles.previewTitle}>
                    <strong>范围预览</strong>
                    <span>
                      {draft.point ? '拖动蓝点微调中心' : '点击地图选取中心点'}
                    </span>
                  </div>
                  <AttendanceMap
                    label="打卡范围地图"
                    className={styles.map}
                    point={draft.point}
                    radius={Math.min(2000, Math.max(50, draft.radius || 200))}
                    onPick={(point) => {
                      seq.current++;
                      setLocating(undefined);
                      patch({ point, address: '地图选点' });
                    }}
                  />
                  <div className={styles.coordinates}>
                    <EnvironmentOutlined />{' '}
                    {draft.point
                      ? draft.point.latitude.toFixed(6) +
                        ', ' +
                        draft.point.longitude.toFixed(6)
                      : '尚未选择中心点'}
                  </div>
                </div>
                <div className={styles.radius}>
                  <div className={styles.radiusLabel}>
                    <label htmlFor="radius">打卡半径</label>
                    <InputNumber
                      id="radius"
                      aria-label="自定义半径"
                      min={50}
                      max={2000}
                      suffix="米"
                      controls={false}
                      value={draft.radius}
                      onChange={(radius) => patch({ radius })}
                    />
                  </div>
                  <Radio.Group
                    aria-label="常用半径"
                    value={draft.radius}
                    onChange={(e) => patch({ radius: e.target.value })}
                  >
                    {[100, 200, 300, 500].map((value) => (
                      <Radio.Button key={value} value={value}>
                        {value} 米
                      </Radio.Button>
                    ))}
                  </Radio.Group>
                  <div className={styles.hint}>
                    半径可设为 50–2000 米，蓝圈内为打卡范围。
                  </div>
                </div>
                <div className={styles.impact}>
                  {!draft.enabled
                    ? '此地点已停用，保存后仍为停用状态。'
                    : config.enabled
                    ? '保存后立即生效，历史打卡记录不变。'
                    : '仅保存不会开启范围判定。保存并启用后，所有待生效地点将同时生效。'}
                </div>
              </div>
            ) : (
              <>
                <section className={styles.summary}>
                  <div className={styles.switchRow}>
                    <div className={styles.radar}>
                      <AimOutlined />
                    </div>
                    <div>
                      <strong>公司打卡范围</strong>
                      <div>
                        {config.enabled ? '已开启' : '已关闭'} · 跨年度有效
                      </div>
                    </div>
                    <Switch
                      aria-label="启用打卡范围"
                      checked={config.enabled}
                      disabled={saving || !activeCount}
                      onChange={(enabled) =>
                        confirm(
                          { ...config, enabled },
                          enabled ? '开启打卡范围' : '关闭打卡范围',
                          enabled
                            ? activeCount + ' 个待生效地点将同时生效'
                            : '所有地点将暂停范围判定',
                          enabled ? 'primary' : 'danger',
                        )
                      }
                    />
                  </div>
                  <div className={styles.explanation}>
                    {config.enabled ? (
                      <>
                        在任一生效地点范围内打卡记为<strong>正常</strong>
                        ，范围外仍可打卡，记为<b>外勤</b>。
                      </>
                    ) : activeCount ? (
                      '打卡仍需定位，暂不区分外勤。开启后，所有待生效地点将同时生效。'
                    ) : (
                      '请先添加或启用至少一个地点。关闭期间打卡仍需定位，暂不区分外勤。'
                    )}
                  </div>
                </section>
                <div className={styles.listTitle}>
                  <strong>打卡地点</strong>
                  <span>共 {config.sites.length} 处</span>
                  <Button
                    type="primary"
                    aria-label="新增地点"
                    icon={<PlusOutlined />}
                    disabled={config.sites.length >= 100 || saving}
                    onClick={() => edit(config.sites.length)}
                  >
                    {config.sites.length >= 100
                      ? '已达 100 处上限'
                      : '新增地点'}
                  </Button>
                </div>
                <div className={styles.list}>
                  {!config.sites.length && (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="尚未设置打卡地点"
                    />
                  )}
                  {config.sites.map((site, i) => (
                    <article
                      key={i}
                      aria-label={site.name}
                      className={styles.site}
                    >
                      <div className={styles.details}>
                        <div className={styles.name}>
                          <strong>{site.name}</strong>
                          <span
                            className={
                              !site.enabled
                                ? styles.off
                                : config.enabled
                                ? styles.on
                                : styles.pending
                            }
                          >
                            {!site.enabled
                              ? '已停用'
                              : config.enabled
                              ? '生效中'
                              : '待生效'}
                          </span>
                        </div>
                        <div className={styles.address}>
                          <EnvironmentOutlined />
                          {site.address || '地图选点'}
                        </div>
                        <div className={styles.coords}>
                          {site.latitude.toFixed(5)},{' '}
                          {site.longitude.toFixed(5)}
                        </div>
                      </div>
                      <span className={styles.distance}>
                        <RadarChartOutlined /> 半径 {site.radius} 米
                      </span>
                      <div className={styles.actions}>
                        <Button
                          icon={<EditOutlined />}
                          aria-label="编辑"
                          className={styles.edit}
                          onClick={() => edit(i, site)}
                        >
                          编辑
                        </Button>
                        <Button
                          icon={
                            site.enabled ? (
                              <PauseCircleOutlined />
                            ) : (
                              <PlayCircleOutlined />
                            )
                          }
                          aria-label={site.enabled ? '停用' : '启用'}
                          className={
                            site.enabled ? styles.pause : styles.enable
                          }
                          onClick={() =>
                            confirm(
                              {
                                ...config,
                                sites: config.sites.map((s, j) =>
                                  i === j ? { ...s, enabled: !s.enabled } : s,
                                ),
                              },
                              site.enabled ? '停用地点' : '启用地点',
                              '「' +
                                site.name +
                                '」' +
                                (site.enabled
                                  ? '将不再参与范围判定'
                                  : config.enabled
                                  ? '将参与范围判定'
                                  : '将在公司开启范围判定后生效'),
                              site.enabled ? 'danger' : 'primary',
                            )
                          }
                        >
                          {site.enabled ? '停用' : '启用'}
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
                {config.effectiveAt && (
                  <div className={styles.updated}>
                    <ClockCircleOutlined /> {config.updatedBy} 于{' '}
                    {dayjs(config.effectiveAt).format('YYYY-MM-DD HH:mm')} 更新
                  </div>
                )}
              </>
            ))
          )}
        </Spin>
      </Drawer>
    </>
  );
}

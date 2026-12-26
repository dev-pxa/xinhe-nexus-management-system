import { ApprovalCcField } from '@/components/ApprovalCc';
import DepartmentReviewers from '@/components/DepartmentReviewers';
import {
  CorrectionPreview,
  dayLocation,
  locationColumn,
  locationLabel,
  LocationResult,
} from '@/components/AttendanceLocation';
import AttendanceMap from '@/components/AttendanceMap';
import AttendanceSchedule from '@/components/AttendanceSchedule';
import { currentLocation, previewRange } from '@/services/attendanceRange';
import {
  createAttendanceCorrection,
  listMyAttendance,
  punchAttendance,
} from '@/services/management';
import { attendanceStatus } from '@/utils/attendanceStatus';
import { PageContainer } from '@ant-design/pro-components';
import { history } from '@umijs/max';
import {
  Button,
  Card,
  DatePicker,
  Empty,
  Form,
  Input,
  message,
  Modal,
  Space,
  Spin,
  Table,
  Tag,
} from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styles from '../oaMobile.less';

type CorrectionLocation = {
  latitude: number;
  longitude: number;
  accuracy?: number;
  locationSource: string;
  locationAddress: string;
};
const dateFormat = 'YYYY-MM-DD';
const formatTime = (value?: string) =>
  value ? dayjs(value).format('MM-DD HH:mm:ss') : '-';
const formatClock = (value?: string) =>
  value ? dayjs(value).format('HH:mm:ss') : '-';
const columns = [
  { title: '日期', dataIndex: 'punchDate', key: 'punchDate' },
  {
    title: '最早打卡',
    dataIndex: 'firstPunchTime',
    key: 'firstPunchTime',
    render: formatTime,
  },
  {
    title: '最晚打卡',
    dataIndex: 'lastPunchTime',
    key: 'lastPunchTime',
    render: formatTime,
  },
  locationColumn,
  { title: '打卡次数', dataIndex: 'punchCount', key: 'punchCount' },
  {
    title: '状态',
    dataIndex: 'status',
    key: 'status',
    render: (_value: unknown, row: ManagementAPI.AttendanceSummary) => {
      const [label, color] = attendanceStatus(row);
      return <Tag color={color}>{label}</Tag>;
    },
  },
];

function LocalClock() {
  const [time, setTime] = useState(dayjs);
  useEffect(() => {
    const id = setInterval(() => setTime(dayjs()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div
      style={{
        fontSize: 24,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        marginBottom: 6,
      }}
    >
      {time.format('HH:mm:ss')}{' '}
      <span style={{ fontSize: 13, color: '#64748b' }}>
        {time.format('M月D日')} · 本地时间
      </span>
    </div>
  );
}

export default function AttendancePage() {
  const [month, setMonth] = useState<Dayjs>(dayjs());
  const [records, setRecords] = useState<ManagementAPI.AttendanceSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [punching, setPunching] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionLocation, setCorrectionLocation] =
    useState<CorrectionLocation>();
  const [locationLoading, setLocationLoading] = useState(false);
  const correctionSeq = useRef(0);
  const [submitting, setSubmitting] = useState(false);
  const [addressQuery, setAddressQuery] = useState('');
  const [form] = Form.useForm();
  const range = useMemo(
    () => ({
      from: month.startOf('month').format(dateFormat),
      to: month.endOf('month').format(dateFormat),
    }),
    [month],
  );
  const loadVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    try {
      const response = await listMyAttendance(range.from, range.to);
      if (version === loadVersion.current && response.code === 0)
        setRecords(response.data || []);
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [range]);
  useEffect(() => {
    void load();
  }, [load]);
  const correctionTime = Form.useWatch('requestedPunchTime', form);
  const [preview, setPreview] = useState<ManagementAPI.RangeResult>();
  const [precision, setPrecision] = useState<number>();
  const [locationNote, setLocationNote] = useState('点击定位查看打卡范围');
  const [checking, setChecking] = useState(false);
  const previewSeq = useRef(0);
  const pending = useRef<string>();
  const locate = useCallback(async () => {
    const id = ++previewSeq.current;
    setChecking(true);
    setPreview(undefined);
    setLocationNote('正在定位…');
    try {
      const { coords } = await currentLocation();
      if (id !== previewSeq.current) return;
      setPrecision(coords.accuracy);
      const r = await previewRange(coords);
      if (id !== previewSeq.current) return;
      if (r.code !== 0 || !r.data) throw new Error();
      setPreview(r.data);
      setLocationNote('已获取当前位置');
    } catch (e: any) {
      if (id === previewSeq.current)
        setLocationNote(
          e?.message?.includes('定位')
            ? e.message
            : '暂时无法预判，打卡时将重新核对',
        );
    } finally {
      if (id === previewSeq.current) setChecking(false);
    }
  }, []);
  useEffect(() => {
    let mounted = true;
    void navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((r) => {
        if (mounted && r.state === 'granted') void locate();
      })
      .catch(() => {});
    return () => {
      mounted = false;
      previewSeq.current++;
    };
  }, [locate]);
  useEffect(() => {
    if (!preview) return;
    const timer = setTimeout(() => {
      setPreview(undefined);
      setLocationNote('定位已过期，打卡时将重新定位');
    }, 30000);
    return () => clearTimeout(timer);
  }, [preview]);
  const uncertain =
    precision &&
    (precision > 100 ||
      (preview?.distanceM != null &&
        preview.radiusM != null &&
        Math.abs(preview.distanceM - preview.radiusM) <= precision));
  const closeCorrection = () => {
    correctionSeq.current++;
    setCorrectionOpen(false);
    form.resetFields();
    setLocationLoading(false);
    setCorrectionLocation(undefined);
    setAddressQuery('');
  };
  const prepareCorrection = async () => {
    const version = ++correctionSeq.current;
    setCorrectionOpen(true);
    setLocationLoading(true);
    try {
      const position = await currentLocation();
      if (version !== correctionSeq.current) return;
      setCorrectionLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        locationSource: 'BROWSER_GPS',
        locationAddress: '当前位置',
      });
      setAddressQuery('');
    } catch (error: any) {
      if (version !== correctionSeq.current) return;
      message.warning(error?.message || '未获取到当前位置，请输入地址定位');
    } finally {
      if (version === correctionSeq.current) setLocationLoading(false);
    }
  };
  const locateAddress = async () => {
    if (!addressQuery.trim()) {
      message.warning('请输入地址');
      return;
    }
    const version = ++correctionSeq.current;
    setLocationLoading(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=zh-CN&q=${encodeURIComponent(
          addressQuery.trim(),
        )}`,
        { signal: AbortSignal.timeout(10000) },
      );
      if (!response.ok) throw new Error('地址定位服务暂不可用');
      const results = (await response.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;
      if (version !== correctionSeq.current) return;
      if (!results.length) throw new Error('没有找到匹配的地址');
      const result = results[0];
      setCorrectionLocation({
        latitude: Number(result.lat),
        longitude: Number(result.lon),
        locationSource: 'ADDRESS_SEARCH',
        locationAddress: result.display_name,
      });
    } catch (error: any) {
      if (version === correctionSeq.current)
        message.error(error?.message || '地址定位失败');
    } finally {
      if (version === correctionSeq.current) setLocationLoading(false);
    }
  };
  const punch = async () => {
    if (punching) return;
    previewSeq.current++;
    setChecking(false);
    setPunching(true);
    try {
      const position = await currentLocation();
      pending.current ??= crypto.randomUUID();
      // 员工不指定上下班类型，由服务端按班次时间判定。
      const response = await punchAttendance({
        requestId: pending.current,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        locationSource: 'BROWSER_GPS',
        capturedAt: new Date(position.timestamp).toISOString(),
      });
      if (response.code !== 0) {
        pending.current = undefined;
        throw new Error(response.message);
      }
      const settled = response.data;
      if (
        settled?.punchDate &&
        settled.punchDate >= range.from &&
        settled.punchDate <= range.to
      ) {
        setRecords((current) =>
          [
            settled,
            ...current.filter((item) => item.punchDate !== settled.punchDate),
          ].sort((left, right) =>
            right.punchDate.localeCompare(left.punchDate),
          ),
        );
      }
      if (loading) void load();
      pending.current = undefined;
      const result = settled?.locationResult;
      setPrecision(position.coords.accuracy);
      setPreview(result);
      setLocationNote('已获取当前位置');
      const changed =
        preview &&
        result &&
        (result.rangeStatus !== preview.rangeStatus ||
          result.rangeRevision !== preview.rangeRevision);
      message.success(
        (changed ? '位置或范围已更新，' : '') +
          '打卡成功' +
          (result && result.rangeStatus !== 'UNKNOWN'
            ? ' · ' + locationLabel(result)
            : ''),
      );
    } catch (error: any) {
      if (error.response) pending.current = undefined;
      if (pending.current) {
        void load();
        message.warning(
          '打卡结果未确认，已刷新记录。再次点击「立即打卡」可核对结果，不会重复打卡。',
        );
      } else {
        setPreview(undefined);
        setLocationNote(error?.message || '请重新定位');
        message.error(
          error?.response?.data?.message || error.message || '打卡失败',
        );
      }
    } finally {
      setPunching(false);
    }
  };
  const submitCorrection = async (values: {
    ccUserIds?: number[];
    requestedPunchTime: Dayjs;
    reason: string;
  }) => {
    try {
      if (submitting || locationLoading) return;
      if (!correctionLocation) throw new Error('请选择补打卡位置');
      setSubmitting(true);
      const response = await createAttendanceCorrection({
        requestedPunchTime: values.requestedPunchTime.format(
          'YYYY-MM-DD HH:mm:ss',
        ),
        latitude: correctionLocation.latitude,
        longitude: correctionLocation.longitude,
        accuracy: correctionLocation.accuracy,
        locationSource: correctionLocation.locationSource,
        locationAddress: correctionLocation.locationAddress,
        reason: values.reason,
        ccUserIds: values.ccUserIds,
      });
      if (response.code !== 0) throw new Error(response.message);
      message.success('补打卡申请已提交，请在审批中心查看进度');
      closeCorrection();
    } catch (error: any) {
      message.error(error?.message || '补打卡申请提交失败');
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <PageContainer
      className={styles.page}
      title="我的考勤"
      content="打卡后立即更新今日记录；每日凌晨 1 点自动补齐前一天未打卡或休假记录"
    >
      <Card style={{ marginBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 14,
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <LocalClock />
            <div aria-live="polite">
              {preview && preview.rangeStatus !== 'UNKNOWN' ? (
                <LocationResult result={preview} accuracy={precision} />
              ) : (
                locationNote
              )}
              <Button
                type="link"
                disabled={punching}
                loading={checking}
                onClick={() => void locate()}
              >
                {preview || locationNote !== '点击定位查看打卡范围'
                  ? '重新定位'
                  : '获取位置'}
              </Button>
              {!!uncertain && preview && (
                <div style={{ color: '#975300' }}>
                  定位可能有偏差，可重新定位
                </div>
              )}
            </div>
          </div>
          <Space
            className={`${styles.pageActions} ${styles.punchActions}`}
            size={16}
          >
            <Button
              type="primary"
              aria-label="立即打卡"
              disabled={punching}
              loading={punching ? { delay: 200 } : false}
              onClick={() => void punch()}
            >
              立即打卡
            </Button>
            <Button onClick={() => void prepareCorrection()}>申请补打卡</Button>
            <Button
              onClick={() =>
                history.push(
                  `/oa/approval/leave-requests?date=${dayjs().format(
                    dateFormat,
                  )}`,
                )
              }
            >
              申请请假
            </Button>
          </Space>
        </div>
      </Card>
      <AttendanceSchedule date={dayjs().format(dateFormat)} />
      <div className={styles.filterBar}>
        <DatePicker
          picker="month"
          value={month}
          allowClear={false}
          onChange={(value) => value && setMonth(value)}
        />
      </div>
      <div className={styles.desktopOnly}>
        <Table
          style={{ marginTop: 16 }}
          rowKey={(row) => row.punchDate}
          loading={loading}
          columns={[
            ...columns,
            {
              title: '操作',
              render: (
                _value: unknown,
                row: ManagementAPI.AttendanceSummary,
              ) => (
                <Button
                  type="link"
                  onClick={() =>
                    history.push(`/oa/attendance/${row.punchDate}`)
                  }
                >
                  查看
                </Button>
              ),
            },
          ]}
          dataSource={records}
          pagination={false}
          locale={{ emptyText: <Empty description="暂无打卡记录" /> }}
        />
      </div>
      <div className={styles.mobileOnly}>
        <Spin spinning={loading}>
          {records.length ? (
            <div className={styles.recordList}>
              {records.map((row) => {
                const [label, color] = attendanceStatus(row);
                return (
                  <Card className={styles.recordCard} key={row.punchDate}>
                    <div className={styles.recordHeader}>
                      <div className={styles.recordTitle}>
                        {dayjs(row.punchDate).format('YYYY年MM月DD日')}
                      </div>
                      <Tag color={color}>{label}</Tag>
                    </div>
                    <div style={{ marginBlock: 8 }}>
                      打卡地点　{dayLocation(row)}
                    </div>
                    <div className={styles.metricGrid}>
                      <div>
                        <span className={styles.metricLabel}>最早打卡</span>
                        <span className={styles.metricValue}>
                          {formatClock(row.firstPunchTime)}
                        </span>
                      </div>
                      <div>
                        <span className={styles.metricLabel}>最晚打卡</span>
                        <span className={styles.metricValue}>
                          {formatClock(row.lastPunchTime)}
                        </span>
                      </div>
                      <div>
                        <span className={styles.metricLabel}>打卡次数</span>
                        <span className={styles.metricValue}>
                          {row.punchCount ?? 0} 次
                        </span>
                      </div>
                    </div>
                    <div className={styles.cardActions}>
                      <Button
                        type="primary"
                        ghost
                        block
                        onClick={() =>
                          history.push(`/oa/attendance/${row.punchDate}`)
                        }
                      >
                        查看打卡明细
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className={styles.emptyCard}>
              <Empty description="暂无打卡记录" />
            </div>
          )}
        </Spin>
      </div>
      <Modal
        className={`${styles.responsiveModal} ${styles.correctionModal}`}
        width={640}
        title="申请补打卡"
        open={correctionOpen}
        onCancel={() => {
          if (!submitting) closeCorrection();
        }}
        onOk={() => form.submit()}
        okText="提交申请"
        cancelText="取消"
        confirmLoading={submitting}
        okButtonProps={{ disabled: locationLoading || !correctionLocation }}
      >
        {correctionOpen && <DepartmentReviewers type="CORRECTION" />}
        <Form form={form} layout="vertical" onFinish={submitCorrection}>
          <Form.Item
            name="requestedPunchTime"
            label="补打卡时间"
            rules={[{ required: true, message: '请选择补打卡时间' }]}
          >
            <DatePicker showTime style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="补打卡位置" required>
            <Space.Compact
              className={styles.locationControls}
              style={{ width: '100%' }}
            >
              <Input
                value={addressQuery}
                disabled={locationLoading || submitting}
                onChange={(event) => {
                  setAddressQuery(event.target.value);
                  setCorrectionLocation(undefined);
                }}
                onPressEnter={(event) => {
                  event.preventDefault();
                  void locateAddress();
                }}
                placeholder="输入地址，例如：杭州市西湖区"
              />
              <Button
                disabled={submitting}
                loading={locationLoading}
                onClick={() => void locateAddress()}
              >
                地址定位
              </Button>
              <Button
                disabled={submitting}
                loading={locationLoading}
                onClick={() => void prepareCorrection()}
              >
                当前位置
              </Button>
            </Space.Compact>
            {correctionLocation && (
              <>
                <div className={styles.selectedLocation}>
                  {correctionLocation.locationAddress}{' '}
                  <span>
                    {correctionLocation.latitude.toFixed(6)},{' '}
                    {correctionLocation.longitude.toFixed(6)}
                  </span>
                </div>
                <CorrectionPreview
                  point={correctionLocation}
                  time={correctionTime?.format('YYYY-MM-DDTHH:mm:ss')}
                />
                <AttendanceMap
                  label="补打卡位置地图"
                  point={correctionLocation}
                  className={styles.locationMap}
                />
              </>
            )}
          </Form.Item>
          <Form.Item
            name="reason"
            label="申请原因"
            rules={[{ required: true, message: '请填写申请原因' }]}
          >
            <Input.TextArea rows={3} maxLength={1000} />
          </Form.Item>
          <ApprovalCcField />
        </Form>
      </Modal>
    </PageContainer>
  );
}

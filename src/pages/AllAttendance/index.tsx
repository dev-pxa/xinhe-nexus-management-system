import {
  dayLocation,
  locationColumn,
  locationLabel,
  locationOptions,
} from '@/components/AttendanceLocation';
import AttendanceMap from '@/components/AttendanceMap';
import {
  adminPunchAttendance,
  listAllAttendance,
  listCompanies,
  listUsers,
} from '@/services/management';
import { attendanceStatus } from '@/utils/attendanceStatus';
import { PageContainer } from '@ant-design/pro-components';
import { history, useModel } from '@umijs/max';
import {
  Button,
  Card,
  DatePicker,
  Empty,
  Form,
  Input,
  message,
  Modal,
  Pagination,
  Select,
  Space,
  Spin,
  Table,
  Tag,
} from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styles from '../oaMobile.less';

const dateFormat = 'YYYY-MM-DD';
const formatTime = (value?: string) =>
  value ? dayjs(value).format('MM-DD HH:mm:ss') : '-';
const formatClock = (value?: string) =>
  value ? dayjs(value).format('HH:mm:ss') : '-';
const baseColumns = [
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

export default function AllAttendancePage() {
  const { initialState } = useModel('@@initialState');
  const currentUser = initialState?.currentUser;
  const isPlatform = currentUser?.roles?.includes('PLATFORM_ADMIN');
  const [month, setMonth] = useState<Dayjs>(dayjs());
  const [companyId, setCompanyId] = useState<number | undefined>(
    currentUser?.companyId,
  );
  const [companies, setCompanies] = useState<ManagementAPI.Company[]>([]);
  const [users, setUsers] = useState<ManagementAPI.User[]>([]);
  const [records, setRecords] = useState<ManagementAPI.AttendanceSummary[]>([]);
  const [locationFilter, setLocationFilter] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selectedUser, setSelectedUser] = useState<number>();
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [location, setLocation] = useState<{
    latitude: number;
    longitude: number;
    accuracy: number;
    address?: string;
  }>();
  const [addressQuery, setAddressQuery] = useState('');
  const [locationLoading, setLocationLoading] = useState(false);
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 20,
    total: 0,
  });
  const [form] = Form.useForm();
  const range = useMemo(
    () => ({
      from: month.startOf('month').format(dateFormat),
      to: month.endOf('month').format(dateFormat),
    }),
    [month],
  );

  useEffect(() => {
    if (isPlatform)
      void listCompanies().then(
        (response) => response.code === 0 && setCompanies(response.data || []),
      );
  }, [isPlatform]);
  useEffect(() => {
    if (companyId)
      void listUsers(companyId).then(
        (response) => response.code === 0 && setUsers(response.data || []),
      );
    else setUsers([]);
    setSelectedUser(undefined);
  }, [companyId]);
  const querySeq = useRef(0);
  const load = useCallback(async () => {
    const seq = ++querySeq.current;
    if (isPlatform && !companyId) {
      setRecords([]);
      return;
    }
    setLoading(true);
    try {
      const response = await listAllAttendance({
        ...range,
        companyId,
        userId: selectedUser,
        keyword: keyword || undefined,
        locationFilter,
        page: pagination.current,
        pageSize: pagination.pageSize,
      });
      if (querySeq.current === seq && response.code === 0) {
        const result = response.data || { data: [], total: 0 };
        setRecords(result.data || []);
        setPagination((current) => ({ ...current, total: result.total || 0 }));
      }
    } finally {
      if (querySeq.current === seq) setLoading(false);
    }
  }, [
    companyId,
    isPlatform,
    keyword,
    locationFilter,
    range,
    selectedUser,
    pagination.current,
    pagination.pageSize,
  ]);
  useEffect(() => {
    void load();
  }, [load]);

  const columns = [
    {
      title: '用户',
      dataIndex: 'displayName',
      key: 'displayName',
      render: (value: string, row: ManagementAPI.AttendanceSummary) =>
        value || '-',
    },
    {
      title: '组织',
      dataIndex: 'orgName',
      key: 'orgName',
      render: (value: string) => value || '-',
    },
    ...baseColumns,
    {
      title: '操作',
      key: 'action',
      render: (_value: unknown, row: ManagementAPI.AttendanceSummary) => (
        <Button
          type="link"
          onClick={() =>
            history.push(
              `/oa/all-attendance/${row.userId}/${row.punchDate}?companyId=${
                row.companyId
              }&name=${encodeURIComponent(row.displayName || '')}`,
            )
          }
        >
          查看
        </Button>
      ),
    },
  ];
  const submitManualPunch = async (values: {
    companyId?: number;
    userId: number;
    punchTime: Dayjs;
    punchType: 'IN' | 'OUT';
    remark?: string;
  }) => {
    if (!location) {
      message.error('请选择打卡位置');
      return;
    }
    const response = await adminPunchAttendance({
      punchType: values.punchType,
      companyId: values.companyId || companyId,
      userId: values.userId,
      punchTime: values.punchTime.format('YYYY-MM-DD HH:mm:ss'),
      latitude: location.latitude,
      longitude: location.longitude,
      accuracy: location.accuracy,
      locationSource:
        location.address === '当前位置' ? 'BROWSER_GPS' : 'ADDRESS_SEARCH',
      remark: values.remark,
    });
    if (response.code !== 0) throw new Error(response.message);
    message.success(
      '已录入打卡记录 · ' + locationLabel(response.data?.locationResult),
    );
    setModalOpen(false);
    form.resetFields();
    await load();
  };
  const locateAddress = async () => {
    if (!addressQuery.trim()) {
      message.warning('请输入地址');
      return;
    }
    setLocationLoading(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=zh-CN&q=${encodeURIComponent(
          addressQuery.trim(),
        )}`,
      );
      if (!response.ok) throw new Error('地址定位服务暂不可用');
      const results = (await response.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;
      if (!results.length) throw new Error('没有找到匹配的地址');
      const result = results[0];
      setLocation({
        latitude: Number(result.lat),
        longitude: Number(result.lon),
        accuracy: 0,
        address: result.display_name,
      });
    } catch (error: any) {
      message.error(error?.message || '地址定位失败');
    } finally {
      setLocationLoading(false);
    }
  };
  const locateCurrent = () => {
    setLocationLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          address: '当前位置',
        });
        setLocationLoading(false);
      },
      () => {
        message.error('定位获取失败');
        setLocationLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  return (
    <PageContainer
      className={styles.page}
      title="全部考勤"
      content="打卡、补录或补卡审批后立即更新；每日凌晨 1 点补齐前一天零打卡记录并修复异常汇总"
    >
      <Card className={styles.filterCard}>
        <div className={styles.filterBar}>
          {isPlatform && (
            <Select
              allowClear
              style={{ width: 220 }}
              placeholder="选择公司"
              value={companyId}
              onChange={setCompanyId}
              options={companies.map((item) => ({
                label: `${item.companyName}（${item.companyCode}）`,
                value: item.id,
              }))}
            />
          )}
          <DatePicker
            picker="month"
            value={month}
            allowClear={false}
            onChange={(value) => value && setMonth(value)}
          />
          <Select
            allowClear
            showSearch
            style={{ width: 220 }}
            placeholder="筛选用户"
            value={selectedUser}
            onChange={setSelectedUser}
            options={users.map((item) => ({
              label: `${item.displayName}`,
              value: item.id,
            }))}
          />
          <Select
            aria-label="按打卡地点筛选"
            style={{ width: 160 }}
            value={locationFilter}
            options={locationOptions}
            onChange={(v) => {
              setPagination((old) => ({ ...old, current: 1 }));
              setLocationFilter(v);
            }}
          />
          <Input.Search
            allowClear
            placeholder="姓名或手机号"
            style={{ width: 220 }}
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            onSearch={() => void load()}
          />
          <Button
            type="primary"
            onClick={() => {
              setModalOpen(true);
              locateCurrent();
            }}
            disabled={!companyId}
          >
            录入打卡
          </Button>
        </div>
      </Card>
      <div className={styles.desktopOnly}>
        <Table
          style={{ marginTop: 16 }}
          rowKey={(row) => `${row.userId}-${row.punchDate}`}
          loading={loading}
          columns={columns}
          dataSource={records}
          pagination={pagination}
          onChange={(next) =>
            setPagination((current) => ({
              ...current,
              current: next.current || 1,
              pageSize: next.pageSize || current.pageSize,
            }))
          }
          locale={{ emptyText: <Empty description="暂无打卡记录" /> }}
        />
      </div>
      <div className={styles.mobileOnly}>
        <Spin spinning={loading}>
          {records.length ? (
            <>
              <div className={styles.recordList}>
                {records.map((row) => {
                  const [label, color] = attendanceStatus(row);
                  return (
                    <Card
                      className={styles.recordCard}
                      key={`${row.userId}-${row.punchDate}`}
                    >
                      <div className={styles.recordHeader}>
                        <div>
                          <div className={styles.recordTitle}>
                            {row.displayName || '-'}
                          </div>
                          <div className={styles.recordMeta}>
                            {row.orgName || '未分配组织'}
                          </div>
                        </div>
                        <Tag color={color}>{label}</Tag>
                      </div>
                      <div className={styles.recordMeta}>
                        {dayjs(row.punchDate).format('YYYY年MM月DD日')}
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
                            history.push(
                              `/oa/all-attendance/${row.userId}/${
                                row.punchDate
                              }?companyId=${
                                row.companyId
                              }&name=${encodeURIComponent(
                                row.displayName || '',
                              )}`,
                            )
                          }
                        >
                          查看打卡明细
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
              <Pagination
                style={{ marginTop: 16, textAlign: 'center' }}
                current={pagination.current}
                pageSize={pagination.pageSize}
                total={pagination.total}
                showSizeChanger={false}
                onChange={(current) =>
                  setPagination((value) => ({ ...value, current }))
                }
              />
            </>
          ) : (
            <div className={styles.emptyCard}>
              <Empty description="暂无打卡记录" />
            </div>
          )}
        </Spin>
      </div>
      <Modal
        className={styles.responsiveModal}
        width={640}
        title="录入指定人员打卡"
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={locationLoading}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={submitManualPunch}
          initialValues={{ companyId, punchTime: dayjs(), punchType: 'IN' }}
        >
          {isPlatform && (
            <Form.Item
              name="companyId"
              label="公司"
              rules={[{ required: true, message: '请选择公司' }]}
            >
              <Select
                options={companies.map((item) => ({
                  label: item.companyName,
                  value: item.id,
                }))}
                onChange={(value) => {
                  setCompanyId(value);
                  form.setFieldValue('userId', undefined);
                }}
              />
            </Form.Item>
          )}
          <Form.Item
            name="userId"
            label="人员"
            rules={[{ required: true, message: '请选择人员' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              options={users.map((item) => ({
                label: `${item.displayName}`,
                value: item.id,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="punchType"
            label="打卡类型"
            rules={[{ required: true, message: '请选择打卡类型' }]}
          >
            <Select
              options={[
                { value: 'IN', label: '上班打卡' },
                { value: 'OUT', label: '下班打卡' },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="punchTime"
            label="打卡时间"
            rules={[{ required: true, message: '请选择打卡时间' }]}
          >
            <DatePicker showTime style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="打卡位置" required>
            <Space.Compact
              className={styles.locationControls}
              style={{ width: '100%' }}
            >
              <Input
                value={addressQuery}
                onChange={(event) => setAddressQuery(event.target.value)}
                onPressEnter={() => void locateAddress()}
                placeholder="输入地址，例如：杭州市西湖区"
              />
              <Button
                loading={locationLoading}
                onClick={() => void locateAddress()}
              >
                地址定位
              </Button>
              <Button loading={locationLoading} onClick={locateCurrent}>
                当前位置
              </Button>
            </Space.Compact>
            {location && (
              <>
                <div style={{ marginTop: 8, color: '#666' }}>
                  已选位置：{location.address || '已获取坐标'}（
                  {location.latitude.toFixed(6)},{' '}
                  {location.longitude.toFixed(6)}）
                </div>
                <AttendanceMap
                  label="管理员补录打卡位置地图"
                  point={location}
                  className={styles.locationMap}
                />
              </>
            )}
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={3} maxLength={255} />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
}

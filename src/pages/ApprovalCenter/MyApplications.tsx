import { ApprovalCcField } from '@/components/ApprovalCc';
import { punchTypeLabel } from '@/utils/attendanceStatus';
import Nudge from '@/pages/ApprovalCenter/Nudge';
import {
  createAttendanceCorrection,
  listMyAttendanceCorrections,
} from '@/services/management';
import { PageContainer, ProTable } from '@ant-design/pro-components';
import {
  Button,
  Card,
  DatePicker,
  Empty,
  Form,
  Input,
  List,
  message,
  Modal,
  Space,
  Tag,
} from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { useEffect, useState } from 'react';
import styles from '../oaMobile.less';

const statusMeta: Record<string, [string, string]> = {
  PENDING: ['待审批', 'processing'],
  APPROVED: ['已通过', 'success'],
  REJECTED: ['已驳回', 'error'],
};

export default function MyApplicationsPage() {
  const [data, setData] = useState<ManagementAPI.AttendanceCorrection[]>([]);
  const [loading, setLoading] = useState(false);
  const [reapplyOpen, setReapplyOpen] = useState(false);
  const [reapplyRow, setReapplyRow] =
    useState<ManagementAPI.AttendanceCorrection>();
  const [form] = Form.useForm<{ requestedPunchTime: Dayjs; reason: string; ccUserIds?: number[] }>();
  useEffect(() => {
    setLoading(true);
    void listMyAttendanceCorrections()
      .then((response) => {
        if (response.code === 0) setData(response.data || []);
      })
      .finally(() => setLoading(false));
  }, []);
  const openReapply = (row: ManagementAPI.AttendanceCorrection) => {
    setReapplyRow(row);
    form.setFieldsValue({
      requestedPunchTime: dayjs(row.requestedPunchTime),
      reason: row.reason,
      ccUserIds: row.ccUserIds || [],
    });
    setReapplyOpen(true);
  };
  const submitReapply = async (values: {
    requestedPunchTime: Dayjs;
    reason: string;
    ccUserIds?: number[];
  }) => {
    if (!reapplyRow?.latitude || !reapplyRow.longitude) {
      message.error('原申请没有定位信息，请返回打卡页面重新发起申请');
      return;
    }
    const response = await createAttendanceCorrection({
      requestedPunchTime: values.requestedPunchTime.format(
        'YYYY-MM-DD HH:mm:ss',
      ),
      punchType: reapplyRow.punchType,
      latitude: reapplyRow.latitude,
      longitude: reapplyRow.longitude,
      accuracy: reapplyRow.locationAccuracy,
      locationSource: reapplyRow.locationSource || 'REAPPLY',
      locationAddress: reapplyRow.locationAddress,
      reason: values.reason,
      ccUserIds: values.ccUserIds,
    });
    if (response.code !== 0) {
      message.error(response.message);
      return;
    }
    message.success('补打卡已重新提交');
    setReapplyOpen(false);
    setReapplyRow(undefined);
    const refreshed = await listMyAttendanceCorrections();
    if (refreshed.code === 0) setData(refreshed.data || []);
  };
  return (
    <PageContainer
      className={styles.page}
      title="补打卡申请"
      content="查看本人提交的补打卡申请及审批结果"
    >
      <div className={styles.desktopOnly}>
        <ProTable<ManagementAPI.AttendanceCorrection>
          rowKey="id"
          search={false}
          options={false}
          loading={loading}
          dataSource={data}
          pagination={{ pageSize: 10 }}
          locale={{ emptyText: <Empty description="暂无补打卡申请" /> }}
          columns={[
            { title: '补打卡日期', dataIndex: 'attendanceDate' },
            { title: '补打卡时间', dataIndex: 'requestedPunchTime' },
            {
              title: '类型',
              dataIndex: 'punchType',
              render: (value) =>
                punchTypeLabel[String(value)] || '未知打卡类型',
            },
            { title: '申请原因', dataIndex: 'reason', render: (_,row)=><>{row.reason}
              {!!row.ccNames?.length && <div>抄送人　{row.ccNames.join('、')}</div>}</> },
            {
              title: '申请位置',
              dataIndex: 'locationAddress',
              render: (value) => value || '-',
            },
            {
              title: '状态',
              dataIndex: 'status',
              render: (value, row) => {
                const [label, color] = statusMeta[String(value)] || [
                  '未知状态',
                  'default',
                ];
                return <><Tag color={color}>{label}</Tag>{['PENDING','APPROVED','REJECTED'].includes(row.status) && <Nudge kind="CORRECTION" id={row.id} node={row.status} />}</>;
              },
            },
            {
              title: '审批人',
              dataIndex: 'reviewerName',
              render: (_, row) => row.reviewerName || '—',
            },
            {
              title: '审批意见',
              dataIndex: 'reviewComment',
              render: (value) => value || '-',
            },
            {
              title: '操作',
              render: (_value, row) =>
                row.status === 'REJECTED' ? (
                  <Button type="link" onClick={() => openReapply(row)}>
                    重新申请
                  </Button>
                ) : (
                  '-'
                ),
            },
          ]}
        />
      </div>
      <div className={styles.mobileOnly}>
        <List
          loading={loading}
          dataSource={data}
          locale={{
            emptyText: (
              <div className={styles.emptyCard}>
                <Empty description="暂无补打卡申请" />
              </div>
            ),
          }}
          pagination={
            data.length > 10 ? { pageSize: 10, showSizeChanger: false } : false
          }
          renderItem={(row) => {
            const [label, color] = statusMeta[row.status] || [
              '未知状态',
              'default',
            ];
            return (
              <List.Item style={{ padding: 0, border: 0 }}>
                <Card
                  className={styles.recordCard}
                  style={{ width: '100%', marginBottom: 12 }}
                >
                  <div className={styles.recordHeader}>
                    <div className={styles.recordTitle}>
                      {row.requestedPunchTime
                        ? dayjs(row.requestedPunchTime).format(
                            'YYYY年MM月DD日 HH:mm',
                          )
                        : '-'}
                    </div>
                    <Tag color={color}>{label}</Tag>
                  </div>
                  <div className={styles.detailGrid}>
                    <div>
                      <span className={styles.detailLabel}>类型</span>
                      <span className={styles.detailValue}>
                        {punchTypeLabel[row.punchType] || '未知打卡类型'}
                      </span>
                    </div>
                    <div>
                      <span className={styles.detailLabel}>申请日期</span>
                      <span className={styles.detailValue}>
                        {row.attendanceDate
                          ? dayjs(row.attendanceDate).format('YYYY-MM-DD')
                          : '-'}
                      </span>
                    </div>
                    <div className={styles.detailItemWide}>
                      <span className={styles.detailLabel}>申请原因</span>
                      <span className={styles.detailValue}>
                        {row.reason || '-'}
                      </span>
                    </div>
                    <div className={styles.detailItemWide}>
                      {!!row.ccNames?.length && <div>抄送人　{row.ccNames.join('、')}</div>}
                      <span className={styles.detailLabel}>申请位置</span>
                      <span className={styles.detailValue}>
                        {row.locationAddress || '-'}
                      </span>
                    </div>
                    {row.reviewerName && (
                      <div>审批人 {row.reviewerName} · {row.reviewedAt?.replace('T',' ')}</div>
                    )}
                    {row.reviewComment && (
                      <div className={styles.detailItemWide}>
                        <span className={styles.detailLabel}>审批意见</span>
                        <span className={styles.detailValue}>
                          {row.reviewComment}
                        </span>
                      </div>
                    )}
                  </div>
                  {['PENDING','APPROVED','REJECTED'].includes(row.status) && <Nudge kind="CORRECTION" id={row.id} node={row.status} />}
                  {row.status === 'REJECTED' && (
                    <div className={styles.cardActions}>
                      <Button
                        type="primary"
                        block
                        onClick={() => openReapply(row)}
                      >
                        重新申请
                      </Button>
                    </div>
                  )}
                </Card>
              </List.Item>
            );
          }}
        />
      </div>
      <Modal
        className={styles.responsiveModal}
        title="重新申请补打卡"
        open={reapplyOpen}
        onCancel={() => setReapplyOpen(false)}
        onOk={() => form.submit()}
      >
        <Form form={form} layout="vertical" onFinish={submitReapply}>
          <Form.Item
            name="requestedPunchTime"
            label="补打卡时间"
            rules={[{ required: true, message: '请选择补打卡时间' }]}
          >
            <DatePicker showTime style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="申请位置">
            <Space direction="vertical">
              <span>{reapplyRow?.locationAddress || '原申请定位'}</span>
              <span style={{ color: '#999' }}>
                {reapplyRow?.latitude}, {reapplyRow?.longitude}
              </span>
            </Space>
          </Form.Item>
          <Form.Item
            name="reason"
            label="申请原因"
            rules={[
              { required: true, whitespace: true, message: '请填写申请原因' },
            ]}
          >
            <Input.TextArea rows={4} maxLength={1000} />
          </Form.Item>
          <ApprovalCcField />
        </Form>
      </Modal>
    </PageContainer>
  );
}

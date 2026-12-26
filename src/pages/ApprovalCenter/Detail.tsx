import { punchTypeLabel } from '@/utils/attendanceStatus';
import Nudge from './Nudge';
import { ProfileChangeDiff } from '@/components/ProfileChangeDiff';
import { RichTextContent, RichTextEditor } from '@/components/RichTextEditor';
import { LeaveType, leaveTypeLabels } from '@/services/leave';
import { PageContainer } from '@ant-design/pro-components';
import { history, useLocation, useParams } from '@umijs/max';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Input,
  message,
  Modal,
  Space,
  Spin,
} from 'antd';
import dayjs from 'dayjs';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { ApprovalProgress, LeaveDays } from '../AttendanceLeave';
import './center.less';
import { api, errorText, Kind, labels, nodeLabel, Task } from './tasksApi';

function Fields({ values }: { values: [string, ReactNode][] }) {
  return (
    <Descriptions column={{ xs: 1, sm: 2, md: 2 }}>
      {values.map(([label, value]) => (
        <Descriptions.Item key={label} label={label}>
          {value ?? '—'}
        </Descriptions.Item>
      ))}
    </Descriptions>
  );
}
const category: Record<string, string> = {
  ACCOMMODATION: '住宿费用',
  MEAL: '餐饮费用',
  TRANSPORT: '交通费用',
  OTHER: '其他费用',
};
const nodeStatus: Record<string, string> = {
  APPROVED: '已通过',
  OPEN: '已通过',
  PENDING: '待审核',
  REJECTED: '已驳回',
  CANCELLED: '已结束',
  SKIPPED: '已跳过',
};
function Attachment({
  url,
  name,
  contentType,
}: {
  url: string;
  name: string;
  contentType: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="link" onClick={() => setOpen(true)}>
        {name}
      </Button>
      <Modal
        open={open}
        title={name}
        footer={null}
        onCancel={() => setOpen(false)}
        destroyOnClose
      >
        {contentType?.startsWith('image/') ? (
          <img alt={name} src={url} style={{ maxWidth: '100%' }} />
        ) : (
          <iframe
            src={url}
            title={name}
            style={{ width: '100%', height: '65vh', border: 0 }}
          />
        )}
      </Modal>
    </>
  );
}

function Evidence({
  type,
  data: d,
  task,
  url,
  ccOnly,
}: {
  type: Kind | 'RETURN';
  ccOnly?: boolean;
  data: any;
  task: Task;
  url: string;
}) {
  switch (type) {
    case 'PROFILE':
      return (
        <Card title="档案变更对比">
          <ProfileChangeDiff
            beforeData={d.beforeData}
            afterData={d.afterData}
          />
        </Card>
      );
    case 'CORRECTION':
      return (
        <Card title="补打卡信息">
          <Fields
            values={[
              ['补卡日期', d.attendanceDate],
              [
                '申请打卡时间',
                dayjs(d.requestedPunchTime).format('YYYY-MM-DD HH:mm'),
              ],
              ['打卡类型', punchTypeLabel[d.punchType] || '未知类型'],
              ...(d.reviewerName ? [['审批人', d.reviewerName], ['处理时间',d.reviewedAt?.replace('T',' ')]] as [string,string][] : []),
              ['申请位置', d.locationAddress],
              ['申请原因', d.reason],
            ]}
          />
        </Card>
      );
    case 'LEAVE':
      return (
        <>
          <Card title="请假信息">
            <Fields
              values={[
                [
                  '假别',
                  leaveTypeLabels[d.leaveType as LeaveType] || '未知假别',
                ],
                ['部门', d.departmentName],
                ['请假日期', d.startDate + ' 至 ' + d.endDate],
                ['工作日天数', d.leaveDays],
                ['申请原因', d.reason],
                [
                  '证明附件',
                  ccOnly ? '抄送不包含附件' : d.attachmentName ? (
                    <Attachment
                      url={url + '/attachment'}
                      name={d.attachmentName}
                      contentType={d.attachmentContentType}
                    />
                  ) : (
                    '无'
                  ),
                ],
              ]}
            />
          </Card>
          <Card title="请假日期明细">
            <LeaveDays days={d.days || []} />
          </Card>
          <Card title="审批记录">
            <ApprovalProgress detail={d} company={task.companyId} hideReminders={ccOnly} readOnly />
          </Card>
        </>
      );
    case 'EXPENSE':
      return (
        <>
          <Card title="报销明细">
            <Fields
              values={[
                ['报销总额', '¥' + d.totalAmount],
                ['申请部门', d.applicantOrgName],
              ]}
            />
            {d.items?.map((i: any) => (
              <Card
                key={i.id}
                size="small"
                title={category[i.expenseCategory] || '其他费用'}
              >
                <Fields
                  values={[
                    ['金额', '¥' + i.amount],
                    ['发生日期', i.expenseDate],
                    ['地点', i.expenseLocation],
                    ['备注', i.remark],
                    [
                      '凭证',
                      ccOnly ? '抄送不包含附件' : <Space wrap>
                        {d.attachments
                          ?.filter((a: any) => a.itemId === i.id)
                          .map((a: any) => (
                            <span key={a.id}>
                              <Attachment
                                url={url + '/attachments/' + a.id}
                                name={a.fileName}
                                contentType={a.contentType}
                              />
                            </span>
                          ))}
                      </Space>,
                    ],
                  ]}
                />
              </Card>
            ))}
          </Card>
          <Card title="审批记录">
            {d.approvalNodes?.map((n: any) => (
              <div key={n.id}>
                {n.status === 'SKIPPED' && '部门负责人 · '}
                {n.reviewerName || '待确定审批人'} ·{' '}
                {nodeStatus[n.status] || '未知状态'} {n.actedAt} {n.opinion}
                {!ccOnly && !n.preview && n.status !== 'SKIPPED' && <Nudge kind="EXPENSE" id={task.id} company={task.companyId} revision={n.approvalRound} node={n.nodeType==='FINAL_APPROVER'?'REVIEWING':'PENDING'} past={n.status!=='PENDING' || task.node!==(n.nodeType==='FINAL_APPROVER'?'REVIEWING':'PENDING')} readOnly />}
              </div>
            ))}
          </Card>
        </>
      );
    case 'RETURN':
      return <Card title="销售退货详情">
        <Fields values={[
          ['原订单号',d.orderNo], ['客户',d.customerName], ['退货原因',d.reason], ['审核意见',d.approvalOpinion]
        ]} />
        {d.lines?.map((line:any)=><Card size="small" key={line.id} title={line.productName}>
          <Fields values={[
            ['商品编号',line.productCode], ['退货仓库',line.warehouseName], ['退货数量',line.quantity], ['退货金额','¥'+line.amount]
          ]}/>
        </Card>)}
      </Card>;
    case 'ERP':
    case 'SALES':
      return (
        <>
          <Card title="销售订单信息">
            <Fields
              values={[
                ['客户', d.customerName],
                ['销售人员', d.salespersonName || d.creatorName || task.applicantName],
                ['联系电话', d.phone],
                ['收货地址', d.shippingAddress],
                ['订单金额', '¥' + d.totalAmount],
                ['备注', d.remark],
              ]}
            />
          </Card>
          <Card title="商品明细">
            {d.lines?.map((l: any) => (
              <Card size="small" key={l.id} title={l.productName}>
                <Fields
                  values={[
                    ['商品编号', l.productCode],
                    ['型号', l.model],
                    ['规格', l.specification],
                    ['数量', l.quantity],
                    ['单价', l.unitPrice],
                    ['小计', l.amount],
                  ]}
                />
              </Card>
            ))}
          </Card>
          {!!d.logs?.length && (
            <Card title="操作记录">
              {d.logs.map((l: any, i: number) => (
                <div key={i}>
                  {l.operatedByName} · {l.operatedAt}{' '}
                  <RichTextContent html={l.opinion || ''} />
                </div>
              ))}
            </Card>
          )}
        </>
      );
  }
}

type Detail = {
  resultOnly?: boolean;
  ccOnly?: boolean;
  approvedAt?: string;
  companyName: string;
  task: Task;
  data: any;
};
export default function DetailPage() {
  const {
    company,
    account,
    type: routeType,
    id,
    ref,
  } = useParams<{
    ref?: string;
    company: string;
    account: string;
    type: Kind;
    id: string;
  }>();
  const { search, state } = useLocation();
  const url = ref
    ? '/api/approval-center/refs/' + encodeURIComponent(ref)
    : '/api/approval-center/tasks/' +
      [company, account, routeType, id].join('/');
  const [detail, setDetail] = useState<Detail>();
  const type = detail?.task.type || routeType;
  const [error, setError] = useState('');
  const [opinion, setOpinion] = useState('');
  const [invalid, setInvalid] = useState('');
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  useEffect(() => {
    let active = true;
    setDetail(undefined);
    setError('');
    setOpinion('');
    setInvalid('');
    api<Detail>(url)
      .then((d) => {
        if (active) setDetail(d);
      })
      .catch((e) => {
        if (active) setError(errorText(e));
      });
    return () => {
      active = false;
    };
  }, [url, retry]);
  const back = () =>
    history.replace(
      detail?.resultOnly ? '/dashboard' : '/approval-center' + search,
      state,
    );
  async function decide(approve: boolean) {
    if (!detail || detail.resultOnly || locked.current) return;
    if (
      !approve &&
      !(
        type === 'SALES'
          ? new DOMParser().parseFromString(opinion, 'text/html').body
              .textContent
          : opinion
      )?.trim()
    ) {
      setInvalid('请填写驳回原因');
      return;
    }
    locked.current = true;
    setSaving(true);
    setInvalid('');
    try {
      await api(url + '/decision', {
        method: 'POST',
        data: {
          approve,
          opinion: opinion.trim(),
          node: detail.task.node,
          version: detail.data.version,
        },
      });
      message.success(approve ? '已通过本次审核' : '已驳回申请');
      back();
    } catch (e: any) {
      if ([403, 404, 409].includes(e.response?.status)) {
        setDetail(undefined);
        setError(errorText(e));
      } else if (e.response?.status === 400) {
        // A business validator can also observe a decision committed by another reviewer.
        setInvalid(errorText(e));
        try {
          await api<Detail>(url);
        } catch (refreshError: any) {
          if ([403, 404, 409].includes(refreshError.response?.status)) {
            setDetail(undefined);
            setError(errorText(refreshError));
          }
        }
      } else setInvalid(errorText(e));
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }
  return (
    <PageContainer
      title={
        (String(type)==='RETURN'?'销售退货':labels[type as Kind] || '事项') +
        (detail?.resultOnly ? '申请详情' : '审核')
      }
      onBack={back}
      extra={
        <Button onClick={back}>
          {detail?.resultOnly ? '返回工作台' : '返回审核中心'}
        </Button>
      }
    >
      {error ? (
        <Alert
          type="warning"
          message={error}
          action={
            <Button onClick={() => setRetry((n) => n + 1)}>重新加载</Button>
          }
        />
      ) : !detail ? (
        <Spin />
      ) : (
        <div className="approval-detail">
          {detail.ccOnly && <Alert type="success" message="终审已通过 · 抄送只读" description={'通过时间　'+dayjs(detail.approvedAt).format('YYYY-MM-DD HH:mm')} />}
          <Card title={detail.companyName}>
            <Fields
              values={[
                ['申请人', detail.task.applicantName],
                ...(detail.data.candidateNames ? [['部门审批人',detail.data.candidateNames] as [string,string]]:[]),
                ['事项编号', detail.task.documentNo],
                ...(detail.data.ccNames?.length ? [['抄送人',detail.data.ccNames.join('、')] as [string,string]]:[]),
                [
                  detail.resultOnly ? '审核结果' : '当前节点',
                  detail.resultOnly
                    ? nodeStatus[detail.task.node]
                    : nodeLabel(type as Kind, detail.task.node),
                ],
                [
                  '申请时间',
                  dayjs(detail.task.submittedAt).format('YYYY-MM-DD HH:mm'),
                ],
              ]}
            />
          </Card>
          {!detail.ccOnly && (!['LEAVE','EXPENSE'].includes(type as Kind) || detail.resultOnly) &&
            <Nudge kind={type as Kind} id={detail.task.id} company={detail.task.companyId} node={detail.task.node} readOnly />}
          <Evidence ccOnly={detail.ccOnly} type={type as Kind} data={detail.data} task={detail.task} url={url} />
          {detail.ccOnly && detail.data.approvalComment && <Card title="审批意见">
            {type==='SALES'?<RichTextContent html={detail.data.approvalComment}/>:detail.data.approvalComment}
          </Card>}
          {detail.resultOnly && detail.data.reviewComment && (
            <Card title="审批意见">{detail.data.reviewComment}</Card>
          )}
          {!detail.resultOnly && (
            <Card title="审核意见">
              {type === 'SALES' ? (
                <RichTextEditor
                  ariaLabel="审核意见"
                  value={opinion}
                  onChange={(v) => {
                    setOpinion(v);
                    setInvalid('');
                  }}
                />
              ) : (
                <Input.TextArea
                  aria-label="审核意见"
                  maxLength={1000}
                  rows={3}
                  value={opinion}
                  onChange={(e) => {
                    setOpinion(e.target.value);
                    setInvalid('');
                  }}
                  placeholder="驳回时请填写原因"
                />
              )}
              {invalid && <Alert message={invalid} type="error" />}
              <div className="approval-actions">
                <Button danger disabled={saving} onClick={() => decide(false)}>
                  驳回
                </Button>
                <Button
                  type="primary"
                  loading={saving}
                  onClick={() => {
                    if (
                      type === 'LEAVE' &&
                      (detail.task.node === 'PENDING_FINAL' ||
                        !detail.data.finalReviewerName)
                    ) {
                      Modal.confirm({
                        title: '通过请假申请',
                        content:
                          '将更新考勤的日期 ' +
                          (detail.data.days || [])
                            .filter((d: any) => d.dayType === 'WORKDAY')
                            .map((d: any) => d.date)
                            .join('、'),
                        okText: '确认通过',
                        onOk: () => decide(true),
                      });
                    } else void decide(true);
                  }}
                >
                  {type === 'SALES' ? '通过并同步 ERP' : '审核通过'}
                </Button>
              </div>
            </Card>
          )}
        </div>
      )}
    </PageContainer>
  );
}

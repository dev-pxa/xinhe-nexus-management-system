import { request } from '@umijs/max';
export const labels = {
  LEAVE: '请假申请',
  CORRECTION: '补打卡申请',
  PROFILE: '人员档案变更',
  EXPENSE: '费用报销',
  SALES: '销售订单',
  ERP: 'ERP 销售订单',
};
export type Kind = keyof typeof labels;
export type Task = {
  id: number;
  accountId: number;
  companyId: number;
  companyName: string;
  type: Kind;
  documentNo?: string;
  applicantName: string;
  node: string;
  submittedAt: string;
};
export type Result = {
  items: Task[];
  total: number;
  companies: { id: number; name: string }[];
};
export const nodeLabel = (type: Kind, node: string) =>
  ((
    {
      LEAVE: {
        SINGLE_ADMIN: '公司顶层管理员审批',
        PENDING_MANAGER: '请假首轮审批',
        PENDING_FINAL: '请假终审',
      },
      CORRECTION: { PENDING: '补打卡审核' },
      PROFILE: { PENDING: '档案变更审核' },
      EXPENSE: { PENDING: '部门负责人审批', REVIEWING: '报销终审' },
      ERP: { PENDING_APPROVAL: 'ERP 销售订单审核' },
      SALES: { PENDING_APPROVAL: '销售订单审核' },
    } as Record<Kind, Record<string, string>>
  )[type]?.[node] || '未知节点');
export async function api<T>(
  url: string,
  options: { method?: 'POST'; data?: Record<string, unknown> } = {},
): Promise<T> {
  const result = await request<API.ApiResponse<T>>(url, {
    ...options,
    skipErrorHandler: true,
  });
  if (result.code !== 0) throw new Error(result.message || '请求失败');
  return result.data;
}
export const errorText = (e: any) =>
  e?.response?.data?.message || e?.message || '加载失败，请重试';

import { userPhoneRule } from '@/utils/userPhone';

export const accountsPath = '/system/cross-company-accounts';
export const createAccountPath = `${accountsPath}/new`;

export type SearchState = { phone?: string };

export const phoneRules = [
  { required: true, message: '请输入手机号' },
  userPhoneRule,
];

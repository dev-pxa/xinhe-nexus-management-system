import { request } from '@umijs/max';

export type LoginParams = {
  identifier: string;
  password: string;
  remember?: boolean;
};

export type LoginSelection = {
  ticket: string;
  companies: { accountId: number; companyName: string | null }[];
};

export async function selectLoginCompany(ticket: string, accountId: number) {
  return request<API.ApiResponse<API.UserInfo>>('/api/auth/login/company', {
    method: 'POST',
    data: { ticket, accountId },
  });
}

export async function login(params: LoginParams) {
  return request<API.ApiResponse<API.UserInfo | LoginSelection>>(
    '/api/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: params,
    },
  );
}

export async function getCurrentUser() {
  return request<API.ApiResponse<API.UserInfo>>('/api/auth/current', {
    method: 'GET',
  });
}

export async function logout() {
  return request<API.ApiResponse<null>>('/api/auth/logout', {
    method: 'POST',
  });
}

export async function getPersonalProfile() {
  return request<API.ApiResponse<API.PersonalProfile>>('/api/auth/profile', {
    method: 'GET',
  });
}

export async function updatePersonalProfile(data: {
  displayName: string;
  phone?: string;
  email?: string;
}) {
  return request<API.ApiResponse<API.UserInfo>>('/api/auth/profile', {
    method: 'PUT',
    data,
  });
}

export async function changePassword(data: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}) {
  return request<API.ApiResponse<null>>('/api/auth/password', {
    method: 'POST',
    data,
  });
}

export type SwitchAccount = {
  accountId: number;
  companyId: number | null;
  companyName: string;
  positionName?: string;
};

export const listSwitchAccounts = () =>
  request<API.ApiResponse<SwitchAccount[]>>('/api/auth/switch-accounts');

export const switchAccount = (accountId: number, companyId: number) =>
  request<API.ApiResponse<API.UserInfo>>('/api/auth/switch-account', {
    method: 'POST',
    data: { accountId, companyId },
  });

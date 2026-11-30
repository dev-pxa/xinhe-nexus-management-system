const targetKey = 'xinhe.feishu.target';
const activeKey = 'xinhe.feishu.company';
const resumeKey = 'xinhe.feishu.resume';

export function inFeishu() {
  return /(?:Lark|Feishu)/i.test(navigator.userAgent);
}

export function beginFeishu(
  target = location.pathname + location.search + location.hash,
  refresh = false,
) {
  sessionStorage.setItem(targetKey, target);
  const active = refresh && sessionStorage.getItem(activeKey);
  if (active) sessionStorage.setItem(resumeKey, active);
  else sessionStorage.removeItem(resumeKey);
  location.replace('/login?feishuStart=1');
}

export function retryFeishu() {
  location.replace('/api/auth/feishu/start');
}

export function rememberCompany(user: API.UserInfo) {
  sessionStorage.setItem(
    activeKey,
    JSON.stringify({ accountId: user.id, companyId: user.companyId ?? null }),
  );
}

export function finishFeishu(user: API.UserInfo) {
  rememberCompany(user);
  sessionStorage.removeItem(resumeKey);
  const target = sessionStorage.getItem(targetKey) || '/dashboard';
  const url = new URL(target, location.origin);
  if (
    url.origin !== location.origin ||
    url.pathname.startsWith('//') ||
    /^\/(?:login|api)(?:\/|$)/.test(url.pathname)
  )
    return '/dashboard';
  return (
    (url.pathname === '/' ? '/dashboard' : url.pathname) + url.search + url.hash
  );
}

// A full navigation rebuilds Umi's route permissions with the selected account.
export function enterFeishuPage(user: API.UserInfo) {
  const target = finishFeishu(user);
  sessionStorage.setItem(
    'xinhe.feishu.landing',
    JSON.stringify({
      target,
      accountId: user.id,
      companyId: user.companyId ?? null,
    }),
  );
  location.replace(target);
}

export function completeFeishuLanding() {
  sessionStorage.removeItem(targetKey);
}

export function takeFeishuLanding() {
  const key = 'xinhe.feishu.landing';
  const raw = sessionStorage.getItem(key);
  sessionStorage.removeItem(key);
  if (!raw) return;
  try {
    const landing = JSON.parse(raw);
    if (landing.target === location.pathname + location.search + location.hash)
      return landing;
  } catch {
    return;
  }
}

export type CompanyChoice = {
  accountId: number;
  companyId?: number | null;
  companyName: string | null;
  name?: string;
};
export function resumeCompany(choices: CompanyChoice[]) {
  const prior = sessionStorage.getItem(resumeKey);
  sessionStorage.removeItem(resumeKey);
  if (!prior) return;
  try {
    const previous = JSON.parse(prior);
    return choices.find(
      (c) =>
        c.accountId === previous.accountId &&
        c.companyId === previous.companyId,
    );
  } catch {
    return;
  }
}

export async function feishuRequest<T>(
  action: string,
  data: object,
): Promise<T> {
  const response = await fetch('/api/auth/feishu/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const result = await response.json();
  if (!response.ok || result.code !== 0)
    throw new Error(result.message || '飞书身份验证失败，请重试');
  return result.data;
}

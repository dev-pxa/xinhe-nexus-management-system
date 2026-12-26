import AccountMenu from '@/components/AccountMenu';
import { watchAccountDrafts } from '@/services/accountDrafts';
import { getCurrentUser } from '@/services/auth';
import {
  getAuthenticatedUser,
  isApprovalDetailPath,
  leaveStaleAccount,
  setAuthenticatedUser,
  watchAccountScope,
} from '@/services/authState';
import {
  beginFeishu,
  completeFeishuLanding,
  inFeishu,
  takeFeishuLanding,
} from '@/services/feishu';
import ManualLink from '@/components/ManualLink';
import type { RequestConfig, RequestInterceptorAxios } from '@umijs/max';
import { history, useModel } from '@umijs/max';
import { Button, message, Result, Watermark } from 'antd';
import { type ReactNode, useEffect } from 'react';

let appReady = false;
let redirectingToLogin = false;

function isPublicOnboardingPath(pathname: string) {
  return pathname === '/onboarding' || pathname.startsWith('/onboarding/');
}

function isPublicOnboardingUrl() {
  if (typeof window === 'undefined') return false;
  const hashPath = window.location.hash.replace(/^#/, '').split('?')[0];
  return (
    isPublicOnboardingPath(window.location.pathname) ||
    isPublicOnboardingPath(hashPath) ||
    /#\/onboarding(?:\/|$)/.test(window.location.href)
  );
}

export async function getInitialState(): Promise<{
  currentUser?: API.UserInfo;
}> {
  if (isPublicOnboardingUrl()) {
    appReady = true;
    return {};
  }
  if (
    location.pathname === '/login' &&
    [...new URLSearchParams(location.search).keys()].some((k) =>
      k.startsWith('feishu'),
    )
  ) {
    appReady = true;
    return {};
  }
  const landing = inFeishu() ? takeFeishuLanding() : undefined;
  if (inFeishu() && !landing && location.pathname !== '/login') {
    const navigation = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    beginFeishu(undefined, navigation?.type === 'reload');
    return new Promise(() => {});
  }
  try {
    const response = await getCurrentUser();
    if (
      response.code === 0 &&
      response.data &&
      (!landing ||
        (response.data.id === landing.accountId &&
          (response.data.companyId ?? null) === landing.companyId))
    ) {
      if (landing) completeFeishuLanding();
      setAuthenticatedUser(response.data);
      appReady = true;
      return { currentUser: response.data };
    }
  } catch {
    // 未登录、会话过期或后端暂不可用时统一进入登录页。
  }
  if (landing) {
    // A missing session cookie must not create an endless OAuth redirect loop.
    location.replace(
      '/login?feishuError=' +
        encodeURIComponent('登录状态未能恢复，请重新验证'),
    );
    return new Promise(() => {});
  }
  setAuthenticatedUser(undefined);
  appReady = true;
  return {};
}

export function onRouteChange({
  location,
}: {
  location: { pathname: string };
}) {
  if (
    location.pathname === '/login' ||
    location.pathname.startsWith('/onboarding/')
  ) {
    redirectingToLogin = false;
    return;
  }
  if (appReady && !getAuthenticatedUser()) {
    if (inFeishu()) beginFeishu();
    else goToPasswordLogin();
  }
}

function goToPasswordLogin() {
  const path = window.location.pathname;
  history.replace(
    isApprovalDetailPath(path)
      ? '/login?approval=' + encodeURIComponent(path)
      : '/login',
  );
}

function handleUnauthorized() {
  setAuthenticatedUser(undefined);
  if (redirectingToLogin || history.location.pathname === '/login') {
    return;
  }
  redirectingToLogin = true;
  message.warning('登录已过期，请重新登录');
  if (inFeishu()) beginFeishu();
  else goToPasswordLogin();
}

function CurrentUserWatermark({ children }: { children: ReactNode }) {
  const { initialState } = useModel('@@initialState');
  useEffect(() => watchAccountDrafts(), []);
  useEffect(() => watchAccountScope(), []);
  useEffect(() => {
    const onRestore = (event: PageTransitionEvent) => {
      if (event.persisted && inFeishu()) beginFeishu();
    };
    window.addEventListener('pageshow', onRestore);
    return () => window.removeEventListener('pageshow', onRestore);
  }, []);
  return (
    <Watermark
      content={`${initialState?.currentUser?.companyName || '平台管理'}-${
        initialState?.currentUser?.name || '用户'
      }`}
      font={{ color: 'rgba(0,0,0,.06)' }}
    >
      {children}
    </Watermark>
  );
}

export const request: RequestConfig = {
  timeout: 30000,
  requestInterceptors: [
    ((config) => {
      const user = getAuthenticatedUser();
      if (user && config.url?.startsWith('/api/')) {
        config.headers = {
          ...config.headers,
          'X-Xinhe-Account': `${user.id}:${user.companyId || 0}`,
        };
      }
      return config;
    }) as RequestInterceptorAxios,
  ],
  responseInterceptors: [
    (response) => {
      const data = response.data as API.ApiResponse<unknown> | undefined;
      const publicOnboarding =
        isPublicOnboardingUrl() ||
        isPublicOnboardingPath(history.location.pathname);
      if (
        appReady &&
        data?.code === 401 &&
        history.location.pathname !== '/login' &&
        !publicOnboarding
      ) {
        handleUnauthorized();
      }
      return response;
    },
  ],
  errorConfig: {
    errorHandler: (error: any) => {
      if (
        error?.response?.status === 409 &&
        error.response.data?.message?.includes('登录账号已切换')
      ) {
        leaveStaleAccount();
        return;
      }
      if (
        error?.response?.status === 401 &&
        !isPublicOnboardingUrl() &&
        !isPublicOnboardingPath(history.location.pathname)
      ) {
        if (appReady) handleUnauthorized();
        return;
      }
      // These screens show their own location or filter error with a local retry.
      if (/^\/api\/(?:oa\/attendance\/(?:range(?:\/preview)?|punch)|crm\/(?:daily|weekly)-plan-owners)$/.test(error?.config?.url || '')) return;
      if (
        error?.response?.status === 403 &&
        inFeishu() &&
        history.location.pathname !== '/login'
      ) {
        message.error(
          <span>
            当前公司无权执行此操作。
            <button onClick={() => beginFeishu()}>重新选择公司</button>
          </span>,
          8,
        );
        return;
      }
      if (/^\/api\/ai\/conversations\/[^/]+\/draft$/.test(error?.config?.url || '')) return;
      // The assistant verifies ambiguous writes and renders the authoritative result inline.
      if (/^\/api\/ai\/(tasks\/[^/]+\/actions|conversations\/[^/]+\/actions\/[^/]+(?:\/recheck)?)$/.test(error?.config?.url || '')) return;
      // The usage dashboard handles failed reads with an inline retry.
      if (error?.config?.url === '/api/ai/usage' && error.config.method === 'post') return;
      message.error(error?.response?.data?.message || '请求失败，请稍后重试');
    },
  },
};

export const layout = ({
  initialState,
}: {
  initialState?: { currentUser?: API.UserInfo };
}) => ({
  // Keep route access, session handling and account watermark, without the ERP chrome.
  pure: /^\/(?:dashboard|system\/ai-(?:usage(?:\/budget)?|model))\/?$/.test(history.location.pathname),
  unAccessible: inFeishu() ? (
    <Result
      status="403"
      title="当前公司无法访问此页面"
      extra={<Button onClick={() => beginFeishu()}>重新选择公司</Button>}
    />
  ) : undefined,
  links: [<ManualLink key="manual" />],
  logo: false,
  title: '芯河智枢',
  menu: { locale: false },
  navTheme: 'light',
  colorPrimary: '#1766aa',
  token: {
    header: {
      colorBgHeader: '#ffffff',
      colorHeaderTitle: '#172033',
      colorTextMenu: '#445064',
      colorTextMenuSelected: '#1766aa',
    },
    sider: {
      colorMenuBackground: '#ffffff',
      colorTextMenu: '#445064',
      colorTextMenuSelected: '#1766aa',
      colorBgMenuItemSelected: '#eaf3fb',
    },
    pageContainer: {
      colorBgPageContainer: '#ffffff',
    },
  },
  avatarProps: initialState?.currentUser
    ? {
        render: () => <AccountMenu user={initialState.currentUser!} />,
      }
    : (false as const),
  childrenRender: (children: ReactNode) => (
    <CurrentUserWatermark>{children}</CurrentUserWatermark>
  ),
});

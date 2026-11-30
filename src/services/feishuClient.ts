import { feishuRequest } from './feishu';

type Reply = { code?: string; errno?: number };
type Callbacks = {
  success: (reply: Reply) => void;
  fail: (reply: Reply) => void;
};
type Client = {
  requestAccess?: (
    opts: Callbacks & { appID: string; scopeList: string[] },
  ) => void;
  requestAuthCode?: (opts: Callbacks & { appId: string }) => void;
};
const client = () => (window as Window & { tt?: Client }).tt;
async function loadClient() {
  if (client()?.requestAccess || client()?.requestAuthCode) return;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error('飞书登录组件未能加载，请检查网络后重试'));
    };
    const timer = window.setTimeout(fail, 10000);
    script.src = 'https://lf-scm-cn.feishucdn.com/lark/op/h5-js-sdk-1.5.42.js';
    script.integrity =
      'sha384-bJF5MoGdWkqdG6yILdKmAEQJ3ydKa60Vp4KlzBMc88dQGKhX7azMwuc1MSiLlEwf';
    script.crossOrigin = 'anonymous';
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    document.head.appendChild(script);
  });
}

function getCode(tt: Client, appId: string) {
  return new Promise<string>((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new Error('飞书客户端长时间未响应，请重新验证')),
      60000,
    );
    const fail = (reply?: Reply) => {
      clearTimeout(timer);
      const errno = String(reply?.errno ?? '');
      const detail = /^-?\d{1,12}$/.test(errno) ? `（错误码 ${errno}）` : '';
      reject(new Error(`飞书客户端授权失败${detail}，请联系应用管理员`));
    };
    const success = ({ code }: Reply) => {
      clearTimeout(timer);
      if (code) resolve(code);
      else reject(new Error('飞书客户端未返回授权码，请重新验证'));
    };
    const legacy = (reply?: Reply) =>
      tt.requestAuthCode
        ? tt.requestAuthCode({ appId, success, fail })
        : fail(reply);
    if (tt.requestAccess)
      tt.requestAccess({
        appID: appId,
        scopeList: [],
        success,
        fail: (r) => (Number(r?.errno) === 103 ? legacy(r) : fail(r)),
      });
    else legacy();
  });
}

export async function startClientLogin(): Promise<string | undefined> {
  await loadClient();
  const sdk = (
    window as Window & { h5sdk?: { ready: (callback: () => void) => void } }
  ).h5sdk;
  if (sdk?.ready) {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(
        () => reject(new Error('飞书登录服务未就绪，请重新打开应用')),
        12000,
      );
      sdk.ready(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
  const tt = client();
  if (!tt?.requestAccess && !tt?.requestAuthCode) {
    location.replace('/api/auth/feishu/start');
    return;
  }
  const { flow, appId } = await feishuRequest<{ flow: string; appId: string }>(
    'native/start',
    {},
  );
  const code = await getCode(tt, appId);
  await feishuRequest('native/complete', { flow, code });
  return flow;
}

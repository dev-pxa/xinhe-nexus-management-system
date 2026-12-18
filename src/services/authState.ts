let currentUser: API.UserInfo | undefined;

export function getAuthenticatedUser() {
  return currentUser;
}

export function setAuthenticatedUser(user?: API.UserInfo) {
  if (user && !currentUser) announceAccount(user);
  currentUser = user;
}

export function isApprovalDetailPath(path: string) {
  return (
    /^\/a\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(path) ||
    /^\/approval-center\/\d+\/\d+\/(LEAVE|EXPENSE|CORRECTION|PROFILE|SALES)\/\d+$/.test(
      path,
    )
  );
}

// This is an invalidation signal only. The session and the selected identity
// always come from the server, never from another tab.
const accountKey = 'xinhe.activeAccount';
const scope = (u: API.UserInfo) => u.id + ':' + (u.companyId || 0);
export function announceAccount(user: API.UserInfo) {
  try {
    localStorage.setItem(accountKey, scope(user));
  } catch {
    // Blocked storage still has the server-side account header check.
  }
}

let leaving = false;
export function leaveStaleAccount() {
  if (leaving || !currentUser) return;
  leaving = true;
  // Cover portals (including the confirmation dialog) before navigating.
  document.body.style.visibility = 'hidden';
  window.location.replace('/dashboard');
}

export function watchAccountScope() {
  const check = () => {
    try {
      const latest = localStorage.getItem(accountKey);
      if (latest && currentUser && latest !== scope(currentUser))
        leaveStaleAccount();
    } catch {
      // See announceAccount.
    }
  };
  const changed = (event: StorageEvent) => {
    if (event.key === accountKey) check();
  };
  window.addEventListener('storage', changed);
  window.addEventListener('pageshow', check);
  check();
  return () => {
    window.removeEventListener('storage', changed);
    window.removeEventListener('pageshow', check);
  };
}

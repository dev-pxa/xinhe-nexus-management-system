let currentUser: API.UserInfo | undefined;

export function getAuthenticatedUser() {
  return currentUser;
}

export function setAuthenticatedUser(user?: API.UserInfo) {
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

declare namespace API {
  type UserInfo = {
    id: number;
    companyId?: number;
    companyName?: string;
    username: string;
    name: string;
    roles: string[];
    permissions: string[];
    mustChangePassword: boolean;
    authVersion: number;
    headquarters: boolean;
  };

  type PersonalProfile = {
    displayName: string;
    phone?: string;
    phoneLocked?: boolean;
    email?: string;
  };

  type ApiResponse<T> = {
    code: number;
    message: string;
    data: T;
    traceId?: string;
  };
}

declare namespace ManagementAPI {
  type Company = {
    id: number;
    companyCode: string;
    companyName: string;
    channelLevel: number;
    upstreamCompanyId?: number;
    upstreamCompanyName?: string;
    contactName?: string;
    contactPhone?: string;
    status: string;
    version: number;
  };

  type Organization = {
    id: number;
    companyId: number;
    parentId?: number;
    orgCode: string;
    orgName: string;
    orgPath: string;
    orgLevel: number;
    managerUserId?: number;
    managerName?: string;
    managerPositionId?: number;
    managerPositionIds?: number[];
    managerPositions?: { id:number; name:string; code:string }[];
    managers?: { id:number; name:string; positionId?:number }[];
    managerPositionCode?: string;
    managerPositionName?: string;
    contactPhone?: string;
    description?: string;
    status: string;
    version: number;
    effectiveEnabled: boolean | number;
  };

  type Position = {
    id: number;
    companyId: number;
    orgUnitId: number;
    orgName: string;
    positionCode: string;
    positionName: string;
    responsibilities?: string;
    status: string;
    version: number;
    members?: {id:number;name:string}[];
    userCount: number;
    permissionCount: number;
  };

  type User = {
    id: number;
    displayName: string;
    phone?: string;
    phoneLocked?: boolean;
    email?: string;
    status: string;
    mustChangePassword: boolean;
    companyId: number;
    companyName: string;
    companyAdmin: boolean;
    positionName?: string;
    lastLoginAt?: string;
    version: number;
  };

  type OnboardingInvitation = {
    id: number;
    candidateName: string;
    departmentId: number;
    departmentName: string;
    positionId: number;
    positionName: string;
    status: string;
    profileStatus: string;
    profileId?: number;
    expiresAt: string;
    submittedAt?: string;
    createdAt: string;
  };

  type EmployeeProfile = {
    id: number;
    candidateName: string;
    departmentName: string;
    positionName: string;
    phone?: string;
    phoneLocked?: boolean;
    email?: string;
    gender?: string;
    birthDate?: string;
    idType?: string;
    idNumber?: string;
    address?: string;
    emergencyContactName?: string;
    emergencyContactRelation?: string;
    emergencyContactPhone?: string;
    status?: string;
    submittedAt?: string;
    educations: Array<{
      startMonth: string;
      endMonth: string;
      educationLevel: string;
      schoolName: string;
    }>;
  };

  type ProfileChangeRequest = {
    ccUserIds?: number[];
    ccNames?: string[];
    id: number;
    status: string;
    beforeData?: string;
    afterData?: string;
    reviewComment?: string;
    createdAt: string;
    reviewedAt?: string;
    approverName?: string;
    applicantName?: string;
  };

  type Permission = {
    id: number;
    parentId?: number;
    permissionCode: string;
    permissionName: string;
    permissionKind: 'MODULE' | 'MENU' | 'ACTION';
    moduleCode: string;
    status: string;
  };

  type UserPosition = {
    positionId?: number;
    positionCode?: string;
    positionName?: string;
    orgUnitId?: number;
    orgName?: string;
  };

  type UserPermissionAssignment = {
    positionId?: number;
    positionPermissionIds: number[];
    directPermissionIds: number[];
    effectivePermissionIds: number[];
  };

  type RangeResult = {
    rangeStatus?: 'INSIDE' | 'OUTSIDE' | 'UNKNOWN';
    rangeRevision?: number;
    siteName?: string;
    radiusM?: number;
    distanceM?: number;
  };
  type AttendanceSummary = {
    outsideCount?: number;
    unknownCount?: number;
    locationResult?: RangeResult;
    id?: number;
    companyId?: number;
    userId?: number;
    username?: string;
    displayName?: string;
    orgName?: string;
    punchDate: string;
    firstPunchTime?: string;
    lastPunchTime?: string;
    punchCount: number;
    dayType?: 'WORKDAY' | 'COMPANY_HOLIDAY' | 'PERSONAL_HOLIDAY';
    leaveType?: 'SICK' | 'COMPENSATORY' | 'PERSONAL' | 'OTHER';
    late?: boolean | number;
    early?: boolean | number;
    status:
      | 'LATE'
      | 'EARLY'
      | 'LATE_EARLY'
      | 'WAITING_IN'
      | 'WAITING_OUT'
      | 'MISSING_IN'
      | 'MISSING_OUT'
      | 'NO_RECORD'
      | 'PENDING_SETTLEMENT'
      | 'ABSENT'
      | 'SINGLE'
      | 'NORMAL'
      | 'RULE_MISSING'
      | 'ON_LEAVE'
      | 'COMPANY_HOLIDAY'
      | 'PERSONAL_HOLIDAY';
  };
  type AttendanceRuleConflict = {
    userId: number;
    userName: string;
    dates: string[];
  };
  type AttendanceTimeRange = {
    startDate: string;
    endDate: string;
    startTime: string;
    endTime: string;
    flexibleMinutes?: number;
  };
  type AttendanceSchedule = {
    date: string;
    status: 'WORKDAY' | 'COMPANY_HOLIDAY' | 'PERSONAL_HOLIDAY' | 'UNCONFIGURED';
    startTime?: string;
    endTime?: string;
    flexibleMinutes?: number;
  };
  type AttendanceRuleYear = {
    timeRanges?: AttendanceTimeRange[];
    timeExemptDates?: string[];
    id?: number;
    year: number;
    status: 'UNCONFIGURED' | 'DRAFT' | 'PUBLISHED';
    companyConfigured: boolean | number;
    draftRevision: number;
    publishedRevision?: number;
    version: number;
    publishedAt?: string;
    companyHolidayDates: string[];
    conflicts: AttendanceRuleConflict[];
    requiredPersonalHolidayCount: number;
  };
  type AttendanceRuleUser = {
    id: number;
    name: string;
    username: string;
    holidayCount: number;
    conflictCount: number;
    requiredPersonalHolidayCount: number;
  };
  type AttendanceRuleUserDetail = {
    year: number;
    userId: number;
    companyConfigured: boolean | number;
    version: number;
    companyHolidayDates: string[];
    personalHolidayDates: string[];
    conflictDates: string[];
    requiredPersonalHolidayCount: number;
  };

  type AttendanceCorrection = {
    ccUserIds?: number[];
    ccNames?: string[];
    id: number;
    userId?: number;
    userName?: string;
    attendanceDate: string;
    punchType: string;
    requestedPunchTime: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
    reason: string;
    locationAddress?: string;
    latitude?: number;
    longitude?: number;
    locationAccuracy?: number;
    locationSource?: string;
    reviewerName?: string;
    reviewedAt?: string;
    reviewComment?: string;
  };

  type AttendancePunch = RangeResult & {
    id: number;
    punchTime: string;
    punchType: string;
    source: string;
    latitude?: number;
    longitude?: number;
    locationAccuracy?: number;
    locationSource?: string;
    remark?: string;
    createdAt?: string;
  };

  type ExpenseAttachment = {
    id: number;
    itemId: number;
    attachmentKind: 'INVOICE' | 'OTHER';
    fileName: string;
    contentType: string;
    fileSize: number;
  };

  type ExpenseItem = {
    id?: number;
    expenseCategory: 'ACCOMMODATION' | 'MEAL' | 'TRANSPORT' | 'OTHER';
    expenseDate?: string;
    expenseLocation?: string;
    amount?: number;
    remark?: string;
  };

  type ExpenseApprovalNode = {
    id: number;
    approvalRound?: number;
    sequenceNo: number;
    nodeType?: 'DEPARTMENT_MANAGER' | 'FINAL_APPROVER';
    orgName?: string;
    reviewerUserId?: number;
    reviewerName?: string;
    preview?: boolean;
    reviewerPositionName?: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'SKIPPED';
    opinion?: string;
    actedAt?: string;
  };

  type ExpenseClaim = {
    ccUserIds?: number[];
    applicantUserId?: number;
    id: number;
    claimNo: string;
    totalAmount: number;
    status: 'DRAFT' | 'PENDING' | 'REVIEWING' | 'APPROVED' | 'REJECTED';
    currentReviewerId?: number;
    currentNodeName?: string;
    directFinalApproval?: boolean | number;
    applicantName?: string;
    applicantOrgName?: string;
    approvalRound?: number;
    version: number;
    canReview?: boolean;
    canWithdraw?: boolean;
    submittedAt?: string;
    createdAt?: string;
    updatedAt?: string;
    items?: ExpenseItem[];
    attachments?: ExpenseAttachment[];
    approvalNodes?: ExpenseApprovalNode[];
  };
}

declare module '*.less' {
  const styles: Record<string, string>;
  export default styles;
}

declare module '*.png' {
  const src: string;
  export default src;
}

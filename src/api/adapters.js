function firstDefined(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null) {
      return value;
    }
  }
  return undefined;
}

function compactObject(source) {
  return Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== null && value !== "")
  );
}

const DURATION_VALUES = ["WEEKLY", "MONTHLY", "QUARTERLY", "ANNUAL", "CUSTOM"];
const CLIENT_LIFECYCLE_VALUES = ["ACTIVE", "INACTIVE"];
const PAYMENT_STATUS_VALUES = ["PAID", "PENDING", "OVERDUE"];
const ATTENDANCE_SESSION_VALUES = ["OPEN", "CLOSED"];

function normalizeDurationType(value, fallback = "CUSTOM") {
  const normalized = String(value || "")
    .trim()
    .toUpperCase();
  if (normalized === "YEARLY") {
    return "ANNUAL";
  }
  if (DURATION_VALUES.includes(normalized)) {
    return normalized;
  }
  return fallback;
}

function toOptionalNumber(value) {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function toNullableNumber(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toPositiveIntOrUndefined(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }
  return Math.floor(parsed);
}

function mapDurationDaysToType(durationDays) {
  const value = Number(durationDays);
  if (!Number.isFinite(value)) {
    return "CUSTOM";
  }
  if (value === 7) {
    return "WEEKLY";
  }
  if (value === 30) {
    return "MONTHLY";
  }
  if (value === 90) {
    return "QUARTERLY";
  }
  if (value === 365) {
    return "ANNUAL";
  }
  return "CUSTOM";
}

function mapDurationTypeToDays(durationType, explicitDays) {
  if (Number.isFinite(Number(explicitDays)) && Number(explicitDays) > 0) {
    return Number(explicitDays);
  }
  const normalizedType = normalizeDurationType(durationType, "MONTHLY");
  if (normalizedType === "WEEKLY") {
    return 7;
  }
  if (normalizedType === "MONTHLY") {
    return 30;
  }
  if (normalizedType === "QUARTERLY") {
    return 90;
  }
  if (normalizedType === "ANNUAL") {
    return 365;
  }
  return 30;
}

function mapStatusToBoolean(status, fallback = true) {
  if (typeof status === "boolean") {
    return status;
  }
  if (typeof status === "string") {
    return status.toUpperCase() === "ACTIVE";
  }
  return fallback;
}

function normalizeAttendanceSessionValue(value, fallback = "") {
  const normalized = String(value || "")
    .trim()
    .toUpperCase();
  return ATTENDANCE_SESSION_VALUES.includes(normalized) ? normalized : fallback;
}

export function normalizeClient(item = {}) {
  const rawStatus = String(firstDefined(item.status, "") || "")
    .trim()
    .toUpperCase();
  const clientStatus =
    firstDefined(
      item.clientStatus,
      item.lifecycleStatus,
      item.statusModel?.clientStatus,
      item.statusModel?.lifecycleStatus
    ) ||
    (CLIENT_LIFECYCLE_VALUES.includes(rawStatus) ? rawStatus : "ACTIVE");
  const lifecycleStatus =
    firstDefined(item.lifecycleStatus, item.clientStatus, item.statusModel?.lifecycleStatus) ||
    clientStatus;
  const membershipState =
    firstDefined(item.membershipState, item.statusModel?.membershipState, item.membership?.state) ||
    "ACTIVE";
  const paymentStatus =
    firstDefined(item.paymentStatus, item.statusModel?.paymentStatus, item.financialStatus) ||
    (PAYMENT_STATUS_VALUES.includes(rawStatus) ? rawStatus : "");
  const membershipStatus =
    firstDefined(item.membershipStatus, item.statusModel?.membershipStatus, item.membership?.status) || "";
  const attendanceStatus =
    firstDefined(item.attendanceStatus, item.statusModel?.attendanceStatus, item.attendance?.status) || "";
  const accessStatus = firstDefined(item.accessStatus, item.statusModel?.accessStatus) || "";
  const accessReason = firstDefined(item.accessReason, item.statusModel?.accessReason) || "";
  const durationType = normalizeDurationType(
    firstDefined(
      item.durationType,
      item.paymentCycle,
      item.policyApplied?.durationType,
      item.activePackage?.programDuration,
      mapDurationDaysToType(firstDefined(item.durationDays, item.activePackage?.cycleDays))
    ),
    "MONTHLY"
  );
  const customDurationDays = toPositiveIntOrUndefined(
    firstDefined(item.customDurationDays, item.activePackage?.cycleDays)
  );
  return {
    id: item.id,
    gymId: firstDefined(item.gymId, item.gym?.id, item.tenantId, item.tenant?.id) || "",
    memberCode: firstDefined(item.memberCode, item.membershipCode),
    membershipCode: firstDefined(item.membershipCode, item.memberCode),
    fullName: item.fullName || "",
    phoneNumber: firstDefined(item.phoneNumber, item.phone) || "",
    phone: firstDefined(item.phone, item.phoneNumber) || "",
    whatsappNumber: firstDefined(item.whatsappNumber, item.whatsapp) || "",
    email: item.email || "",
    status: clientStatus,
    clientStatus,
    lifecycleStatus,
    joinDate: firstDefined(item.joinDate, item.joinedAt) || "",
    programId:
      firstDefined(
        item.programId,
        item.packageId,
        item.program?.id,
        item.package?.id,
        item.activePackage?.packageId
      ) || "",
    packageId:
      firstDefined(
        item.packageId,
        item.programId,
        item.program?.id,
        item.package?.id,
        item.activePackage?.packageId
      ) || "",
    programName:
      firstDefined(
        item.programName,
        item.packageName,
        item.program?.name,
        item.package?.name,
        item.activePackage?.packageName,
        item.activePackage?.programName
      ) || "",
    durationType,
    paymentCycle: durationType,
    customDurationDays: customDurationDays ?? null,
    nextPaymentDate:
      firstDefined(item.nextPaymentDate, item.nextDueDate, item.dueDate, item.paymentDate, item.activePackage?.endDate) ||
      "",
    nextDueDate:
      firstDefined(item.nextDueDate, item.dueDate, item.nextPaymentDate, item.paymentDate, item.activePackage?.endDate) || "",
    dueDate: firstDefined(item.dueDate, item.nextDueDate, item.nextPaymentDate, item.paymentDate) || "",
    paymentDate: firstDefined(item.paymentDate, item.nextPaymentDate, item.dueDate, item.nextDueDate) || "",
    gracePeriodDays: Number(firstDefined(item.gracePeriodDays, item.policyApplied?.gracePeriodDays, 0) || 0),
    overdueDays: Number(firstDefined(item.overdueDays, 0) || 0),
    overdueCycles: Number(firstDefined(item.overdueCycles, 0) || 0),
    membershipState: membershipState || "ACTIVE",
    paymentStatus: paymentStatus || "",
    membershipStatus,
    attendanceStatus,
    accessStatus,
    accessReason,
    statusModel: {
      clientStatus,
      lifecycleStatus,
      membershipState: membershipState || "ACTIVE",
      membershipStatus,
      attendanceStatus,
      paymentStatus: paymentStatus || "",
      accessStatus,
      accessReason,
    },
    lastAttendanceDate:
      firstDefined(
        item.lastAttendanceDate,
        item.lastSeenAt,
        item.lastAttendanceAt,
        item.lastCheckInDate,
        item.lastCheckInAt
      ) || "",
    overdueMonths: firstDefined(item.overdueMonths, 0),
    totalOutstanding: firstDefined(item.totalOutstanding, item.outstandingAmount, 0),
    attendanceAllowed: firstDefined(item.attendanceAllowed, true),
    canPay: firstDefined(item.canPay, undefined),
    canRenew: firstDefined(item.canRenew, undefined),
    canRejoin: firstDefined(item.canRejoin, undefined),
    actionReason: firstDefined(item.actionReason, ""),
    reason: firstDefined(item.reason, item.statusReason, ""),
    statusReason: firstDefined(item.reason, item.statusReason, ""),
    policyApplied: firstDefined(item.policyApplied, null),
    gender: item.gender || "",
    age: item.age ?? "",
    address: item.address || "",
    emergencyContact: item.emergencyContact || "",
    notes: item.notes || "",
    photo: firstDefined(item.photo, item.photoUrl) || "",
    scheduledProgramChange: item.scheduledProgramChange
      ? normalizeScheduledProgramChange(item.scheduledProgramChange)
      : null,
  };
}

export function normalizeScheduledProgramChange(item = {}) {
  if (!item || typeof item !== "object") {
    return null;
  }

  const durationType = normalizeDurationType(
    firstDefined(item.durationType, item.paymentCycle),
    "MONTHLY"
  );

  return {
    mode: firstDefined(item.mode, "") || "",
    status: firstDefined(item.status, "") || "",
    packageId: firstDefined(item.packageId, item.programId) || "",
    programId: firstDefined(item.programId, item.packageId) || "",
    packageName: firstDefined(item.packageName, item.programName) || "",
    programName: firstDefined(item.programName, item.packageName) || "",
    durationType,
    paymentDate: firstDefined(item.paymentDate, item.nextPaymentDate, item.dueDate) || "",
    nextPaymentDate: firstDefined(item.nextPaymentDate, item.paymentDate, item.dueDate) || "",
    dueDate: firstDefined(item.dueDate, item.nextPaymentDate, item.paymentDate) || "",
    effectiveFrom:
      firstDefined(item.effectiveFrom, item.nextPaymentDate, item.paymentDate, item.dueDate) || "",
    amount: firstDefined(item.amount, item.fee, 0),
    cycleDays: firstDefined(item.cycleDays, null),
    gracePeriodDays: Number(firstDefined(item.gracePeriodDays, 0) || 0),
    requestedAt: firstDefined(item.requestedAt, item.createdAt) || "",
    customDurationDays:
      durationType === "CUSTOM"
        ? toPositiveIntOrUndefined(firstDefined(item.customDurationDays, item.cycleDays)) ?? null
        : null,
  };
}

export function normalizeProgram(item = {}) {
  const durationType = normalizeDurationType(
    firstDefined(item.durationType, mapDurationDaysToType(item.durationDays), "CUSTOM"),
    "CUSTOM"
  );
  const activeStatus = mapStatusToBoolean(firstDefined(item.activeStatus, item.isActive, item.status), true);
  const weeklyPrice = toNullableNumber(firstDefined(item.weeklyPrice, item.pricing?.weekly));
  const monthlyPrice = toNullableNumber(firstDefined(item.monthlyPrice, item.pricing?.monthly));
  const quarterlyPrice = toNullableNumber(firstDefined(item.quarterlyPrice, item.pricing?.quarterly));
  const annualPrice = toNullableNumber(firstDefined(item.annualPrice, item.pricing?.annual));
  const customPrice = toNullableNumber(firstDefined(item.customPrice, item.pricing?.custom));
  const admissionFee = toNullableNumber(
    firstDefined(item.admissionFee, item.registrationFee, item.enrollmentFee, item.pricing?.admission)
  );
  const customDurationDays = toPositiveIntOrUndefined(item.customDurationDays) ?? null;
  const availableDurations = Array.isArray(item.availableDurations)
    ? item.availableDurations
        .map((value) => normalizeDurationType(value, ""))
        .filter((value, index, source) => value && source.indexOf(value) === index)
    : [];
  const derivedDurations =
    availableDurations.length > 0
      ? availableDurations
      : [
          weeklyPrice !== null ? "WEEKLY" : null,
          monthlyPrice !== null ? "MONTHLY" : null,
          quarterlyPrice !== null ? "QUARTERLY" : null,
          annualPrice !== null ? "ANNUAL" : null,
          customPrice !== null ? "CUSTOM" : null,
        ].filter(Boolean);
  const resolvedDurations = derivedDurations.length ? derivedDurations : [durationType];
  const basePrice = toOptionalNumber(firstDefined(item.price, item.fee));
  const fallbackPrice =
    basePrice ??
    monthlyPrice ??
    weeklyPrice ??
    quarterlyPrice ??
    annualPrice ??
    customPrice ??
    0;
  return {
    id: item.id,
    gymId: firstDefined(item.gymId, item.gym?.id, item.tenantId, item.tenant?.id) || "",
    name: item.name || "",
    description: item.description || "",
    durationType,
    durationDays: firstDefined(item.durationDays, mapDurationTypeToDays(durationType, customDurationDays)),
    price: fallbackPrice,
    fee: fallbackPrice,
    weeklyPrice,
    monthlyPrice,
    quarterlyPrice,
    annualPrice,
    customPrice,
    admissionFee: admissionFee ?? 0,
    customDurationDays,
    pricing: {
      weekly: weeklyPrice,
      monthly: monthlyPrice,
      quarterly: quarterlyPrice,
      annual: annualPrice,
      custom: customPrice,
      admission: admissionFee ?? 0,
    },
    availableDurations: resolvedDurations,
    activeStatus,
    status: activeStatus ? "ACTIVE" : "INACTIVE",
  };
}

export function normalizePayment(item = {}) {
  const normalizedStatus = String(firstDefined(item.status, "PENDING") || "PENDING").toUpperCase();
  const durationType = normalizeDurationType(
    firstDefined(item.durationType, item.paymentCycle, item.client?.durationType, item.client?.paymentCycle),
    "MONTHLY"
  );
  const customDurationDays = toPositiveIntOrUndefined(
    firstDefined(item.customDurationDays, item.client?.customDurationDays)
  );
  return {
    id: item.id,
    gymId: firstDefined(item.gymId, item.gym?.id, item.tenantId, item.tenant?.id) || "",
    invoiceNumber: item.invoiceNumber || "",
    clientId: item.clientId || item.client?.id || "",
    clientName: firstDefined(item.clientName, item.client?.fullName, item.memberName) || "",
    memberCode: firstDefined(item.memberCode, item.membershipCode, item.client?.membershipCode, item.client?.memberCode) || "",
    amount: firstDefined(item.amount, 0),
    status: normalizedStatus,
    displayStatus: String(firstDefined(item.displayStatus, "") || "").toUpperCase(),
    isWaivedOff: Boolean(firstDefined(item.isWaivedOff, false)),
    durationType,
    paymentCycle: durationType === "ANNUAL" ? "YEARLY" : durationType,
    customDurationDays: customDurationDays ?? null,
    cycleStartDate: firstDefined(item.cycleStartDate, item.cycleStart, item.periodStartDate, item.startDate) || "",
    cycleEndDate: firstDefined(item.cycleEndDate, item.cycleEnd, item.periodEndDate, item.endDate) || "",
    paymentDate: firstDefined(item.paymentDate, item.nextPaymentDate, item.nextDueDate, item.dueDate, item.paymentDueDate) || "",
    nextPaymentDate:
      firstDefined(item.nextPaymentDate, item.paymentDate, item.nextDueDate, item.dueDate, item.paymentDueDate) || "",
    dueDate: firstDefined(item.dueDate, item.nextDueDate, item.paymentDueDate) || "",
    gracePeriodDays: Number(firstDefined(item.gracePeriodDays, item.membershipGraceDays, 0) || 0),
    paidDate: firstDefined(item.paidDate, item.paidAt, item.paidOn) || "",
    paymentMethod: item.paymentMethod || "",
    reference: firstDefined(item.reference, item.receiptReference, item.invoiceNumber) || "",
    idempotencyKey: item.idempotencyKey || "",
    notes: item.notes || "",
  };
}

export function normalizeAttendance(item = {}) {
  const checkIn = firstDefined(item.checkInTime, item.checkInAt, item.checkIn);
  const checkOut = firstDefined(item.checkOutTime, item.checkOutAt, item.checkOut);
  const sessionState = normalizeAttendanceSessionValue(
    firstDefined(item.status, item.state, item.resultStatus)
  );
  return {
    id: item.id,
    memberCode: firstDefined(item.memberCode, item.membershipCode, item.client?.membershipCode, item.client?.memberCode) || "",
    clientName: firstDefined(item.clientName, item.fullName, item.client?.fullName) || "",
    checkInTime: checkIn,
    checkOutTime: checkOut,
    attendanceDate: firstDefined(item.attendanceDate, item.date),
    source: item.source || "",
    action: firstDefined(item.action, item.eventType, item.scanAction),
    status: sessionState || firstDefined(item.status, item.resultStatus),
    state: sessionState || firstDefined(item.state, item.status, item.resultStatus),
    message: item.message || "",
  };
}

export function normalizeReminder(item = {}) {
  return {
    id: item.id,
    clientId: firstDefined(item.clientId, item.client?.id),
    clientName: firstDefined(item.clientName, item.client?.fullName) || "",
    phoneNumber: firstDefined(item.phoneNumber, item.phone, item.client?.phone, item.client?.phoneNumber) || "",
    whatsappNumber: firstDefined(item.whatsappNumber, item.client?.whatsappNumber, item.phoneNumber, item.phone) || "",
    reminderType: firstDefined(item.reminderType, item.type) || "",
    dueDate: firstDefined(item.dueDate, item.nextPaymentDate, item.paymentDueDate),
    lastAttendanceDate: firstDefined(item.lastAttendanceDate, item.lastSeenAt),
    message: item.message || "",
    sentAt: item.sentAt || "",
  };
}

export function normalizeReportSummary(item = {}) {
  return {
    totalMembers: firstDefined(item.totalMembers, item.membersTotal, item.clientsTotal, 0),
    pendingPayments: firstDefined(item.pendingPayments, item.pendingCount, 0),
    overduePayments: firstDefined(item.overduePayments, item.overdueCount, 0),
    pendingAmount: firstDefined(item.pendingAmount, item.totalPendingAmount, 0),
    activeMembers: firstDefined(item.activeMembers, item.membersActive, 0),
    inactiveMembers: firstDefined(item.inactiveMembers, 0),
    inactiveOrDormantMembers: firstDefined(item.inactiveOrDormantMembers, item.inactiveMembers, 0),
    todayAttendance: firstDefined(item.todayAttendance, item.attendanceToday, 0),
    monthlyCollections: firstDefined(item.monthlyCollections, item.totalCollections, 0),
  };
}

export function buildClientPayload(form = {}, mode = "legacy") {
  const resolvedJoinDate = firstDefined(form.joinDate, form.joinedAt);
  const resolvedNextPaymentDate = firstDefined(form.nextPaymentDate, form.nextDueDate, form.dueDate);
  const resolvedProgramId = firstDefined(form.programId, form.packageId);
  const resolvedDurationType = normalizeDurationType(
    firstDefined(form.durationType, form.paymentCycle),
    undefined
  );
  const resolvedCustomDurationDays = toPositiveIntOrUndefined(form.customDurationDays);
  const base = {
    fullName: form.fullName,
    email: form.email,
    whatsappNumber: form.whatsappNumber,
    gender: form.gender,
    age: form.age ? Number(form.age) : undefined,
    address: form.address,
    emergencyContact: form.emergencyContact,
    notes: form.notes,
    photo: form.photo,
    joinDate: resolvedJoinDate,
    joinedAt: resolvedJoinDate,
  };

  if (mode === "modern") {
    return compactObject({
      ...base,
      phoneNumber: form.phoneNumber,
      programId: resolvedProgramId,
      packageId: resolvedProgramId,
      durationType: resolvedDurationType,
      ...(resolvedDurationType === "CUSTOM"
        ? { customDurationDays: resolvedCustomDurationDays }
        : {}),
    });
  }

  return compactObject({
    ...base,
    paymentCycle: resolvedDurationType === "ANNUAL" ? "YEARLY" : resolvedDurationType,
    nextPaymentDate: resolvedNextPaymentDate,
    ...(resolvedDurationType === "CUSTOM"
      ? { customDurationDays: resolvedCustomDurationDays }
      : {}),
    phone: form.phoneNumber,
    packageId: resolvedProgramId,
    programId: resolvedProgramId,
  });
}

export function buildClientProgramChangePayload(form = {}) {
  const resolvedProgramId = firstDefined(form.programId, form.packageId);
  const resolvedDurationType = normalizeDurationType(
    firstDefined(form.durationType, form.paymentCycle),
    "MONTHLY"
  );
  const resolvedCustomDurationDays = toPositiveIntOrUndefined(form.customDurationDays);

  return compactObject({
    programId: resolvedProgramId,
    packageId: resolvedProgramId,
    durationType: resolvedDurationType,
    ...(resolvedDurationType === "CUSTOM"
      ? { customDurationDays: resolvedCustomDurationDays }
      : {}),
  });
}

export function buildProgramPayload(form = {}, mode = "legacy") {
  const weeklyPrice = toOptionalNumber(form.weeklyPrice);
  const monthlyPrice = toOptionalNumber(form.monthlyPrice);
  const quarterlyPrice = toOptionalNumber(form.quarterlyPrice);
  const annualPrice = toOptionalNumber(form.annualPrice);
  const customPrice = toOptionalNumber(form.customPrice);
  const admissionFee = toOptionalNumber(form.admissionFee);
  const customDurationDays = toPositiveIntOrUndefined(form.customDurationDays);
  const activeStatus =
    typeof form.activeStatus === "boolean"
      ? form.activeStatus
      : mapStatusToBoolean(form.status, true);
  const status = activeStatus ? "ACTIVE" : "INACTIVE";
  const fallbackDurationType =
    normalizeDurationType(form.durationType, "") ||
    [
      weeklyPrice !== undefined ? "WEEKLY" : "",
      monthlyPrice !== undefined ? "MONTHLY" : "",
      quarterlyPrice !== undefined ? "QUARTERLY" : "",
      annualPrice !== undefined ? "ANNUAL" : "",
      customPrice !== undefined ? "CUSTOM" : "",
    ].find(Boolean) ||
    "MONTHLY";
  const fallbackPrice = toOptionalNumber(firstDefined(
    form.price,
    form.fee,
    monthlyPrice,
    weeklyPrice,
    quarterlyPrice,
    annualPrice,
    customPrice
  ));
  const common = {
    name: form.name,
    description: form.description,
  };

  if (mode === "modern") {
    return compactObject({
      ...common,
      weeklyPrice,
      monthlyPrice,
      quarterlyPrice,
      annualPrice,
      customPrice,
      admissionFee,
      ...(customPrice !== undefined ? { customDurationDays } : {}),
      activeStatus,
      status,
    });
  }

  return compactObject({
    ...common,
    durationDays: mapDurationTypeToDays(
      fallbackDurationType,
      firstDefined(form.durationDays, customDurationDays)
    ),
    durationType: fallbackDurationType,
    fee: fallbackPrice,
    admissionFee,
    ...(fallbackDurationType === "CUSTOM" ? { customDurationDays } : {}),
    status,
  });
}

export function buildPaymentPayload(form = {}, mode = "legacy") {
  const base = {
    clientId: form.clientId,
    amount: Number(form.amount),
    dueDate: form.dueDate,
    status: form.status,
    paymentMethod: form.paymentMethod,
    idempotencyKey: form.idempotencyKey,
  };

  if (mode === "modern") {
    return compactObject({
      ...base,
      reference: firstDefined(form.reference, form.referenceNumber, form.receiptReference),
      referenceNumber: firstDefined(form.referenceNumber, form.reference, form.receiptReference),
    });
  }

  return compactObject({
    ...base,
    receiptReference: firstDefined(form.receiptReference, form.reference, form.referenceNumber),
    referenceNumber: firstDefined(form.referenceNumber, form.reference, form.receiptReference),
  });
}

export function buildAttendanceScanPayload(memberCode, mode = "modern") {
  if (mode === "legacy") {
    return { membershipCode: memberCode };
  }
  return { memberCode };
}

export function buildReminderFilterParams(query) {
  const params = {};
  if (query?.filters?.reminderType) {
    params.type = query.filters.reminderType;
  }
  if (query?.search) {
    params.search = query.search;
  }
  return params;
}

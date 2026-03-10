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
  return "CUSTOM";
}

function mapDurationTypeToDays(durationType, explicitDays) {
  if (Number.isFinite(Number(explicitDays)) && Number(explicitDays) > 0) {
    return Number(explicitDays);
  }
  if (durationType === "WEEKLY") {
    return 7;
  }
  if (durationType === "MONTHLY") {
    return 30;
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

export function normalizeClient(item = {}) {
  const membershipState = firstDefined(item.membershipState, item.membership?.state, item.status);
  const paymentStatus = firstDefined(item.paymentStatus, item.financialStatus);
  const membershipStatus = firstDefined(item.membershipStatus, item.membership?.status);
  const attendanceStatus = firstDefined(item.attendanceStatus, item.attendance?.status);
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
    status: item.status || "ACTIVE",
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
        item.activePackage?.packageName
      ) || "",
    paymentCycle: item.paymentCycle || "MONTHLY",
    nextPaymentDate:
      firstDefined(item.nextPaymentDate, item.paymentDate, item.nextDueDate, item.dueDate, item.activePackage?.endDate) ||
      "",
    nextDueDate:
      firstDefined(item.nextDueDate, item.dueDate, item.nextPaymentDate, item.paymentDate, item.activePackage?.endDate) ||
      "",
    dueDate: firstDefined(item.dueDate, item.nextDueDate, item.nextPaymentDate, item.paymentDate) || "",
    membershipState: membershipState || "ACTIVE",
    paymentStatus: paymentStatus || "",
    membershipStatus: membershipStatus || "",
    attendanceStatus: attendanceStatus || "",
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
    statusReason: firstDefined(item.reason, item.statusReason, ""),
    gender: item.gender || "",
    age: item.age ?? "",
    address: item.address || "",
    emergencyContact: item.emergencyContact || "",
    notes: item.notes || "",
    photo: firstDefined(item.photo, item.photoUrl) || "",
  };
}

export function normalizeProgram(item = {}) {
  const durationType = firstDefined(item.durationType, mapDurationDaysToType(item.durationDays), "CUSTOM");
  const activeStatus = mapStatusToBoolean(firstDefined(item.activeStatus, item.isActive, item.status), true);
  return {
    id: item.id,
    gymId: firstDefined(item.gymId, item.gym?.id, item.tenantId, item.tenant?.id) || "",
    name: item.name || "",
    description: item.description || "",
    durationType,
    durationDays: firstDefined(item.durationDays, mapDurationTypeToDays(durationType)),
    price: firstDefined(item.price, item.fee, 0),
    fee: firstDefined(item.fee, item.price, 0),
    activeStatus,
    status: activeStatus ? "ACTIVE" : "INACTIVE",
  };
}

export function normalizePayment(item = {}) {
  const normalizedStatus = String(firstDefined(item.status, "PENDING") || "PENDING").toUpperCase();
  return {
    id: item.id,
    gymId: firstDefined(item.gymId, item.gym?.id, item.tenantId, item.tenant?.id) || "",
    invoiceNumber: item.invoiceNumber || "",
    clientId: item.clientId || item.client?.id || "",
    clientName: firstDefined(item.clientName, item.client?.fullName, item.memberName) || "",
    memberCode: firstDefined(item.memberCode, item.membershipCode, item.client?.membershipCode, item.client?.memberCode) || "",
    amount: firstDefined(item.amount, 0),
    status: normalizedStatus,
    paymentDate: firstDefined(item.paymentDate, item.nextPaymentDate, item.nextDueDate, item.dueDate, item.paymentDueDate) || "",
    nextPaymentDate:
      firstDefined(item.nextPaymentDate, item.paymentDate, item.nextDueDate, item.dueDate, item.paymentDueDate) || "",
    dueDate: firstDefined(item.dueDate, item.nextDueDate, item.paymentDueDate) || "",
    gracePeriodDays: Number(firstDefined(item.gracePeriodDays, item.membershipGraceDays, 0) || 0),
    paidDate: firstDefined(item.paidDate, item.paidAt, item.paidOn) || "",
    paymentMethod: item.paymentMethod || "",
    reference: firstDefined(item.reference, item.receiptReference, item.invoiceNumber) || "",
    idempotencyKey: item.idempotencyKey || "",
  };
}

export function normalizeAttendance(item = {}) {
  const checkIn = firstDefined(item.checkInTime, item.checkInAt, item.checkIn);
  const checkOut = firstDefined(item.checkOutTime, item.checkOutAt, item.checkOut);
  return {
    id: item.id,
    memberCode: firstDefined(item.memberCode, item.membershipCode, item.client?.membershipCode, item.client?.memberCode) || "",
    clientName: firstDefined(item.clientName, item.fullName, item.client?.fullName) || "",
    checkInTime: checkIn,
    checkOutTime: checkOut,
    attendanceDate: firstDefined(item.attendanceDate, item.date),
    source: item.source || "",
    action: firstDefined(item.action, item.eventType, item.scanAction),
    status: firstDefined(item.status, item.resultStatus),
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
    paymentCycle: form.paymentCycle,
    nextPaymentDate: resolvedNextPaymentDate,
  };

  if (mode === "modern") {
    return compactObject({
      ...base,
      phoneNumber: form.phoneNumber,
      programId: resolvedProgramId,
      packageId: resolvedProgramId,
    });
  }

  return compactObject({
    ...base,
    phone: form.phoneNumber,
    packageId: resolvedProgramId,
    programId: resolvedProgramId,
  });
}

export function buildProgramPayload(form = {}, mode = "legacy") {
  const activeStatus = Boolean(form.activeStatus);
  const common = {
    name: form.name,
    description: form.description,
  };

  if (mode === "modern") {
    return compactObject({
      ...common,
      durationType: form.durationType,
      price: Number(form.price),
      activeStatus,
    });
  }

  return compactObject({
    ...common,
    durationDays: mapDurationTypeToDays(form.durationType, form.durationDays),
    fee: Number(form.price),
    status: activeStatus ? "ACTIVE" : "INACTIVE",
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

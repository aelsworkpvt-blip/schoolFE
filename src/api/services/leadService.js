import { normalizeClient } from "../adapters";
import { apiClient } from "../client";
import { API_ENDPOINTS, LEAD_STATUSES } from "../endpoints";
import { extractList, extractPayload, extractTotal } from "../helpers";
import { buildListParams } from "../query";

const LEAD_STATUS_LABELS = {
  NEW: "New",
  CONTACTED: "Contacted",
  TRIAL_SCHEDULED: "Trial Scheduled",
  FOLLOW_UP_PENDING: "Follow-up Pending",
  CONVERTED: "Converted",
  CLOSED_LOST: "Closed Lost",
};

const LEAD_ACTIVITY_LABELS = {
  CREATED: "Created",
  UPDATED: "Updated",
  CONTACTED: "Contacted",
  FOLLOW_UP: "Follow-up",
  STATUS_CHANGED: "Status Changed",
  TRIAL_SCHEDULED: "Trial Scheduled",
  CONVERTED: "Converted",
  LOST: "Lost",
};

function firstDefined(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null) {
      return value;
    }
  }
  return undefined;
}

function normalizeString(value) {
  return String(value || "").trim();
}

function compactObject(source) {
  return Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== "")
  );
}

function normalizeNumber(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeGender(value) {
  const normalized = normalizeString(value).toUpperCase();
  return ["MALE", "FEMALE", "OTHER"].includes(normalized) ? normalized : "";
}

function toNormalizedKey(value = "") {
  return normalizeString(value)
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

function normalizeLeadStatusKey(value, fallback = "NEW") {
  const normalized = toNormalizedKey(value);
  if (LEAD_STATUSES.includes(normalized)) {
    return normalized;
  }
  const matched = Object.entries(LEAD_STATUS_LABELS).find(
    ([, label]) => normalizeString(label).toLowerCase() === normalizeString(value).toLowerCase()
  );
  return matched?.[0] || fallback;
}

function getLeadStatusLabel(status, statusKey) {
  const rawStatus = normalizeString(status);
  if (rawStatus && rawStatus.toUpperCase() !== normalizeLeadStatusKey(rawStatus, "")) {
    return rawStatus;
  }
  return LEAD_STATUS_LABELS[normalizeLeadStatusKey(statusKey || status, "NEW")] || rawStatus || "-";
}

function normalizeActivityTypeKey(value, fallback = "") {
  const normalized = toNormalizedKey(value);
  if (normalized && Object.prototype.hasOwnProperty.call(LEAD_ACTIVITY_LABELS, normalized)) {
    return normalized;
  }
  const matched = Object.entries(LEAD_ACTIVITY_LABELS).find(
    ([, label]) => normalizeString(label).toLowerCase() === normalizeString(value).toLowerCase()
  );
  return matched?.[0] || fallback;
}

function getActivityTypeLabel(activityType, activityTypeKey) {
  const rawType = normalizeString(activityType);
  if (rawType && rawType.toUpperCase() !== normalizeActivityTypeKey(rawType, "")) {
    return rawType;
  }
  return LEAD_ACTIVITY_LABELS[normalizeActivityTypeKey(activityTypeKey || activityType, "")] || rawType || "-";
}

function toActivityApiValue(activityType) {
  return normalizeActivityTypeKey(activityType, "")
    .toLowerCase()
    .replace(/_/g, "_");
}

function normalizeUserSummary(item = {}) {
  if (!item || typeof item !== "object") {
    return null;
  }
  const id = normalizeString(item.id);
  const fullName = normalizeString(item.fullName || item.name);
  if (!id && !fullName) {
    return null;
  }
  return {
    id,
    fullName,
    email: normalizeString(item.email),
    phoneNumber: normalizeString(item.phoneNumber || item.phone || item.mobileNumber),
    whatsappNumber: normalizeString(item.whatsappNumber || item.whatsapp || item.phoneNumber || item.phone),
    employeeCode: normalizeString(item.employeeCode || item.staffCode || item.code),
    role: normalizeString(item.role || item.userRole || item.userType).toUpperCase(),
    status: normalizeString(item.status || item.accountStatus || item.userStatus),
    photo: normalizeString(item.photo || item.avatar || item.avatarUrl || item.profileImage),
  };
}

function normalizeProgramSummary(item = {}, fallbackName = "") {
  if (!item || typeof item !== "object") {
    const name = normalizeString(fallbackName);
    return name ? { id: "", name, status: "", fee: null, joiningFee: null, durationDays: null } : null;
  }
  const id = normalizeString(item.id || item.programId || item.packageId);
  const name = normalizeString(item.name || item.programName || item.packageName || fallbackName);
  if (!id && !name) {
    return null;
  }
  return {
    id,
    name,
    status: normalizeString(item.status),
    fee: normalizeNumber(firstDefined(item.fee, item.price, item.regularFee, item.cycleAmount)),
    joiningFee: normalizeNumber(firstDefined(item.joiningFee, item.admissionFee)),
    durationDays: normalizeNumber(item.durationDays),
  };
}

function deriveFollowUpState(explicitState, nextFollowUpAt) {
  const normalizedState = normalizeString(explicitState).toUpperCase();
  if (["OVERDUE", "TODAY", "UPCOMING"].includes(normalizedState)) {
    return normalizedState;
  }
  const nextValue = normalizeString(nextFollowUpAt);
  if (!nextValue) {
    return null;
  }
  const nextDate = new Date(nextValue);
  if (Number.isNaN(nextDate.getTime())) {
    return null;
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0) {
    return "OVERDUE";
  }
  if (diffDays === 0) {
    return "TODAY";
  }
  return "UPCOMING";
}

function normalizeLeadActivity(item = {}) {
  const activityTypeKey = normalizeActivityTypeKey(
    firstDefined(item.activityTypeKey, item.activityType, item.type, item.eventType),
    ""
  );
  const createdByUser = normalizeUserSummary(item.createdByUser);
  return {
    id: normalizeString(item.id || item.activityId || item.eventId),
    leadId: normalizeString(item.leadId),
    gymId: normalizeString(item.gymId),
    activityType: getActivityTypeLabel(item.activityType, activityTypeKey),
    activityTypeKey,
    type: activityTypeKey,
    title: getActivityTypeLabel(item.activityType, activityTypeKey),
    note: normalizeString(item.note || item.notes || item.comment),
    metadata: item.metadata && typeof item.metadata === "object" ? item.metadata : {},
    createdByUserId: normalizeString(item.createdByUserId),
    createdAt: item.createdAt || "",
    occurredAt: item.createdAt || "",
    createdByUser,
    actorName: createdByUser?.fullName || "",
  };
}

function normalizeLead(item = {}) {
  const statusKey = normalizeLeadStatusKey(
    firstDefined(item.statusKey, item.leadStatusKey, item.status, item.leadStatus),
    "NEW"
  );
  const nextFollowUpAt =
    firstDefined(item.nextFollowUpAt, item.nextFollowUpDate, item.nextFollowupDate) || "";
  const assignedStaff = normalizeUserSummary(item.assignedStaff);
  const interestedProgram = normalizeProgramSummary(
    item.interestedProgram,
    firstDefined(item.interestedProgramName, item.programName, item.interestedProgram)
  );
  const convertedClient = item.convertedClient ? normalizeClient(item.convertedClient) : null;
  const rawActivities = firstDefined(item.activities, item.activityTimeline, item.timeline, item.history);

  return {
    id: normalizeString(item.id || item.leadId),
    gymId: normalizeString(item.gymId),
    fullName: normalizeString(item.fullName || item.name),
    phoneNumber: normalizeString(item.phoneNumber || item.phone || item.mobileNumber),
    whatsappNumber: normalizeString(item.whatsappNumber || item.whatsapp || item.phoneNumber || item.phone),
    email: normalizeString(item.email),
    gender: normalizeGender(item.gender),
    age: normalizeNumber(item.age),
    interestedProgramId: normalizeString(
      firstDefined(item.interestedProgramId, item.programId, interestedProgram?.id)
    ),
    interestedProgramName: normalizeString(
      firstDefined(item.interestedProgramName, interestedProgram?.name, item.interestedProgram)
    ),
    interestedProgram,
    interestedProgramLabel: normalizeString(
      firstDefined(item.interestedProgramName, interestedProgram?.name, item.interestedProgram)
    ),
    source: normalizeString(item.source),
    status: getLeadStatusLabel(item.status, statusKey),
    statusKey,
    assignedStaffId: normalizeString(firstDefined(item.assignedStaffId, assignedStaff?.id)),
    assignedStaff,
    assignedStaffName: assignedStaff?.fullName || "",
    nextFollowUpAt,
    nextFollowUpDate: nextFollowUpAt,
    followUpState: deriveFollowUpState(item.followUpState, nextFollowUpAt),
    notes: normalizeString(item.notes),
    lostReason: normalizeString(item.lostReason),
    convertedClientId: normalizeString(item.convertedClientId || item.clientId || convertedClient?.id),
    clientId: normalizeString(item.convertedClientId || item.clientId || convertedClient?.id),
    convertedAt: item.convertedAt || "",
    convertedByUserId: normalizeString(item.convertedByUserId),
    createdByUserId: normalizeString(item.createdByUserId),
    updatedByUserId: normalizeString(item.updatedByUserId),
    createdAt: item.createdAt || "",
    updatedAt: item.updatedAt || "",
    deletedAt: item.deletedAt || "",
    convertedClient,
    convertedClientName: convertedClient?.fullName || "",
    convertedByUser: normalizeUserSummary(item.convertedByUser),
    createdByUser: normalizeUserSummary(item.createdByUser),
    updatedByUser: normalizeUserSummary(item.updatedByUser),
    activityTimeline: Array.isArray(rawActivities) ? rawActivities.map(normalizeLeadActivity) : [],
  };
}

function buildLeadPayload(payload = {}) {
  const nextFollowUpAt = firstDefined(payload.nextFollowUpAt, payload.nextFollowUpDate);
  const interestedProgramId = normalizeString(
    firstDefined(payload.interestedProgramId, payload.programId)
  );
  const interestedProgramName = normalizeString(
    firstDefined(payload.interestedProgramName, payload.interestedProgramLabel, payload.interestedProgram)
  );
  const age = normalizeNumber(payload.age);
  const statusKey = normalizeLeadStatusKey(firstDefined(payload.statusKey, payload.status), "");
  const next = compactObject({
    fullName: normalizeString(payload.fullName),
    phoneNumber: normalizeString(payload.phoneNumber),
    whatsappNumber: normalizeString(payload.whatsappNumber),
    email: normalizeString(payload.email),
    gender: normalizeGender(payload.gender),
    age: age === null ? undefined : age,
    interestedProgramId,
    interestedProgramName,
    source: normalizeString(payload.source),
    ...(statusKey ? { status: statusKey } : {}),
    assignedStaffId: normalizeString(payload.assignedStaffId),
    notes: normalizeString(payload.notes),
    lostReason: normalizeString(payload.lostReason),
  });

  if ("nextFollowUpAt" in payload || "nextFollowUpDate" in payload) {
    next.nextFollowUpAt = nextFollowUpAt || null;
  }

  return next;
}

function buildLeadActivityPayload(payload = {}) {
  const nextFollowUpAt = firstDefined(payload.nextFollowUpAt, payload.nextFollowUpDate);
  const next = compactObject({
    activityType: toActivityApiValue(firstDefined(payload.activityTypeKey, payload.activityType)),
    note: normalizeString(payload.note),
    metadata: payload.metadata && typeof payload.metadata === "object" ? payload.metadata : undefined,
  });
  if ("nextFollowUpAt" in payload || "nextFollowUpDate" in payload) {
    next.nextFollowUpAt = nextFollowUpAt || null;
  }
  return next;
}

function buildLeadListQuery(query = {}) {
  const nextFollowUpBucket = normalizeString(query.filters?.nextFollowUp || query.nextFollowUp).toUpperCase();
  const params = buildListParams({
    ...query,
    filters: {
      status: query.filters?.status || query.status || "",
      source: query.filters?.source || query.source || "",
      assignedStaffId: query.filters?.assignedStaffId || query.assignedStaffId || "",
      dateFrom: query.filters?.dateFrom || query.dateFrom || "",
      dateTo: query.filters?.dateTo || query.dateTo || "",
    },
  });

  if (query.filters?.nextFollowUpAt || query.nextFollowUpAt) {
    params.nextFollowUpAt = query.filters?.nextFollowUpAt || query.nextFollowUpAt;
  }
  if (query.filters?.nextFollowUpFrom || query.nextFollowUpFrom) {
    params.nextFollowUpFrom = query.filters?.nextFollowUpFrom || query.nextFollowUpFrom;
  }
  if (query.filters?.nextFollowUpTo || query.nextFollowUpTo) {
    params.nextFollowUpTo = query.filters?.nextFollowUpTo || query.nextFollowUpTo;
  }

  if (nextFollowUpBucket) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    if (nextFollowUpBucket === "OVERDUE") {
      params.nextFollowUpTo = new Date(startOfToday.getTime() - 1).toISOString();
    } else if (nextFollowUpBucket === "TODAY") {
      params.nextFollowUpFrom = startOfToday.toISOString();
      params.nextFollowUpTo = endOfToday.toISOString();
    } else if (nextFollowUpBucket === "UPCOMING") {
      params.nextFollowUpFrom = new Date(endOfToday.getTime() + 1).toISOString();
    }
  }

  return params;
}

function buildLeadFilterParams(query = {}) {
  const params = {};
  if (query.search) {
    params.search = query.search;
  }
  if (query.filters?.status || query.status) {
    params.status = query.filters?.status || query.status;
  }
  if (query.filters?.source || query.source) {
    params.source = query.filters?.source || query.source;
  }
  if (query.filters?.assignedStaffId || query.assignedStaffId) {
    params.assignedStaffId = query.filters?.assignedStaffId || query.assignedStaffId;
  }
  return params;
}

function normalizeLeadSummary(payload = {}) {
  const summary = {
    NEW: 0,
    FOLLOW_UP_PENDING: 0,
    CONVERTED: 0,
    CLOSED_LOST: 0,
    total: Number(payload?.total || 0) || 0,
  };
  const statusRows = Array.isArray(payload?.statuses) ? payload.statuses : [];

  statusRows.forEach((item) => {
    const statusKey = normalizeLeadStatusKey(firstDefined(item.statusKey, item.status), "");
    const count = Number(firstDefined(item.count, item.total, 0) || 0);
    if (Object.prototype.hasOwnProperty.call(summary, statusKey)) {
      summary[statusKey] = count;
    }
  });

  Object.entries(payload?.byStatus || {}).forEach(([status, count]) => {
    const statusKey = normalizeLeadStatusKey(status, "");
    if (Object.prototype.hasOwnProperty.call(summary, statusKey)) {
      summary[statusKey] = Number(count || 0);
    }
  });

  if (Number(payload?.converted) >= 0) {
    summary.CONVERTED = Number(payload.converted || 0);
  }
  if (Number(payload?.followUpPending) >= 0) {
    summary.FOLLOW_UP_PENDING = Number(payload.followUpPending || 0);
  }
  if (!summary.total) {
    summary.total =
      summary.NEW +
      summary.FOLLOW_UP_PENDING +
      summary.CONVERTED +
      summary.CLOSED_LOST;
  }
  return summary;
}

function buildLeadConversionPayload(payload = {}) {
  const joinDate = normalizeString(firstDefined(payload.joinDate, payload.joinedAt));
  const programId = normalizeString(firstDefined(payload.programId, payload.packageId));
  const durationType = normalizeString(
    firstDefined(payload.durationType, payload.programDuration, payload.paymentCycle, payload.billingCycle)
  ).toUpperCase();
  const joiningFee = normalizeNumber(firstDefined(payload.joiningFee, payload.admissionFee));
  const regularFee = normalizeNumber(firstDefined(payload.regularFee, payload.cycleAmount));
  const customDurationDays = normalizeNumber(payload.customDurationDays);

  return compactObject({
    fullName: normalizeString(payload.fullName),
    phoneNumber: normalizeString(payload.phoneNumber),
    whatsappNumber: normalizeString(payload.whatsappNumber),
    email: normalizeString(payload.email),
    gender: normalizeGender(payload.gender),
    age: normalizeNumber(payload.age),
    joinDate,
    joinedAt: joinDate,
    packageId: programId,
    programId,
    durationType,
    ...(customDurationDays ? { customDurationDays } : {}),
    joiningFee,
    admissionFee: joiningFee,
    regularFee,
    cycleAmount: regularFee,
    paymentMethod: normalizeString(payload.paymentMethod),
    paymentDate: normalizeString(payload.paymentDate),
    dueDate: normalizeString(payload.dueDate),
    reference: normalizeString(payload.reference),
    referenceNumber: normalizeString(payload.referenceNumber),
    receiptReference: normalizeString(payload.receiptReference),
    address: normalizeString(payload.address),
    emergencyContact: normalizeString(payload.emergencyContact),
    photo: normalizeString(payload.photo),
    notes: normalizeString(payload.notes),
  });
}

export async function getLeads(query = {}) {
  const response = await apiClient.get(API_ENDPOINTS.leads.list, {
    params: buildLeadListQuery(query),
  });
  const payload = extractPayload(response);
  const rows = extractList(payload).map(normalizeLead);
  return {
    rows,
    total: extractTotal(payload, rows.length),
  };
}

export async function getLeadById(leadId) {
  const response = await apiClient.get(API_ENDPOINTS.leads.byId(leadId));
  return normalizeLead(extractPayload(response) || {});
}

export async function createLead(payload = {}) {
  const response = await apiClient.post(API_ENDPOINTS.leads.create, buildLeadPayload(payload));
  return normalizeLead(extractPayload(response) || {});
}

export async function updateLead(leadId, payload = {}) {
  const response = await apiClient.put(API_ENDPOINTS.leads.byId(leadId), buildLeadPayload(payload));
  return normalizeLead(extractPayload(response) || {});
}

export async function patchLead(leadId, payload = {}) {
  const response = await apiClient.patch(API_ENDPOINTS.leads.byId(leadId), buildLeadPayload(payload));
  return normalizeLead(extractPayload(response) || {});
}

export async function deleteLead(leadId) {
  const response = await apiClient.delete(API_ENDPOINTS.leads.byId(leadId));
  return extractPayload(response) || {};
}

export async function getLeadActivities(leadId, query = {}) {
  const response = await apiClient.get(API_ENDPOINTS.leads.activities(leadId), {
    params: buildListParams({
      page: query.page || 0,
      limit: query.limit || 100,
      sortBy: query.sortBy || "createdAt",
      sortOrder: query.sortOrder || "desc",
    }),
  });
  const payload = extractPayload(response);
  const rows = extractList(payload).map(normalizeLeadActivity);
  return {
    rows,
    total: extractTotal(payload, rows.length),
  };
}

export async function getLeadTimeline(leadId) {
  const result = await getLeadActivities(leadId, {
    page: 0,
    limit: 100,
    sortBy: "createdAt",
    sortOrder: "desc",
  });
  return result.rows;
}

export async function createLeadActivity(leadId, payload = {}) {
  const response = await apiClient.post(
    API_ENDPOINTS.leads.activities(leadId),
    buildLeadActivityPayload(payload)
  );
  return normalizeLeadActivity(extractPayload(response) || {});
}

export async function markLeadContacted(leadId, payload = {}) {
  const response = await apiClient.post(
    API_ENDPOINTS.leads.markContacted(leadId),
    buildLeadActivityPayload(payload)
  );
  return normalizeLead(extractPayload(response) || {});
}

export async function markLeadLost(leadId, payload = {}) {
  const response = await apiClient.post(API_ENDPOINTS.leads.markLost(leadId), compactObject({
    lostReason: normalizeString(payload.lostReason),
    note: normalizeString(payload.note),
  }));
  return normalizeLead(extractPayload(response) || {});
}

export async function getLeadSummary(query = {}) {
  const response = await apiClient.get(API_ENDPOINTS.leads.stats, {
    params: buildLeadFilterParams(query),
  });
  return normalizeLeadSummary(extractPayload(response) || {});
}

export async function getLeadSourcesSummary() {
  return [];
}

export async function getLeadFollowUps(query = {}) {
  const response = await apiClient.get(API_ENDPOINTS.leads.followUps, {
    params: buildLeadListQuery({
      ...query,
      sortBy: query.sortBy || "nextFollowUpAt",
      sortOrder: query.sortOrder || "asc",
    }),
  });
  const payload = extractPayload(response);
  const rows = extractList(payload).map(normalizeLead);
  return {
    rows,
    total: extractTotal(payload, rows.length),
  };
}

export async function convertLeadToClient(leadId, payload = {}) {
  const response = await apiClient.post(
    API_ENDPOINTS.leads.convert(leadId),
    buildLeadConversionPayload(payload)
  );
  const data = extractPayload(response) || {};
  return {
    lead: data.lead ? normalizeLead(data.lead) : null,
    client: data.client ? normalizeClient(data.client) : null,
    clientId: normalizeString(firstDefined(data.client?.id, data.lead?.convertedClientId)),
  };
}

export { normalizeLead, normalizeLeadActivity, normalizeLeadStatusKey, getLeadStatusLabel };

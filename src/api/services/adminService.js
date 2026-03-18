import { apiClient } from "../client";
import { API_ENDPOINTS } from "../endpoints";
import { extractList, extractPayload, extractTotal } from "../helpers";
import { buildListParams } from "../query";

function normalizeString(value) {
  return String(value || "").trim();
}

function normalizeStringArray(values = []) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => normalizeString(value).toUpperCase())
        .filter(Boolean)
    )
  );
}

function compactObject(source) {
  return Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== null && value !== "")
  );
}

function normalizeBoolean(value, fallback = false) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") {
      return true;
    }
    if (normalized === "false") {
      return false;
    }
  }
  return fallback;
}

function normalizeStatus(item = {}) {
  const explicit = normalizeString(item.status || item.accountStatus || item.userStatus).toUpperCase();
  if (explicit) {
    return explicit;
  }
  if (typeof item.activeStatus === "boolean") {
    return item.activeStatus ? "ACTIVE" : "INACTIVE";
  }
  if (typeof item.isActive === "boolean") {
    return item.isActive ? "ACTIVE" : "INACTIVE";
  }
  return "ACTIVE";
}

function normalizePermissions(item = {}) {
  return normalizeStringArray(item.permissions || item.accessList || item.modules || item.scopes || []);
}

function normalizeAdmin(item = {}) {
  return {
    id: item.id || item.userId || "",
    fullName: normalizeString(item.fullName || item.name),
    email: normalizeString(item.email),
    phoneNumber: normalizeString(item.phoneNumber || item.phone || item.mobileNumber),
    whatsappNumber: normalizeString(item.whatsappNumber || item.whatsapp || item.phoneNumber || item.phone),
    employeeCode: normalizeString(item.employeeCode || item.staffCode || item.code),
    role: normalizeString(item.role || item.userRole || item.userType).toUpperCase() || "ADMIN",
    status: normalizeStatus(item),
    permissions: normalizePermissions(item),
    twoFactorEnabled: normalizeBoolean(
      item.twoFactorEnabled ?? item.mfaEnabled ?? item.twoFactorRequired,
      false
    ),
    photo: normalizeString(item.photo || item.avatar || item.avatarUrl || item.profileImage),
    notes: normalizeString(item.notes || item.remarks),
    lastLoginAt: item.lastLoginAt || item.lastLogin || item.lastSeenAt || "",
    createdAt: item.createdAt || "",
    updatedAt: item.updatedAt || "",
  };
}

function buildAdminPayload(payload = {}) {
  return compactObject({
    fullName: normalizeString(payload.fullName),
    email: normalizeString(payload.email),
    phoneNumber: normalizeString(payload.phoneNumber),
    whatsappNumber: normalizeString(payload.whatsappNumber),
    role: normalizeString(payload.role).toUpperCase(),
    status: normalizeString(payload.status).toUpperCase() || "ACTIVE",
    twoFactorEnabled: Boolean(payload.twoFactorEnabled),
    photo: normalizeString(payload.photo),
    notes: normalizeString(payload.notes),
    password: normalizeString(payload.password),
  });
}

export async function getAdmins(query = {}) {
  const response = await apiClient.get(API_ENDPOINTS.admins.list, {
    params: buildListParams({
      ...query,
      filters: {
        status: query.filters?.status || query.status || "",
        role: query.filters?.role || query.role || "",
      },
    }),
  });
  const payload = extractPayload(response);
  const rows = extractList(payload).map(normalizeAdmin);
  return {
    rows,
    total: extractTotal(payload, rows.length),
  };
}

export async function getAdminById(adminId) {
  const response = await apiClient.get(API_ENDPOINTS.admins.byId(adminId));
  return normalizeAdmin(extractPayload(response) || {});
}

export async function createAdmin(payload = {}) {
  const response = await apiClient.post(API_ENDPOINTS.admins.create, buildAdminPayload(payload));
  return normalizeAdmin(extractPayload(response) || {});
}

export async function updateAdmin(adminId, payload = {}) {
  const response = await apiClient.put(API_ENDPOINTS.admins.byId(adminId), buildAdminPayload(payload));
  return normalizeAdmin(extractPayload(response) || {});
}

export async function updateAdminStatus(adminId, status) {
  const response = await apiClient.patch(API_ENDPOINTS.admins.status(adminId), {
    status: normalizeString(status).toUpperCase(),
  });
  return normalizeAdmin(extractPayload(response) || {});
}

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
        .map((value) => normalizeString(value))
        .filter(Boolean)
    )
  );
}

function normalizeNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function compactObject(source) {
  return Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== null && value !== "")
  );
}

function normalizeTrainer(item = {}) {
  return {
    id: item.id || "",
    gymId: normalizeString(item.gymId),
    trainerCode: normalizeString(item.trainerCode),
    fullName: normalizeString(item.fullName),
    phoneNumber: normalizeString(item.phoneNumber),
    whatsappNumber: normalizeString(item.whatsappNumber || item.phoneNumber),
    email: normalizeString(item.email),
    gender: normalizeString(item.gender).toUpperCase(),
    photo: normalizeString(item.photo),
    trainerType: normalizeString(item.trainerType).toUpperCase() || "PERSONAL",
    specializations: normalizeStringArray(item.specializations),
    experienceYears: normalizeNumber(item.experienceYears),
    workingDays: normalizeStringArray(item.workingDays).map((value) => value.toUpperCase()),
    workingHoursStart: normalizeString(item.workingHoursStart),
    workingHoursEnd: normalizeString(item.workingHoursEnd),
    status: normalizeString(item.status).toUpperCase() || "ACTIVE",
    compensationEnabled: Boolean(item.compensationEnabled),
    paymentModel: normalizeString(item.paymentModel).toUpperCase(),
    fixedAmount: normalizeNumber(item.fixedAmount),
    perSessionRate: normalizeNumber(item.perSessionRate),
    commissionPercent: normalizeNumber(item.commissionPercent),
    createdAt: item.createdAt || "",
    updatedAt: item.updatedAt || "",
  };
}

function buildTrainerPayload(payload = {}) {
  return compactObject({
    fullName: normalizeString(payload.fullName),
    phoneNumber: normalizeString(payload.phoneNumber),
    whatsappNumber: normalizeString(payload.whatsappNumber),
    email: normalizeString(payload.email),
    gender: normalizeString(payload.gender).toUpperCase(),
    photo: normalizeString(payload.photo),
    trainerType: normalizeString(payload.trainerType).toUpperCase(),
    specializations: normalizeStringArray(payload.specializations),
    experienceYears: normalizeNumber(payload.experienceYears),
    workingDays: normalizeStringArray(payload.workingDays).map((value) => value.toUpperCase()),
    workingHoursStart: normalizeString(payload.workingHoursStart),
    workingHoursEnd: normalizeString(payload.workingHoursEnd),
    status: normalizeString(payload.status).toUpperCase() || "ACTIVE",
    compensationEnabled: Boolean(payload.compensationEnabled),
    paymentModel: payload.compensationEnabled
      ? normalizeString(payload.paymentModel).toUpperCase()
      : "",
    fixedAmount:
      payload.compensationEnabled && String(payload.paymentModel || "").toUpperCase() === "FIXED"
        ? normalizeNumber(payload.fixedAmount)
        : null,
    perSessionRate:
      payload.compensationEnabled && String(payload.paymentModel || "").toUpperCase() === "PER_SESSION"
        ? normalizeNumber(payload.perSessionRate)
        : null,
    commissionPercent:
      payload.compensationEnabled && String(payload.paymentModel || "").toUpperCase() === "COMMISSION"
        ? normalizeNumber(payload.commissionPercent)
        : null,
  });
}

export async function getTrainers(query = {}) {
  const response = await apiClient.get(API_ENDPOINTS.trainers.list, {
    params: buildListParams({
      ...query,
      filters: {
        status: query.filters?.status || query.status || "",
        trainerType: query.filters?.trainerType || query.trainerType || "",
      },
    }),
  });
  const payload = extractPayload(response);
  const rows = extractList(payload).map(normalizeTrainer);
  return {
    rows,
    total: extractTotal(payload, rows.length),
  };
}

export async function getTrainerById(trainerId) {
  const response = await apiClient.get(API_ENDPOINTS.trainers.byId(trainerId));
  return normalizeTrainer(extractPayload(response) || {});
}

export async function createTrainer(payload = {}) {
  const response = await apiClient.post(API_ENDPOINTS.trainers.create, buildTrainerPayload(payload));
  return normalizeTrainer(extractPayload(response) || {});
}

export async function updateTrainer(trainerId, payload = {}) {
  const response = await apiClient.put(
    API_ENDPOINTS.trainers.byId(trainerId),
    buildTrainerPayload(payload)
  );
  return normalizeTrainer(extractPayload(response) || {});
}

export async function updateTrainerStatus(trainerId, status) {
  const response = await apiClient.patch(API_ENDPOINTS.trainers.status(trainerId), {
    status: normalizeString(status).toUpperCase(),
  });
  return normalizeTrainer(extractPayload(response) || {});
}

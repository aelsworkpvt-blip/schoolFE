import { apiClient } from "../client";
import { API_ENDPOINTS } from "../endpoints";
import { extractList, extractPayload, extractTotal } from "../helpers";
import { buildListParams } from "../query";
import {
  buildClientPayload,
  buildClientProgramChangePayload,
  normalizeClient,
  normalizePayment,
  normalizeScheduledProgramChange,
} from "../adapters";
import { isRetryableValidationError } from "../retry";

export async function getClients(query) {
  const response = await apiClient.get(API_ENDPOINTS.clients.list, {
    params: buildListParams(query),
  });
  const payload = extractPayload(response);
  const rows = extractList(payload).map(normalizeClient);
  return {
    rows,
    total: extractTotal(payload, rows.length),
  };
}

export async function getClientById(clientId) {
  const response = await apiClient.get(API_ENDPOINTS.clients.byId(clientId));
  return normalizeClient(extractPayload(response) || {});
}

export async function getClientOverview(clientId) {
  const response = await apiClient.get(API_ENDPOINTS.clients.overview(clientId));
  const payload = extractPayload(response) || {};
  return {
    ...normalizeClient(payload),
    latestPaidPayment: payload.latestPaidPayment ? normalizePayment(payload.latestPaidPayment) : null,
  };
}

export async function createClient(payload) {
  try {
    const response = await apiClient.post(API_ENDPOINTS.clients.create, buildClientPayload(payload, "modern"));
    return normalizeClient(extractPayload(response) || {});
  } catch (error) {
    if (!isRetryableValidationError(error)) {
      throw error;
    }
    const response = await apiClient.post(API_ENDPOINTS.clients.create, buildClientPayload(payload, "legacy"));
    return normalizeClient(extractPayload(response) || {});
  }
}

export async function importClients(payload) {
  const response = await apiClient.post(API_ENDPOINTS.clients.import, payload);
  return extractPayload(response) || {};
}

export async function updateClient(clientId, payload) {
  try {
    const response = await apiClient.put(
      API_ENDPOINTS.clients.byId(clientId),
      buildClientPayload(payload, "modern")
    );
    return normalizeClient(extractPayload(response) || {});
  } catch (error) {
    if (!isRetryableValidationError(error)) {
      throw error;
    }
    const response = await apiClient.put(
      API_ENDPOINTS.clients.byId(clientId),
      buildClientPayload(payload, "legacy")
    );
    return normalizeClient(extractPayload(response) || {});
  }
}

export async function updateClientStatus(clientId, status) {
  const response = await apiClient.patch(API_ENDPOINTS.clients.status(clientId), { status });
  return extractPayload(response);
}

export async function changeClientProgram(clientId, payload) {
  const response = await apiClient.post(
    API_ENDPOINTS.clients.changeProgram(clientId),
    buildClientProgramChangePayload(payload)
  );
  const data = extractPayload(response) || {};

  return {
    client: data.client ? normalizeClient(data.client) : null,
    scheduledProgramChange: normalizeScheduledProgramChange(data.scheduledProgramChange),
    nextBillingSnapshot: normalizeScheduledProgramChange(data.nextBillingSnapshot),
  };
}

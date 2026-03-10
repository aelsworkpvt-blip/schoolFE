import { apiClient } from "../client";
import { API_ENDPOINTS } from "../endpoints";
import { extractList, extractPayload, extractTotal } from "../helpers";
import { buildListParams } from "../query";
import { buildProgramPayload, normalizeProgram } from "../adapters";
import { isRetryableValidationError } from "../retry";

export async function getPrograms(query) {
  const response = await apiClient.get(API_ENDPOINTS.programs.list, {
    params: buildListParams(query),
  });
  const payload = extractPayload(response);
  const rows = extractList(payload).map(normalizeProgram);
  return {
    rows,
    total: extractTotal(payload, rows.length),
  };
}

export async function createProgram(payload) {
  try {
    const response = await apiClient.post(
      API_ENDPOINTS.programs.create,
      buildProgramPayload(payload, "legacy")
    );
    return normalizeProgram(extractPayload(response) || {});
  } catch (error) {
    if (!isRetryableValidationError(error)) {
      throw error;
    }
    const response = await apiClient.post(
      API_ENDPOINTS.programs.create,
      buildProgramPayload(payload, "modern")
    );
    return normalizeProgram(extractPayload(response) || {});
  }
}

export async function updateProgram(programId, payload) {
  try {
    const response = await apiClient.put(
      API_ENDPOINTS.programs.update(programId),
      buildProgramPayload(payload, "legacy")
    );
    return normalizeProgram(extractPayload(response) || {});
  } catch (error) {
    if (!isRetryableValidationError(error)) {
      throw error;
    }
    const response = await apiClient.put(
      API_ENDPOINTS.programs.update(programId),
      buildProgramPayload(payload, "modern")
    );
    return normalizeProgram(extractPayload(response) || {});
  }
}

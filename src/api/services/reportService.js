import { apiClient } from "../client";
import { API_ENDPOINTS } from "../endpoints";
import { extractPayload } from "../helpers";
import { normalizeReportSummary } from "../adapters";

export async function getReportSummary() {
  const response = await apiClient.get(API_ENDPOINTS.reports.summary);
  return normalizeReportSummary(extractPayload(response) || {});
}

export async function exportReportCsv(type) {
  const response = await apiClient.get(API_ENDPOINTS.reports.export(type), {
    responseType: "blob",
  });
  return response.data;
}

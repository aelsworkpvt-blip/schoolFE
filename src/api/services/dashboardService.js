import { apiClient } from "../client";
import { API_ENDPOINTS } from "../endpoints";
import { extractPayload } from "../helpers";

export async function getDashboardSummary() {
  const response = await apiClient.get(API_ENDPOINTS.dashboard.summary);
  return extractPayload(response) || {};
}


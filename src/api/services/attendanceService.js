import { apiClient } from "../client";
import { API_ENDPOINTS } from "../endpoints";
import { extractList, extractPayload, extractTotal } from "../helpers";
import { buildAttendanceScanPayload, normalizeAttendance } from "../adapters";
import { buildListParams } from "../query";
import { isRetryableValidationError } from "../retry";

export async function scanAttendance(memberCode) {
  try {
    const response = await apiClient.post(
      API_ENDPOINTS.attendance.scan,
      buildAttendanceScanPayload(memberCode, "modern")
    );
    return normalizeAttendance(extractPayload(response) || {});
  } catch (error) {
    if (!isRetryableValidationError(error)) {
      throw error;
    }
    const response = await apiClient.post(
      API_ENDPOINTS.attendance.scan,
      buildAttendanceScanPayload(memberCode, "legacy")
    );
    return normalizeAttendance(extractPayload(response) || {});
  }
}

export async function getTodayAttendance() {
  const response = await apiClient.get(API_ENDPOINTS.attendance.today);
  const payload = extractPayload(response);
  const rows = extractList(payload).map(normalizeAttendance);
  return rows;
}

export async function getAttendanceHistory(query = {}) {
  const params = buildListParams(query);
  const dateFrom = query?.filters?.dateFrom || query?.dateFrom || "";
  const dateTo = query?.filters?.dateTo || query?.dateTo || "";
  if (dateFrom) {
    params.dateFrom = dateFrom;
    params.fromDate = dateFrom;
    params.startDate = dateFrom;
  }
  if (dateTo) {
    params.dateTo = dateTo;
    params.toDate = dateTo;
    params.endDate = dateTo;
  }

  try {
    const response = await apiClient.get(API_ENDPOINTS.attendance.list, { params });
    const payload = extractPayload(response);
    const rows = extractList(payload).map(normalizeAttendance);
    return {
      rows,
      total: extractTotal(payload, rows.length),
    };
  } catch (error) {
    if (error?.response?.status === 404) {
      const rows = await getTodayAttendance();
      return {
        rows,
        total: rows.length,
      };
    }
    throw error;
  }
}

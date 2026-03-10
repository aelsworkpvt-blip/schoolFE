import { apiClient } from "../client";
import { API_ENDPOINTS } from "../endpoints";
import { extractList, extractPayload, extractTotal } from "../helpers";
import { buildListParams } from "../query";
import { buildReminderFilterParams, normalizeReminder } from "../adapters";

export async function getReminders(query) {
  const params = {
    ...buildListParams(query),
    ...buildReminderFilterParams(query),
  };
  if (query?.filters?.reminderType) {
    params.reminderType = query.filters.reminderType;
  }

  const response = await apiClient.get(API_ENDPOINTS.reminders.list, {
    params,
  });
  const payload = extractPayload(response);
  const rows = extractList(payload).map(normalizeReminder);
  return {
    rows,
    total: extractTotal(payload, rows.length),
  };
}

export async function sendWhatsAppReminder(payload) {
  const response = await apiClient.post(API_ENDPOINTS.reminders.whatsapp, payload);
  const data = extractPayload(response) || {};
  return {
    ...data,
    url: data.url || data.whatsappUrl || data.link || "",
  };
}

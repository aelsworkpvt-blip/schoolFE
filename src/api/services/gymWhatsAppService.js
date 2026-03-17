import { apiClient } from "../client";
import { API_ENDPOINTS } from "../endpoints";
import { extractPayload } from "../helpers";

export async function getGymWhatsAppIntegration(gymId) {
  const response = await apiClient.get(API_ENDPOINTS.gyms.whatsapp(gymId));
  return extractPayload(response) || {};
}

export async function updateGymWhatsAppIntegration(gymId, payload) {
  const response = await apiClient.patch(API_ENDPOINTS.gyms.whatsapp(gymId), payload);
  return extractPayload(response) || {};
}

export async function completeGymWhatsAppEmbeddedSignup(gymId, payload = {}) {
  const response = await apiClient.post(
    API_ENDPOINTS.gyms.whatsappCompleteEmbeddedSignup(gymId),
    payload
  );
  return extractPayload(response) || {};
}

export async function syncGymWhatsAppIntegration(gymId) {
  const response = await apiClient.post(API_ENDPOINTS.gyms.whatsappSync(gymId), {});
  return extractPayload(response) || {};
}

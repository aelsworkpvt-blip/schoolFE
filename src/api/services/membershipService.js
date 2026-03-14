import { apiClient } from "../client";
import { API_ENDPOINTS } from "../endpoints";
import { extractPayload } from "../helpers";
import { isRetryableValidationError } from "../retry";

export async function getClientMembershipStatus(clientId) {
  const response = await apiClient.get(API_ENDPOINTS.clients.membershipStatus(clientId));
  return extractPayload(response) || {};
}

export async function getClientPaymentPreview(clientId, action) {
  const response = await apiClient.get(API_ENDPOINTS.clients.paymentPreview(clientId), {
    params: { action },
  });
  return extractPayload(response) || {};
}

export async function rejoinClient(clientId, payload = {}) {
  const response = await apiClient.post(API_ENDPOINTS.clients.rejoin(clientId), payload);
  return extractPayload(response) || {};
}

export async function renewClient(clientId, payload = {}) {
  const response = await apiClient.post(API_ENDPOINTS.clients.renew(clientId), payload);
  return extractPayload(response) || {};
}

export async function freezeClient(clientId, payload = {}) {
  const response = await apiClient.post(API_ENDPOINTS.clients.freeze(clientId), payload);
  return extractPayload(response) || {};
}

export async function unfreezeClient(clientId, payload = {}) {
  const response = await apiClient.post(API_ENDPOINTS.clients.unfreeze(clientId), payload);
  return extractPayload(response) || {};
}

export async function getGymBillingPolicy(gymId) {
  const response = await apiClient.get(API_ENDPOINTS.gyms.billingPolicy(gymId));
  return extractPayload(response) || {};
}

export async function updateGymBillingPolicy(gymId, payload) {
  try {
    const response = await apiClient.patch(API_ENDPOINTS.gyms.billingPolicy(gymId), payload);
    return extractPayload(response) || {};
  } catch (error) {
    if (!isRetryableValidationError(error)) {
      throw error;
    }
    const renewMode = payload?.renewOverdueChargeMode;
    const rejoinMode = payload?.rejoinOverdueChargeMode;
    const chargeOverdueOnRenew =
      renewMode === "CHARGE_NONE" ? false : renewMode ? true : payload?.chargeOverdueOnRenew;
    const includeAbsentOverdueOnRenew =
      renewMode === "CHARGE_ALL"
        ? true
        : renewMode === "CHARGE_PRESENT_ONLY"
          ? false
          : payload?.includeAbsentOverdueOnRenew;
    const chargeOverdueOnRejoin =
      rejoinMode === "CHARGE_NONE" ? false : rejoinMode ? true : payload?.chargeOverdueOnRejoin;
    const includeAbsentOverdueOnRejoin =
      rejoinMode === "CHARGE_ALL"
        ? true
        : rejoinMode === "CHARGE_PRESENT_ONLY"
          ? false
          : payload?.includeAbsentOverdueOnRejoin;

    const legacyPayload = {
      renewAfterOverdueCycle: payload?.renewAfterOverdueCycle,
      rejoinAfterOverdueCycle: payload?.rejoinAfterOverdueCycle,
      renewOverdueChargeMode: renewMode,
      rejoinOverdueChargeMode: rejoinMode,
      chargeOverdueOnRenew,
      includeAbsentOverdueOnRenew,
      chargeOverdueOnRejoin,
      includeAbsentOverdueOnRejoin,
      chargeOverdueWhenAbsent: includeAbsentOverdueOnRenew || includeAbsentOverdueOnRejoin,
      includeOverdueWhenAbsent: includeAbsentOverdueOnRenew || includeAbsentOverdueOnRejoin,
      allowAttendanceWhenOverdue: payload?.allowAttendanceWhenOverdue,
      gracePeriodDays: payload?.gracePeriodDays,
      membershipGraceDays: payload?.gracePeriodDays,
      attendanceInactiveAfterDays: payload?.attendanceInactiveAfterDays,
      inactiveAfterDays: payload?.attendanceInactiveAfterDays,
      attendanceDormantAfterDays: payload?.attendanceDormantAfterDays,
      dormantAfterDays: payload?.attendanceDormantAfterDays,
      durationPolicy: payload?.durationPolicy,
      durationRules: payload?.durationPolicy ?? payload?.durationRules,
    };
    const response = await apiClient.patch(API_ENDPOINTS.gyms.billingPolicy(gymId), legacyPayload);
    return {
      ...(extractPayload(response) || {}),
      __legacyFallbackApplied: true,
    };
  }
}

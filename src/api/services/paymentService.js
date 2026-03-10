import { apiClient } from "../client";
import { API_ENDPOINTS } from "../endpoints";
import { extractList, extractPayload, extractTotal } from "../helpers";
import { buildListParams } from "../query";
import { buildPaymentPayload, normalizePayment } from "../adapters";
import { isRetryableValidationError } from "../retry";

function createIdempotencyKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pay_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function buildMarkPaidPayloadVariants(payload = {}) {
  const reference = payload?.reference ?? payload?.referenceNumber ?? payload?.receiptReference;
  const common = {
    ...(payload?.paymentMethod ? { paymentMethod: payload.paymentMethod } : {}),
    ...(payload?.paidDate ? { paidDate: payload.paidDate } : {}),
    ...(payload?.paidAt ? { paidAt: payload.paidAt } : {}),
  };

  if (reference === undefined || reference === null || String(reference).trim() === "") {
    return Object.keys(common).length ? [common] : [];
  }

  return [
    { ...common, reference: String(reference).trim() },
    { ...common, referenceNumber: String(reference).trim() },
    { ...common, receiptReference: String(reference).trim() },
  ];
}

export async function getPayments(query) {
  const response = await apiClient.get(API_ENDPOINTS.payments.list, {
    params: buildListParams(query),
  });
  const payload = extractPayload(response);
  const rows = extractList(payload).map(normalizePayment);
  return {
    rows,
    total: extractTotal(payload, rows.length),
  };
}

export async function createPayment(payload) {
  const idempotencyKey = payload?.idempotencyKey || createIdempotencyKey();
  const input = {
    ...payload,
    idempotencyKey,
  };
  const requestConfig = {
    headers: {
      "Idempotency-Key": idempotencyKey,
    },
  };
  try {
    const response = await apiClient.post(
      API_ENDPOINTS.payments.create,
      buildPaymentPayload(input, "legacy"),
      requestConfig
    );
    return normalizePayment(extractPayload(response) || {});
  } catch (error) {
    if (!isRetryableValidationError(error)) {
      throw error;
    }
    const response = await apiClient.post(
      API_ENDPOINTS.payments.create,
      buildPaymentPayload(input, "modern"),
      requestConfig
    );
    return normalizePayment(extractPayload(response) || {});
  }
}

export async function getClientPayments(clientId, query = {}) {
  const response = await apiClient.get(API_ENDPOINTS.clients.payments(clientId), {
    params: buildListParams(query),
  });
  const payload = extractPayload(response);
  const rows = extractList(payload).map(normalizePayment);
  return {
    rows,
    total: extractTotal(payload, rows.length),
  };
}

export async function markPaymentPaid(paymentId, payload = {}) {
  const payloadVariants = buildMarkPaidPayloadVariants(payload);
  if (!payloadVariants.length) {
    const response = await apiClient.patch(API_ENDPOINTS.payments.markPaid(paymentId));
    return extractPayload(response);
  }

  let lastError = null;
  for (let index = 0; index < payloadVariants.length; index += 1) {
    const variant = payloadVariants[index];
    try {
      const response = await apiClient.patch(API_ENDPOINTS.payments.markPaid(paymentId), variant);
      return extractPayload(response);
    } catch (error) {
      lastError = error;
      if (!isRetryableValidationError(error) || index === payloadVariants.length - 1) {
        throw error;
      }
    }
  }

  throw lastError;
}

export async function markPaymentPending(paymentId) {
  const response = await apiClient.patch(API_ENDPOINTS.payments.markPending(paymentId));
  return extractPayload(response);
}

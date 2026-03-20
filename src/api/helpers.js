function getNested(source, key) {
  if (!source || typeof source !== "object") {
    return undefined;
  }
  return source[key];
}

export function normalizeApiError(error, fallbackMessage = "Something went wrong") {
  return (
    error?.response?.data?.message ||
    error?.message ||
    fallbackMessage
  );
}

export function extractPayload(response) {
  return response?.data?.data ?? response?.data ?? null;
}

export function extractList(payload) {
  if (!payload) {
    return [];
  }
  if (Array.isArray(payload)) {
    return payload;
  }
  const candidateKeys = [
    "items",
    "records",
    "rows",
    "leads",
    "clients",
    "programs",
    "payments",
    "attendance",
    "reminders",
    "admins",
    "users",
    "staff",
    "sources",
  ];
  for (const key of candidateKeys) {
    const value = getNested(payload, key);
    if (Array.isArray(value)) {
      return value;
    }
  }
  return [];
}

export function extractTotal(payload, fallbackLength = 0) {
  if (!payload || typeof payload !== "object") {
    return fallbackLength;
  }
  const pagination = payload.pagination || payload.meta || {};
  const totalCandidates = [
    pagination.total,
    payload.total,
    payload.totalCount,
    payload.count,
  ];
  for (const value of totalCandidates) {
    if (typeof value === "number") {
      return value;
    }
  }
  return fallbackLength;
}

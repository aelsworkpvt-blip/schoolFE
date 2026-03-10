export function isRetryableValidationError(error) {
  const status = error?.response?.status;
  return status === 400 || status === 422;
}

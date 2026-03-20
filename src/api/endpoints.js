export const API_ENDPOINTS = {
  auth: {
    register: "/auth/register",
    login: "/auth/login",
    me: "/auth/me",
    forgotPassword: "/auth/forgot-password",
    resetPassword: "/auth/reset-password",
  },
  dashboard: {
    summary: "/reports/summary",
  },
  leads: {
    list: "/leads",
    create: "/leads",
    byId: (id) => `/leads/${id}`,
    activities: (id) => `/leads/${id}/activities`,
    markContacted: (id) => `/leads/${id}/mark-contacted`,
    markLost: (id) => `/leads/${id}/mark-lost`,
    convert: (id) => `/leads/${id}/convert-to-client`,
    stats: "/leads/stats",
    followUps: "/leads/follow-ups",
  },
  clients: {
    list: "/clients",
    create: "/clients",
    import: "/clients/import",
    byId: (id) => `/clients/${id}`,
    overview: (id) => `/clients/${id}/overview`,
    status: (id) => `/clients/${id}/status`,
    changeProgram: (id) => `/clients/${id}/change-program`,
    membershipStatus: (id) => `/clients/${id}/status`,
    payments: (id) => `/clients/${id}/payments`,
    paymentPreview: (id) => `/clients/${id}/payment-preview`,
    rejoin: (id) => `/clients/${id}/rejoin`,
    renew: (id) => `/clients/${id}/renew`,
    freeze: (id) => `/clients/${id}/freeze`,
    unfreeze: (id) => `/clients/${id}/unfreeze`,
  },
  programs: {
    list: "/programs",
    create: "/programs",
    update: (id) => `/programs/${id}`,
  },
  trainers: {
    list: "/trainers",
    create: "/trainers",
    byId: (id) => `/trainers/${id}`,
    status: (id) => `/trainers/${id}/status`,
  },
  admins: {
    list: "/admins",
    create: "/admins",
    byId: (id) => `/admins/${id}`,
    status: (id) => `/admins/${id}/status`,
  },
  payments: {
    list: "/payments",
    create: "/payments",
    markPaid: (id) => `/payments/${id}/mark-paid`,
    markPending: (id) => `/payments/${id}/mark-pending`,
  },
  attendance: {
    list: "/attendance",
    scan: "/attendance/scan",
    today: "/attendance/today",
  },
  reports: {
    summary: "/reports/summary",
    export: (type) => `/reports/export/${type}`,
  },
  reminders: {
    list: "/reminders",
    whatsapp: "/reminders/whatsapp",
  },
  gyms: {
    billingPolicy: (id) => `/gyms/${id}/billing-policy`,
    whatsapp: (id) => `/gyms/${id}/whatsapp`,
    whatsappCompleteEmbeddedSignup: (id) => `/gyms/${id}/whatsapp/embedded-signup/complete`,
    whatsappSync: (id) => `/gyms/${id}/whatsapp/sync`,
  },
};

export const PAYMENT_STATUSES = ["PAID", "PENDING", "OVERDUE"];
export const PAYMENT_METHODS = ["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"];
export const DURATION_TYPES = ["WEEKLY", "MONTHLY", "QUARTERLY", "ANNUAL", "CUSTOM"];
export const CLIENT_STATUSES = ["ACTIVE", "INACTIVE"];
export const MEMBERSHIP_STATES = ["ACTIVE", "INACTIVE", "FROZEN", "RENEWAL_REQUIRED"];
export const MEMBERSHIP_STATUSES = ["ACTIVE", "GRACE", "EXPIRED", "FROZEN", "BLOCKED"];
export const ATTENDANCE_STATUSES = ["ACTIVE", "INACTIVE", "DORMANT"];
export const LEAD_STATUSES = [
  "NEW",
  "CONTACTED",
  "TRIAL_SCHEDULED",
  "FOLLOW_UP_PENDING",
  "CONVERTED",
  "CLOSED_LOST",
];

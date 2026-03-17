import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  FormControlLabel,
  Grid,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { Autorenew, Link as LinkIcon, Settings, Sync } from "@mui/icons-material";
import { NavLink } from "react-router-dom";
import PageHeader from "../components/common/PageHeader";
import { useAuth } from "../auth/AuthContext";
import { normalizeApiError } from "../api/helpers";
import { getGymBillingPolicy } from "../api/services/membershipService";
import {
  getGymWhatsAppIntegration,
  syncGymWhatsAppIntegration,
  updateGymWhatsAppIntegration,
} from "../api/services/gymWhatsAppService";
import { formatDate } from "../utils/format";

function resolveGymId(user) {
  return user?.gymId || user?.gym?.id || user?.tenantId || user?.tenant?.id || "";
}

function formatLabel(value, fallback = "-") {
  const normalized = String(value || "").trim();
  if (!normalized) {
    return fallback;
  }
  return normalized
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function formatBoolean(value) {
  return value ? "Yes" : "No";
}

function pluralize(value, singular, plural = `${singular}s`) {
  const count = Number(value || 0);
  return `${count} ${count === 1 ? singular : plural}`;
}

function formatDayCount(value) {
  const count = Number(value);
  if (!Number.isFinite(count)) {
    return "-";
  }
  return `${count} day${count === 1 ? "" : "s"}`;
}

function resolvePlanLabel(subscription) {
  const plan = subscription?.currentPlan;
  if (!plan) {
    return "-";
  }
  if (typeof plan === "string") {
    return plan;
  }
  return plan?.name || plan?.title || plan?.code || "-";
}

const WHATSAPP_STATUS_META = {
  NOT_CONNECTED: {
    label: "Not Connected",
    color: "default",
    alertSeverity: "info",
    message: "Connect WhatsApp to start sender onboarding and enable automated messaging.",
  },
  PENDING_EMBEDDED_SIGNUP: {
    label: "Signup In Progress",
    color: "warning",
    alertSeverity: "warning",
    message: "Embedded signup is in progress. Complete the Meta flow, then refresh this card.",
  },
  CONNECTED: {
    label: "Connected",
    color: "success",
    alertSeverity: "success",
    message: "WhatsApp is connected and ready to use based on the enabled capabilities below.",
  },
  ACTION_REQUIRED: {
    label: "Action Required",
    color: "warning",
    alertSeverity: "warning",
    message: "Meta returned a partial setup. Review the last error and sync or reconnect.",
  },
  DISCONNECTED: {
    label: "Disconnected",
    color: "error",
    alertSeverity: "error",
    message: "The previous sender connection is no longer active. Reconnect to resume messaging.",
  },
};

function normalizeWhatsAppStatus(value) {
  const normalized = String(value || "").trim().toUpperCase();
  return WHATSAPP_STATUS_META[normalized] ? normalized : "NOT_CONNECTED";
}

function extractWhatsAppIntegrationRecord(payload) {
  if (!payload || typeof payload !== "object") {
    return {};
  }
  return payload.integration && typeof payload.integration === "object" ? payload.integration : payload;
}

function createWhatsAppSettingsDraft(integration = {}) {
  return {
    billingMode: integration?.billingMode || "GYM_DIRECT",
    utilityTemplatesEnabled: Boolean(integration?.utilityTemplatesEnabled),
    serviceRepliesEnabled: Boolean(integration?.serviceRepliesEnabled),
  };
}

function InfoField({ label, value, tone = "primary" }) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.5,
        height: "100%",
        minWidth: 0,
        backgroundColor:
          tone === "subtle"
            ? "transparent"
            : tone === "success"
              ? "rgba(14,166,111,0.06)"
              : tone === "warning"
                ? "rgba(207,125,27,0.06)"
                : "rgba(122,102,255,0.05)",
      }}
    >
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography
        variant="subtitle1"
        fontWeight={700}
        sx={{ mt: 0.45, minWidth: 0, overflowWrap: "anywhere", wordBreak: "break-word" }}
      >
        {value || "-"}
      </Typography>
    </Paper>
  );
}

function GymProfilePage() {
  const { user, subscription, onboarding, refreshSession } = useAuth();
  const gymId = useMemo(() => resolveGymId(user), [user]);
  const [billingPolicy, setBillingPolicy] = useState(null);
  const [whatsAppIntegration, setWhatsAppIntegration] = useState(null);
  const [whatsAppSettings, setWhatsAppSettings] = useState(() => createWhatsAppSettingsDraft());
  const [loadingPolicy, setLoadingPolicy] = useState(false);
  const [loadingWhatsApp, setLoadingWhatsApp] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [savingWhatsApp, setSavingWhatsApp] = useState(false);
  const [syncingWhatsApp, setSyncingWhatsApp] = useState(false);
  const [startingWhatsAppSignup, setStartingWhatsAppSignup] = useState(false);
  const [error, setError] = useState("");
  const [whatsAppError, setWhatsAppError] = useState("");
  const [whatsAppNotice, setWhatsAppNotice] = useState("");

  const gymName =
    user?.gymName || user?.gym?.name || user?.tenantName || user?.tenant?.name || "Your Gym";
  const adminName = user?.name || user?.fullName || user?.username || "-";
  const adminEmail = user?.email || "-";
  const roleLabel = formatLabel(user?.role || user?.userRole || user?.userType || "ADMIN");

  const subscriptionStatus = String(subscription?.status || "").trim().toUpperCase();
  const onboardingNextStep = formatLabel(onboarding?.nextStep || "COMPLETE", "Complete");
  const onboardingCompleted = Boolean(onboarding?.completed);

  const loadBillingPolicy = useCallback(async () => {
    if (!gymId) {
      setBillingPolicy(null);
      return;
    }

    setLoadingPolicy(true);
    setError("");
    try {
      const data = await getGymBillingPolicy(gymId);
      setBillingPolicy(data || {});
    } catch (err) {
      setError(normalizeApiError(err, "Unable to load gym profile details"));
    } finally {
      setLoadingPolicy(false);
    }
  }, [gymId]);

  const loadWhatsAppIntegration = useCallback(async () => {
    if (!gymId) {
      setWhatsAppIntegration(null);
      setWhatsAppSettings(createWhatsAppSettingsDraft());
      return;
    }

    setLoadingWhatsApp(true);
    setWhatsAppError("");
    try {
      const payload = await getGymWhatsAppIntegration(gymId);
      const integration = extractWhatsAppIntegrationRecord(payload);
      setWhatsAppIntegration(integration);
      setWhatsAppSettings(createWhatsAppSettingsDraft(integration));
    } catch (err) {
      setWhatsAppError(normalizeApiError(err, "Unable to load WhatsApp integration"));
    } finally {
      setLoadingWhatsApp(false);
    }
  }, [gymId]);

  useEffect(() => {
    loadBillingPolicy();
  }, [loadBillingPolicy]);

  useEffect(() => {
    loadWhatsAppIntegration();
  }, [loadWhatsAppIntegration]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError("");
    setWhatsAppNotice("");

    try {
      const sessionResult = await refreshSession();
      await Promise.all([loadBillingPolicy(), loadWhatsAppIntegration()]);
      if (sessionResult?.success === false) {
        setError(sessionResult.message || "Unable to refresh gym profile");
      }
    } catch (err) {
      setError(normalizeApiError(err, "Unable to refresh gym profile"));
    } finally {
      setRefreshing(false);
    }
  };

  const subscriptionSummary = useMemo(() => {
    if (!subscription) {
      return {
        chipLabel: "NO SUBSCRIPTION",
        chipColor: "default",
        headline: "Subscription details are not available",
        detail: "",
      };
    }

    if (subscriptionStatus === "TRIAL") {
      const days = Number(subscription?.trialDaysRemaining);
      return {
        chipLabel: "TRIAL",
        chipColor: "primary",
        headline:
          Number.isFinite(days) && days >= 0
            ? `${days} day${days === 1 ? "" : "s"} remaining`
            : "Trial active",
        detail: subscription?.trialEndsAt
          ? `Ends ${formatDate(subscription.trialEndsAt, "DD MMM YYYY")}`
          : "",
      };
    }

    const entitlementAllowed = subscription?.entitlement?.allowed !== false;
    return {
      chipLabel: formatLabel(subscriptionStatus || "ACTIVE"),
      chipColor: entitlementAllowed ? "success" : "warning",
      headline: resolvePlanLabel(subscription),
      detail: subscription?.currentPeriodEndsAt
        ? `Current period ends ${formatDate(subscription.currentPeriodEndsAt, "DD MMM YYYY")}`
        : "",
    };
  }, [subscription, subscriptionStatus]);

  const policySnapshot = {
    gracePeriodDays: billingPolicy?.gracePeriodDays ?? billingPolicy?.membershipGraceDays ?? "-",
    renewAfterOverdueCycle: billingPolicy?.renewAfterOverdueCycle ?? "-",
    rejoinAfterOverdueCycle: billingPolicy?.rejoinAfterOverdueCycle ?? "-",
    renewOverdueChargeMode: formatLabel(
      billingPolicy?.renewOverdueChargeMode ||
        (billingPolicy?.chargeOverdueOnRenew ? "CHARGE_PRESENT_ONLY" : "CHARGE_NONE")
    ),
    rejoinOverdueChargeMode: formatLabel(
      billingPolicy?.rejoinOverdueChargeMode ||
        (billingPolicy?.chargeOverdueOnRejoin ? "CHARGE_PRESENT_ONLY" : "CHARGE_NONE")
    ),
    allowAttendanceWhenOverdue: formatBoolean(billingPolicy?.allowAttendanceWhenOverdue),
    attendanceInactiveAfterDays:
      billingPolicy?.attendanceInactiveAfterDays ?? billingPolicy?.inactiveAfterDays ?? "-",
    attendanceDormantAfterDays:
      billingPolicy?.attendanceDormantAfterDays ?? billingPolicy?.dormantAfterDays ?? "-",
  };

  const whatsAppStatus = useMemo(
    () => normalizeWhatsAppStatus(whatsAppIntegration?.status),
    [whatsAppIntegration?.status]
  );
  const whatsAppStatusMeta = WHATSAPP_STATUS_META[whatsAppStatus];
  const metaEmbeddedSignupConfigId = String(
    import.meta.env.VITE_META_EMBEDDED_SIGNUP_CONFIG_ID ||
      import.meta.env.VITE_META_WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID ||
      import.meta.env.VITE_WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID ||
      ""
  ).trim();
  const metaSdkAvailable =
    typeof window !== "undefined" && typeof window.FB?.login === "function";
  const canLaunchMetaEmbeddedSignup = Boolean(metaEmbeddedSignupConfigId && metaSdkAvailable);
  const whatsAppCapabilities = useMemo(
    () => [
      {
        label: "Utility Templates",
        enabled: Boolean(whatsAppIntegration?.utilityTemplatesEnabled),
      },
      {
        label: "Service Replies",
        enabled: Boolean(whatsAppIntegration?.serviceRepliesEnabled),
      },
      {
        label: "Webhook",
        enabled: Boolean(whatsAppIntegration?.webhookSubscribed),
      },
      {
        label: "Utility Ready",
        enabled: Boolean(whatsAppIntegration?.readyForUtilityMessages),
      },
      {
        label: "Replies Ready",
        enabled: Boolean(whatsAppIntegration?.readyForServiceReplies),
      },
    ],
    [whatsAppIntegration]
  );
  const hasWhatsAppSettingsChanges = useMemo(() => {
    const baseline = createWhatsAppSettingsDraft(whatsAppIntegration || {});
    return (
      baseline.billingMode !== whatsAppSettings.billingMode ||
      baseline.utilityTemplatesEnabled !== whatsAppSettings.utilityTemplatesEnabled ||
      baseline.serviceRepliesEnabled !== whatsAppSettings.serviceRepliesEnabled
    );
  }, [whatsAppIntegration, whatsAppSettings]);
  const whatsAppPrimaryActionLabel =
    whatsAppStatus === "DISCONNECTED"
      ? "Reconnect WhatsApp"
      : whatsAppStatus === "ACTION_REQUIRED"
        ? "Retry WhatsApp Signup"
        : whatsAppStatus === "PENDING_EMBEDDED_SIGNUP"
          ? "Signup In Progress"
          : "Connect WhatsApp";

  const handleSaveWhatsAppSettings = async () => {
    if (!gymId || !hasWhatsAppSettingsChanges) {
      return;
    }

    setSavingWhatsApp(true);
    setWhatsAppError("");
    setWhatsAppNotice("");

    try {
      const payload = await updateGymWhatsAppIntegration(gymId, whatsAppSettings);
      const integration = extractWhatsAppIntegrationRecord(payload);
      setWhatsAppIntegration(integration);
      setWhatsAppSettings(createWhatsAppSettingsDraft(integration));
      setWhatsAppNotice("WhatsApp settings updated.");
      await loadWhatsAppIntegration();
    } catch (err) {
      setWhatsAppError(normalizeApiError(err, "Unable to update WhatsApp settings"));
    } finally {
      setSavingWhatsApp(false);
    }
  };

  const handleSyncWhatsApp = async () => {
    if (!gymId) {
      return;
    }

    setSyncingWhatsApp(true);
    setWhatsAppError("");
    setWhatsAppNotice("");

    try {
      await syncGymWhatsAppIntegration(gymId);
      await loadWhatsAppIntegration();
      setWhatsAppNotice("WhatsApp integration synced from Meta.");
    } catch (err) {
      setWhatsAppError(normalizeApiError(err, "Unable to sync WhatsApp integration"));
    } finally {
      setSyncingWhatsApp(false);
    }
  };

  const handleStartWhatsAppSignup = async () => {
    if (!gymId) {
      return;
    }

    setWhatsAppError("");
    setWhatsAppNotice("");

    if (!canLaunchMetaEmbeddedSignup) {
      setWhatsAppError(
        "Meta Embedded Signup is not configured in this frontend build yet. Add the Meta SDK and a signup config id, then retry."
      );
      return;
    }

    setStartingWhatsAppSignup(true);
    try {
      await updateGymWhatsAppIntegration(gymId, {
        status: "PENDING_EMBEDDED_SIGNUP",
      });
      await loadWhatsAppIntegration();
      setWhatsAppNotice(
        "Meta launcher is available in this build, but the popup completion flow still needs to call embedded-signup/complete with the Meta payload."
      );
    } catch (err) {
      setWhatsAppError(normalizeApiError(err, "Unable to start WhatsApp signup"));
    } finally {
      setStartingWhatsAppSignup(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Gym Profile"
        subtitle="View your gym account, admin session details, subscription, billing rules, and WhatsApp connection state."
        actions={
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
            <Button
              variant="outlined"
              startIcon={<Autorenew />}
              onClick={handleRefresh}
              disabled={refreshing || loadingPolicy}
            >
              {refreshing ? "Refreshing..." : "Refresh"}
            </Button>
            <Button component={NavLink} to="/billing-policy" variant="contained" startIcon={<Settings />}>
              Billing Policy
            </Button>
          </Stack>
        }
      />

      <Stack spacing={2}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        {!gymId ? (
          <Alert severity="warning">Gym details are missing in this login. Please re-login.</Alert>
        ) : null}
        <Alert severity="info">
          Gym identity fields are read-only right now. Billing behavior can be changed from Billing Policy.
        </Alert>

        <Grid container spacing={2} sx={{ width: "100%", m: 0 }}>
          <Grid item xs={12} lg={7}>
            <Paper sx={{ p: 2.25, height: "100%" }}>
              <Stack spacing={2}>
                <Stack
                  direction={{ xs: "column", md: "row" }}
                  spacing={1}
                  justifyContent="space-between"
                  alignItems={{ xs: "flex-start", md: "center" }}
                >
                  <Box>
                    <Typography variant="h6" fontWeight={700}>
                      Gym Overview
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Primary account identity from the current authenticated session.
                    </Typography>
                  </Box>
                  <Chip label={roleLabel} color="primary" variant="outlined" />
                </Stack>
                <Divider />
                <Grid container spacing={1.5} sx={{ width: "100%", m: 0 }}>
                  <Grid item xs={12} sm={6}>
                    <InfoField label="Gym Name" value={gymName} />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField label="Gym ID" value={gymId || "-"} tone="subtle" />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField label="Admin Name" value={adminName} />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField label="Admin Email" value={adminEmail} tone="subtle" />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField label="Role" value={roleLabel} tone="subtle" />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField label="Account Created" value={formatDate(user?.createdAt)} tone="subtle" />
                  </Grid>
                </Grid>
              </Stack>
            </Paper>
          </Grid>

          <Grid item xs={12} lg={5}>
            <Paper
              sx={{
                p: 2.25,
                height: "100%",
                background:
                  subscriptionStatus === "TRIAL"
                    ? "linear-gradient(135deg, rgba(122,102,255,0.08), rgba(82,199,255,0.08) 44%, rgba(255,255,255,0.92))"
                    : "transparent",
              }}
            >
              <Stack spacing={2}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1}
                  justifyContent="space-between"
                  alignItems={{ xs: "flex-start", sm: "center" }}
                >
                  <Box>
                    <Typography variant="h6" fontWeight={700}>
                      Subscription
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Trial and entitlement snapshot for the current gym.
                    </Typography>
                  </Box>
                  <Chip
                    label={subscriptionSummary.chipLabel}
                    color={subscriptionSummary.chipColor}
                    variant={subscriptionStatus === "TRIAL" ? "filled" : "outlined"}
                  />
                </Stack>
                <Box>
                  <Typography variant="h5" fontWeight={700}>
                    {subscriptionSummary.headline}
                  </Typography>
                  {subscriptionSummary.detail ? (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.6 }}>
                      {subscriptionSummary.detail}
                    </Typography>
                  ) : null}
                </Box>
                <Grid container spacing={1.5} sx={{ width: "100%", m: 0 }}>
                  <Grid item xs={12} sm={6}>
                    <InfoField
                      label="Plan"
                      value={resolvePlanLabel(subscription)}
                      tone={subscriptionStatus === "TRIAL" ? "primary" : "subtle"}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField
                      label="Access"
                      value={subscription?.entitlement?.allowed === false ? "Restricted" : "Allowed"}
                      tone={subscription?.entitlement?.allowed === false ? "warning" : "success"}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField
                      label="Entitlement Source"
                      value={formatLabel(subscription?.entitlement?.source)}
                      tone="subtle"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField
                      label="Expires"
                      value={formatDate(
                        subscription?.entitlement?.expiresAt || subscription?.trialEndsAt || subscription?.currentPeriodEndsAt
                      )}
                      tone="subtle"
                    />
                  </Grid>
                </Grid>
              </Stack>
            </Paper>
          </Grid>

          <Grid item xs={12} lg={5}>
            <Paper sx={{ p: 2.25, height: "100%" }}>
              <Stack spacing={2}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1}
                  justifyContent="space-between"
                  alignItems={{ xs: "flex-start", sm: "center" }}
                >
                  <Box>
                    <Typography variant="h6" fontWeight={700}>
                      Onboarding Status
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Current setup stage for this gym account.
                    </Typography>
                  </Box>
                  <Chip
                    label={onboardingCompleted ? "Completed" : onboardingNextStep}
                    color={onboardingCompleted ? "success" : "warning"}
                    variant={onboardingCompleted ? "filled" : "outlined"}
                  />
                </Stack>
                <Grid container spacing={1.5} sx={{ width: "100%", m: 0 }}>
                  <Grid item xs={12} sm={6}>
                    <InfoField
                      label="Programs"
                      value={pluralize(onboarding?.activeProgramCount, "active program")}
                      tone="primary"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField
                      label="Clients"
                      value={pluralize(onboarding?.clientCount, "client")}
                      tone="primary"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField
                      label="Has Programs"
                      value={formatBoolean(onboarding?.hasPrograms)}
                      tone="subtle"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField
                      label="Has Clients"
                      value={formatBoolean(onboarding?.hasClients)}
                      tone="subtle"
                    />
                  </Grid>
                </Grid>
                {!onboardingCompleted ? (
                  <Alert severity="warning" sx={{ mt: 0.5 }}>
                    Next step: {onboardingNextStep}
                  </Alert>
                ) : null}
              </Stack>
            </Paper>
          </Grid>

          <Grid item xs={12}>
            <Paper id="whatsapp-integration" sx={{ p: 2.25, height: "100%" }}>
              <Stack spacing={2}>
                <Stack
                  direction={{ xs: "column", md: "row" }}
                  spacing={1.5}
                  justifyContent="space-between"
                  alignItems={{ xs: "flex-start", md: "center" }}
                >
                  <Box>
                    <Typography variant="h6" fontWeight={700}>
                      WhatsApp Integration
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Connect your gym sender, review integration health, and control enabled messaging capabilities.
                    </Typography>
                  </Box>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                    <Chip label={whatsAppStatusMeta.label} color={whatsAppStatusMeta.color} />
                    <Button
                      variant="outlined"
                      startIcon={
                        loadingWhatsApp || syncingWhatsApp ? <CircularProgress size={16} color="inherit" /> : <Sync />
                      }
                      onClick={handleSyncWhatsApp}
                      disabled={!gymId || syncingWhatsApp || loadingWhatsApp || !whatsAppIntegration?.wabaId}
                    >
                      {syncingWhatsApp ? "Syncing..." : "Sync"}
                    </Button>
                    <Button
                      variant="contained"
                      startIcon={
                        startingWhatsAppSignup ? (
                          <CircularProgress size={16} color="inherit" />
                        ) : (
                          <LinkIcon />
                        )
                      }
                      onClick={handleStartWhatsAppSignup}
                      disabled={!gymId || loadingWhatsApp || startingWhatsAppSignup || whatsAppStatus === "PENDING_EMBEDDED_SIGNUP"}
                    >
                      {startingWhatsAppSignup ? "Starting..." : whatsAppPrimaryActionLabel}
                    </Button>
                  </Stack>
                </Stack>

                {whatsAppError ? <Alert severity="error">{whatsAppError}</Alert> : null}
                {whatsAppNotice ? <Alert severity="success">{whatsAppNotice}</Alert> : null}
                {!whatsAppError ? (
                  <Alert severity={whatsAppStatusMeta.alertSeverity}>
                    {whatsAppStatusMeta.message}
                    {whatsAppIntegration?.lastErrorMessage ? ` ${whatsAppIntegration.lastErrorMessage}` : ""}
                  </Alert>
                ) : null}

                <Grid container spacing={2} sx={{ width: "100%", m: 0 }}>
                  <Grid item xs={12} lg={7}>
                    <Grid container spacing={1.5} sx={{ width: "100%", m: 0 }}>
                      <Grid item xs={12} sm={6}>
                        <InfoField
                          label="Sender Number"
                          value={
                            whatsAppIntegration?.displayPhoneNumber ||
                            whatsAppIntegration?.senderPhoneNumber ||
                            "-"
                          }
                          tone={whatsAppStatus === "CONNECTED" ? "success" : "subtle"}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <InfoField
                          label="Display Name"
                          value={whatsAppIntegration?.verifiedDisplayName || "-"}
                          tone="subtle"
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <InfoField
                          label="Billing Mode"
                          value={formatLabel(whatsAppIntegration?.billingMode || "GYM_DIRECT")}
                          tone="primary"
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <InfoField
                          label="Connected At"
                          value={formatDate(whatsAppIntegration?.connectedAt, "DD MMM YYYY, hh:mm A")}
                          tone="subtle"
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <InfoField
                          label="Last Sync"
                          value={formatDate(whatsAppIntegration?.lastSyncAt, "DD MMM YYYY, hh:mm A")}
                          tone="subtle"
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <InfoField
                          label="Last Error Code"
                          value={whatsAppIntegration?.lastErrorCode || "-"}
                          tone={whatsAppIntegration?.lastErrorCode ? "warning" : "subtle"}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <InfoField
                          label="Meta Business ID"
                          value={whatsAppIntegration?.metaBusinessId || "-"}
                          tone="subtle"
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <InfoField label="WABA ID" value={whatsAppIntegration?.wabaId || "-"} tone="subtle" />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <InfoField
                          label="Phone Number ID"
                          value={whatsAppIntegration?.phoneNumberId || "-"}
                          tone="subtle"
                        />
                      </Grid>
                      <Grid item xs={12}>
                        <Paper variant="outlined" sx={{ p: 1.5 }}>
                          <Stack spacing={1}>
                            <Typography variant="caption" color="text.secondary">
                              Enabled / Ready
                            </Typography>
                            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                              {whatsAppCapabilities.map((item) => (
                                <Chip
                                  key={item.label}
                                  label={item.label}
                                  size="small"
                                  color={item.enabled ? "success" : "default"}
                                  variant={item.enabled ? "filled" : "outlined"}
                                />
                              ))}
                            </Stack>
                          </Stack>
                        </Paper>
                      </Grid>
                    </Grid>
                  </Grid>

                  <Grid item xs={12} lg={5}>
                    <Paper
                      variant="outlined"
                      sx={{
                        p: 1.75,
                        height: "100%",
                        backgroundColor: "rgba(122,102,255,0.04)",
                      }}
                    >
                      <Stack spacing={2}>
                        <Box>
                          <Typography variant="subtitle1" fontWeight={700}>
                            Settings
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            Manage the gym-level billing mode and enabled WhatsApp message capabilities.
                          </Typography>
                        </Box>

                        <TextField
                          select
                          label="Billing Mode"
                          value={whatsAppSettings.billingMode}
                          onChange={(event) =>
                            setWhatsAppSettings((current) => ({
                              ...current,
                              billingMode: event.target.value,
                            }))
                          }
                          size="small"
                          fullWidth
                          disabled={loadingWhatsApp || savingWhatsApp}
                        >
                          <MenuItem value="GYM_DIRECT">Gym Direct</MenuItem>
                          <MenuItem value="PLATFORM_CREDIT">Platform Credit</MenuItem>
                        </TextField>

                        <Paper variant="outlined" sx={{ p: 1.5 }}>
                          <Stack spacing={0.25}>
                            <FormControlLabel
                              control={
                                <Switch
                                  checked={whatsAppSettings.utilityTemplatesEnabled}
                                  onChange={(event) =>
                                    setWhatsAppSettings((current) => ({
                                      ...current,
                                      utilityTemplatesEnabled: event.target.checked,
                                    }))
                                  }
                                  disabled={loadingWhatsApp || savingWhatsApp}
                                />
                              }
                              label="Enable utility templates"
                            />
                            <FormControlLabel
                              control={
                                <Switch
                                  checked={whatsAppSettings.serviceRepliesEnabled}
                                  onChange={(event) =>
                                    setWhatsAppSettings((current) => ({
                                      ...current,
                                      serviceRepliesEnabled: event.target.checked,
                                    }))
                                  }
                                  disabled={loadingWhatsApp || savingWhatsApp}
                                />
                              }
                              label="Enable service replies"
                            />
                          </Stack>
                        </Paper>

                        <Button
                          variant="contained"
                          onClick={handleSaveWhatsAppSettings}
                          disabled={!gymId || loadingWhatsApp || savingWhatsApp || !hasWhatsAppSettingsChanges}
                        >
                          {savingWhatsApp ? "Saving..." : "Save WhatsApp Settings"}
                        </Button>

                        {!canLaunchMetaEmbeddedSignup ? (
                          <Typography variant="caption" color="text.secondary">
                            Meta popup launch is gated until this frontend has the Meta SDK and embedded signup config id.
                          </Typography>
                        ) : null}
                      </Stack>
                    </Paper>
                  </Grid>
                </Grid>
              </Stack>
            </Paper>
          </Grid>

          <Grid item xs={12} lg={7}>
            <Paper sx={{ p: 2.25, height: "100%" }}>
              <Stack spacing={2}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1}
                  justifyContent="space-between"
                  alignItems={{ xs: "flex-start", sm: "center" }}
                >
                  <Box>
                    <Typography variant="h6" fontWeight={700}>
                      Billing Rule Snapshot
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Current tenant-level defaults used for renew, rejoin, and attendance handling.
                    </Typography>
                  </Box>
                  <Chip
                    label={loadingPolicy ? "Loading" : "Live"}
                    color={loadingPolicy ? "warning" : "success"}
                    variant={loadingPolicy ? "outlined" : "filled"}
                  />
                </Stack>
                <Divider />
                <Grid container spacing={1.5} sx={{ width: "100%", m: 0 }}>
                  <Grid item xs={12} sm={6} md={3}>
                    <InfoField label="Grace Period (Days)" value={String(policySnapshot.gracePeriodDays)} tone="subtle" />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <InfoField
                      label="Renew After Overdue Cycles"
                      value={String(policySnapshot.renewAfterOverdueCycle)}
                      tone="subtle"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <InfoField
                      label="Rejoin After Overdue Cycles"
                      value={String(policySnapshot.rejoinAfterOverdueCycle)}
                      tone="subtle"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <InfoField
                      label="Attendance When Late"
                      value={policySnapshot.allowAttendanceWhenOverdue}
                      tone="subtle"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField
                      label="Renew Charge Mode"
                      value={policySnapshot.renewOverdueChargeMode}
                      tone="primary"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField
                      label="Rejoin Charge Mode"
                      value={policySnapshot.rejoinOverdueChargeMode}
                      tone="primary"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField
                      label="Inactive After"
                      value={formatDayCount(policySnapshot.attendanceInactiveAfterDays)}
                      tone="subtle"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <InfoField
                      label="Dormant After"
                      value={formatDayCount(policySnapshot.attendanceDormantAfterDays)}
                      tone="subtle"
                    />
                  </Grid>
                </Grid>
              </Stack>
            </Paper>
          </Grid>
        </Grid>
      </Stack>
    </>
  );
}

export default GymProfilePage;

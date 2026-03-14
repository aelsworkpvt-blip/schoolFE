import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Grid,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { Autorenew, Settings } from "@mui/icons-material";
import { NavLink } from "react-router-dom";
import PageHeader from "../components/common/PageHeader";
import { useAuth } from "../auth/AuthContext";
import { normalizeApiError } from "../api/helpers";
import { getGymBillingPolicy } from "../api/services/membershipService";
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
  const [loadingPolicy, setLoadingPolicy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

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

  useEffect(() => {
    loadBillingPolicy();
  }, [loadBillingPolicy]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError("");

    try {
      const sessionResult = await refreshSession();
      await loadBillingPolicy();
      if (sessionResult?.success === false) {
        setError(sessionResult.message || "Unable to refresh gym profile");
      }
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

  return (
    <>
      <PageHeader
        title="Gym Profile"
        subtitle="View your gym account, admin session details, subscription, and billing rule snapshot."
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

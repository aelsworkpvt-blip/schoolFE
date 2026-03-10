import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Chip,
  FormControl,
  FormControlLabel,
  Divider,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { Save } from "@mui/icons-material";
import PageHeader from "../components/common/PageHeader";
import { useAuth } from "../auth/AuthContext";
import { normalizeApiError } from "../api/helpers";
import { getGymBillingPolicy, updateGymBillingPolicy } from "../api/services/membershipService";

const OVERDUE_CHARGE_MODES = ["CHARGE_NONE", "CHARGE_PRESENT_ONLY", "CHARGE_ALL"];
const OVERDUE_CHARGE_MODE_LABELS = {
  CHARGE_NONE: "Do not charge overdue",
  CHARGE_PRESENT_ONLY: "Charge present cycles only",
  CHARGE_ALL: "Charge all overdue cycles",
};

const defaultForm = {
  renewAfterOverdueCycle: 1,
  rejoinAfterOverdueCycle: 2,
  renewOverdueChargeMode: "CHARGE_ALL",
  rejoinOverdueChargeMode: "CHARGE_ALL",
  allowAttendanceWhenOverdue: false,
  gracePeriodDays: 0,
  attendanceInactiveAfterDays: 7,
  attendanceDormantAfterDays: 30,
};
const FORM_GRID_SX = { width: "100%", m: 0 };

function resolveGymId(user) {
  return user?.gymId || user?.gym?.id || user?.tenantId || user?.tenant?.id || "";
}

function asFinite(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeChargeMode(value, fallback = defaultForm.renewOverdueChargeMode) {
  return OVERDUE_CHARGE_MODES.includes(value) ? value : fallback;
}

function deriveModeFromFlags(mode, chargeFlag, includeAbsentFlag, fallbackMode) {
  const explicitMode = normalizeChargeMode(mode, "");
  if (explicitMode) {
    return explicitMode;
  }
  if (typeof chargeFlag === "boolean") {
    if (!chargeFlag) {
      return "CHARGE_NONE";
    }
    if (typeof includeAbsentFlag === "boolean") {
      return includeAbsentFlag ? "CHARGE_ALL" : "CHARGE_PRESENT_ONLY";
    }
    return "CHARGE_PRESENT_ONLY";
  }
  if (typeof includeAbsentFlag === "boolean") {
    return includeAbsentFlag ? "CHARGE_ALL" : "CHARGE_PRESENT_ONLY";
  }
  return fallbackMode;
}

function BillingPolicyPage() {
  const { user } = useAuth();
  const gymId = useMemo(() => resolveGymId(user), [user]);
  const [formData, setFormData] = useState(defaultForm);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    if (!gymId) {
      return;
    }
    let isCurrent = true;
    const loadPolicy = async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getGymBillingPolicy(gymId);
        if (!isCurrent) {
          return;
        }

        const renewAfterOverdueCycle = Math.max(
          1,
          asFinite(data.renewAfterOverdueCycle, defaultForm.renewAfterOverdueCycle)
        );
        const rejoinAfterOverdueCycle = Math.max(
          renewAfterOverdueCycle + 1,
          asFinite(data.rejoinAfterOverdueCycle, defaultForm.rejoinAfterOverdueCycle)
        );

        const renewOverdueChargeMode = deriveModeFromFlags(
          data.renewOverdueChargeMode,
          data.chargeOverdueOnRenew,
          data.includeAbsentOverdueOnRenew ?? data.chargeOverdueWhenAbsent ?? data.includeOverdueWhenAbsent,
          defaultForm.renewOverdueChargeMode
        );
        const rejoinOverdueChargeMode = deriveModeFromFlags(
          data.rejoinOverdueChargeMode,
          data.chargeOverdueOnRejoin,
          data.includeAbsentOverdueOnRejoin ?? data.chargeOverdueWhenAbsent ?? data.includeOverdueWhenAbsent,
          defaultForm.rejoinOverdueChargeMode
        );

        setFormData({
          renewAfterOverdueCycle,
          rejoinAfterOverdueCycle,
          renewOverdueChargeMode,
          rejoinOverdueChargeMode,
          allowAttendanceWhenOverdue: Boolean(
            data.allowAttendanceWhenOverdue ?? defaultForm.allowAttendanceWhenOverdue
          ),
          gracePeriodDays: Number(
            data.gracePeriodDays ?? data.membershipGraceDays ?? defaultForm.gracePeriodDays
          ),
          attendanceInactiveAfterDays: Number(
            data.attendanceInactiveAfterDays ??
              data.inactiveAfterDays ??
              defaultForm.attendanceInactiveAfterDays
          ),
          attendanceDormantAfterDays: Number(
            data.attendanceDormantAfterDays ??
              data.dormantAfterDays ??
              defaultForm.attendanceDormantAfterDays
          ),
        });
      } catch (err) {
        if (!isCurrent) {
          return;
        }
        setError(normalizeApiError(err, "Unable to load billing policy"));
      } finally {
        if (isCurrent) {
          setLoading(false);
        }
      }
    };
    loadPolicy();
    return () => {
      isCurrent = false;
    };
  }, [gymId]);

  const updateField = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async () => {
    if (!gymId) {
      setError("Gym ID not found in current user session.");
      return;
    }

    const renewAfterOverdueCycle = Math.max(
      1,
      asFinite(formData.renewAfterOverdueCycle, defaultForm.renewAfterOverdueCycle)
    );
    const rejoinAfterOverdueCycle = Math.max(
      1,
      asFinite(formData.rejoinAfterOverdueCycle, defaultForm.rejoinAfterOverdueCycle)
    );
    if (rejoinAfterOverdueCycle <= renewAfterOverdueCycle) {
      setError("Rejoin cycle must be greater than renew cycle.");
      return;
    }

    const renewOverdueChargeMode = normalizeChargeMode(
      formData.renewOverdueChargeMode,
      defaultForm.renewOverdueChargeMode
    );
    const rejoinOverdueChargeMode = normalizeChargeMode(
      formData.rejoinOverdueChargeMode,
      defaultForm.rejoinOverdueChargeMode
    );
    const graceDays = Math.max(0, asFinite(formData.gracePeriodDays, defaultForm.gracePeriodDays));
    const inactiveAfterDays = Math.max(
      1,
      asFinite(formData.attendanceInactiveAfterDays, defaultForm.attendanceInactiveAfterDays)
    );
    const dormantAfterDaysRaw = Math.max(
      1,
      asFinite(formData.attendanceDormantAfterDays, defaultForm.attendanceDormantAfterDays)
    );
    const dormantAfterDays = Math.max(dormantAfterDaysRaw, inactiveAfterDays + 1);

    setSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      await updateGymBillingPolicy(gymId, {
        renewAfterOverdueCycle,
        rejoinAfterOverdueCycle,
        renewOverdueChargeMode,
        rejoinOverdueChargeMode,
        chargeOverdueOnRenew: renewOverdueChargeMode !== "CHARGE_NONE",
        includeAbsentOverdueOnRenew: renewOverdueChargeMode === "CHARGE_ALL",
        chargeOverdueOnRejoin: rejoinOverdueChargeMode !== "CHARGE_NONE",
        includeAbsentOverdueOnRejoin: rejoinOverdueChargeMode === "CHARGE_ALL",
        allowAttendanceWhenOverdue: Boolean(formData.allowAttendanceWhenOverdue),
        gracePeriodDays: graceDays,
        attendanceInactiveAfterDays: inactiveAfterDays,
        attendanceDormantAfterDays: dormantAfterDays,
      });
      setSuccessMessage("Billing policy updated successfully.");
    } catch (err) {
      setError(normalizeApiError(err, "Unable to update billing policy"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Billing Policy"
        subtitle="Configure billing and attendance rules for this gym."
        actions={
          <Button
            variant="contained"
            startIcon={<Save />}
            onClick={handleSave}
            disabled={saving || loading}
          >
            {saving ? "Saving..." : "Save Policy"}
          </Button>
        }
      />
      <Stack spacing={2}>
        {!gymId ? (
          <Alert severity="warning">
            Gym context is missing in the logged-in user profile.
          </Alert>
        ) : null}
        {error ? <Alert severity="error" onClose={() => setError("")}>{error}</Alert> : null}
        {successMessage ? (
          <Alert severity="success" onClose={() => setSuccessMessage("")}>
            {successMessage}
          </Alert>
        ) : null}
        <Paper sx={{ p: 2.25 }}>
          <Stack spacing={3}>
            <Typography variant="subtitle1" fontWeight={700}>
              Tenant Rule Configuration
            </Typography>
            {loading ? (
              <Typography color="text.secondary">Loading current policy...</Typography>
            ) : (
              <>
                <Grid container spacing={2} sx={FORM_GRID_SX}>
                  <Grid item xs={12} md={6}>
                    <TextField label="Gym ID" value={gymId || "-"} fullWidth disabled />
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                      Each gym admin edits their own gym settings from this page.
                    </Typography>
                  </Grid>
                </Grid>

                <Divider />

                <Paper variant="outlined" sx={{ p: 1.75 }}>
                  <Stack spacing={1.5}>
                    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1}>
                      <Typography variant="h6" fontWeight={700}>
                        Renew Policy
                      </Typography>
                      <Chip size="small" label="Cycle Trigger + Charge Mode" color="primary" variant="outlined" />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      Configure when renew becomes available and how overdue cycles are charged.
                    </Typography>
                    <Grid container spacing={2} sx={FORM_GRID_SX}>
                      <Grid item xs={12} md={4}>
                        <TextField
                          type="number"
                          label="Renew After Overdue Cycle"
                          value={formData.renewAfterOverdueCycle}
                          onChange={(event) =>
                            updateField("renewAfterOverdueCycle", Number(event.target.value))
                          }
                          fullWidth
                        />
                      </Grid>
                      <Grid item xs={12} md={8}>
                        <FormControl fullWidth>
                          <InputLabel>Renew Overdue Charge</InputLabel>
                          <Select
                            label="Renew Overdue Charge"
                            value={formData.renewOverdueChargeMode}
                            onChange={(event) =>
                              updateField(
                                "renewOverdueChargeMode",
                                normalizeChargeMode(event.target.value, defaultForm.renewOverdueChargeMode)
                              )
                            }
                          >
                            {OVERDUE_CHARGE_MODES.map((mode) => (
                              <MenuItem key={mode} value={mode}>
                                {OVERDUE_CHARGE_MODE_LABELS[mode]}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Grid>
                    </Grid>
                  </Stack>
                </Paper>

                <Divider />

                <Paper variant="outlined" sx={{ p: 1.75 }}>
                  <Stack spacing={1.5}>
                    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1}>
                      <Typography variant="h6" fontWeight={700}>
                        Rejoin Policy
                      </Typography>
                      <Chip size="small" label="Post-Cutoff Rules" color="secondary" variant="outlined" />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      Configure when rejoin becomes available and how overdue cycles are charged.
                    </Typography>
                    <Grid container spacing={2} sx={FORM_GRID_SX}>
                      <Grid item xs={12} md={4}>
                        <TextField
                          type="number"
                          label="Rejoin After Overdue Cycle"
                          value={formData.rejoinAfterOverdueCycle}
                          onChange={(event) =>
                            updateField("rejoinAfterOverdueCycle", Number(event.target.value))
                          }
                          fullWidth
                        />
                      </Grid>
                      <Grid item xs={12} md={8}>
                        <FormControl fullWidth>
                          <InputLabel>Rejoin Overdue Charge</InputLabel>
                          <Select
                            label="Rejoin Overdue Charge"
                            value={formData.rejoinOverdueChargeMode}
                            onChange={(event) =>
                              updateField(
                                "rejoinOverdueChargeMode",
                                normalizeChargeMode(event.target.value, defaultForm.rejoinOverdueChargeMode)
                              )
                            }
                          >
                            {OVERDUE_CHARGE_MODES.map((mode) => (
                              <MenuItem key={mode} value={mode}>
                                {OVERDUE_CHARGE_MODE_LABELS[mode]}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Grid>
                      <Grid item xs={12}>
                        <Typography variant="body2" color="text.secondary">
                          Rejoin cycle should be greater than renew cycle.
                        </Typography>
                      </Grid>
                    </Grid>
                  </Stack>
                </Paper>

                <Divider />

                <Paper variant="outlined" sx={{ p: 1.75 }}>
                  <Stack spacing={1.5}>
                    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1}>
                      <Typography variant="h6" fontWeight={700}>
                        General Billing & Attendance
                      </Typography>
                      <Chip size="small" label="Shared Settings" variant="outlined" />
                    </Stack>
                    <Grid container spacing={2} sx={FORM_GRID_SX}>
                      <Grid item xs={12}>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={Boolean(formData.allowAttendanceWhenOverdue)}
                              onChange={(event) =>
                                updateField("allowAttendanceWhenOverdue", event.target.checked)
                              }
                            />
                          }
                          label="Allow attendance when payment is overdue"
                        />
                      </Grid>
                      <Grid item xs={12} md={4}>
                        <TextField
                          type="number"
                          label="Membership Grace (Days)"
                          value={formData.gracePeriodDays}
                          onChange={(event) => updateField("gracePeriodDays", Number(event.target.value))}
                          fullWidth
                        />
                      </Grid>
                      <Grid item xs={12} md={4}>
                        <TextField
                          type="number"
                          label="Attendance Inactive After (Days)"
                          value={formData.attendanceInactiveAfterDays}
                          onChange={(event) =>
                            updateField("attendanceInactiveAfterDays", Number(event.target.value))
                          }
                          fullWidth
                        />
                      </Grid>
                      <Grid item xs={12} md={4}>
                        <TextField
                          type="number"
                          label="Attendance Dormant After (Days)"
                          value={formData.attendanceDormantAfterDays}
                          onChange={(event) =>
                            updateField("attendanceDormantAfterDays", Number(event.target.value))
                          }
                          fullWidth
                        />
                      </Grid>
                    </Grid>
                  </Stack>
                </Paper>
              </>
            )}
          </Stack>
        </Paper>
      </Stack>
    </>
  );
}

export default BillingPolicyPage;

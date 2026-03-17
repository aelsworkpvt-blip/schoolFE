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
  Snackbar,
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
  CHARGE_NONE: "Do not charge overdue cycles",
 // CHARGE_PRESENT_ONLY: "Charge only overdue cycles with attendance",
  CHARGE_ALL: "Charge all overdue cycles",
};
const DURATION_ROWS = ["WEEKLY", "MONTHLY", "QUARTERLY", "ANNUAL", "CUSTOM"];

const defaultDurationPolicy = {
  WEEKLY: { gracePeriodDays: 2, renewAfterOverdueCycle: 1, rejoinAfterOverdueCycle: 2 },
  MONTHLY: { gracePeriodDays: 7, renewAfterOverdueCycle: 1, rejoinAfterOverdueCycle: 2 },
  QUARTERLY: { gracePeriodDays: 15, renewAfterOverdueCycle: 1, rejoinAfterOverdueCycle: 2 },
  ANNUAL: { gracePeriodDays: 30, renewAfterOverdueCycle: 1, rejoinAfterOverdueCycle: 2 },
  CUSTOM: { gracePeriodDays: 7, renewAfterOverdueCycle: 1, rejoinAfterOverdueCycle: 2 },
};

const defaultForm = {
  renewAfterOverdueCycle: 1,
  rejoinAfterOverdueCycle: 2,
  gracePeriodDays: 7,
  renewOverdueChargeMode: "CHARGE_ALL",
  rejoinOverdueChargeMode: "CHARGE_ALL",
  chargeAdmissionFeeOnRejoin: false,
  rejoinAdmissionFee: 0,
  allowAttendanceWhenOverdue: false,
  attendanceInactiveAfterDays: 7,
  attendanceDormantAfterDays: 30,
  durationPolicy: defaultDurationPolicy,
};
const FORM_GRID_SX = { width: "100%", m: 0 };

function resolveGymId(user) {
  return user?.gymId || user?.gym?.id || user?.tenantId || user?.tenant?.id || "";
}

function asNonNegativeInt(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(0, Math.floor(parsed));
}

function asMinInt(value, minValue, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(minValue, Math.floor(parsed));
}

function asNonNegativeNumber(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(0, parsed);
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

function sanitizeGlobalDefaults(values) {
  const renewAfterOverdueCycle = asMinInt(
    values?.renewAfterOverdueCycle,
    1,
    defaultForm.renewAfterOverdueCycle
  );
  const rejoinAfterOverdueCycle = Math.max(
    renewAfterOverdueCycle + 1,
    asMinInt(values?.rejoinAfterOverdueCycle, 1, defaultForm.rejoinAfterOverdueCycle)
  );
  const gracePeriodDays = asNonNegativeInt(values?.gracePeriodDays, defaultForm.gracePeriodDays);
  return {
    renewAfterOverdueCycle,
    rejoinAfterOverdueCycle,
    gracePeriodDays,
  };
}

function buildDurationPolicy(rawPolicy = {}, fallbackGlobal = {}) {
  const normalized = {};
  for (const duration of DURATION_ROWS) {
    const rawEntry = rawPolicy?.[duration] || {};
    const fallbackEntry = defaultDurationPolicy[duration];
    const renewFallback = asMinInt(
      fallbackGlobal?.renewAfterOverdueCycle,
      1,
      fallbackEntry.renewAfterOverdueCycle
    );
    const rejoinFallback = Math.max(
      renewFallback + 1,
      asMinInt(
        fallbackGlobal?.rejoinAfterOverdueCycle,
        1,
        fallbackEntry.rejoinAfterOverdueCycle
      )
    );
    const renewAfterOverdueCycle = asMinInt(
      rawEntry?.renewAfterOverdueCycle,
      1,
      renewFallback
    );
    const rejoinAfterOverdueCycle = Math.max(
      renewAfterOverdueCycle + 1,
      asMinInt(rawEntry?.rejoinAfterOverdueCycle, 1, rejoinFallback)
    );
    normalized[duration] = {
      gracePeriodDays: asNonNegativeInt(
        rawEntry?.gracePeriodDays,
        fallbackGlobal?.gracePeriodDays ?? fallbackEntry.gracePeriodDays
      ),
      renewAfterOverdueCycle,
      rejoinAfterOverdueCycle,
    };
  }
  return normalized;
}

function BillingPolicyPage() {
  const { user } = useAuth();
  const gymId = useMemo(() => resolveGymId(user), [user]);
  const [formData, setFormData] = useState(defaultForm);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const globalDefaults = useMemo(
    () =>
      sanitizeGlobalDefaults({
        renewAfterOverdueCycle: formData.renewAfterOverdueCycle,
        rejoinAfterOverdueCycle: formData.rejoinAfterOverdueCycle,
        gracePeriodDays: formData.gracePeriodDays,
      }),
    [formData.renewAfterOverdueCycle, formData.rejoinAfterOverdueCycle, formData.gracePeriodDays]
  );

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

        const parsedGlobal = sanitizeGlobalDefaults({
          renewAfterOverdueCycle: data.renewAfterOverdueCycle,
          rejoinAfterOverdueCycle: data.rejoinAfterOverdueCycle,
          gracePeriodDays: data.gracePeriodDays ?? data.membershipGraceDays,
        });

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
          renewAfterOverdueCycle: parsedGlobal.renewAfterOverdueCycle,
          rejoinAfterOverdueCycle: parsedGlobal.rejoinAfterOverdueCycle,
          gracePeriodDays: parsedGlobal.gracePeriodDays,
          renewOverdueChargeMode,
          rejoinOverdueChargeMode,
          chargeAdmissionFeeOnRejoin: Boolean(
            data.chargeAdmissionFeeOnRejoin ?? defaultForm.chargeAdmissionFeeOnRejoin
          ),
          rejoinAdmissionFee: asNonNegativeNumber(
            data.rejoinAdmissionFee,
            defaultForm.rejoinAdmissionFee
          ),
          allowAttendanceWhenOverdue: Boolean(
            data.allowAttendanceWhenOverdue ?? defaultForm.allowAttendanceWhenOverdue
          ),
          attendanceInactiveAfterDays: asMinInt(
            data.attendanceInactiveAfterDays ?? data.inactiveAfterDays,
            1,
            defaultForm.attendanceInactiveAfterDays
          ),
          attendanceDormantAfterDays: asMinInt(
            data.attendanceDormantAfterDays ?? data.dormantAfterDays,
            1,
            defaultForm.attendanceDormantAfterDays
          ),
          durationPolicy: buildDurationPolicy(data.durationPolicy || data.durationRules, parsedGlobal),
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

  const updateDurationField = (duration, key, value) => {
    setFormData((prev) => ({
      ...prev,
      durationPolicy: {
        ...prev.durationPolicy,
        [duration]: {
          ...prev.durationPolicy[duration],
          [key]: value,
        },
      },
    }));
  };

  const applyGlobalToDuration = (duration) => {
    setFormData((prev) => ({
      ...prev,
      durationPolicy: {
        ...prev.durationPolicy,
        [duration]: {
          gracePeriodDays: globalDefaults.gracePeriodDays,
          renewAfterOverdueCycle: globalDefaults.renewAfterOverdueCycle,
          rejoinAfterOverdueCycle: globalDefaults.rejoinAfterOverdueCycle,
        },
      },
    }));
  };

  const applyGlobalToAllDurations = () => {
    const nextPolicy = {};
    for (const duration of DURATION_ROWS) {
      nextPolicy[duration] = {
        gracePeriodDays: globalDefaults.gracePeriodDays,
        renewAfterOverdueCycle: globalDefaults.renewAfterOverdueCycle,
        rejoinAfterOverdueCycle: globalDefaults.rejoinAfterOverdueCycle,
      };
    }
    setFormData((prev) => ({
      ...prev,
      durationPolicy: nextPolicy,
    }));
  };

  const handleSave = async () => {
    if (!gymId) {
      setError("Gym ID not found in current user session.");
      return;
    }

    const durationPolicy = {};
    for (const duration of DURATION_ROWS) {
      const rawEntry = formData.durationPolicy?.[duration] || {};
      const gracePeriodDays = asNonNegativeInt(rawEntry.gracePeriodDays, globalDefaults.gracePeriodDays);
      const renewThreshold = asMinInt(rawEntry.renewAfterOverdueCycle, 1, globalDefaults.renewAfterOverdueCycle);
      const rejoinThreshold = asMinInt(rawEntry.rejoinAfterOverdueCycle, 1, globalDefaults.rejoinAfterOverdueCycle);
      if (rejoinThreshold <= renewThreshold) {
        setError(`${duration}: Rejoin cycles must be more than renew cycles.`);
        return;
      }
      durationPolicy[duration] = {
        gracePeriodDays,
        renewAfterOverdueCycle: renewThreshold,
        rejoinAfterOverdueCycle: rejoinThreshold,
      };
    }

    const renewOverdueChargeMode = normalizeChargeMode(
      formData.renewOverdueChargeMode,
      defaultForm.renewOverdueChargeMode
    );
    const rejoinOverdueChargeMode = normalizeChargeMode(
      formData.rejoinOverdueChargeMode,
      defaultForm.rejoinOverdueChargeMode
    );
    const rejoinAdmissionFee = asNonNegativeNumber(
      formData.rejoinAdmissionFee,
      defaultForm.rejoinAdmissionFee
    );
    const inactiveAfterDays = asMinInt(
      formData.attendanceInactiveAfterDays,
      1,
      defaultForm.attendanceInactiveAfterDays
    );
    const dormantAfterDaysRaw = asMinInt(
      formData.attendanceDormantAfterDays,
      1,
      defaultForm.attendanceDormantAfterDays
    );
    const dormantAfterDays = Math.max(dormantAfterDaysRaw, inactiveAfterDays + 1);

    setSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      await updateGymBillingPolicy(gymId, {
        renewAfterOverdueCycle: globalDefaults.renewAfterOverdueCycle,
        rejoinAfterOverdueCycle: globalDefaults.rejoinAfterOverdueCycle,
        gracePeriodDays: globalDefaults.gracePeriodDays,
        renewOverdueChargeMode,
        rejoinOverdueChargeMode,
        chargeOverdueOnRenew: renewOverdueChargeMode !== "CHARGE_NONE",
        includeAbsentOverdueOnRenew: renewOverdueChargeMode === "CHARGE_ALL",
        chargeOverdueOnRejoin: rejoinOverdueChargeMode !== "CHARGE_NONE",
        includeAbsentOverdueOnRejoin: rejoinOverdueChargeMode === "CHARGE_ALL",
        chargeAdmissionFeeOnRejoin: Boolean(formData.chargeAdmissionFeeOnRejoin),
        rejoinAdmissionFee,
        allowAttendanceWhenOverdue: Boolean(formData.allowAttendanceWhenOverdue),
        attendanceInactiveAfterDays: inactiveAfterDays,
        attendanceDormantAfterDays: dormantAfterDays,
        durationPolicy,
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
        title="Billing Rules"
        subtitle="Configure cycle-based grace, renew, and rejoin rules for each billing duration."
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
          <Alert severity="warning">Gym details are missing in this login. Please re-login.</Alert>
        ) : null}
        <Alert severity="info">
          Renew and rejoin are cycle-based per duration. Weekly means overdue weeks, monthly means overdue months, quarterly means overdue quarters, annual means overdue years, and custom means overdue custom cycles.
        </Alert>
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
                      Start with default values first. Then change only the duration rows you want.
                    </Typography>
                  </Grid>
                </Grid>

                <Divider />

                <Paper variant="outlined" sx={{ p: 1.75 }}>
                  <Stack spacing={1.5}>
                    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1}>
                      <Typography variant="h6" fontWeight={700}>
                        Default Rules (All Durations)
                      </Typography>
                      <Chip size="small" label="Main Settings" color="primary" variant="outlined" />
                    </Stack>
                    <Grid container spacing={2} sx={FORM_GRID_SX}>
                      <Grid item xs={12} md={4}>
                          <TextField
                            type="number"
                            label="Grace Period (Days)"
                            value={formData.gracePeriodDays}
                            onChange={(event) => updateField("gracePeriodDays", Number(event.target.value))}
                            fullWidth
                            inputProps={{ min: 0, step: 1 }}
                            helperText="Extra days allowed before a cycle becomes overdue."
                          />
                      </Grid>
                      <Grid item xs={12} md={4}>
                          <TextField
                            type="number"
                            label="Renew After Overdue Cycles"
                            value={formData.renewAfterOverdueCycle}
                            onChange={(event) =>
                              updateField("renewAfterOverdueCycle", Number(event.target.value))
                            }
                            fullWidth
                            inputProps={{ min: 1, step: 1 }}
                            helperText="If a member misses this many billing cycles, renewal is required."
                          />
                      </Grid>
                      <Grid item xs={12} md={4}>
                          <TextField
                            type="number"
                            label="Rejoin After Overdue Cycles"
                            value={formData.rejoinAfterOverdueCycle}
                            onChange={(event) =>
                              updateField("rejoinAfterOverdueCycle", Number(event.target.value))
                            }
                            fullWidth
                            inputProps={{ min: 1, step: 1 }}
                            helperText="If a member misses this many billing cycles, rejoin is required."
                          />
                      </Grid>
                      <Grid item xs={12} md={6}>
                        <FormControl fullWidth>
                          <InputLabel>Renew Overdue Charge Mode</InputLabel>
                          <Select
                            label="Renew Overdue Charge Mode"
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
                      <Grid item xs={12} md={6}>
                        <FormControl fullWidth>
                          <InputLabel>Rejoin Overdue Charge Mode</InputLabel>
                          <Select
                            label="Rejoin Overdue Charge Mode"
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
                      <Grid item xs={12} md={6}>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={Boolean(formData.chargeAdmissionFeeOnRejoin)}
                              onChange={(event) =>
                                updateField("chargeAdmissionFeeOnRejoin", event.target.checked)
                              }
                            />
                          }
                          label="Charge admission fee on rejoin"
                        />
                      </Grid>
                      <Grid item xs={12} md={6}>
                        <TextField
                          type="number"
                          label="Rejoin Admission Fee"
                          value={formData.rejoinAdmissionFee}
                          onChange={(event) =>
                            updateField("rejoinAdmissionFee", asNonNegativeNumber(event.target.value, 0))
                          }
                          fullWidth
                          inputProps={{ min: 0, step: 0.01 }}
                          helperText={
                            formData.chargeAdmissionFeeOnRejoin
                              ? "Applied only when a rejoin is processed."
                              : "Stored for later use if rejoin admission fee is enabled."
                          }
                        />
                      </Grid>
                    </Grid>
                  </Stack>
                </Paper>

                <Divider />

                <Paper variant="outlined" sx={{ p: 1.75 }}>
                  <Stack spacing={1.5}>
                    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1}>
                      <Typography variant="h6" fontWeight={700}>
                        Duration Rows (Optional)
                      </Typography>
                      <Button size="small" variant="outlined" onClick={applyGlobalToAllDurations}>
                        Copy Defaults To All
                      </Button>
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      Change a row only if that duration needs different cycle-based rules.
                    </Typography>
                    <Grid container spacing={1.25} sx={FORM_GRID_SX}>
                      <Grid item xs={12}>
                        <Grid container spacing={1} alignItems="center" sx={{ px: 0.5 }}>
                          <Grid item xs={12} md={3}>
                            <Typography variant="caption" color="text.secondary">
                              Duration
                            </Typography>
                          </Grid>
                          <Grid item xs={4} md={3}>
                            <Typography variant="caption" color="text.secondary">
                              Grace Period (Days)
                            </Typography>
                          </Grid>
                          <Grid item xs={4} md={3}>
                            <Typography variant="caption" color="text.secondary">
                              Renew After Overdue Cycles
                            </Typography>
                          </Grid>
                          <Grid item xs={4} md={3}>
                            <Typography variant="caption" color="text.secondary">
                              Rejoin After Overdue Cycles
                            </Typography>
                          </Grid>
                        </Grid>
                      </Grid>
                      {DURATION_ROWS.map((duration) => {
                        const entry = formData.durationPolicy?.[duration] || defaultDurationPolicy[duration];
                        const isUsingDefaults =
                          asNonNegativeInt(entry.gracePeriodDays, globalDefaults.gracePeriodDays) === globalDefaults.gracePeriodDays &&
                          asMinInt(entry.renewAfterOverdueCycle, 1, globalDefaults.renewAfterOverdueCycle) ===
                            globalDefaults.renewAfterOverdueCycle &&
                          asMinInt(entry.rejoinAfterOverdueCycle, 1, globalDefaults.rejoinAfterOverdueCycle) ===
                            globalDefaults.rejoinAfterOverdueCycle;
                        return (
                          <Grid item xs={12} key={duration}>
                            <Paper variant="outlined" sx={{ p: 1.1 }}>
                              <Grid container spacing={1} alignItems="center">
                                <Grid item xs={12} md={3}>
                                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                                    <Typography variant="subtitle2" fontWeight={700}>
                                      {duration}
                                    </Typography>
                                    <Chip
                                      size="small"
                                      label={isUsingDefaults ? "SAME AS DEFAULT" : "CUSTOM"}
                                      color={isUsingDefaults ? "default" : "primary"}
                                      variant={isUsingDefaults ? "outlined" : "filled"}
                                      sx={{ height: 22 }}
                                    />
                                    {!isUsingDefaults ? (
                                      <Button
                                        size="small"
                                        variant="text"
                                        onClick={() => applyGlobalToDuration(duration)}
                                      >
                                        Reset
                                      </Button>
                                    ) : null}
                                  </Stack>
                                </Grid>
                                <Grid item xs={4} md={3}>
                                  <TextField
                                    type="number"
                                    value={entry.gracePeriodDays}
                                    onChange={(event) =>
                                      updateDurationField(duration, "gracePeriodDays", Number(event.target.value))
                                    }
                                    fullWidth
                                    inputProps={{ min: 0, step: 1 }}
                                  />
                                </Grid>
                                <Grid item xs={4} md={3}>
                                  <TextField
                                    type="number"
                                    value={entry.renewAfterOverdueCycle}
                                    onChange={(event) =>
                                      updateDurationField(duration, "renewAfterOverdueCycle", Number(event.target.value))
                                    }
                                    fullWidth
                                    inputProps={{ min: 1, step: 1 }}
                                  />
                                </Grid>
                                <Grid item xs={4} md={3}>
                                  <TextField
                                    type="number"
                                    value={entry.rejoinAfterOverdueCycle}
                                    onChange={(event) =>
                                      updateDurationField(duration, "rejoinAfterOverdueCycle", Number(event.target.value))
                                    }
                                    fullWidth
                                    inputProps={{ min: 1, step: 1 }}
                                  />
                                </Grid>
                              </Grid>
                            </Paper>
                          </Grid>
                        );
                      })}
                    </Grid>
                  </Stack>
                </Paper>

                <Divider />

                <Paper variant="outlined" sx={{ p: 1.75 }}>
                  <Stack spacing={1.5}>
                    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1}>
                      <Typography variant="h6" fontWeight={700}>
                        Attendance Rules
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
                          label="Allow attendance when payment is late"
                        />
                      </Grid>
                      <Grid item xs={12} md={6}>
                        <TextField
                          type="number"
                          label="Attendance Inactive After (Days)"
                          value={formData.attendanceInactiveAfterDays}
                          onChange={(event) =>
                            updateField("attendanceInactiveAfterDays", Number(event.target.value))
                          }
                          fullWidth
                          inputProps={{ min: 1, step: 1 }}
                        />
                      </Grid>
                      <Grid item xs={12} md={6}>
                        <TextField
                          type="number"
                          label="Attendance Dormant After (Days)"
                          value={formData.attendanceDormantAfterDays}
                          onChange={(event) =>
                            updateField("attendanceDormantAfterDays", Number(event.target.value))
                          }
                          fullWidth
                          inputProps={{ min: 1, step: 1 }}
                          helperText="Should be greater than Inactive After."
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
      <Snackbar
        open={Boolean(error)}
        autoHideDuration={5000}
        onClose={() => setError("")}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        sx={{ zIndex: (theme) => theme.zIndex.modal + 20, mt: 1 }}
      >
        <Alert
          onClose={() => setError("")}
          severity="error"
          variant="filled"
          sx={{ width: "100%" }}
        >
          {error}
        </Alert>
      </Snackbar>
      <Snackbar
        open={Boolean(successMessage)}
        autoHideDuration={3500}
        onClose={() => setSuccessMessage("")}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        sx={{ zIndex: (theme) => theme.zIndex.modal + 20, mt: 1 }}
      >
        <Alert
          onClose={() => setSuccessMessage("")}
          severity="success"
          variant="filled"
          sx={{ width: "100%" }}
        >
          {successMessage}
        </Alert>
      </Snackbar>
    </>
  );
}

export default BillingPolicyPage;

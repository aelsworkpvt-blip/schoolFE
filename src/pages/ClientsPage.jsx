import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  Drawer,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormHelperText,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  Add,
  Edit,
  InfoOutlined,
  RemoveRedEye,
  UploadFile,
} from "@mui/icons-material";
import PageHeader from "../components/common/PageHeader";
import ResponsiveDialog from "../components/common/ResponsiveDialog";
import ServerTable from "../components/common/ServerTable";
import ClientImportDialog from "../components/clients/ClientImportDialog";
import useServerTable from "../hooks/useServerTable";
import {
  changeClientProgram,
  createClient,
  getClientById,
  getClientOverview,
  getClients,
  updateClient,
  updateClientStatus,
} from "../api/services/clientService";
import { getPrograms } from "../api/services/programService";
import {
  ATTENDANCE_STATUSES,
  DURATION_TYPES,
  MEMBERSHIP_STATUSES,
  PAYMENT_METHODS,
} from "../api/endpoints";
import { normalizePayment } from "../api/adapters";
import { formatDate, formatCurrency } from "../utils/format";
import { normalizeApiError } from "../api/helpers";
import { useAuth } from "../auth/AuthContext";
import {
  getClientPaymentPreview,
  getClientMembershipStatus,
  getGymBillingPolicy,
  rejoinClient,
  renewClient,
} from "../api/services/membershipService";
import { useSearchParams } from "react-router-dom";

const GENDER_OPTIONS = ["MALE", "FEMALE", "OTHER"];
const DEFAULT_STATUS_POLICY = {
  allowBlockedStatus: true,
};
const CLIENT_LIFECYCLE_STATUSES = ["ACTIVE", "INACTIVE"];
const PAYMENT_SIGNAL_STATUSES = ["PAID", "PENDING", "OVERDUE"];
const MEMBERSHIP_ACTIONS = {
  renew: "RENEW",
  rejoin: "REJOIN",
};
const defaultMembershipActionForm = {
  paymentMethod: "CASH",
  reference: "",
};

const defaultClientForm = {
  fullName: "",
  phoneNumber: "",
  joinDate: "",
  programId: "",
  durationType: "MONTHLY",
  customDurationDays: "",
  whatsappNumber: "",
  email: "",
  gender: "",
  age: "",
  address: "",
  emergencyContact: "",
  notes: "",
  photo: "",
};

function createClientProgramDraft(source = {}) {
  const durationType = normalizeDurationType(source.durationType || source.paymentCycle || "MONTHLY");
  return {
    programId: source.programId || source.packageId || source.program?.id || "",
    durationType,
    customDurationDays:
      durationType === "CUSTOM" ? String(source.customDurationDays || "") : "",
  };
}

function getMembershipStatusColor(value) {
  if (value === "ACTIVE") {
    return "success";
  }
  if (value === "GRACE") {
    return "warning";
  }
  if (value === "EXPIRED") {
    return "error";
  }
  if (value === "FROZEN") {
    return "info";
  }
  if (value === "BLOCKED") {
    return "error";
  }
  if (value === "RENEWAL_REQUIRED") {
    return "error";
  }
  return "default";
}

function getAttendanceStatusColor(value) {
  if (value === "ACTIVE") {
    return "success";
  }
  if (value === "INACTIVE") {
    return "warning";
  }
  if (value === "DORMANT") {
    return "error";
  }
  return "default";
}

function getAccessStatusColor(value) {
  if (value === "ALLOWED") {
    return "success";
  }
  if (value === "BLOCKED") {
    return "error";
  }
  return "default";
}

function getPaymentSignalColor(value) {
  if (value === "PAID") {
    return "success";
  }
  if (value === "OVERDUE") {
    return "error";
  }
  if (value === "PENDING") {
    return "warning";
  }
  return "default";
}

function getPaymentDisplayStatus(payment = {}) {
  return String(payment?.status || "")
    .trim()
    .toUpperCase();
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

function resolveLifecycleStatus(entity = {}, fallback = "") {
  const explicit =
    entity?.clientStatus ||
    entity?.lifecycleStatus ||
    entity?.statusModel?.clientStatus ||
    entity?.statusModel?.lifecycleStatus;
  const normalizedExplicit = String(explicit || "")
    .trim()
    .toUpperCase();
  if (CLIENT_LIFECYCLE_STATUSES.includes(normalizedExplicit)) {
    return normalizedExplicit;
  }
  const rawStatus = String(entity?.status || "")
    .trim()
    .toUpperCase();
  return CLIENT_LIFECYCLE_STATUSES.includes(rawStatus) ? rawStatus : fallback;
}

function resolvePaymentStatus(entity = {}) {
  const explicit = entity?.paymentStatus || entity?.statusModel?.paymentStatus || entity?.financialStatus;
  const normalizedExplicit = String(explicit || "")
    .trim()
    .toUpperCase();
  if (PAYMENT_SIGNAL_STATUSES.includes(normalizedExplicit)) {
    return normalizedExplicit;
  }
  const rawStatus = String(entity?.status || "")
    .trim()
    .toUpperCase();
  return PAYMENT_SIGNAL_STATUSES.includes(rawStatus) ? rawStatus : "";
}

function resolveAccessStatus(entity = {}) {
  const value = entity?.accessStatus || entity?.statusModel?.accessStatus || "";
  return String(value || "")
    .trim()
    .toUpperCase();
}

function resolveAccessReason(entity = {}) {
  return entity?.accessReason || entity?.statusModel?.accessReason || "";
}

function getMembershipActionLabel(action) {
  return action === MEMBERSHIP_ACTIONS.rejoin ? "Rejoin" : "Renew";
}

function getMembershipActionProgressLabel(action) {
  return action === MEMBERSHIP_ACTIONS.rejoin ? "Rejoining..." : "Renewing...";
}

function isMembershipActionAllowed(action, preview) {
  if (!preview) {
    return false;
  }
  return action === MEMBERSHIP_ACTIONS.rejoin ? Boolean(preview.canRejoin) : Boolean(preview.canRenew);
}

function normalizeDurationType(value) {
  const normalized = String(value || "")
    .trim()
    .toUpperCase();
  if (normalized === "YEARLY") {
    return "ANNUAL";
  }
  return DURATION_TYPES.includes(normalized) ? normalized : "MONTHLY";
}

function getProgramAvailableDurations(program) {
  return (
    Array.isArray(program?.availableDurations) && program.availableDurations.length
      ? program.availableDurations
      : program?.durationType
        ? [program.durationType]
        : DURATION_TYPES
  )
    .map((duration) => String(duration || "").toUpperCase())
    .filter((duration, index, source) => DURATION_TYPES.includes(duration) && source.indexOf(duration) === index);
}

function getProgramFeeByDuration(program, durationType) {
  if (!program) {
    return null;
  }
  const normalized = normalizeDurationType(durationType);
  const rawValue =
    normalized === "WEEKLY"
      ? program.weeklyPrice
      : normalized === "MONTHLY"
        ? program.monthlyPrice
        : normalized === "QUARTERLY"
          ? program.quarterlyPrice
          : normalized === "ANNUAL"
            ? program.annualPrice
            : normalized === "CUSTOM"
              ? program.customPrice
              : program.price;
  const parsed = Number(rawValue);
  if (Number.isFinite(parsed) && parsed >= 0) {
    return parsed;
  }
  const fallback = Number(program.price);
  return Number.isFinite(fallback) && fallback >= 0 ? fallback : null;
}

function getProgramAdmissionFee(program) {
  const parsed = Number(program?.admissionFee);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function mergeMembershipData(client = {}, membership = {}) {
  const clientStatus = resolveLifecycleStatus(membership) || resolveLifecycleStatus(client, "ACTIVE");
  const paymentStatus = resolvePaymentStatus(membership) || resolvePaymentStatus(client);
  const membershipState =
    membership.membershipState ||
    membership.statusModel?.membershipState ||
    client.membershipState ||
    client.statusModel?.membershipState ||
    "ACTIVE";
  const membershipStatus =
    membership.membershipStatus ||
    membership.statusModel?.membershipStatus ||
    client.membershipStatus ||
    client.statusModel?.membershipStatus ||
    "";
  const attendanceStatus =
    membership.attendanceStatus ||
    membership.statusModel?.attendanceStatus ||
    client.attendanceStatus ||
    client.statusModel?.attendanceStatus ||
    "";
  const accessStatus = resolveAccessStatus(membership) || resolveAccessStatus(client);
  const accessReason =
    resolveAccessReason(membership) || resolveAccessReason(client);
  const durationType =
    membership.durationType ||
    client.durationType ||
    client.paymentCycle ||
    membership.policyApplied?.durationType ||
    client.policyApplied?.durationType ||
    "MONTHLY";
  const merged = {
    ...client,
    status: clientStatus,
    clientStatus,
    lifecycleStatus: clientStatus,
    membershipState,
    paymentStatus,
    durationType,
    paymentCycle: durationType,
    customDurationDays:
      membership.customDurationDays ?? client.customDurationDays ?? null,
    membershipStatus,
    attendanceStatus,
    accessStatus,
    accessReason,
    lastAttendanceDate: membership.lastAttendanceDate || client.lastAttendanceDate || "",
    paymentDate: membership.paymentDate || client.paymentDate || "",
    dueDate: membership.dueDate || client.dueDate || membership.nextDueDate || client.nextDueDate || "",
    nextDueDate:
      membership.nextDueDate ||
      membership.dueDate ||
      client.nextDueDate ||
      client.dueDate ||
      client.nextPaymentDate ||
      "",
    nextPaymentDate:
      membership.nextPaymentDate ||
      client.nextPaymentDate ||
      membership.nextDueDate ||
      client.nextDueDate ||
      "",
    gracePeriodDays: Number(membership.gracePeriodDays ?? client.gracePeriodDays ?? 0),
    overdueDays: Number(membership.overdueDays ?? client.overdueDays ?? 0),
    overdueCycles: Number(membership.overdueCycles ?? client.overdueCycles ?? 0),
    overdueMonths: Number(membership.overdueMonths ?? client.overdueMonths ?? 0),
    totalOutstanding: Number(membership.totalOutstanding ?? client.totalOutstanding ?? 0),
    attendanceAllowed: membership.attendanceAllowed ?? client.attendanceAllowed,
    canPay: membership.canPay ?? client.canPay,
    canRenew: membership.canRenew ?? client.canRenew,
    canRejoin: membership.canRejoin ?? client.canRejoin,
    actionReason: membership.actionReason ?? client.actionReason ?? "",
    statusReason: membership.reason || membership.statusReason || client.statusReason || "",
    reason: membership.reason || membership.statusReason || client.statusReason || "",
    policyApplied: membership.policyApplied || client.policyApplied || "",
    absentMonths: Number(membership.absentMonths ?? client.absentMonths ?? 0),
    statusModel: {
      ...(client.statusModel || {}),
      ...(membership.statusModel || {}),
      clientStatus,
      lifecycleStatus: clientStatus,
      membershipState,
      membershipStatus,
      attendanceStatus,
      paymentStatus,
      accessStatus,
      accessReason,
    },
  };

  return merged;
}

function mergeDefinedValues(base = {}, patch = {}) {
  const next = { ...base };
  Object.entries(patch || {}).forEach(([key, value]) => {
    if (value !== undefined) {
      next[key] = value;
    }
  });
  return next;
}

function resolveGymId(user) {
  return user?.gymId || user?.gym?.id || user?.tenantId || user?.tenant?.id || "";
}

function ClientFormDialog({
  open,
  onClose,
  onSubmit,
  form,
  setForm,
  errors,
  setErrors,
  programs,
  isEditing,
  editingProgramSnapshot,
  submitting,
}) {
  const updateField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!prev[name]) {
        return prev;
      }
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };
  const selectedProgram = programs.find((program) => String(program.id) === String(form.programId));
  const availableDurations = getProgramAvailableDurations(selectedProgram);
  const selectedDuration = String(form.durationType || "").toUpperCase();
  const billingDuration = availableDurations.includes(selectedDuration)
    ? selectedDuration
    : availableDurations[0] || "MONTHLY";
  const programFee = getProgramFeeByDuration(selectedProgram, billingDuration);
  const admissionFee = getProgramAdmissionFee(selectedProgram);
  const admissionTotal = programFee === null ? null : programFee + admissionFee;
  const showCustomDuration = selectedDuration === "CUSTOM";
  const customDurationValue = Number(form.customDurationDays);
  const customDurationInvalid =
    showCustomDuration &&
    (!Number.isInteger(customDurationValue) || customDurationValue <= 0 || customDurationValue > 3650);
  const customDurationHasError =
    Boolean(errors.customDurationDays) ||
    (String(form.customDurationDays || "").trim() !== "" && customDurationInvalid);
  const customDurationHelperText = errors.customDurationDays
    ? errors.customDurationDays
    : customDurationInvalid
      ? "Enter a valid custom duration between 1 and 3650 days."
      : "Required for custom duration.";
  const existingScheduledProgramChange = form.scheduledProgramChange || null;
  const hasPendingProgramSelectionChange =
    Boolean(isEditing && editingProgramSnapshot) &&
    (String(form.programId || "") !== String(editingProgramSnapshot?.programId || "") ||
      String(selectedDuration || "MONTHLY") !== String(editingProgramSnapshot?.durationType || "MONTHLY") ||
      String(showCustomDuration ? form.customDurationDays || "" : "") !==
        String(editingProgramSnapshot?.customDurationDays || ""));
  const programChangeChipProgramName = hasPendingProgramSelectionChange
    ? selectedProgram?.name || "-"
    : existingScheduledProgramChange?.packageName || existingScheduledProgramChange?.programName || "-";
  const programChangeChipDuration = hasPendingProgramSelectionChange
    ? selectedDuration
    : existingScheduledProgramChange?.durationType || "-";
  const showProgramChangeChip = hasPendingProgramSelectionChange || Boolean(existingScheduledProgramChange);

  return (
    <ResponsiveDialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{isEditing ? "Edit Client" : "Add Client"}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2} mt={0}>
          {isEditing ? (
            <Grid item xs={12}>
              <Alert severity="info">
                Program and duration changes are scheduled from the next billing cycle. The current
                cycle remains unchanged.
              </Alert>
            </Grid>
          ) : null}
          <Grid item xs={12} md={6}>
            <TextField
              label="Full Name"
              value={form.fullName}
              onChange={(e) => updateField("fullName", e.target.value)}
              fullWidth
              required
              error={Boolean(errors.fullName)}
              helperText={errors.fullName || ""}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Phone Number"
              value={form.phoneNumber}
              onChange={(e) => updateField("phoneNumber", e.target.value)}
              fullWidth
              required
              error={Boolean(errors.phoneNumber)}
              helperText={errors.phoneNumber || ""}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="WhatsApp Number"
              value={form.whatsappNumber}
              onChange={(e) => updateField("whatsappNumber", e.target.value)}
              fullWidth
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Email"
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
              fullWidth
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              type="date"
              label="Join Date"
              value={form.joinDate}
              onChange={(e) => updateField("joinDate", e.target.value)}
              fullWidth
              InputLabelProps={{ shrink: true }}
              required
              error={Boolean(errors.joinDate)}
              helperText={errors.joinDate || ""}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <Stack spacing={1}>
              <FormControl fullWidth required error={Boolean(errors.programId)}>
                <InputLabel>Program / Package</InputLabel>
                <Select
                  label="Program / Package"
                  value={form.programId}
                  onChange={(event) => {
                    const nextProgramId = event.target.value;
                    const nextProgram = programs.find(
                      (program) => String(program.id) === String(nextProgramId)
                    );
                    const nextDurations = getProgramAvailableDurations(nextProgram);
                    const nextDurationType = nextDurations.includes(selectedDuration)
                      ? selectedDuration
                      : nextDurations[0] || "MONTHLY";
                    setForm((prev) => ({
                      ...prev,
                      programId: nextProgramId,
                      durationType: nextDurationType,
                      customDurationDays:
                        nextDurationType === "CUSTOM" ? prev.customDurationDays : "",
                    }));
                    setErrors((prev) => {
                      if (!prev.programId && !prev.durationType && !prev.customDurationDays) {
                        return prev;
                      }
                      const next = { ...prev };
                      delete next.programId;
                      delete next.durationType;
                      if (nextDurationType !== "CUSTOM") {
                        delete next.customDurationDays;
                      }
                      return next;
                    });
                  }}
                >
                  {programs.map((program) => {
                    const programDurations = getProgramAvailableDurations(program);
                    const displayDuration = programDurations.includes(selectedDuration)
                      ? selectedDuration
                      : programDurations[0] || "MONTHLY";
                    const displayFee = getProgramFeeByDuration(program, displayDuration);
                    const displayAdmissionFee = getProgramAdmissionFee(program);
                    return (
                      <MenuItem key={program.id} value={program.id}>
                        <Stack spacing={0.2}>
                          <Typography variant="body2" fontWeight={600}>
                            {program.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {displayFee === null
                              ? `Admission ${formatCurrency(displayAdmissionFee)}`
                              : `${formatCurrency(displayFee)} + Admission ${formatCurrency(displayAdmissionFee)}`}
                          </Typography>
                        </Stack>
                      </MenuItem>
                    );
                  })}
                </Select>
                {errors.programId ? <FormHelperText>{errors.programId}</FormHelperText> : null}
              </FormControl>
              {showProgramChangeChip ? (
                <ProgramChangeInfoChip
                  programName={programChangeChipProgramName}
                  durationType={programChangeChipDuration}
                  label="Program change pending"
                  effectiveFrom={existingScheduledProgramChange?.effectiveFrom}
                />
              ) : null}
            </Stack>
          </Grid>
          <Grid item xs={12} md={6}>
            <FormControl fullWidth required error={Boolean(errors.durationType)}>
              <InputLabel>Duration</InputLabel>
              <Select
                label="Duration"
                value={form.durationType}
                onChange={(event) => {
                  const nextDuration = event.target.value;
                  setForm((prev) => ({
                    ...prev,
                    durationType: nextDuration,
                    customDurationDays: nextDuration === "CUSTOM" ? prev.customDurationDays : "",
                  }));
                  setErrors((prev) => {
                    if (!prev.durationType && !prev.customDurationDays) {
                      return prev;
                    }
                    const next = { ...prev };
                    delete next.durationType;
                    if (nextDuration !== "CUSTOM") {
                      delete next.customDurationDays;
                    }
                    return next;
                  });
                }}
              >
                {availableDurations.map((duration) => (
                  <MenuItem key={duration} value={duration}>
                    {duration}
                  </MenuItem>
                ))}
              </Select>
              {errors.durationType ? <FormHelperText>{errors.durationType}</FormHelperText> : null}
            </FormControl>
          </Grid>
          {showCustomDuration ? (
            <Grid item xs={12} md={6}>
              <TextField
                type="number"
                label="Custom Duration Days"
                value={form.customDurationDays}
                onChange={(event) => updateField("customDurationDays", event.target.value)}
                fullWidth
                required
                error={customDurationHasError}
                helperText={customDurationHelperText}
                inputProps={{ min: 1, max: 3650, step: 1 }}
              />
            </Grid>
          ) : (
            <Grid item xs={12} md={6}>
              <TextField
                label="Billing Cycle"
                value="First billing cycle will be auto-created by backend."
                fullWidth
                InputProps={{ readOnly: true }}
              />
            </Grid>
          )}
          <Grid item xs={12} md={6}>
            <TextField
              label="Joining Fee"
              value={admissionTotal === null ? "-" : formatCurrency(admissionTotal)}
              fullWidth
              InputProps={{ readOnly: true }}
              helperText={
                programFee === null
                  ? "Select a program and duration to see joining fee."
                  : `${formatCurrency(programFee)} + ${formatCurrency(admissionFee)}`
              }
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Regular Fee"
              value={programFee === null ? "-" : formatCurrency(programFee)}
              fullWidth
              InputProps={{ readOnly: true }}
              helperText="From next cycle onward"
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <FormControl fullWidth>
              <InputLabel>Gender</InputLabel>
              <Select
                label="Gender"
                value={form.gender}
                onChange={(e) => updateField("gender", e.target.value)}
              >
                {GENDER_OPTIONS.map((gender) => (
                  <MenuItem key={gender} value={gender}>
                    {gender}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={4}>
            <TextField
              label="Age"
              type="number"
              value={form.age}
              onChange={(e) => updateField("age", e.target.value)}
              fullWidth
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <TextField
              label="Emergency Contact"
              value={form.emergencyContact}
              onChange={(e) => updateField("emergencyContact", e.target.value)}
              fullWidth
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              label="Address"
              value={form.address}
              onChange={(e) => updateField("address", e.target.value)}
              fullWidth
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              label="Photo URL"
              value={form.photo}
              onChange={(e) => updateField("photo", e.target.value)}
              fullWidth
            />
          </Grid>
	          <Grid item xs={12}>
	            <TextField
	              label="Notes"
	              value={form.notes}
	              onChange={(e) => updateField("notes", e.target.value)}
	              fullWidth
	            />
	          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={onSubmit} disabled={submitting}>
          {submitting ? "Saving..." : isEditing ? "Update Client" : "Create Client"}
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}

function getClientInitials(value) {
  const tokens = String(value || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!tokens.length) {
    return "?";
  }
  return tokens
    .slice(0, 2)
    .map((token) => token[0]?.toUpperCase() || "")
    .join("");
}

function isEmptyDetailValue(value) {
  return value === undefined || value === null || value === "";
}

function DetailField({ label, value, children, emphasis = "default", preserveWhitespace = false }) {
  const resolvedValue = isEmptyDetailValue(value) ? "-" : value;
  const isEmpty = !children && resolvedValue === "-";
  const color =
    emphasis === "critical" && !isEmpty
      ? "error.main"
      : isEmpty
        ? "text.disabled"
        : "text.primary";

  return (
    <Stack spacing={0.45} sx={{ minWidth: 0 }}>
      <Typography
        variant="caption"
        sx={{
          color: "text.secondary",
          fontWeight: 700,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
        }}
      >
        {label}
      </Typography>
      {children || (
        <Typography
          variant={emphasis === "strong" || emphasis === "critical" ? "subtitle1" : "body1"}
          fontWeight={emphasis === "strong" || emphasis === "critical" ? 700 : 500}
          color={color}
          sx={{
            wordBreak: "break-word",
            whiteSpace: preserveWhitespace ? "pre-wrap" : "normal",
          }}
        >
          {resolvedValue}
        </Typography>
      )}
    </Stack>
  );
}

function DetailSection({ title, description, children, sx = {} }) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 2, md: 2.5 },
        borderRadius: 3,
        height: "100%",
        backgroundColor: "background.paper",
        ...sx,
      }}
    >
      <Stack spacing={2}>
        <Box>
          <Typography variant="subtitle1" fontWeight={700}>
            {title}
          </Typography>
          {description ? (
            <Typography variant="body2" color="text.secondary">
              {description}
            </Typography>
          ) : null}
        </Box>
        {children}
      </Stack>
    </Paper>
  );
}

function SummaryMetric({ label, value, tone = "default" }) {
  const theme = useTheme();
  const toneStyles =
    tone === "critical"
      ? {
          backgroundColor:
            theme.palette.mode === "dark" ? "rgba(244, 67, 54, 0.16)" : "rgba(244, 67, 54, 0.08)",
          valueColor: "error.main",
        }
      : tone === "accent"
        ? {
            backgroundColor:
              theme.palette.mode === "dark" ? "rgba(25, 118, 210, 0.18)" : "rgba(25, 118, 210, 0.08)",
            valueColor: "primary.main",
          }
        : {
            backgroundColor:
              theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.05)" : "rgba(15, 23, 42, 0.03)",
            valueColor: "text.primary",
          };

  return (
    <Box
      sx={{
        p: 1.5,
        borderRadius: 2.5,
        border: "1px solid",
        borderColor: "divider",
        backgroundColor: toneStyles.backgroundColor,
        height: "100%",
      }}
    >
      <Stack spacing={0.5}>
        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          {label}
        </Typography>
        <Typography variant="subtitle1" fontWeight={700} color={toneStyles.valueColor} sx={{ wordBreak: "break-word" }}>
          {isEmptyDetailValue(value) ? "-" : value}
        </Typography>
      </Stack>
    </Box>
  );
}

function ProgramChangeInfoChip({
  programName,
  durationType,
  label = "Change Scheduled",
  iconOnly = false,
  effectiveFrom = "",
}) {
  if (!programName && !durationType) {
    return null;
  }

  const tooltipTitle = (
    <Stack spacing={0.25} sx={{ py: 0.25 }}>
      <Typography variant="caption" sx={{ color: "common.white", fontWeight: 700 }}>
        {label}
      </Typography>
      <Typography variant="caption" sx={{ color: "common.white" }}>
        Program selected: {programName || "-"}
      </Typography>
      <Typography variant="caption" sx={{ color: "common.white" }}>
        Duration: {formatLabel(durationType, "-")}
      </Typography>
      {effectiveFrom ? (
        <Typography variant="caption" sx={{ color: "common.white" }}>
          Effective from: {formatDate(effectiveFrom)}
        </Typography>
      ) : null}
    </Stack>
  );

  return (
    <Tooltip arrow placement="top" title={tooltipTitle}>
      {iconOnly ? (
        <Box
          component="span"
          sx={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            color: "warning.main",
            cursor: "help",
            lineHeight: 0,
          }}
        >
          <InfoOutlined sx={{ fontSize: 16 }} />
        </Box>
      ) : (
        <Chip
          size="small"
          icon={<InfoOutlined sx={{ fontSize: 15 }} />}
          label={label}
          color="warning"
          variant="outlined"
          sx={{
            height: 24,
            "& .MuiChip-label": {
              px: 1,
              fontSize: "0.7rem",
              fontWeight: 700,
            },
          }}
        />
      )}
    </Tooltip>
  );
}

function ClientDetailsDialog({
  open,
  onClose,
  client,
  programs,
  paymentRows,
  loadingPayments,
  loadingClientDetails,
  loadingMembershipEligibility,
  paymentsError,
  onEdit,
  onToggleStatus,
  togglingStatus,
  canBlockClient,
  onOpenMembershipAction,
  membershipActionBusy,
}) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const clientLifecycleStatus = resolveLifecycleStatus(client, "ACTIVE");
  const effectiveMembershipStatus = client?.membershipStatus || "UNKNOWN";
  const accessStatus = resolveAccessStatus(client);
  const accessReason = resolveAccessReason(client);
  const canRenew = Boolean(client?.canRenew);
  const canRejoin = Boolean(client?.canRejoin);
  const actionReason = client?.actionReason || "";
  const selectedProgram = programs.find(
    (program) => String(program.id) === String(client?.programId || client?.program?.id || "")
  );
  const clientDuration = normalizeDurationType(client?.durationType || client?.paymentCycle || "MONTHLY");
  const clientProgramFee = getProgramFeeByDuration(selectedProgram, clientDuration);
  const clientAdmissionFee = getProgramAdmissionFee(selectedProgram);
  const clientJoiningFee = clientProgramFee === null ? null : clientProgramFee + clientAdmissionFee;
  const programName = client?.program?.name || client?.programName || "-";
  const durationLabel = client?.durationType || client?.paymentCycle || "-";
  const scheduledProgramChange = client?.scheduledProgramChange || null;
  const scheduledProgramName =
    scheduledProgramChange?.packageName || scheduledProgramChange?.programName || "-";
  const phoneValue = client?.phoneNumber || client?.phone || "";
  const outstandingAmount = Number(client?.totalOutstanding || 0);
  const drawerScrollbarSx =
    theme.palette.mode === "dark"
      ? {
          scrollbarWidth: "thin",
          scrollbarColor: "rgba(151, 163, 189, 0.42) rgba(255, 255, 255, 0.05)",
          "&::-webkit-scrollbar": {
            width: 10,
            height: 10,
          },
          "&::-webkit-scrollbar-track": {
            backgroundColor: "rgba(255, 255, 255, 0.05)",
            borderRadius: 999,
          },
          "&::-webkit-scrollbar-thumb": {
            backgroundColor: "rgba(151, 163, 189, 0.42)",
            borderRadius: 999,
            border: "2px solid rgba(29, 39, 56, 0.92)",
          },
          "&::-webkit-scrollbar-thumb:hover": {
            backgroundColor: "rgba(192, 202, 229, 0.52)",
          },
        }
      : {
          scrollbarWidth: "thin",
          scrollbarColor: "rgba(122, 102, 255, 0.28) rgba(122, 102, 255, 0.08)",
          "&::-webkit-scrollbar": {
            width: 10,
            height: 10,
          },
          "&::-webkit-scrollbar-track": {
            backgroundColor: "rgba(122, 102, 255, 0.08)",
            borderRadius: 999,
          },
          "&::-webkit-scrollbar-thumb": {
            backgroundColor: "rgba(122, 102, 255, 0.28)",
            borderRadius: 999,
            border: "2px solid rgba(244, 246, 255, 0.98)",
          },
          "&::-webkit-scrollbar-thumb:hover": {
            backgroundColor: "rgba(122, 102, 255, 0.42)",
          },
        };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: "100%", md: 1400 },
          maxWidth: "100vw",
          display: "flex",
          flexDirection: "column",
          height: "100%",
          overflow: "hidden",
        },
      }}
    >
      <DialogTitle sx={{ pb: 1 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
          <Stack spacing={0.25}>
            <Typography variant="h6" fontWeight={700}>
              Client Details
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Member profile, payment state, and next actions.
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1}> 
            {client ? (
              <Button variant="outlined" startIcon={<Edit />} onClick={() => onEdit(client)}>
                Edit
              </Button>
            ) : null}
            <Button onClick={onClose}>Close</Button>
          </Stack>
        </Stack>
      </DialogTitle>
      <DialogContent
        dividers
        sx={{
          ...drawerScrollbarSx,
          display: "flex",
          flexDirection: "column",
          flex: 1,
          overflowY: { xs: "auto", md: "hidden" },
          pb: isMobile ? 10 : 3,
          minHeight: 0,
        }}
      >
        {!client ? (
          <Typography color="text.secondary">No details available.</Typography>
        ) : (
          <Stack spacing={2.5} sx={{ flex: { md: 1 }, minHeight: 0 }}>
            {loadingClientDetails ? (
              <Typography variant="body2" color="text.secondary">
                Refreshing latest client details...
              </Typography>
            ) : null}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", md: "320px minmax(0, 1fr)" },
                gap: 3,
                alignItems: "start",
                height: { xs: "auto", md: "100%" },
                minHeight: { xs: "auto", md: 0 },
                flex: { md: 1 },
                overflow: { xs: "visible", md: "hidden" },
              }}
            >
              <Stack
                spacing={2}
                sx={{
                  minWidth: 0,
                  position: { md: "sticky" },
                  top: { md: 0 },
                  alignSelf: "start",
                }}
              >
            <Paper
              variant="outlined"
              sx={{
                p: { xs: 2, md: 2.5 },
                borderRadius: 4,
                background:
                  theme.palette.mode === "dark"
                    ? "linear-gradient(140deg, rgba(25, 118, 210, 0.18), rgba(21, 101, 192, 0.1) 42%, rgba(18, 18, 18, 0.96))"
                    : "linear-gradient(140deg, rgba(25, 118, 210, 0.08), rgba(46, 125, 50, 0.05) 44%, rgba(255, 255, 255, 0.98))",
              }}
            >
              <Stack spacing={2.5}>
                <Stack spacing={2}>
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <Avatar
                      src={client.photo || undefined}
                      sx={{
                        width: { xs: 56, md: 64 },
                        height: { xs: 56, md: 64 },
                        bgcolor: "primary.main",
                        color: "primary.contrastText",
                        fontWeight: 700,
                      }}
                    >
                      {getClientInitials(client.fullName || client.memberCode)}
                    </Avatar>
                    <Stack spacing={0.5}>
                      <Typography variant={isMobile ? "h5" : "h4"} fontWeight={800}>
                        {client.fullName || "-"}
                      </Typography>
                      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                        <Chip size="small" variant="outlined" label={`Member Code: ${client.memberCode || "-"}`} />
                      </Stack>
                    </Stack>
                  </Stack>
                </Stack>

                <Grid container spacing={1.5}>
                  <Grid item xs={12} sm={6} md={12}>
                    <SummaryMetric label="Next Payment" value={formatDate(client.nextPaymentDate)} tone="accent" />
                  </Grid>
                  <Grid item xs={12} sm={6} md={12}>
                    <SummaryMetric
                      label="Outstanding"
                      value={formatCurrency(outstandingAmount)}
                      tone={outstandingAmount > 0 ? "critical" : "default"}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6} md={12}>
                    <SummaryMetric label="Program" value={programName} />
                  </Grid>
                  <Grid item xs={12} sm={6} md={12}>
                    <SummaryMetric label="Duration" value={durationLabel} />
                  </Grid>
                </Grid>
                {scheduledProgramChange ? (
                  <ProgramChangeInfoChip
                    programName={scheduledProgramName}
                    durationType={scheduledProgramChange.durationType}
                    label="Program change pending"
                    effectiveFrom={scheduledProgramChange.effectiveFrom}
                  />
                ) : null}
              </Stack>
            </Paper>
            <Paper variant="outlined" sx={{ p: { xs: 2, md: 2.25 }, borderRadius: 3 }}>
              <Stack spacing={1.5}>
                <Box sx={{ minHeight: 24 }}>
                  {loadingMembershipEligibility ? (
                    <Typography variant="body2" color="text.secondary">
                      Checking renew/rejoin eligibility...
                    </Typography>
                  ) : actionReason ? (
                    <Typography variant="body2" color="text.secondary">
                      Current action status: {formatLabel(actionReason)}
                    </Typography>
                  ) : null}
                </Box>

                <Stack spacing={1} useFlexGap>
                  <Button
                    variant="contained"
                    size="medium"
                    disabled={membershipActionBusy || loadingMembershipEligibility || !canRenew}
                    onClick={() => onOpenMembershipAction(MEMBERSHIP_ACTIONS.renew, client)}
                    sx={{
                      minWidth: 132,
                      "&.Mui-disabled": {
                        background: theme.palette.action.disabledBackground,
                        backgroundImage: "none",
                        color: theme.palette.text.disabled,
                      },
                    }}
                  >
                    Renew
                  </Button>
                  <Button
                    variant="outlined"
                    color="secondary"
                    size="medium"
                    disabled={membershipActionBusy || loadingMembershipEligibility || !canRejoin}
                    onClick={() => onOpenMembershipAction(MEMBERSHIP_ACTIONS.rejoin, client)}
                    sx={{
                      minWidth: 132,
                      "&.Mui-disabled": {
                        backgroundColor: theme.palette.action.disabledBackground,
                        color: theme.palette.text.disabled,
                        borderColor: theme.palette.divider,
                      },
                    }}
                  >
                    Rejoin
                  </Button>
                  {canBlockClient ? (
                    <Button
                      variant="outlined"
                      color={clientLifecycleStatus === "ACTIVE" ? "error" : "success"}
                      disabled={togglingStatus}
                      onClick={() => onToggleStatus(client)}
                    >
                      {togglingStatus
                        ? "Updating..."
                        : clientLifecycleStatus === "ACTIVE"
                          ? "Block"
                          : "Unblock"}
                    </Button>
                  ) : null}
                </Stack>
              </Stack>
            </Paper>
              </Stack>
              <Stack
                spacing={2}
                sx={{
                  ...drawerScrollbarSx,
                  minWidth: 0,
                  minHeight: { xs: "auto", md: 0 },
                  height: { xs: "auto", md: "100%" },
                  overflowY: { xs: "visible", md: "auto" },
                  overflowX: "hidden",
                  scrollbarGutter: { md: "stable" },
                  pb: { xs: 2, md: 10 },
                  pr: { xs: 0, md: 2 },
                }}
              >
            <Grid container spacing={2} sx={{ m: 0, width: "100%" }}>
              <Grid item xs={12}>
                <DetailSection title="Membership Info" description="Current access and activity status.">
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={6}>
                      <DetailField label="Program" value={programName} />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField label="Duration" value={durationLabel} />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField label="Join Date" value={formatDate(client.joinDate)} />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField
                        label="Membership Status"
                        children={
                          <Chip
                            size="small"
                            label={effectiveMembershipStatus}
                            color={getMembershipStatusColor(effectiveMembershipStatus)}
                          />
                        }
                      />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField
                        label="Attendance Status"
                        children={
                          <Chip
                            size="small"
                            label={client.attendanceStatus || "UNKNOWN"}
                            color={getAttendanceStatusColor(client.attendanceStatus)}
                          />
                        }
                      />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField
                        label="Access Status"
                        children={<Chip size="small" label={accessStatus || "-"} color={getAccessStatusColor(accessStatus)} />}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField label="Last Attendance" value={formatDate(client.lastAttendanceDate)} />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField label="Access Reason" value={accessReason} />
                    </Grid>
                  </Grid>
                </DetailSection>
              </Grid>
              <Grid item xs={12}>
                <DetailSection title="Financial Info" description="Billing state and balance overview.">
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={6}>
                      <DetailField
                        label="Joining Fee"
                        value={clientJoiningFee === null ? "" : formatCurrency(clientJoiningFee)}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField
                        label="Regular Fee"
                        value={clientProgramFee === null ? "" : formatCurrency(clientProgramFee)}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField label="Next Payment Date" value={formatDate(client.nextPaymentDate)} emphasis="strong" />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField label="Next Due Date" value={formatDate(client.nextDueDate || client.nextPaymentDate)} />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField
                        label="Outstanding"
                        value={formatCurrency(outstandingAmount)}
                        emphasis={outstandingAmount > 0 ? "critical" : "strong"}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField label="Overdue Months" value={client.overdueMonths ?? 0} />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <DetailField
                        label="Payment Signal"
                        children={
                          client.paymentStatus ? (
                            <Chip size="small" label={client.paymentStatus} color={getPaymentSignalColor(client.paymentStatus)} />
                          ) : (
                            <Typography variant="body1" color="text.disabled">
                              -
                            </Typography>
                          )
                        }
                      />
                    </Grid>
                  </Grid>
                </DetailSection>
              </Grid>
              {scheduledProgramChange ? (
                <Grid item xs={12}>
                  <DetailSection
                    title="Scheduled Program Change"
                    description="Upcoming package change that will apply from the next billing cycle."
                  >
                    <Grid container spacing={2}>
                      <Grid item xs={12} sm={6}>
                        <DetailField label="Upcoming Program" value={scheduledProgramName} emphasis="strong" />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <DetailField
                          label="Upcoming Duration"
                          value={scheduledProgramChange.durationType || "-"}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <DetailField label="Status" value={formatLabel(scheduledProgramChange.status, "-")} />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <DetailField label="Mode" value={formatLabel(scheduledProgramChange.mode, "-")} />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <DetailField
                          label="Effective From"
                          value={formatDate(
                            scheduledProgramChange.effectiveFrom ||
                              scheduledProgramChange.nextPaymentDate ||
                              scheduledProgramChange.paymentDate
                          )}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <DetailField
                          label="Upcoming Amount"
                          value={formatCurrency(scheduledProgramChange.amount || 0)}
                        />
                      </Grid>
                    </Grid>
                  </DetailSection>
                </Grid>
              ) : null}
              <Grid item xs={12}>
                <DetailSection title="Contact / Personal Info" description="Reachability and member profile details.">
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={6} md={3}>
                      <DetailField label="Phone" value={phoneValue} />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <DetailField label="WhatsApp Number" value={client.whatsappNumber} />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <DetailField label="Email" value={client.email} />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <DetailField label="Gender" value={client.gender} />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <DetailField
                        label="Age"
                        value={client.age !== "" && client.age !== null && client.age !== undefined ? client.age : ""}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <DetailField label="Emergency Number" value={client.emergencyContact} />
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <DetailField label="Address" value={client.address} />
                    </Grid>
                    <Grid item xs={12}>
                      <DetailField label="Notes" value={client.notes} preserveWhitespace />
                    </Grid>
                  </Grid>
                </DetailSection>
              </Grid>
            </Grid>
            <DetailSection title="Last Paid Payment" description="Most recent successful payment snapshot.">
              {paymentsError ? (
                <Typography color="error.main">{paymentsError}</Typography>
              ) : loadingPayments ? (
                <Typography color="text.secondary">Loading client payments...</Typography>
              ) : paymentRows.length ? (
                <Stack spacing={1}>
                  {paymentRows.map((item) => {
                    const paymentStatus = getPaymentDisplayStatus(item);
                    return (
                      <Paper
                        key={item.id}
                        variant="outlined"
                        sx={{
                          p: 1.5,
                          borderRadius: 2.5,
                          backgroundColor:
                            theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.03)" : "rgba(15, 23, 42, 0.02)",
                        }}
                      >
                        <Grid container spacing={2}>
                          <Grid item xs={12} sm={6} md={3}>
                            <DetailField label="Last Paid Date" value={formatDate(item.paidDate || item.paidAt)} emphasis="strong" />
                          </Grid>
                          <Grid item xs={12} sm={6} md={3}>
                            <DetailField label="Amount" value={formatCurrency(item.amount)} />
                          </Grid>
                          <Grid item xs={12} sm={6} md={3}>
                            <DetailField label="Duration" value={item.durationType || item.paymentCycle || ""} />
                          </Grid>
                          <Grid item xs={12} sm={6} md={3}>
                            <DetailField
                              label="Status"
                              children={
                                <Chip
                                  size="small"
                                  label={formatLabel(paymentStatus, "-")}
                                  color={getPaymentSignalColor(paymentStatus)}
                                />
                              }
                            />
                          </Grid>
                        </Grid>
                      </Paper>
                    );
                  })}
                </Stack>
              ) : (
                <Typography color="text.secondary">No paid payments found for this client.</Typography>
              )}
            </DetailSection>
              </Stack>
            </Box>
          </Stack>
        )}
      </DialogContent>
      <DialogActions
        sx={
          isMobile
            ? {
                position: "sticky",
                bottom: 0,
                zIndex: 2,
                borderTop: "1px solid",
                borderColor: "divider",
                backgroundColor: "background.paper",
                px: 2,
                py: 1.25,
                gap: 1,
                justifyContent: "space-between",
              }
            : {
                borderTop: "1px solid",
                borderColor: "divider",
                px: 3,
                py: 1.75,
                justifyContent: "space-between",
              }
        }
      >
        <Box />
      </DialogActions>
    </Drawer>
  );
}

function MembershipActionDialog({
  open,
  action,
  client,
  preview,
  loadingPreview,
  previewError,
  form,
  setForm,
  errors,
  setErrors,
  submitting,
  onClose,
  onSubmit,
}) {
  const actionLabel = getMembershipActionLabel(action);
  const actionAllowed = isMembershipActionAllowed(action, preview);

  const updateField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!prev[name]) {
        return prev;
      }
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  if (!client || !action) {
    return null;
  }

  return (
    <ResponsiveDialog open={open} onClose={submitting ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{`${actionLabel} Membership`}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Stack spacing={0.75}>
              <Typography variant="subtitle1" fontWeight={700}>
                {client.fullName || "-"}
              </Typography>
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                {client.memberCode ? <Chip size="small" variant="outlined" label={client.memberCode} /> : null}
                {client.membershipStatus ? (
                  <Chip
                    size="small"
                    label={client.membershipStatus}
                    color={getMembershipStatusColor(client.membershipStatus)}
                  />
                ) : null}
                {client.paymentStatus ? (
                  <Chip size="small" label={client.paymentStatus} color={getPaymentSignalColor(client.paymentStatus)} />
                ) : null}
              </Stack>
            </Stack>
          </Paper>

          {previewError ? (
            <Alert severity={preview ? "warning" : "error"}>{previewError}</Alert>
          ) : null}

          {loadingPreview ? (
            <Typography color="text.secondary">Loading payment preview...</Typography>
          ) : preview ? (
            <>
              <Grid container spacing={1.5}>
                <Grid item xs={12} sm={6}>
                  <Typography variant="body2" color="text.secondary">
                    Next Payment Date
                  </Typography>
                  <Typography fontWeight={600}>{formatDate(preview.nextPaymentDate || preview.paymentDate)}</Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="body2" color="text.secondary">
                    Due Date
                  </Typography>
                  <Typography fontWeight={600}>{formatDate(preview.dueDate)}</Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="body2" color="text.secondary">
                    Overdue Cycles
                  </Typography>
                  <Typography>{preview.overdueCycles ?? 0}</Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="body2" color="text.secondary">
                    Chargeable Cycles
                  </Typography>
                  <Typography>{preview.chargeableOverdueCycles ?? 0}</Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="body2" color="text.secondary">
                    Waived Cycles
                  </Typography>
                  <Typography>{preview.waivedOverdueCycles ?? 0}</Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="body2" color="text.secondary">
                    Current Cycle Amount
                  </Typography>
                  <Typography>{formatCurrency(preview.currentCycleAmount || 0)}</Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="body2" color="text.secondary">
                    Overdue Amount
                  </Typography>
                  <Typography>{formatCurrency(preview.overdueAmount || 0)}</Typography>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Typography variant="body2" color="text.secondary">
                    Admission Fee
                  </Typography>
                  <Typography>{formatCurrency(preview.admissionFee || 0)}</Typography>
                </Grid>
              </Grid>

              <Paper
                variant="outlined"
                sx={{
                  p: 1.5,
                  background: "linear-gradient(145deg, rgba(122,102,255,0.06), rgba(82,199,255,0.04) 60%, rgba(255,255,255,0.94))",
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Total Due
                  </Typography>
                  <Typography variant="h6" fontWeight={700}>
                    {formatCurrency(preview.totalDue || 0)}
                  </Typography>
                </Stack>
              </Paper>

              <Alert severity={actionAllowed ? "info" : "warning"}>
                {actionAllowed
                  ? `${actionLabel} will collect the shown amount and create the next pending cycle.`
                  : preview.actionReason
                    ? `${actionLabel} is not allowed right now: ${formatLabel(preview.actionReason)}`
                    : `${actionLabel} is not allowed right now.`}
              </Alert>
            </>
          ) : null}

          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth required error={Boolean(errors.paymentMethod)}>
                <InputLabel>Payment Method</InputLabel>
                <Select
                  label="Payment Method"
                  value={form.paymentMethod}
                  onChange={(event) => updateField("paymentMethod", event.target.value)}
                >
                  {PAYMENT_METHODS.map((method) => (
                    <MenuItem key={method} value={method}>
                      {method}
                    </MenuItem>
                  ))}
                </Select>
                {errors.paymentMethod ? <FormHelperText>{errors.paymentMethod}</FormHelperText> : null}
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Reference"
                value={form.reference}
                onChange={(event) => updateField("reference", event.target.value)}
                fullWidth
              />
            </Grid>
          </Grid>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={onSubmit}
          disabled={submitting || loadingPreview || !preview || !actionAllowed}
        >
          {submitting ? getMembershipActionProgressLabel(action) : actionLabel}
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}

function ClientsPage() {
  const theme = useTheme();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const gymId = resolveGymId(user);
  const [searchInput, setSearchInput] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [formData, setFormData] = useState(defaultClientForm);
  const [formErrors, setFormErrors] = useState({});
  const [editingClientId, setEditingClientId] = useState(null);
  const [editingClientProgramSnapshot, setEditingClientProgramSnapshot] = useState(null);
  const [selectedClient, setSelectedClient] = useState(null);
  const [programs, setPrograms] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [pageError, setPageError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [paymentRows, setPaymentRows] = useState([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [loadingClientDetails, setLoadingClientDetails] = useState(false);
  const [loadingMembershipEligibility, setLoadingMembershipEligibility] = useState(false);
  const [paymentsError, setPaymentsError] = useState("");
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [membershipActionOpen, setMembershipActionOpen] = useState(false);
  const [membershipActionType, setMembershipActionType] = useState("");
  const [membershipActionClient, setMembershipActionClient] = useState(null);
  const [membershipActionPreview, setMembershipActionPreview] = useState(null);
  const [membershipActionPreviewError, setMembershipActionPreviewError] = useState("");
  const [membershipActionLoadingPreview, setMembershipActionLoadingPreview] = useState(false);
  const [membershipActionSubmitting, setMembershipActionSubmitting] = useState(false);
  const [membershipActionForm, setMembershipActionForm] = useState(defaultMembershipActionForm);
  const [membershipActionErrors, setMembershipActionErrors] = useState({});
  const [statusPolicy, setStatusPolicy] = useState(DEFAULT_STATUS_POLICY);
  const detailRequestRef = useRef(0);
  const detailCacheRef = useRef(new Map());
  const membershipActionRequestRef = useRef(0);
  const {
    query,
    rows,
    total,
    loading,
    error,
    setSearch,
    setPage,
    setLimit,
    setFilter,
    toggleSort,
    reload,
  } = useServerTable(getClients, {
    initialQuery: {
      sortBy: "createdAt",
      sortOrder: "desc",
      filters: { membershipStatus: "", attendanceStatus: "", gymId: "" },
    },
  });

  useEffect(() => {
    if (gymId) {
      setFilter("gymId", gymId);
    }
  }, [gymId, setFilter]);

  useEffect(() => {
    if (!gymId) {
      setStatusPolicy(DEFAULT_STATUS_POLICY);
      return;
    }
    let isCurrent = true;
    const loadPolicy = async () => {
      try {
        const data = await getGymBillingPolicy(gymId);
        if (!isCurrent) {
          return;
        }
        setStatusPolicy({
          allowBlockedStatus: data?.allowBlockedStatus ?? data?.enableBlockedStatus ?? true,
        });
      } catch {
        if (isCurrent) {
          setStatusPolicy(DEFAULT_STATUS_POLICY);
        }
      }
    };
    loadPolicy();
    return () => {
      isCurrent = false;
    };
  }, [gymId]);

  useEffect(() => {
    const timeout = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(timeout);
  }, [searchInput, setSearch]);

  useEffect(() => {
    const fetchPrograms = async () => {
      try {
        const result = await getPrograms({
          page: 0,
          limit: 100,
          sortBy: "name",
          sortOrder: "asc",
          filters: { status: "ACTIVE" },
        });
        setPrograms(result.rows || []);
      } catch (err) {
        setPageError(normalizeApiError(err, "Unable to load programs"));
      }
    };
    fetchPrograms();
  }, []);

  const derivedRows = rows.map((row) => mergeMembershipData(row, {}));

  const openAddDialog = () => {
    setEditingClientId(null);
    setEditingClientProgramSnapshot(null);
    setFormData(defaultClientForm);
    setFormErrors({});
    setFormOpen(true);
  };

  const closeFormDialog = () => {
    setFormOpen(false);
    setFormErrors({});
    setEditingClientProgramSnapshot(null);
  };

  const buildOverviewState = (clientId, overview, baseClient = {}) => {
    const nextClient = mergeMembershipData(mergeDefinedValues(baseClient, overview), overview);
    const nextPaymentRows = overview?.latestPaidPayment ? [normalizePayment(overview.latestPaidPayment)] : [];
    updateDetailCache(clientId, { client: nextClient, paymentRows: nextPaymentRows });
    return { nextClient, nextPaymentRows };
  };

  const updateDetailCache = (clientId, patch) => {
    if (!clientId) {
      return null;
    }
    const current = detailCacheRef.current.get(clientId) || {};
    const next = { ...current, ...patch };
    detailCacheRef.current.set(clientId, next);
    return next;
  };

  const closeDetailDialog = () => {
    detailRequestRef.current += 1;
    setDetailOpen(false);
    setLoadingClientDetails(false);
    setLoadingMembershipEligibility(false);
    setLoadingPayments(false);
    setPaymentsError("");
  };

  const closeMembershipActionDialog = (force = false) => {
    const shouldForce = typeof force === "boolean" ? force : false;
    if (membershipActionSubmitting && !shouldForce) {
      return;
    }
    membershipActionRequestRef.current += 1;
    setMembershipActionOpen(false);
    setMembershipActionType("");
    setMembershipActionClient(null);
    setMembershipActionPreview(null);
    setMembershipActionPreviewError("");
    setMembershipActionLoadingPreview(false);
    setMembershipActionForm(defaultMembershipActionForm);
    setMembershipActionErrors({});
  };

  const revalidateClientOverview = async (clientId, fallbackBase, requestId = detailRequestRef.current) => {
    try {
      const overview = await getClientOverview(clientId);
      const cachedBase = detailCacheRef.current.get(clientId)?.client || fallbackBase;
      const { nextClient, nextPaymentRows } = buildOverviewState(clientId, overview, cachedBase);
      if (detailRequestRef.current === requestId) {
        setSelectedClient((prev) => (prev?.id === clientId ? nextClient : prev));
        setPaymentRows(nextPaymentRows);
        setPaymentsError("");
      }
    } catch {
      // Preserve optimistic or returned action state if overview revalidation fails.
    }
  };

  const handleImportCompleted = (result) => {
    if (result?.importedCount) {
      reload();
    }
    if (!result) {
      return;
    }
    if (result.failedCount) {
      setSuccessMessage(
        `Imported ${result.importedCount} of ${result.totalRows} clients. ${result.failedCount} row(s) failed.`
      );
      return;
    }
    setSuccessMessage(`Imported ${result.importedCount} client${result.importedCount === 1 ? "" : "s"} successfully.`);
  };

  const openEditDialog = async (row) => {
    setPageError("");
    try {
      const detail = await getClientById(row.id);
      setEditingClientId(row.id);
      setEditingClientProgramSnapshot(createClientProgramDraft(detail));
      setFormData({
        ...defaultClientForm,
        ...detail,
        programId: detail.programId || detail.program?.id || "",
        durationType: detail.durationType || detail.paymentCycle || "MONTHLY",
        customDurationDays: detail.customDurationDays || "",
        joinDate: detail.joinDate ? String(detail.joinDate).slice(0, 10) : "",
      });
      setFormErrors({});
      setFormOpen(true);
    } catch (err) {
      setPageError(normalizeApiError(err, "Unable to fetch client details"));
    }
  };

  const fetchClientMembershipStatus = async (clientId) => {
    try {
      return await getClientMembershipStatus(clientId);
    } catch {
      return null;
    }
  };

  const openMembershipActionDialog = async (action, client) => {
    if (!client?.id) {
      return;
    }
    const requestId = membershipActionRequestRef.current + 1;
    membershipActionRequestRef.current = requestId;
    setMembershipActionType(action);
    setMembershipActionClient(client);
    setMembershipActionOpen(true);
    setMembershipActionPreview(null);
    setMembershipActionPreviewError("");
    setMembershipActionLoadingPreview(true);
    setMembershipActionForm(defaultMembershipActionForm);
    setMembershipActionErrors({});

    try {
      const preview = await getClientPaymentPreview(client.id, action);
      if (membershipActionRequestRef.current !== requestId) {
        return;
      }
      setMembershipActionPreview(preview);
    } catch (err) {
      if (membershipActionRequestRef.current !== requestId) {
        return;
      }
      setMembershipActionPreviewError(normalizeApiError(err, `Unable to load ${getMembershipActionLabel(action).toLowerCase()} preview`));
    } finally {
      if (membershipActionRequestRef.current === requestId) {
        setMembershipActionLoadingPreview(false);
      }
    }
  };

  const handleMembershipActionSubmit = async () => {
    if (!membershipActionClient?.id || !membershipActionType) {
      return;
    }

    const nextErrors = {};
    if (!membershipActionForm.paymentMethod) {
      nextErrors.paymentMethod = "Payment method is required.";
    }
    setMembershipActionErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const clientId = membershipActionClient.id;
    const detailRequestId = detailRequestRef.current;
    const actionLabel = getMembershipActionLabel(membershipActionType);
    const actionRunner =
      membershipActionType === MEMBERSHIP_ACTIONS.rejoin ? rejoinClient : renewClient;

    setMembershipActionSubmitting(true);
    setPageError("");
    try {
      const result = await actionRunner(clientId, {
        paymentMethod: membershipActionForm.paymentMethod,
        reference: String(membershipActionForm.reference || "").trim() || undefined,
        idempotencyKey: `${membershipActionType}-${clientId}-${Date.now()}`,
      });

      const paidPayment = result?.payment ? normalizePayment(result.payment) : null;
      setSelectedClient((prev) => {
        if (prev?.id !== clientId) {
          return prev;
        }
        const next = mergeMembershipData(
          {
            ...prev,
            status: result?.status?.clientStatus || result?.status?.lifecycleStatus || prev.status,
            clientStatus:
              result?.status?.clientStatus || result?.status?.lifecycleStatus || prev.clientStatus,
            lifecycleStatus:
              result?.status?.clientStatus || result?.status?.lifecycleStatus || prev.lifecycleStatus,
            nextPaymentDate: result?.nextCycle?.nextPaymentDate || prev.nextPaymentDate,
            nextDueDate: result?.nextCycle?.dueDate || prev.nextDueDate,
            dueDate: result?.nextCycle?.dueDate || prev.dueDate,
            paymentDate: result?.nextCycle?.paymentDate || prev.paymentDate,
          },
          result?.status || {}
        );
        updateDetailCache(clientId, {
          client: next,
          ...(paidPayment ? { paymentRows: [paidPayment] } : {}),
        });
        return next;
      });
      if (paidPayment) {
        setPaymentRows([paidPayment]);
      }

      setSuccessMessage(
        result?.idempotentReplay
          ? `${actionLabel} was already processed earlier.`
          : `Client ${actionLabel.toLowerCase()}ed successfully.`
      );
      closeMembershipActionDialog(true);
      reload();
      await revalidateClientOverview(
        clientId,
        detailCacheRef.current.get(clientId)?.client || membershipActionClient,
        detailRequestId
      );
    } catch (err) {
      setMembershipActionPreviewError(normalizeApiError(err, `Unable to ${actionLabel.toLowerCase()} client`));
    } finally {
      setMembershipActionSubmitting(false);
    }
  };

  const openDetailDialog = (row) => {
    if (!row?.id) {
      return;
    }
    const requestId = detailRequestRef.current + 1;
    detailRequestRef.current = requestId;
    const clientId = row.id;
    const cachedDetail = detailCacheRef.current.get(clientId);
    const hasCachedClient = Boolean(cachedDetail?.client);
    const hasCachedPayments = Array.isArray(cachedDetail?.paymentRows);
    const previewBase = hasCachedClient ? mergeDefinedValues(cachedDetail.client, row) : row;
    const previewClient = mergeMembershipData(previewBase, {});

    setPageError("");
    setPaymentsError("");
    setSelectedClient(previewClient);
    setPaymentRows(hasCachedPayments ? cachedDetail.paymentRows : []);
    updateDetailCache(clientId, { client: previewClient });
    setDetailOpen(true);
    setLoadingClientDetails(!hasCachedClient);
    setLoadingMembershipEligibility(true);
    setLoadingPayments(!hasCachedPayments);

    fetchClientMembershipStatus(clientId)
      .then((membership) => {
        if (!membership || detailRequestRef.current !== requestId) {
          return;
        }
        setSelectedClient((prev) => {
          if (prev?.id !== clientId) {
            return prev;
          }
          const next = mergeMembershipData(prev, membership);
          updateDetailCache(clientId, { client: next });
          return next;
        });
      })
      .finally(() => {
        if (detailRequestRef.current === requestId) {
          setLoadingMembershipEligibility(false);
        }
      });

    getClientOverview(clientId)
      .then((overview) => {
        if (detailRequestRef.current !== requestId) {
          return;
        }
        const cachedBase = detailCacheRef.current.get(clientId)?.client || previewClient;
        const { nextClient, nextPaymentRows } = buildOverviewState(clientId, overview, cachedBase);
        setSelectedClient(nextClient);
        setPaymentRows(nextPaymentRows);
        setPaymentsError("");
      })
      .catch((err) => {
        if (detailRequestRef.current !== requestId) {
          return;
        }
        setPageError(normalizeApiError(err, "Unable to load client overview"));
        setPaymentsError(normalizeApiError(err, "Unable to load latest paid payment"));
      })
      .finally(() => {
        if (detailRequestRef.current === requestId) {
          setLoadingClientDetails(false);
          setLoadingPayments(false);
      }
    });
  };

  useEffect(() => {
    const requestedClientId = searchParams.get("clientId");
    if (!requestedClientId) {
      return;
    }

    openDetailDialog({ id: requestedClientId });
    const nextSearchParams = new URLSearchParams(searchParams);
    nextSearchParams.delete("clientId");
    setSearchParams(nextSearchParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleSaveClient = async () => {
    setPageError("");
    setSuccessMessage("");
    const validationErrors = {};
    if (!String(formData.fullName || "").trim()) {
      validationErrors.fullName = "Full Name is required.";
    }
    if (!String(formData.phoneNumber || "").trim()) {
      validationErrors.phoneNumber = "Phone Number is required.";
    }
    if (!formData.joinDate) {
      validationErrors.joinDate = "Join Date is required.";
    }
    if (!formData.programId) {
      validationErrors.programId = "Program / Package is required.";
    }
    if (!formData.durationType) {
      validationErrors.durationType = "Duration is required.";
    }
    const customDurationDays = Number(formData.customDurationDays);
    if (
      formData.durationType === "CUSTOM" &&
      (!Number.isInteger(customDurationDays) || customDurationDays <= 0 || customDurationDays > 3650)
    ) {
      validationErrors.customDurationDays =
        "Custom duration days is required and must be between 1 and 3650.";
    }
    setFormErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setPageError(
        Object.keys(validationErrors).length === 1 && validationErrors.customDurationDays
          ? validationErrors.customDurationDays
          : "Please fill all mandatory fields."
      );
      return;
    }
    setSubmitting(true);
    let profileUpdated = false;
    try {
      const selectedProgram = programs.find(
        (program) => String(program.id) === String(formData.programId || "")
      );
      const normalizedDurationType = String(formData.durationType || "").toUpperCase();
      const nextProgramDraft = {
        programId: formData.programId || "",
        durationType: normalizedDurationType,
        customDurationDays: normalizedDurationType === "CUSTOM" ? String(customDurationDays) : "",
      };
      const hasProgramChange =
        Boolean(editingClientId) &&
        (String(nextProgramDraft.programId || "") !==
          String(editingClientProgramSnapshot?.programId || "") ||
          String(nextProgramDraft.durationType || "MONTHLY") !==
            String(editingClientProgramSnapshot?.durationType || "MONTHLY") ||
          String(nextProgramDraft.customDurationDays || "") !==
            String(editingClientProgramSnapshot?.customDurationDays || ""));
      const payload = {
        ...formData,
        durationType: normalizedDurationType,
        customDurationDays:
          normalizedDurationType === "CUSTOM"
            ? customDurationDays
            : undefined,
        age: formData.age ? Number(formData.age) : undefined,
      };
      if (editingClientId) {
        const {
          programId: _programId,
          packageId: _packageId,
          durationType: _durationType,
          customDurationDays: _customDurationDays,
          paymentCycle: _paymentCycle,
          ...profilePayload
        } = payload;
        const result = await updateClient(editingClientId, profilePayload);
        profileUpdated = true;
        const cachedClient =
          detailCacheRef.current.get(editingClientId)?.client ||
          (selectedClient?.id === editingClientId ? selectedClient : {});
        const optimisticPatch = {
          ...profilePayload,
          age: String(formData.age || "").trim() === "" ? "" : Number(formData.age),
          address: formData.address || "",
          emergencyContact: formData.emergencyContact || "",
          joinDate: formData.joinDate || "",
          whatsappNumber: formData.whatsappNumber || "",
          email: formData.email || "",
          gender: formData.gender || "",
          notes: formData.notes || "",
          photo: formData.photo || "",
          fullName: formData.fullName || "",
          phoneNumber: formData.phoneNumber || "",
        };
        let nextClient = mergeMembershipData(
          mergeDefinedValues(mergeDefinedValues(cachedClient, optimisticPatch), result || {}),
          result || {}
        );
        if (hasProgramChange) {
          const programChangeResult = await changeClientProgram(editingClientId, nextProgramDraft);
          const programClient = programChangeResult?.client || {};
          nextClient = mergeMembershipData(
            mergeDefinedValues(mergeDefinedValues(nextClient, programClient), {
              scheduledProgramChange:
                programChangeResult?.scheduledProgramChange || nextClient?.scheduledProgramChange || null,
            }),
            programClient
          );
        }
        updateDetailCache(editingClientId, { client: nextClient });
        setSelectedClient((prev) => (prev?.id === editingClientId ? nextClient : prev));
        setSuccessMessage(
          hasProgramChange
            ? selectedProgram?.name
              ? `Client updated successfully. ${selectedProgram.name} is scheduled for the next billing cycle.`
              : "Client updated successfully. Program change scheduled for the next billing cycle."
            : "Client updated successfully."
        );
      } else {
        await createClient(payload);
        setSuccessMessage("Client added successfully.");
      }
      closeFormDialog();
      reload();
    } catch (err) {
      setPageError(
        normalizeApiError(
          err,
          profileUpdated
            ? "Client details were saved, but the program change could not be scheduled."
            : "Unable to save client"
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (row) => {
    if (!statusPolicy.allowBlockedStatus) {
      setPageError("Blocked status is disabled in gym policy.");
      return;
    }
    const currentLifecycleStatus = resolveLifecycleStatus(row, "ACTIVE");
    const nextStatus = currentLifecycleStatus === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const detailRequestId = detailRequestRef.current;
    setPageError("");
    setTogglingStatus(true);
    try {
      await updateClientStatus(row.id, nextStatus);
      setSuccessMessage(nextStatus === "INACTIVE" ? "Client blocked." : "Client unblocked.");
      setSelectedClient((prev) => {
        if (prev?.id !== row.id) {
          return prev;
        }
        const next = mergeMembershipData(
          {
            ...prev,
            status: nextStatus,
            clientStatus: nextStatus,
            lifecycleStatus: nextStatus,
            accessStatus: prev?.accessStatus || "",
            accessReason: prev?.accessReason || "",
          },
          {}
        );
        updateDetailCache(row.id, { client: next });
        return next;
      });
      const membership = await fetchClientMembershipStatus(row.id);
      if (membership) {
        setSelectedClient((prev) => {
          if (prev?.id !== row.id) {
            return prev;
          }
          const next = mergeMembershipData(
            { ...prev, status: nextStatus, clientStatus: nextStatus, lifecycleStatus: nextStatus },
            membership
          );
          updateDetailCache(row.id, { client: next });
          return next;
        });
      }
      await revalidateClientOverview(
        row.id,
        detailCacheRef.current.get(row.id)?.client || {
          ...row,
          status: nextStatus,
          clientStatus: nextStatus,
          lifecycleStatus: nextStatus,
        },
        detailRequestId
      );
      reload();
    } catch (err) {
      setPageError(normalizeApiError(err, "Unable to change client status"));
    } finally {
      setTogglingStatus(false);
    }
  };

  const columns = [
      { id: "memberCode", label: "Member Code", minWidth: 140, sortable: true },
      {
        id: "fullName",
        label: "Full Name",
        minWidth: 180,
        sortable: true,
        render: (value, row) => (
          <Button
            variant="text"
            onClick={() => openDetailDialog(row)}
            sx={{
              minWidth: 0,
              px: 0,
              py: 0.2,
              justifyContent: "flex-start",
              textTransform: "none",
              fontWeight: 700,
            }}
          >
            {value || "-"}
          </Button>
        ),
      },
      { id: "phoneNumber", label: "Phone", minWidth: 140 },
      {
        id: "programName",
        label: "Program",
        minWidth: 160,
        render: (_, row) => (
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight={600} noWrap>
              {row.programName || row.program?.name || "-"}
            </Typography>
            {row.scheduledProgramChange ? (
              <ProgramChangeInfoChip
                programName={
                  row.scheduledProgramChange?.packageName || row.scheduledProgramChange?.programName || "-"
                }
                durationType={row.scheduledProgramChange?.durationType}
                label="Program change pending"
                iconOnly
                effectiveFrom={row.scheduledProgramChange?.effectiveFrom}
              />
            ) : null}
          </Stack>
        ),
      },
      {
        id: "durationType",
        label: "Duration",
        minWidth: 120,
        render: (value, row) => value || row.durationType || row.paymentCycle || "-",
      },
      {
        id: "nextPaymentDate",
        label: "Next Payment",
        minWidth: 140,
        sortable: true,
        render: (value) => formatDate(value),
      },
      {
        id: "membershipStatus",
        label: "Membership",
        minWidth: 150,
        render: (value) => (
          <Chip
            size="small"
            label={value || "UNKNOWN"}
            color={getMembershipStatusColor(value)}
            variant="filled"
          />
        ),
      },
      {
        id: "attendanceStatus",
        label: "Attendance",
        minWidth: 130,
        render: (value) => (
          <Chip
            size="small"
            label={value || "UNKNOWN"}
            color={getAttendanceStatusColor(value)}
            variant="filled"
          />
        ),
      },
      {
        id: "actions",
        label: "Actions",
        minWidth: 120,
        render: (_, row) => (
          <Stack direction="row" spacing={0.5}>
            <IconButton size="small" onClick={() => openDetailDialog(row)} title="View client">
              <RemoveRedEye fontSize="small" />
            </IconButton>
            <IconButton size="small" onClick={() => openEditDialog(row)} title="Edit client">
              <Edit fontSize="small" />
            </IconButton>
          </Stack>
        ),
      },
    ];

  const renderMobileClientCard = (row) => {
    const membershipStatus = row.membershipStatus || "UNKNOWN";
    const attendanceStatus = row.attendanceStatus || "UNKNOWN";

    return (
      <Paper
        variant="outlined"
        onClick={() => openDetailDialog(row)}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openDetailDialog(row);
          }
        }}
        sx={{
          px: 1.35,
          py: 1.1,
          cursor: "pointer",
          transition:
            "transform 220ms ease, box-shadow 220ms ease, border-color 220ms ease, background-color 220ms ease",
          "&:hover": {
            transform: "translateY(-2px)",
            boxShadow:
              theme.palette.mode === "dark"
                ? "0 12px 22px rgba(4, 8, 18, 0.45)"
                : "0 16px 26px rgba(65, 58, 126, 0.14)",
            borderColor:
              theme.palette.mode === "dark" ? "rgba(167,179,205,0.2)" : "rgba(122,102,255,0.44)",
            backgroundColor: theme.palette.mode === "dark" ? "rgba(20,26,38,0.9)" : "#ffffff",
          },
          "&:active": {
            transform: "translateY(0px)",
          },
        }}
      >
        <Stack direction="row" spacing={1.1} alignItems="center">
          <Avatar
            src={row.photo || undefined}
            sx={{
              width: 34,
              height: 34,
              bgcolor:
                membershipStatus === "ACTIVE"
                  ? "primary.light"
                  : membershipStatus === "GRACE"
                    ? "warning.light"
                    : "grey.500",
              color: "#fff",
              fontSize: "0.78rem",
              fontWeight: 700,
            }}
          >
            {(row.fullName || "?")
              .split(" ")
              .filter(Boolean)
              .slice(0, 2)
              .map((chunk) => chunk[0])
              .join("")
              .toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
              <Typography
                variant="subtitle1"
                fontWeight={700}
                noWrap
                sx={{ maxWidth: "100%", lineHeight: 1.15 }}
              >
                {row.fullName || "-"}
              </Typography>
              <Chip
                size="small"
                label={membershipStatus || "UNKNOWN"}
                color={getMembershipStatusColor(membershipStatus)}
                variant="filled"
                sx={{ height: 23, "& .MuiChip-label": { px: 1.1, fontSize: "0.64rem" } }}
              />
            </Stack>
            <Typography variant="caption" color="text.secondary" noWrap>
              {`${row.memberCode || "-"} | ${row.phoneNumber || row.phone || "-"}`}
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center" mt={0.45} flexWrap="wrap">
              <Typography variant="caption" color="text.secondary">
                Next: {formatDate(row.nextPaymentDate, "DD MMM")}
              </Typography>
              <Stack direction="row" spacing={0.5} alignItems="center">
                <Typography variant="caption" color="text.secondary">
                  Attendance:
                </Typography>
                <Chip
                  size="small"
                  label={attendanceStatus}
                  color={getAttendanceStatusColor(attendanceStatus)}
                  variant="filled"
                  sx={{ height: 20, "& .MuiChip-label": { px: 0.8, fontSize: "0.58rem" } }}
                />
              </Stack>
            </Stack>
          </Box>
        </Stack>
      </Paper>
    );
  };

  return (
    <>
      <PageHeader
        title="Clients"
        subtitle="Manage member profiles, plans, and billing cycle details."
        actions={
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
            <Button variant="outlined" startIcon={<UploadFile />} onClick={() => setImportOpen(true)}>
              Import Clients
            </Button>
            <Button variant="contained" startIcon={<Add />} onClick={openAddDialog}>
              Add Client
            </Button>
          </Stack>
        }
      />
      <Stack spacing={2}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        <Paper sx={{ p: 2 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} md={5}>
              <TextField
                fullWidth
                label="Search by name, member code, phone"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <FormControl fullWidth>
                <InputLabel>Membership</InputLabel>
                <Select
                  value={query.filters.membershipStatus || ""}
                  label="Membership"
                  onChange={(event) => setFilter("membershipStatus", event.target.value)}
                >
                  <MenuItem value="">All</MenuItem>
                  {MEMBERSHIP_STATUSES.map((status) => (
                    <MenuItem key={status} value={status}>
                      {status}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={3}>
              <FormControl fullWidth>
                <InputLabel>Attendance</InputLabel>
                <Select
                  value={query.filters.attendanceStatus || ""}
                  label="Attendance"
                  onChange={(event) => setFilter("attendanceStatus", event.target.value)}
                >
                  <MenuItem value="">All</MenuItem>
                  {ATTENDANCE_STATUSES.map((state) => (
                    <MenuItem key={state} value={state}>
                      {state}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </Paper>
        <ServerTable
          columns={columns}
          rows={derivedRows}
          loading={loading}
          page={query.page}
          rowsPerPage={query.limit}
          total={total}
          sortBy={query.sortBy}
          sortOrder={query.sortOrder}
          onPageChange={setPage}
          onRowsPerPageChange={setLimit}
          onSortChange={toggleSort}
          emptyMessage="No clients found."
          mobileCardRenderer={renderMobileClientCard}
        />
      </Stack>
      <ClientFormDialog
        open={formOpen}
        onClose={closeFormDialog}
        onSubmit={handleSaveClient}
        form={formData}
        setForm={setFormData}
        errors={formErrors}
        setErrors={setFormErrors}
        programs={programs}
        isEditing={Boolean(editingClientId)}
        editingProgramSnapshot={editingClientProgramSnapshot}
        submitting={submitting}
      />
      <ClientDetailsDialog
        open={detailOpen}
        onClose={closeDetailDialog}
        client={selectedClient}
        programs={programs}
        paymentRows={paymentRows}
        loadingPayments={loadingPayments}
        loadingClientDetails={loadingClientDetails}
        loadingMembershipEligibility={loadingMembershipEligibility}
        paymentsError={paymentsError}
        onEdit={(client) => {
          closeDetailDialog();
          openEditDialog(client);
        }}
        onToggleStatus={handleToggleStatus}
        togglingStatus={togglingStatus}
        canBlockClient={Boolean(statusPolicy.allowBlockedStatus)}
        onOpenMembershipAction={openMembershipActionDialog}
        membershipActionBusy={membershipActionLoadingPreview || membershipActionSubmitting}
      />
      <MembershipActionDialog
        open={membershipActionOpen}
        action={membershipActionType}
        client={membershipActionClient}
        preview={membershipActionPreview}
        loadingPreview={membershipActionLoadingPreview}
        previewError={membershipActionPreviewError}
        form={membershipActionForm}
        setForm={setMembershipActionForm}
        errors={membershipActionErrors}
        setErrors={setMembershipActionErrors}
        submitting={membershipActionSubmitting}
        onClose={closeMembershipActionDialog}
        onSubmit={handleMembershipActionSubmit}
      />
      <ClientImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        programs={programs}
        onImported={handleImportCompleted}
      />
      <Snackbar
        open={Boolean(pageError)}
        autoHideDuration={5000}
        onClose={() => setPageError("")}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        sx={{ zIndex: (theme) => theme.zIndex.modal + 20, mt: 1 }}
      >
        <Alert
          onClose={() => setPageError("")}
          severity="error"
          variant="filled"
          sx={{ width: "100%" }}
        >
          {pageError}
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

export default ClientsPage;

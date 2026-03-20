import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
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
  Tab,
  Tabs,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  Add,
  Call,
  CheckCircleOutline,
  Edit,
  EventAvailable,
  NorthEast,
  PersonOff,
  RemoveRedEye,
  Schedule,
  SwapHoriz,
  WhatsApp,
} from "@mui/icons-material";
import { useNavigate, useSearchParams } from "react-router-dom";
import PageHeader from "../components/common/PageHeader";
import ResponsiveDialog from "../components/common/ResponsiveDialog";
import ServerTable from "../components/common/ServerTable";
import useServerTable from "../hooks/useServerTable";
import { normalizeApiError } from "../api/helpers";
import {
  convertLeadToClient,
  createLead,
  getLeadById,
  getLeadFollowUps,
  getLeads,
  getLeadSummary,
  getLeadTimeline,
  markLeadContacted,
  markLeadLost,
  normalizeLeadStatusKey,
  updateLead,
} from "../api/services/leadService";
import { getPrograms } from "../api/services/programService";
import { getAdmins } from "../api/services/adminService";
import { getTrainers } from "../api/services/trainerService";
import { DURATION_TYPES, LEAD_STATUSES } from "../api/endpoints";
import { formatCurrency, formatDate, toWhatsAppLink } from "../utils/format";

const GENDER_OPTIONS = ["MALE", "FEMALE", "OTHER"];
const DEFAULT_SOURCE_OPTIONS = [
  "WALK_IN",
  "INSTAGRAM",
  "WHATSAPP",
  "REFERRAL",
  "WEBSITE",
  "FACEBOOK",
  "GOOGLE",
  "CAMPAIGN",
  "CALL",
];
const LEAD_VIEW_OPTIONS = [
  { value: "all", label: "All Leads" },
  { value: "pipeline", label: "Pipeline" },
  { value: "follow-ups", label: "Follow-ups" },
  { value: "sources", label: "Sources" },
];
const FOLLOW_UP_FILTER_OPTIONS = [
  { value: "", label: "All" },
  { value: "OVERDUE", label: "Overdue" },
  { value: "TODAY", label: "Due Today" },
  { value: "UPCOMING", label: "Upcoming" },
];
const EDITABLE_LEAD_STATUSES = LEAD_STATUSES.filter((status) => status !== "CONVERTED");
const DEFAULT_LEAD_FORM = {
  fullName: "",
  phoneNumber: "",
  whatsappNumber: "",
  email: "",
  gender: "",
  age: "",
  interestedProgram: "",
  interestedProgramId: "",
  source: "",
  status: "NEW",
  assignedStaffId: "",
  assignedStaff: "",
  nextFollowUpDate: "",
  notes: "",
};
const DEFAULT_CONVERSION_FORM = {
  fullName: "",
  phoneNumber: "",
  whatsappNumber: "",
  email: "",
  gender: "",
  age: "",
  joinDate: dayjs().format("YYYY-MM-DD"),
  programId: "",
  durationType: "MONTHLY",
  customDurationDays: "",
  emergencyContact: "",
  address: "",
  notes: "",
  photo: "",
};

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

function getLeadInitials(value) {
  const tokens = String(value || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!tokens.length) {
    return "L";
  }
  return tokens
    .slice(0, 2)
    .map((token) => token[0]?.toUpperCase() || "")
    .join("");
}

function isEmptyDetailValue(value) {
  return value === undefined || value === null || value === "";
}

function DetailField({ label, value, children, preserveWhitespace = false, emphasis = "default" }) {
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
        : tone === "success"
          ? {
              backgroundColor:
                theme.palette.mode === "dark" ? "rgba(76, 175, 80, 0.16)" : "rgba(76, 175, 80, 0.08)",
              valueColor: "success.main",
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
        <Typography
          variant="subtitle1"
          fontWeight={700}
          color={toneStyles.valueColor}
          sx={{ wordBreak: "break-word" }}
        >
          {isEmptyDetailValue(value) ? "-" : value}
        </Typography>
      </Stack>
    </Box>
  );
}

function getLeadStatusColor(status) {
  const normalized = normalizeLeadStatusKey(status, "");
  if (normalized === "CONTACTED") {
    return "info";
  }
  if (normalized === "TRIAL_SCHEDULED") {
    return "secondary";
  }
  if (normalized === "FOLLOW_UP_PENDING") {
    return "warning";
  }
  if (normalized === "CONVERTED") {
    return "success";
  }
  if (normalized === "CLOSED_LOST") {
    return "error";
  }
  return "default";
}

function getLeadSummaryTone(status) {
  const normalized = normalizeLeadStatusKey(status, "");
  if (normalized === "FOLLOW_UP_PENDING") {
    return "accent";
  }
  if (normalized === "CONVERTED") {
    return "success";
  }
  if (normalized === "CLOSED_LOST") {
    return "critical";
  }
  return "default";
}

function getFollowUpMeta(value, explicitState = "") {
  const normalizedState = String(explicitState || "").toUpperCase();
  if (normalizedState === "OVERDUE") {
    return {
      state: "OVERDUE",
      label: "Overdue",
      color: "error",
      tone: "critical",
    };
  }
  if (normalizedState === "TODAY") {
    return {
      state: "TODAY",
      label: "Due today",
      color: "warning",
      tone: "accent",
    };
  }
  if (normalizedState === "UPCOMING") {
    return {
      state: "UPCOMING",
      label: "Upcoming",
      color: "info",
      tone: "default",
    };
  }
  if (!value) {
    return {
      state: "UNSCHEDULED",
      label: "No follow-up scheduled",
      color: "default",
      tone: "default",
    };
  }

  const parsed = dayjs(value);
  if (!parsed.isValid()) {
    return {
      state: "UNSCHEDULED",
      label: "No follow-up scheduled",
      color: "default",
      tone: "default",
    };
  }

  const today = dayjs().startOf("day");
  const diff = parsed.startOf("day").diff(today, "day");

  if (diff < 0) {
    return {
      state: "OVERDUE",
      label: `Overdue by ${Math.abs(diff)}d`,
      color: "error",
      tone: "critical",
    };
  }
  if (diff === 0) {
    return {
      state: "TODAY",
      label: "Due today",
      color: "warning",
      tone: "accent",
    };
  }
  if (diff <= 2) {
    return {
      state: "SOON",
      label: `Due in ${diff}d`,
      color: "warning",
      tone: "accent",
    };
  }
  return {
    state: "UPCOMING",
    label: `In ${diff}d`,
    color: "info",
    tone: "default",
  };
}

function matchesFollowUpFilter(lead, filter) {
  const normalized = String(filter || "").toUpperCase();
  if (!normalized) {
    return true;
  }
  const meta = getFollowUpMeta(lead?.nextFollowUpAt || lead?.nextFollowUpDate, lead?.followUpState);
  return normalized === "UPCOMING" ? meta.state === "UPCOMING" || meta.state === "SOON" : meta.state === normalized;
}

function canMarkContacted(lead) {
  const status = normalizeLeadStatusKey(lead?.statusKey || lead?.status, "");
  return status !== "CONTACTED" && status !== "CONVERTED" && status !== "CLOSED_LOST";
}

function canConvertLead(lead) {
  const status = normalizeLeadStatusKey(lead?.statusKey || lead?.status, "");
  return status !== "CONVERTED" && status !== "CLOSED_LOST";
}

function canMarkLeadLost(lead) {
  const status = normalizeLeadStatusKey(lead?.statusKey || lead?.status, "");
  return status !== "CLOSED_LOST" && status !== "CONVERTED";
}

function deriveLeadSummaryFromRows(rows = []) {
  return rows.reduce(
    (summary, row) => {
      const status = normalizeLeadStatusKey(row?.statusKey || row?.status, "");
      if (Object.prototype.hasOwnProperty.call(summary, status)) {
        summary[status] += 1;
      }
      summary.total += 1;
      return summary;
    },
    {
      NEW: 0,
      FOLLOW_UP_PENDING: 0,
      CONVERTED: 0,
      CLOSED_LOST: 0,
      total: 0,
    }
  );
}

function deriveSourceSummaryFromRows(rows = []) {
  const sourceMap = new Map();

  rows.forEach((row) => {
    const source = String(row?.source || "").trim() || "Unknown";
    const current = sourceMap.get(source) || {
      source,
      count: 0,
      convertedCount: 0,
    };
    current.count += 1;
    if (normalizeLeadStatusKey(row?.statusKey || row?.status, "") === "CONVERTED") {
      current.convertedCount += 1;
    }
    sourceMap.set(source, current);
  });

  return Array.from(sourceMap.values()).sort((left, right) => right.count - left.count);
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

function normalizeDurationType(value) {
  const normalized = String(value || "")
    .trim()
    .toUpperCase();
  if (normalized === "YEARLY") {
    return "ANNUAL";
  }
  return DURATION_TYPES.includes(normalized) ? normalized : "MONTHLY";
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

function mergeLeadRecord(base = {}, patch = {}) {
  return {
    ...base,
    ...patch,
    activityTimeline:
      Array.isArray(patch.activityTimeline) && patch.activityTimeline.length
        ? patch.activityTimeline
        : Array.isArray(base.activityTimeline)
          ? base.activityTimeline
          : [],
  };
}

function mapLeadToForm(lead) {
  return {
    fullName: lead?.fullName || "",
    phoneNumber: lead?.phoneNumber || "",
    whatsappNumber: lead?.whatsappNumber || "",
    email: lead?.email || "",
    gender: lead?.gender || "",
    age: lead?.age ?? "",
    interestedProgram: lead?.interestedProgramName || lead?.interestedProgramLabel || "",
    interestedProgramId: lead?.interestedProgramId || "",
    source: lead?.source || "",
    status: lead?.statusKey || "NEW",
    assignedStaffId: lead?.assignedStaffId || "",
    assignedStaff: lead?.assignedStaffName || "",
    nextFollowUpDate: lead?.nextFollowUpAt ? String(lead.nextFollowUpAt).slice(0, 10) : "",
    notes: lead?.notes || "",
  };
}

function mapLeadToConversionForm(lead) {
  return {
    ...DEFAULT_CONVERSION_FORM,
    fullName: lead?.fullName || "",
    phoneNumber: lead?.phoneNumber || "",
    whatsappNumber: lead?.whatsappNumber || "",
    email: lead?.email || "",
    gender: lead?.gender || "",
    age: lead?.age ?? "",
    programId: lead?.interestedProgramId || "",
    notes: lead?.notes || "",
  };
}

function validateLeadForm(form) {
  const errors = {};
  const fullName = String(form.fullName || "").trim();
  const phoneDigits = String(form.phoneNumber || "").replace(/\D/g, "");
  const email = String(form.email || "").trim();
  const age = String(form.age || "").trim();

  if (!fullName) {
    errors.fullName = "Full name is required.";
  } else if (fullName.length < 2 || fullName.length > 120) {
    errors.fullName = "Full name must be between 2 and 120 characters.";
  }

  if (!phoneDigits) {
    errors.phoneNumber = "Phone number is required.";
  } else if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    errors.phoneNumber = "Phone number must be between 7 and 15 digits.";
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  if (!String(form.status || "").trim()) {
    errors.status = "Status is required.";
  }

  if (age) {
    const parsedAge = Number(age);
    if (!Number.isInteger(parsedAge) || parsedAge < 0 || parsedAge > 120) {
      errors.age = "Age must be a whole number between 0 and 120.";
    }
  }

  return errors;
}

function validateConversionForm(form) {
  const errors = {};
  const fullName = String(form.fullName || "").trim();
  const phoneDigits = String(form.phoneNumber || "").replace(/\D/g, "");
  const customDurationDays = Number(form.customDurationDays);

  if (!fullName) {
    errors.fullName = "Full name is required.";
  }
  if (!phoneDigits) {
    errors.phoneNumber = "Phone number is required.";
  } else if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    errors.phoneNumber = "Phone number must be between 7 and 15 digits.";
  }
  if (!form.joinDate) {
    errors.joinDate = "Join date is required.";
  }
  if (!form.programId) {
    errors.programId = "Program / package is required.";
  }
  if (!form.durationType) {
    errors.durationType = "Duration is required.";
  }
  if (
    String(form.durationType || "").toUpperCase() === "CUSTOM" &&
    (!Number.isInteger(customDurationDays) || customDurationDays <= 0 || customDurationDays > 3650)
  ) {
    errors.customDurationDays = "Custom duration must be between 1 and 3650 days.";
  }

  return errors;
}

function buildStaffOptions(admins = [], trainers = []) {
  const options = new Map();

  admins.forEach((admin) => {
    const key = String(admin.id || admin.fullName || "").trim();
    if (!key) {
      return;
    }
    options.set(key, {
      id: admin.id,
      value: admin.id,
      name: admin.fullName || admin.email || admin.phoneNumber,
      label: `${admin.fullName || admin.email || "Admin"}${admin.role ? ` | ${formatLabel(admin.role)}` : ""}`,
    });
  });

  trainers.forEach((trainer) => {
    const key = String(trainer.id || trainer.fullName || "").trim();
    if (!key) {
      return;
    }
    options.set(key, {
      id: trainer.id,
      value: trainer.id,
      name: trainer.fullName || trainer.phoneNumber,
      label: `${trainer.fullName || "Trainer"}${trainer.trainerType ? ` | ${formatLabel(trainer.trainerType)}` : ""}`,
    });
  });

  return Array.from(options.values()).sort((left, right) => left.label.localeCompare(right.label));
}

function LeadStatusChip({ status, statusKey = "", size = "small", variant = "filled" }) {
  return (
    <Chip
      size={size}
      label={
        String(status || "").trim() &&
        normalizeLeadStatusKey(status, "") !== String(status || "").trim().toUpperCase()
          ? status
          : formatLabel(statusKey || status)
      }
      color={getLeadStatusColor(statusKey || status)}
      variant={variant}
    />
  );
}

function LeadSummaryCard({ label, count, status, active, onClick }) {
  return (
    <Paper
      variant="outlined"
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }}
      sx={{
        p: 2,
        borderRadius: 3,
        cursor: "pointer",
        borderColor: active ? "primary.main" : "divider",
        backgroundColor: active ? "action.selected" : "background.paper",
        transition: "transform 180ms ease, border-color 180ms ease, box-shadow 180ms ease",
        "&:hover": {
          transform: "translateY(-2px)",
          borderColor: "primary.main",
          boxShadow: "0 14px 26px rgba(15, 23, 42, 0.08)",
        },
      }}
    >
      <Stack spacing={1}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
          <Typography variant="body2" color="text.secondary" fontWeight={700}>
            {label}
          </Typography>
          <LeadStatusChip status={status} variant="outlined" />
        </Stack>
        <Typography variant="h4" fontWeight={800}>
          {count}
        </Typography>
      </Stack>
    </Paper>
  );
}

function LeadFormDialog({
  open,
  onClose,
  onSubmit,
  form,
  setForm,
  errors,
  setErrors,
  staffOptions,
  programs,
  sourceOptions,
  submitting,
  isEditing,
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

  return (
    <ResponsiveDialog open={open} onClose={submitting ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>{isEditing ? "Edit Lead" : "Add Lead"}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2} mt={0}>
          <Grid item xs={12} md={6}>
            <Paper variant="outlined" sx={{ p: 2, height: "100%" }}>
              <Stack spacing={2}>
                <Box>
                  <Typography variant="subtitle1" fontWeight={700}>
                    Basic Info
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Capture the contact cleanly so the sales follow-up stays fast.
                  </Typography>
                </Box>
                <TextField
                  label="Full Name"
                  value={form.fullName}
                  onChange={(event) => updateField("fullName", event.target.value)}
                  fullWidth
                  required
                  error={Boolean(errors.fullName)}
                  helperText={errors.fullName || ""}
                />
                <TextField
                  label="Phone Number"
                  value={form.phoneNumber}
                  onChange={(event) => updateField("phoneNumber", event.target.value)}
                  fullWidth
                  required
                  error={Boolean(errors.phoneNumber)}
                  helperText={errors.phoneNumber || ""}
                />
                <TextField
                  label="WhatsApp Number"
                  value={form.whatsappNumber}
                  onChange={(event) => updateField("whatsappNumber", event.target.value)}
                  fullWidth
                />
                <TextField
                  label="Email"
                  value={form.email}
                  onChange={(event) => updateField("email", event.target.value)}
                  fullWidth
                  error={Boolean(errors.email)}
                  helperText={errors.email || ""}
                />
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <FormControl fullWidth>
                      <InputLabel>Gender</InputLabel>
                      <Select
                        label="Gender"
                        value={form.gender}
                        onChange={(event) => updateField("gender", event.target.value)}
                      >
                        <MenuItem value="">Not Specified</MenuItem>
                        {GENDER_OPTIONS.map((gender) => (
                          <MenuItem key={gender} value={gender}>
                            {formatLabel(gender)}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Age"
                      type="number"
                      value={form.age}
                      onChange={(event) => updateField("age", event.target.value)}
                      fullWidth
                      error={Boolean(errors.age)}
                      helperText={errors.age || ""}
                      inputProps={{ min: 0, max: 120, step: 1 }}
                    />
                  </Grid>
                </Grid>
              </Stack>
            </Paper>
          </Grid>
          <Grid item xs={12} md={6}>
            <Paper variant="outlined" sx={{ p: 2, height: "100%" }}>
              <Stack spacing={2}>
                <Box>
                  <Typography variant="subtitle1" fontWeight={700}>
                    Lead Info
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Keep ownership, intent, and next action visible at a glance.
                  </Typography>
                </Box>
                <FormControl fullWidth>
                  <InputLabel>Interested Program</InputLabel>
                  <Select
                    label="Interested Program"
                    value={form.interestedProgramId || form.interestedProgram || ""}
                    onChange={(event) => {
                      const selectedProgram = programs.find(
                        (program) => String(program.id) === String(event.target.value)
                      );
                      setForm((prev) => ({
                        ...prev,
                        interestedProgramId: selectedProgram?.id || "",
                        interestedProgram: selectedProgram?.name || "",
                      }));
                    }}
                  >
                    <MenuItem value="">Not Selected</MenuItem>
                    {programs.map((program) => (
                      <MenuItem key={program.id} value={program.id}>
                        {program.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel>Source</InputLabel>
                  <Select
                    label="Source"
                    value={form.source}
                    onChange={(event) => updateField("source", event.target.value)}
                  >
                    <MenuItem value="">Not Selected</MenuItem>
                    {sourceOptions.map((source) => (
                      <MenuItem key={source.value} value={source.value}>
                        {source.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl fullWidth required error={Boolean(errors.status)}>
                  <InputLabel>Status</InputLabel>
                  <Select
                    label="Status"
                    value={form.status}
                    onChange={(event) => updateField("status", event.target.value)}
                  >
                    {EDITABLE_LEAD_STATUSES.map((status) => (
                      <MenuItem key={status} value={status}>
                        {formatLabel(status)}
                      </MenuItem>
                    ))}
                  </Select>
                  {errors.status ? <FormHelperText>{errors.status}</FormHelperText> : null}
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel>Assigned Staff</InputLabel>
                  <Select
                    label="Assigned Staff"
                    value={form.assignedStaffId || ""}
                    onChange={(event) => {
                      const selectedOption = staffOptions.find(
                        (option) => String(option.id) === String(event.target.value)
                      );
                      setForm((prev) => ({
                        ...prev,
                        assignedStaffId: selectedOption?.id || "",
                        assignedStaff: selectedOption?.name || "",
                      }));
                    }}
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {staffOptions.map((staff) => (
                      <MenuItem key={staff.id} value={staff.id}>
                        {staff.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  type="date"
                  label="Next Follow-up Date"
                  value={form.nextFollowUpDate}
                  onChange={(event) => updateField("nextFollowUpDate", event.target.value)}
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                />
                <TextField
                  label="Notes"
                  value={form.notes}
                  onChange={(event) => updateField("notes", event.target.value)}
                  fullWidth
                  multiline
                  minRows={4}
                  placeholder="Context from the inquiry, trial preference, objections, or the next talking point."
                />
              </Stack>
            </Paper>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button variant="contained" onClick={onSubmit} disabled={submitting}>
          {submitting ? "Saving..." : isEditing ? "Update Lead" : "Create Lead"}
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}

function LeadConversionDialog({
  open,
  onClose,
  onSubmit,
  form,
  setForm,
  errors,
  setErrors,
  programs,
  submitting,
  lead,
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
  const joiningFee = programFee === null ? null : programFee + admissionFee;
  const showCustomDuration = selectedDuration === "CUSTOM";

  return (
    <ResponsiveDialog open={open} onClose={submitting ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>Convert Lead to Client</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          <Alert severity="info">
            Lead details are prefilled. Review them, complete membership setup, and then create the
            client record.
          </Alert>

          <Paper variant="outlined" sx={{ p: 1.75 }}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }}>
              <Avatar sx={{ width: 44, height: 44, bgcolor: "primary.main", fontWeight: 700 }}>
                {getLeadInitials(lead?.fullName)}
              </Avatar>
              <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                <Typography fontWeight={700}>{lead?.fullName || "-"}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {lead?.phoneNumber || "-"} {lead?.source ? ` | ${formatLabel(lead.source)}` : ""}
                </Typography>
              </Box>
              <LeadStatusChip status={lead?.status} statusKey={lead?.statusKey} variant="outlined" />
            </Stack>
          </Paper>

          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <TextField
                label="Full Name"
                value={form.fullName}
                onChange={(event) => updateField("fullName", event.target.value)}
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
                onChange={(event) => updateField("phoneNumber", event.target.value)}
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
                onChange={(event) => updateField("whatsappNumber", event.target.value)}
                fullWidth
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                label="Email"
                value={form.email}
                onChange={(event) => updateField("email", event.target.value)}
                fullWidth
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <FormControl fullWidth>
                <InputLabel>Gender</InputLabel>
                <Select
                  label="Gender"
                  value={form.gender}
                  onChange={(event) => updateField("gender", event.target.value)}
                >
                  <MenuItem value="">Not Specified</MenuItem>
                  {GENDER_OPTIONS.map((gender) => (
                    <MenuItem key={gender} value={gender}>
                      {formatLabel(gender)}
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
                onChange={(event) => updateField("age", event.target.value)}
                fullWidth
                inputProps={{ min: 0, max: 120, step: 1 }}
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField
                type="date"
                label="Join Date"
                value={form.joinDate}
                onChange={(event) => updateField("joinDate", event.target.value)}
                fullWidth
                InputLabelProps={{ shrink: true }}
                required
                error={Boolean(errors.joinDate)}
                helperText={errors.joinDate || ""}
              />
            </Grid>
            <Grid item xs={12} md={6}>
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
                      customDurationDays: nextDurationType === "CUSTOM" ? prev.customDurationDays : "",
                    }));
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.programId;
                      delete next.durationType;
                      delete next.customDurationDays;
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
            </Grid>
            <Grid item xs={12} md={6}>
              <FormControl fullWidth required error={Boolean(errors.durationType)}>
                <InputLabel>Duration</InputLabel>
                <Select
                  label="Duration"
                  value={billingDuration}
                  onChange={(event) => updateField("durationType", event.target.value)}
                >
                  {availableDurations.map((duration) => (
                    <MenuItem key={duration} value={duration}>
                      {formatLabel(duration)}
                    </MenuItem>
                  ))}
                </Select>
                {errors.durationType ? <FormHelperText>{errors.durationType}</FormHelperText> : null}
              </FormControl>
            </Grid>
            {showCustomDuration ? (
              <Grid item xs={12} md={6}>
                <TextField
                  label="Custom Duration Days"
                  type="number"
                  value={form.customDurationDays}
                  onChange={(event) => updateField("customDurationDays", event.target.value)}
                  fullWidth
                  required
                  error={Boolean(errors.customDurationDays)}
                  helperText={errors.customDurationDays || ""}
                  inputProps={{ min: 1, max: 3650, step: 1 }}
                />
              </Grid>
            ) : (
              <Grid item xs={12} md={6}>
                <TextField
                  label="Billing Cycle"
                  value={formatLabel(billingDuration)}
                  fullWidth
                  InputProps={{ readOnly: true }}
                  helperText="This will be used for the first membership cycle."
                />
              </Grid>
            )}
            <Grid item xs={12} md={6}>
              <TextField
                label="Joining Fee"
                value={joiningFee === null ? "-" : formatCurrency(joiningFee)}
                fullWidth
                InputProps={{ readOnly: true }}
                helperText={
                  programFee === null
                    ? "Select a program and duration to see the joining fee."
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
                helperText="From the next cycle onward"
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                label="Emergency Contact"
                value={form.emergencyContact}
                onChange={(event) => updateField("emergencyContact", event.target.value)}
                fullWidth
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                label="Address"
                value={form.address}
                onChange={(event) => updateField("address", event.target.value)}
                fullWidth
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Notes"
                value={form.notes}
                onChange={(event) => updateField("notes", event.target.value)}
                fullWidth
                multiline
                minRows={3}
              />
            </Grid>
          </Grid>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button variant="contained" onClick={onSubmit} disabled={submitting}>
          {submitting ? "Creating..." : "Create Client"}
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}

function LeadDetailsDrawer({
  open,
  onClose,
  lead,
  loading,
  error,
  onEdit,
  onMarkContacted,
  onConvert,
  onViewClient,
  onMarkLost,
  actionBusy,
}) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const followUpMeta = getFollowUpMeta(lead?.nextFollowUpAt || lead?.nextFollowUpDate, lead?.followUpState);
  const drawerScrollbarSx =
    theme.palette.mode === "dark"
      ? {
          scrollbarWidth: "thin",
          scrollbarColor: "rgba(151, 163, 189, 0.42) rgba(255, 255, 255, 0.05)",
          "&::-webkit-scrollbar": { width: 10, height: 10 },
          "&::-webkit-scrollbar-track": {
            backgroundColor: "rgba(255, 255, 255, 0.05)",
            borderRadius: 999,
          },
          "&::-webkit-scrollbar-thumb": {
            backgroundColor: "rgba(151, 163, 189, 0.42)",
            borderRadius: 999,
            border: "2px solid rgba(29, 39, 56, 0.92)",
          },
        }
      : {
          scrollbarWidth: "thin",
          scrollbarColor: "rgba(122, 102, 255, 0.28) rgba(122, 102, 255, 0.08)",
          "&::-webkit-scrollbar": { width: 10, height: 10 },
          "&::-webkit-scrollbar-track": {
            backgroundColor: "rgba(122, 102, 255, 0.08)",
            borderRadius: 999,
          },
          "&::-webkit-scrollbar-thumb": {
            backgroundColor: "rgba(122, 102, 255, 0.28)",
            borderRadius: 999,
            border: "2px solid rgba(244, 246, 255, 0.98)",
          },
        };
  const timeline = Array.isArray(lead?.activityTimeline) ? lead.activityTimeline : [];
  const canConvert = canConvertLead(lead);
  const hasClientLink = Boolean(lead?.clientId || lead?.convertedClientId);
  const whatsappNumber = lead?.whatsappNumber || lead?.phoneNumber || "";
  const canEditLead = normalizeLeadStatusKey(lead?.statusKey || lead?.status, "") !== "CONVERTED";

  const renderTimelineCard = (activity, index) => {
    const activityType = String(activity?.type || "").toUpperCase();
    let title = activity?.title;
    if (!title) {
      if (activityType.includes("CONVERT")) {
        title = "Converted to client";
      } else if (activityType.includes("CONTACT")) {
        title = "Lead contacted";
      } else if (activityType.includes("FOLLOW")) {
        title = "Follow-up logged";
      } else if (activityType.includes("CREATE")) {
        title = "Lead created";
      } else if (activityType.includes("LOSE") || activity?.statusTo === "CLOSED_LOST") {
        title = "Marked as closed lost";
      } else if (activity?.statusTo && activity?.statusFrom && activity.statusTo !== activity.statusFrom) {
        title = `Status changed to ${formatLabel(activity.statusTo)}`;
      } else {
        title = formatLabel(activityType || "ACTIVITY");
      }
    }

    const description =
      activity?.description ||
      activity?.note ||
      (activity?.statusTo && activity?.statusFrom && activity.statusTo !== activity.statusFrom
        ? `${formatLabel(activity.statusFrom)} to ${formatLabel(activity.statusTo)}`
        : "");

    return (
      <Paper key={activity.id || `${activity.occurredAt}-${index}`} variant="outlined" sx={{ p: 1.6, borderRadius: 2.5 }}>
        <Stack spacing={1}>
          <Stack direction="row" justifyContent="space-between" spacing={1}>
            <Typography fontWeight={700}>{title}</Typography>
            <Typography variant="caption" color="text.secondary">
              {formatDate(activity.occurredAt, "DD MMM YYYY, hh:mm A")}
            </Typography>
          </Stack>
          {description ? (
            <Typography variant="body2" color="text.secondary">
              {description}
            </Typography>
          ) : null}
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
            {activity?.actorName ? (
              <Chip size="small" variant="outlined" label={`By ${activity.actorName}`} />
            ) : null}
            {activity?.statusTo && activity?.statusFrom && activity.statusTo !== activity.statusFrom ? (
              <LeadStatusChip status={activity.statusTo} variant="outlined" />
            ) : null}
          </Stack>
        </Stack>
      </Paper>
    );
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: "100%", md: 1360 },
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
              Lead Details
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Contact context, sales activity, and conversion status in one place.
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1}>
            {lead && canEditLead ? (
              <Button variant="outlined" startIcon={<Edit />} onClick={() => onEdit(lead)}>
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
        {loading && !lead ? (
          <Typography color="text.secondary">Loading lead details...</Typography>
        ) : error && !lead ? (
          <Alert severity="error">{error}</Alert>
        ) : !lead ? (
          <Typography color="text.secondary">No lead selected.</Typography>
        ) : (
          <Stack spacing={2.5} sx={{ flex: { md: 1 }, minHeight: 0 }}>
            {loading ? (
              <Typography variant="body2" color="text.secondary">
                Refreshing latest lead details...
              </Typography>
            ) : null}
            {error ? <Alert severity="warning">{error}</Alert> : null}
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
                        ? "linear-gradient(140deg, rgba(255, 152, 0, 0.16), rgba(25, 118, 210, 0.1) 42%, rgba(18, 18, 18, 0.96))"
                        : "linear-gradient(140deg, rgba(255, 167, 38, 0.1), rgba(33, 150, 243, 0.06) 44%, rgba(255, 255, 255, 0.98))",
                  }}
                >
                  <Stack spacing={2.25}>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <Avatar
                        src={lead.photo || undefined}
                        sx={{
                          width: { xs: 56, md: 68 },
                          height: { xs: 56, md: 68 },
                          bgcolor: "primary.main",
                          color: "primary.contrastText",
                          fontWeight: 700,
                        }}
                      >
                        {getLeadInitials(lead.fullName)}
                      </Avatar>
                      <Stack spacing={0.6} sx={{ minWidth: 0 }}>
                        <Typography variant={isMobile ? "h5" : "h4"} fontWeight={800} sx={{ lineHeight: 1.05 }}>
                          {lead.fullName || "-"}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {lead.phoneNumber || "-"}
                        </Typography>
                        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                          <LeadStatusChip status={lead.status} statusKey={lead.statusKey} />
                        </Stack>
                      </Stack>
                    </Stack>

                    <Grid container spacing={1.5}>
                      <Grid item xs={12} sm={6} md={12}>
                        <SummaryMetric label="Source" value={formatLabel(lead.source)} />
                      </Grid>
                      <Grid item xs={12} sm={6} md={12}>
                        <SummaryMetric
                          label="Interested Program"
                          value={lead.interestedProgramName || lead.interestedProgramLabel || "-"}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6} md={12}>
                        <SummaryMetric
                          label="Next Follow-up"
                          value={lead.nextFollowUpAt ? formatDate(lead.nextFollowUpAt) : "Not Scheduled"}
                          tone={followUpMeta.tone}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6} md={12}>
                        <SummaryMetric label="Assigned Staff" value={lead.assignedStaffName || "Unassigned"} />
                      </Grid>
                    </Grid>
                  </Stack>
                </Paper>

                <Paper variant="outlined" sx={{ p: { xs: 2, md: 2.25 }, borderRadius: 3 }}>
                  <Stack spacing={1.25}>
                    <Stack direction={{ xs: "column", sm: "row", md: "column" }} spacing={1} useFlexGap>
                      <Button
                        variant="outlined"
                        startIcon={<Call />}
                        component="a"
                        href={lead.phoneNumber ? `tel:${lead.phoneNumber}` : undefined}
                        disabled={!lead.phoneNumber}
                      >
                        Call
                      </Button>
                      <Button
                        variant="outlined"
                        color="success"
                        startIcon={<WhatsApp />}
                        component="a"
                        href={whatsappNumber ? toWhatsAppLink(whatsappNumber, `Hi ${lead.fullName || ""}`) : undefined}
                        target="_blank"
                        rel="noreferrer"
                        disabled={!whatsappNumber}
                      >
                        WhatsApp
                      </Button>
                    </Stack>
                    <Divider />
                    {canMarkContacted(lead) ? (
                      <Button
                        variant="contained"
                        startIcon={<CheckCircleOutline />}
                        disabled={actionBusy}
                        onClick={() => onMarkContacted(lead)}
                      >
                        {actionBusy ? "Updating..." : "Mark Contacted"}
                      </Button>
                    ) : null}
                    {hasClientLink ? (
                      <Button variant="outlined" startIcon={<NorthEast />} onClick={() => onViewClient(lead)}>
                        View Client
                      </Button>
                    ) : canConvert ? (
                      <Button
                        variant="contained"
                        color="success"
                        startIcon={<SwapHoriz />}
                        disabled={actionBusy}
                        onClick={() => onConvert(lead)}
                      >
                        {actionBusy ? "Converting..." : "Convert to Client"}
                      </Button>
                    ) : null}
                    {canMarkLeadLost(lead) ? (
                      <Button
                        variant="outlined"
                        color="error"
                        startIcon={<PersonOff />}
                        disabled={actionBusy}
                        onClick={() => onMarkLost(lead)}
                      >
                        {actionBusy ? "Updating..." : "Mark Lost"}
                      </Button>
                    ) : null}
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
                    <DetailSection title="Lead Information" description="Everything needed to move the conversation forward.">
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6} md={4}>
                          <DetailField label="Full Name" value={lead.fullName} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={4}>
                          <DetailField label="Phone" value={lead.phoneNumber} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={4}>
                          <DetailField label="WhatsApp" value={lead.whatsappNumber} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={4}>
                          <DetailField label="Email" value={lead.email} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={4}>
                          <DetailField label="Gender" value={formatLabel(lead.gender)} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={4}>
                          <DetailField label="Age" value={lead.age} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={4}>
                          <DetailField
                            label="Interested Program"
                            value={lead.interestedProgramName || lead.interestedProgramLabel}
                          />
                        </Grid>
                        <Grid item xs={12} sm={6} md={4}>
                          <DetailField label="Source" value={formatLabel(lead.source)} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={4}>
                          <DetailField
                            label="Status"
                            children={<LeadStatusChip status={lead.status} statusKey={lead.statusKey} />}
                          />
                        </Grid>
                        <Grid item xs={12} sm={6} md={4}>
                          <DetailField label="Assigned Staff" value={lead.assignedStaffName || "Unassigned"} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={4}>
                          <DetailField
                            label="Next Follow-up"
                            children={
                              <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
                                <Typography variant="body1" fontWeight={600}>
                                  {lead.nextFollowUpAt ? formatDate(lead.nextFollowUpAt) : "Not Scheduled"}
                                </Typography>
                                <Chip size="small" color={followUpMeta.color} label={followUpMeta.label} />
                              </Stack>
                            }
                          />
                        </Grid>
                        <Grid item xs={12} sm={6} md={4}>
                          <DetailField
                            label="Converted Client"
                            value={lead.convertedClientName || lead.convertedClient?.fullName || lead.clientId || ""}
                          />
                        </Grid>
                        {lead.lostReason ? (
                          <Grid item xs={12}>
                            <DetailField label="Lost Reason" value={lead.lostReason} preserveWhitespace />
                          </Grid>
                        ) : null}
                        <Grid item xs={12}>
                          <DetailField label="Notes" value={lead.notes} preserveWhitespace />
                        </Grid>
                      </Grid>
                    </DetailSection>
                  </Grid>

                  <Grid item xs={12}>
                    <DetailSection title="Activity Timeline" description="Backend activity events that explain how the lead progressed.">
                      {timeline.length ? (
                        <Stack spacing={1.25}>{timeline.map(renderTimelineCard)}</Stack>
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          No activity history is available yet for this lead.
                        </Typography>
                      )}
                    </DetailSection>
                  </Grid>

                  <Grid item xs={12}>
                    <DetailSection title="Follow-up / Notes" description="Keep the next outreach step explicit.">
                      <Grid container spacing={2}>
                        <Grid item xs={12} md={4}>
                          <SummaryMetric
                            label="Next Follow-up"
                            value={lead.nextFollowUpAt ? formatDate(lead.nextFollowUpAt) : "Not Scheduled"}
                            tone={followUpMeta.tone}
                          />
                        </Grid>
                        <Grid item xs={12} md={4}>
                          <SummaryMetric label="Status" value={lead.status || formatLabel(lead.statusKey)} tone={getLeadSummaryTone(lead.statusKey || lead.status)} />
                        </Grid>
                        <Grid item xs={12} md={4}>
                          <SummaryMetric label="Last Contacted" value={formatDate(lead.lastContactedAt)} />
                        </Grid>
                      </Grid>
                      <Alert severity={followUpMeta.state === "OVERDUE" ? "error" : followUpMeta.state === "TODAY" ? "warning" : "info"}>
                        {lead.nextFollowUpAt
                          ? `${followUpMeta.label}. Keep the next contact attempt visible to avoid lead drop-off.`
                          : "No follow-up date is scheduled for this lead yet."}
                      </Alert>
                      <Typography variant="body2" color="text.secondary">
                        If the backend later exposes note logging endpoints, this card is already the right place to extend with quick follow-up entries.
                      </Typography>
                    </DetailSection>
                  </Grid>
                </Grid>
              </Stack>
            </Box>
          </Stack>
        )}
      </DialogContent>
    </Drawer>
  );
}

function LeadsPage() {
  const theme = useTheme();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const detailCacheRef = useRef(new Map());
  const [searchInput, setSearchInput] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingLeadId, setEditingLeadId] = useState("");
  const [form, setForm] = useState(DEFAULT_LEAD_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formBusy, setFormBusy] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLead, setDetailLead] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [programs, setPrograms] = useState([]);
  const [staffOptions, setStaffOptions] = useState([]);
  const [insightRows, setInsightRows] = useState([]);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState("");
  const [leadSummary, setLeadSummary] = useState({
    NEW: 0,
    FOLLOW_UP_PENDING: 0,
    CONVERTED: 0,
    CLOSED_LOST: 0,
    total: 0,
  });
  const [sourcesSummary, setSourcesSummary] = useState([]);
  const [insightRefreshTick, setInsightRefreshTick] = useState(0);
  const [actionBusyKey, setActionBusyKey] = useState("");
  const [pipelineDragLeadId, setPipelineDragLeadId] = useState("");
  const [pipelineDropStatus, setPipelineDropStatus] = useState("");
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertingLead, setConvertingLead] = useState(null);
  const [conversionForm, setConversionForm] = useState(DEFAULT_CONVERSION_FORM);
  const [conversionErrors, setConversionErrors] = useState({});
  const [conversionBusy, setConversionBusy] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, severity: "success", message: "" });
  const activeView = LEAD_VIEW_OPTIONS.some((option) => option.value === searchParams.get("view"))
    ? searchParams.get("view")
    : "all";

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
  } = useServerTable(getLeads, {
    initialQuery: {
      sortBy: "createdAt",
      sortOrder: "desc",
      filters: {
        status: "",
        source: "",
        assignedStaffId: "",
        nextFollowUp: "",
      },
    },
  });

  useEffect(() => {
    const timeout = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(timeout);
  }, [searchInput, setSearch]);

  useEffect(() => {
    let isCurrent = true;

    const loadPrograms = async () => {
      try {
        const result = await getPrograms({
          page: 0,
          limit: 100,
          sortBy: "name",
          sortOrder: "asc",
          filters: { status: "ACTIVE" },
        });
        if (isCurrent) {
          setPrograms(result.rows || []);
        }
      } catch (err) {
        if (isCurrent) {
          setSnackbar({
            open: true,
            severity: "error",
            message: normalizeApiError(err, "Unable to load programs"),
          });
        }
      }
    };

    loadPrograms();
    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    let isCurrent = true;

    const loadStaff = async () => {
      try {
        const [adminResult, trainerResult] = await Promise.all([
          getAdmins({
            page: 0,
            limit: 100,
            sortBy: "fullName",
            sortOrder: "asc",
            filters: { status: "ACTIVE", role: "" },
          }),
          getTrainers({
            page: 0,
            limit: 100,
            sortBy: "fullName",
            sortOrder: "asc",
            filters: { status: "ACTIVE", trainerType: "" },
          }),
        ]);

        if (isCurrent) {
          setStaffOptions(buildStaffOptions(adminResult.rows || [], trainerResult.rows || []));
        }
      } catch (err) {
        if (isCurrent) {
          setSnackbar({
            open: true,
            severity: "warning",
            message: normalizeApiError(err, "Unable to load staff list"),
          });
        }
      }
    };

    loadStaff();
    return () => {
      isCurrent = false;
    };
  }, []);

  const refreshInsights = useCallback(() => {
    setInsightRefreshTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let isCurrent = true;
    setInsightsLoading(true);
    setInsightsError("");

    const insightQuery = {
      search: query.search,
      filters: {
        source: query.filters.source || "",
        assignedStaffId: query.filters.assignedStaffId || "",
        nextFollowUp: query.filters.nextFollowUp || "",
      },
    };

    const loadInsights = async () => {
      try {
        const [summaryResult, leadResult, followUpResult] = await Promise.all([
          getLeadSummary(insightQuery).catch(() => null),
          getLeads({
            page: 0,
            limit: 200,
            sortBy: "nextFollowUpAt",
            sortOrder: "asc",
            filters: {
              status: "",
              source: query.filters.source || "",
              assignedStaffId: query.filters.assignedStaffId || "",
              nextFollowUp: query.filters.nextFollowUp || "",
            },
            search: query.search,
          }),
          getLeadFollowUps({
            page: 0,
            limit: 200,
            sortBy: "nextFollowUpAt",
            sortOrder: "asc",
            filters: {
              source: query.filters.source || "",
              assignedStaffId: query.filters.assignedStaffId || "",
              nextFollowUp: query.filters.nextFollowUp || "",
            },
            search: query.search,
          }).catch(() => ({ rows: [] })),
        ]);

        if (!isCurrent) {
          return;
        }

        const insightLeadRows = leadResult?.rows || [];
        const followUpLeadRows = followUpResult?.rows || [];
        setInsightRows(followUpLeadRows.length ? followUpLeadRows : insightLeadRows);
        setLeadSummary(summaryResult || deriveLeadSummaryFromRows(insightLeadRows));
        setSourcesSummary(deriveSourceSummaryFromRows(insightLeadRows));
      } catch (err) {
        if (!isCurrent) {
          return;
        }
        setInsightsError(normalizeApiError(err, "Unable to load lead insights"));
        setInsightRows([]);
        setLeadSummary(deriveLeadSummaryFromRows(rows));
        setSourcesSummary(deriveSourceSummaryFromRows(rows));
      } finally {
        if (isCurrent) {
          setInsightsLoading(false);
        }
      }
    };

    loadInsights();

    return () => {
      isCurrent = false;
    };
  }, [
    insightRefreshTick,
    query.filters.assignedStaffId,
    query.filters.nextFollowUp,
    query.filters.source,
    query.search,
    rows,
  ]);

  const sourceOptions = useMemo(() => {
    const options = new Map();

    DEFAULT_SOURCE_OPTIONS.forEach((source) => {
      options.set(source, { value: source, label: formatLabel(source) });
    });

    [...rows, ...insightRows, detailLead, convertingLead]
      .filter(Boolean)
      .forEach((record) => {
        const source = String(record?.source || "").trim();
        if (source && !options.has(source)) {
          options.set(source, { value: source, label: formatLabel(source) });
        }
      });

    return Array.from(options.values()).sort((left, right) => left.label.localeCompare(right.label));
  }, [convertingLead, detailLead, insightRows, rows]);

  const tableRows = rows;
  const pipelineRows = useMemo(
    () => insightRows.filter((row) => matchesFollowUpFilter(row, query.filters.nextFollowUp)),
    [insightRows, query.filters.nextFollowUp]
  );
  const followUpRows = useMemo(
      () =>
        insightRows
          .filter((row) => normalizeLeadStatusKey(row.statusKey || row.status, "") !== "CONVERTED")
          .filter((row) => normalizeLeadStatusKey(row.statusKey || row.status, "") !== "CLOSED_LOST")
          .filter((row) => matchesFollowUpFilter(row, query.filters.nextFollowUp)),
    [insightRows, query.filters.nextFollowUp]
  );
  const groupedPipelineRows = useMemo(
    () =>
      LEAD_STATUSES.reduce((collection, status) => {
        collection[status] = pipelineRows.filter(
          (row) => normalizeLeadStatusKey(row.statusKey || row.status, "") === status
        );
        return collection;
      }, {}),
    [pipelineRows]
  );
  const followUpGroups = useMemo(() => {
    const groups = {
      OVERDUE: [],
      TODAY: [],
      UPCOMING: [],
      UNSCHEDULED: [],
    };

    followUpRows.forEach((row) => {
      const meta = getFollowUpMeta(row.nextFollowUpAt || row.nextFollowUpDate, row.followUpState);
      if (meta.state === "OVERDUE") {
        groups.OVERDUE.push(row);
      } else if (meta.state === "TODAY") {
        groups.TODAY.push(row);
      } else if (meta.state === "UPCOMING" || meta.state === "SOON") {
        groups.UPCOMING.push(row);
      } else {
        groups.UNSCHEDULED.push(row);
      }
    });

    const sortByFollowUp = (left, right) =>
      dayjs(left?.nextFollowUpAt || left?.nextFollowUpDate || 0).valueOf() -
      dayjs(right?.nextFollowUpAt || right?.nextFollowUpDate || 0).valueOf();

    return {
      OVERDUE: groups.OVERDUE.sort(sortByFollowUp),
      TODAY: groups.TODAY.sort(sortByFollowUp),
      UPCOMING: groups.UPCOMING.sort(sortByFollowUp),
      UNSCHEDULED: groups.UNSCHEDULED.sort((left, right) => (left.fullName || "").localeCompare(right.fullName || "")),
    };
  }, [followUpRows]);

  const openSnackbar = useCallback((severity, message) => {
    setSnackbar({ open: true, severity, message });
  }, []);

  const updateLeadCache = useCallback((leadId, nextLead) => {
    if (!leadId) {
      return;
    }
    detailCacheRef.current.set(leadId, nextLead);
  }, []);

  const handleCloseSnackbar = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  const handleSetView = (_, nextView) => {
    const nextParams = new URLSearchParams(searchParams);
    if (!nextView || nextView === "all") {
      nextParams.delete("view");
    } else {
      nextParams.set("view", nextView);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleCloseForm = () => {
    if (formBusy) {
      return;
    }
    setFormOpen(false);
    setEditingLeadId("");
    setForm(DEFAULT_LEAD_FORM);
    setFormErrors({});
  };

  const handleCloseDetail = () => {
    setDetailOpen(false);
    setDetailLead(null);
    setDetailError("");
    setDetailLoading(false);
  };

  const handleOpenCreate = () => {
    setEditingLeadId("");
    setForm(DEFAULT_LEAD_FORM);
    setFormErrors({});
    setFormOpen(true);
  };

  const handleOpenEdit = useCallback(
    async (lead) => {
      if (!lead?.id) {
        return;
      }

      try {
        setFormBusy(true);
        const detail = await getLeadById(lead.id);
        setEditingLeadId(detail.id);
        setForm(mapLeadToForm(detail));
        setFormErrors({});
        setFormOpen(true);
      } catch (err) {
        openSnackbar("error", normalizeApiError(err, "Unable to load lead"));
      } finally {
        setFormBusy(false);
      }
    },
    [openSnackbar]
  );

  const handleOpenDetail = useCallback(async (lead) => {
    if (!lead?.id) {
      return;
    }

    const cachedLead = detailCacheRef.current.get(lead.id);
    setDetailOpen(true);
    setDetailError("");
    setDetailLead(cachedLead || lead);
    setDetailLoading(true);

    try {
      const [detail, timeline] = await Promise.all([
        getLeadById(lead.id),
        getLeadTimeline(lead.id).catch(() => []),
      ]);
      const nextLead = mergeLeadRecord(detail, {
        activityTimeline:
          Array.isArray(detail.activityTimeline) && detail.activityTimeline.length
            ? detail.activityTimeline
            : timeline,
      });
      updateLeadCache(lead.id, nextLead);
      setDetailLead(nextLead);
    } catch (err) {
      setDetailError(normalizeApiError(err, "Unable to load lead details"));
      setDetailLead(cachedLead || lead);
    } finally {
      setDetailLoading(false);
    }
  }, [updateLeadCache]);

  const handleSubmit = async () => {
    const validation = validateLeadForm(form);
    setFormErrors(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }

    setFormBusy(true);
    try {
      const isEditing = Boolean(editingLeadId);
      const savedLead = isEditing ? await updateLead(editingLeadId, form) : await createLead(form);

      if (savedLead?.id) {
        updateLeadCache(savedLead.id, savedLead);
        if (detailLead?.id === savedLead.id) {
          setDetailLead((prev) => mergeLeadRecord(prev || {}, savedLead));
        }
      }

      reload();
      refreshInsights();
      setFormOpen(false);
      setEditingLeadId("");
      setForm(DEFAULT_LEAD_FORM);
      setFormErrors({});
      openSnackbar("success", `Lead ${isEditing ? "updated" : "created"} successfully.`);
    } catch (err) {
      openSnackbar("error", normalizeApiError(err, `Unable to ${editingLeadId ? "update" : "create"} lead`));
    } finally {
      setFormBusy(false);
    }
  };

  const handleStatusUpdate = useCallback(
    async (lead, nextStatus) => {
      if (!lead?.id) {
        return;
      }

      const currentStatus = normalizeLeadStatusKey(lead.statusKey || lead.status, "");
      if (!nextStatus || currentStatus === nextStatus) {
        return;
      }

      setActionBusyKey(`${lead.id}:${nextStatus}`);
      try {
        const updatedLead =
          nextStatus === "CONTACTED" && canMarkContacted(lead)
            ? await markLeadContacted(lead.id, {})
            : nextStatus === "CLOSED_LOST" && canMarkLeadLost(lead)
              ? await markLeadLost(lead.id, {})
              : await updateLead(lead.id, { status: nextStatus });
        const nextLead = mergeLeadRecord(lead, updatedLead);
        updateLeadCache(lead.id, nextLead);
        if (detailLead?.id === lead.id) {
          setDetailLead((prev) => mergeLeadRecord(prev || lead, nextLead));
        }
        reload();
        refreshInsights();
        openSnackbar("success", `Lead marked as ${formatLabel(nextStatus)}.`);
      } catch (err) {
        openSnackbar("error", normalizeApiError(err, "Unable to update lead status"));
      } finally {
        setActionBusyKey("");
      }
    },
    [detailLead?.id, openSnackbar, refreshInsights, reload, updateLeadCache]
  );

  const handleViewClient = useCallback(
    (lead) => {
      const clientId = lead?.clientId || lead?.convertedClientId;
      if (!clientId) {
        openSnackbar("warning", "This lead does not have a linked client record yet.");
        return;
      }
      navigate(`/clients?clientId=${encodeURIComponent(clientId)}`);
    },
    [navigate, openSnackbar]
  );

  const handleOpenConvert = useCallback((lead) => {
    if (!lead) {
      return;
    }
    if (!canConvertLead(lead) && (lead.clientId || lead.convertedClientId)) {
      handleViewClient(lead);
      return;
    }
    setConvertingLead(lead);
    setConversionForm(mapLeadToConversionForm(lead));
    setConversionErrors({});
    setConvertOpen(true);
  }, [handleViewClient]);

  const clearPipelineDragState = useCallback(() => {
    setPipelineDragLeadId("");
    setPipelineDropStatus("");
  }, []);

  const handlePipelineDragStart = useCallback(
    (event, lead) => {
      const currentStatus = normalizeLeadStatusKey(lead?.statusKey || lead?.status, "");
      const isBusy = Boolean(lead?.id) && actionBusyKey.startsWith(`${lead.id}:`);
      if (!lead?.id || currentStatus === "CONVERTED" || isBusy) {
        event.preventDefault();
        return;
      }

      const nextLeadId = String(lead.id);
      setPipelineDragLeadId(nextLeadId);
      setPipelineDropStatus(currentStatus);
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", nextLeadId);
    },
    [actionBusyKey]
  );

  const handlePipelineDragEnd = useCallback(() => {
    clearPipelineDragState();
  }, [clearPipelineDragState]);

  const handlePipelineColumnDragOver = useCallback(
    (event, status) => {
      if (!pipelineDragLeadId) {
        return;
      }

      event.preventDefault();
      event.dataTransfer.dropEffect = status === "CONVERTED" ? "copy" : "move";
      if (pipelineDropStatus !== status) {
        setPipelineDropStatus(status);
      }
    },
    [pipelineDragLeadId, pipelineDropStatus]
  );

  const handlePipelineColumnDrop = useCallback(
    (event, status) => {
      event.preventDefault();

      const leadId = pipelineDragLeadId || event.dataTransfer.getData("text/plain");
      clearPipelineDragState();
      if (!leadId) {
        return;
      }

      const lead = pipelineRows.find((row) => String(row.id) === String(leadId));
      if (!lead) {
        return;
      }

      const currentStatus = normalizeLeadStatusKey(lead.statusKey || lead.status, "");
      if (!status || currentStatus === status) {
        return;
      }

      if (status === "CONVERTED") {
        handleOpenConvert(lead);
        return;
      }

      handleStatusUpdate(lead, status);
    },
    [clearPipelineDragState, handleOpenConvert, handleStatusUpdate, pipelineDragLeadId, pipelineRows]
  );

  const handleCloseConvert = () => {
    if (conversionBusy) {
      return;
    }
    setConvertOpen(false);
    setConvertingLead(null);
    setConversionForm(DEFAULT_CONVERSION_FORM);
    setConversionErrors({});
  };

  const handleSubmitConversion = async () => {
    const validation = validateConversionForm(conversionForm);
    setConversionErrors(validation);
    if (Object.keys(validation).length > 0 || !convertingLead?.id) {
      return;
    }

    setConversionBusy(true);
    setActionBusyKey(`${convertingLead.id}:CONVERT`);
    try {
      const selectedProgram = programs.find(
        (program) => String(program.id) === String(conversionForm.programId || "")
      );
      const resolvedDurationType = normalizeDurationType(conversionForm.durationType);
      const regularFee = getProgramFeeByDuration(selectedProgram, resolvedDurationType);
      const joiningFee = regularFee === null ? null : regularFee + getProgramAdmissionFee(selectedProgram);
      const result = await convertLeadToClient(convertingLead.id, {
        ...conversionForm,
        age: conversionForm.age ? Number(conversionForm.age) : undefined,
        packageId: conversionForm.programId,
        durationType: resolvedDurationType,
        customDurationDays:
          resolvedDurationType === "CUSTOM"
            ? Number(conversionForm.customDurationDays)
            : undefined,
        joiningFee: joiningFee ?? 0,
        regularFee: regularFee ?? 0,
      });

      const clientId = result?.clientId || result?.client?.id || convertingLead?.clientId || "";
      const nextLead = mergeLeadRecord(convertingLead, {
        ...(result?.lead || {}),
        status: "Converted",
        statusKey: "CONVERTED",
        clientId,
        convertedClientId: clientId,
        convertedClientName: result?.client?.fullName || convertingLead?.convertedClientName || "",
      });

      updateLeadCache(convertingLead.id, nextLead);
      if (detailLead?.id === convertingLead.id) {
        setDetailLead((prev) => mergeLeadRecord(prev || convertingLead, nextLead));
      }

      setConvertOpen(false);
      setConvertingLead(null);
      setConversionForm(DEFAULT_CONVERSION_FORM);
      setConversionErrors({});
      reload();
      refreshInsights();
      openSnackbar("success", "Lead converted to client successfully.");
    } catch (err) {
      openSnackbar("error", normalizeApiError(err, "Unable to convert lead to client"));
    } finally {
      setConversionBusy(false);
      setActionBusyKey("");
    }
  };

  const columns = useMemo(
    () => [
      {
        id: "fullName",
        label: "Name",
        sortable: true,
        minWidth: 220,
        render: (_, row) => (
          <Stack spacing={0.35} sx={{ minWidth: 0 }}>
            <Button
              variant="text"
              onClick={() => handleOpenDetail(row)}
              sx={{
                minWidth: 0,
                px: 0,
                py: 0.2,
                justifyContent: "flex-start",
                textTransform: "none",
                fontWeight: 700,
              }}
            >
              {row.fullName || "-"}
            </Button>
            <Typography variant="caption" color="text.secondary" noWrap>
              {row.email || row.whatsappNumber || "-"}
            </Typography>
          </Stack>
        ),
      },
      { id: "phoneNumber", label: "Phone", minWidth: 140 },
      {
        id: "interestedProgram",
        label: "Interested Program",
        minWidth: 170,
        render: (_, row) => row.interestedProgramName || row.interestedProgramLabel || "-",
      },
      {
        id: "source",
        label: "Source",
        minWidth: 130,
        render: (value) => value ? formatLabel(value) : "-",
      },
      {
        id: "status",
        label: "Status",
        sortable: true,
        minWidth: 150,
        render: (value, row) => <LeadStatusChip status={value} statusKey={row.statusKey} />,
      },
      {
        id: "assignedStaff",
        label: "Assigned To",
        minWidth: 160,
        render: (_, row) => row.assignedStaffName || "-",
      },
      {
        id: "nextFollowUpAt",
        label: "Next Follow-up",
        sortable: true,
        minWidth: 180,
        render: (value, row) => {
          const meta = getFollowUpMeta(value, row.followUpState);
          return (
            <Stack spacing={0.4} sx={{ minWidth: 0 }}>
              <Typography
                variant="body2"
                fontWeight={meta.state === "OVERDUE" ? 700 : 600}
                color={meta.state === "OVERDUE" ? "error.main" : "text.primary"}
              >
                {value ? formatDate(value) : "Not Scheduled"}
              </Typography>
              <Chip
                size="small"
                color={meta.color}
                label={meta.label}
                sx={{ alignSelf: "flex-start", height: 22 }}
              />
            </Stack>
          );
        },
      },
      {
        id: "actions",
        label: "Actions",
        minWidth: 290,
        render: (_, row) => (
          <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
            <IconButton size="small" onClick={() => handleOpenDetail(row)} title="View lead">
              <RemoveRedEye fontSize="small" />
            </IconButton>
            {normalizeLeadStatusKey(row.statusKey || row.status, "") !== "CONVERTED" ? (
              <IconButton size="small" onClick={() => handleOpenEdit(row)} title="Edit lead">
                <Edit fontSize="small" />
              </IconButton>
            ) : null}
            {canMarkContacted(row) ? (
              <IconButton
                size="small"
                onClick={() => handleStatusUpdate(row, "CONTACTED")}
                title="Mark contacted"
                disabled={actionBusyKey === `${row.id}:CONTACTED`}
              >
                <CheckCircleOutline fontSize="small" />
              </IconButton>
            ) : null}
            {row.clientId || row.convertedClientId ? (
              <Button size="small" variant="outlined" onClick={() => handleViewClient(row)} startIcon={<NorthEast />}>
                View Client
              </Button>
            ) : canConvertLead(row) ? (
              <Button
                size="small"
                variant="contained"
                color="success"
                onClick={() => handleOpenConvert(row)}
                startIcon={<SwapHoriz />}
                disabled={actionBusyKey === `${row.id}:CONVERT`}
              >
                Convert
              </Button>
            ) : null}
            {canMarkLeadLost(row) ? (
              <Button
                size="small"
                variant="text"
                color="error"
                onClick={() => handleStatusUpdate(row, "CLOSED_LOST")}
                disabled={actionBusyKey === `${row.id}:CLOSED_LOST`}
              >
                Mark Lost
              </Button>
            ) : null}
          </Stack>
        ),
      },
    ],
    [actionBusyKey, handleOpenConvert, handleOpenDetail, handleOpenEdit, handleStatusUpdate, handleViewClient]
  );

  const renderMobileLeadCard = useCallback(
    (row) => {
      const followUpMeta = getFollowUpMeta(row.nextFollowUpAt || row.nextFollowUpDate, row.followUpState);
      return (
        <Paper
          variant="outlined"
          onClick={() => handleOpenDetail(row)}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              handleOpenDetail(row);
            }
          }}
          sx={{
            px: 1.35,
            py: 1.15,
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
          }}
        >
          <Stack direction="row" spacing={1.1} alignItems="center">
            <Avatar
              sx={{
                width: 36,
                height: 36,
                bgcolor:
                  normalizeLeadStatusKey(row.statusKey || row.status, "") === "CONVERTED"
                    ? "success.light"
                    : normalizeLeadStatusKey(row.statusKey || row.status, "") === "CLOSED_LOST"
                      ? "error.light"
                      : "primary.light",
                color: "#fff",
                fontSize: "0.82rem",
                fontWeight: 700,
              }}
            >
              {getLeadInitials(row.fullName)}
            </Avatar>
            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                <Typography variant="subtitle1" fontWeight={700} noWrap sx={{ lineHeight: 1.15 }}>
                  {row.fullName || "-"}
                </Typography>
                <LeadStatusChip status={row.status} statusKey={row.statusKey} size="small" variant="filled" />
              </Stack>
              <Typography variant="caption" color="text.secondary" noWrap>
                {`${row.phoneNumber || "-"}${row.source ? ` | ${formatLabel(row.source)}` : ""}`}
              </Typography>
              <Stack direction="row" spacing={1} mt={0.5} useFlexGap flexWrap="wrap" alignItems="center">
                <Typography variant="caption" color="text.secondary">
                  {row.interestedProgramName || row.interestedProgramLabel || "No program selected"}
                </Typography>
                <Chip
                  size="small"
                  color={followUpMeta.color}
                  icon={<Schedule sx={{ fontSize: 13 }} />}
                  label={row.nextFollowUpAt ? formatDate(row.nextFollowUpAt, "DD MMM") : "No follow-up"}
                  sx={{ height: 20, "& .MuiChip-label": { px: 0.8, fontSize: "0.58rem" } }}
                />
              </Stack>
            </Box>
          </Stack>
        </Paper>
      );
    },
    [handleOpenDetail, theme.palette.mode]
  );

  const allLeadsContent = (
    <Stack spacing={2}>
      <Grid container spacing={2}>
        {[
          { label: "New", count: leadSummary.NEW, status: "NEW" },
          { label: "Follow-up Pending", count: leadSummary.FOLLOW_UP_PENDING, status: "FOLLOW_UP_PENDING" },
          { label: "Converted", count: leadSummary.CONVERTED, status: "CONVERTED" },
          { label: "Closed Lost", count: leadSummary.CLOSED_LOST, status: "CLOSED_LOST" },
        ].map((card) => (
          <Grid item xs={12} sm={6} lg={3} key={card.status}>
            <LeadSummaryCard
              label={card.label}
              count={card.count}
              status={card.status}
              active={query.filters.status === card.status}
              onClick={() => {
                handleSetView(null, "all");
                setFilter("status", query.filters.status === card.status ? "" : card.status);
              }}
            />
          </Grid>
        ))}
      </Grid>

      <Paper sx={{ p: 2 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              label="Search by name, phone, email"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth>
              <InputLabel>Status</InputLabel>
              <Select
                label="Status"
                value={query.filters.status || ""}
                onChange={(event) => setFilter("status", event.target.value)}
              >
                <MenuItem value="">All</MenuItem>
                {LEAD_STATUSES.map((status) => (
                  <MenuItem key={status} value={status}>
                    {formatLabel(status)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth>
              <InputLabel>Source</InputLabel>
              <Select
                label="Source"
                value={query.filters.source || ""}
                onChange={(event) => setFilter("source", event.target.value)}
              >
                <MenuItem value="">All</MenuItem>
                {sourceOptions.map((source) => (
                  <MenuItem key={source.value} value={source.value}>
                    {source.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth>
              <InputLabel>Assigned Staff</InputLabel>
              <Select
                label="Assigned Staff"
                value={query.filters.assignedStaffId || ""}
                onChange={(event) => setFilter("assignedStaffId", event.target.value)}
              >
                <MenuItem value="">All</MenuItem>
                {staffOptions.map((staff) => (
                  <MenuItem key={`${staff.id || staff.value}`} value={staff.value}>
                    {staff.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth>
              <InputLabel>Next Follow-up</InputLabel>
              <Select
                label="Next Follow-up"
                value={query.filters.nextFollowUp || ""}
                onChange={(event) => setFilter("nextFollowUp", event.target.value)}
              >
                {FOLLOW_UP_FILTER_OPTIONS.map((option) => (
                  <MenuItem key={option.value || "ALL"} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Paper>

      <ServerTable
        columns={columns}
        rows={tableRows}
        loading={loading}
        page={query.page}
        rowsPerPage={query.limit}
        total={total}
        sortBy={query.sortBy}
        sortOrder={query.sortOrder}
        onPageChange={setPage}
        onRowsPerPageChange={setLimit}
        onSortChange={toggleSort}
        emptyMessage="No leads found."
        mobileCardRenderer={renderMobileLeadCard}
      />
    </Stack>
  );

  const pipelineContent = (
    <Stack spacing={2}>
      <Paper sx={{ p: 2 }}>
        <Stack spacing={0.6}>
          <Typography variant="subtitle1" fontWeight={700}>
            Simple Pipeline
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Drag a card into another stage to update it, or click any card to open the CRM drawer.
          </Typography>
        </Stack>
      </Paper>

      <Box sx={{ overflowX: "auto", pb: 1 }}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: `repeat(${LEAD_STATUSES.length}, minmax(250px, 1fr))`,
            gap: 2,
            minWidth: 1560,
          }}
        >
          {LEAD_STATUSES.map((status) => (
            <Paper
              key={status}
              variant="outlined"
              onDragOver={(event) => handlePipelineColumnDragOver(event, status)}
              onDrop={(event) => handlePipelineColumnDrop(event, status)}
              sx={{
                p: 1.5,
                borderRadius: 3,
                minHeight: 520,
                borderColor: pipelineDropStatus === status ? "primary.main" : "divider",
                backgroundColor: pipelineDropStatus === status ? "action.hover" : "background.paper",
                boxShadow:
                  pipelineDropStatus === status ? `0 0 0 1px ${theme.palette.primary.main}` : "none",
                transition: theme.transitions.create(["background-color", "border-color", "box-shadow"], {
                  duration: theme.transitions.duration.shorter,
                }),
              }}
            >
              <Stack spacing={1.25} sx={{ height: "100%" }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                  <Typography fontWeight={700}>{formatLabel(status)}</Typography>
                  <LeadStatusChip statusKey={status} />
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {groupedPipelineRows[status]?.length || 0} lead{groupedPipelineRows[status]?.length === 1 ? "" : "s"}
                </Typography>
                <Stack spacing={1} sx={{ flexGrow: 1 }}>
                  {groupedPipelineRows[status]?.length ? (
                    groupedPipelineRows[status].map((lead) => {
                      const leadStatusKey = normalizeLeadStatusKey(lead.statusKey || lead.status, "");
                      const isDragging = String(lead.id) === pipelineDragLeadId;
                      const isDragDisabled =
                        leadStatusKey === "CONVERTED" ||
                        (lead?.id ? actionBusyKey.startsWith(`${lead.id}:`) : false);
                      const followUpMeta = getFollowUpMeta(
                        lead.nextFollowUpAt || lead.nextFollowUpDate,
                        lead.followUpState
                      );
                      return (
                        <Paper
                          key={lead.id}
                          variant="outlined"
                          draggable={!isDragDisabled}
                          onDragStart={(event) => handlePipelineDragStart(event, lead)}
                          onDragEnd={handlePipelineDragEnd}
                          onClick={() => handleOpenDetail(lead)}
                          role="button"
                          tabIndex={0}
                          aria-grabbed={isDragging}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              handleOpenDetail(lead);
                            }
                          }}
                          sx={{
                            p: 1.3,
                            borderRadius: 2.5,
                            cursor: isDragDisabled ? "pointer" : "grab",
                            borderColor: followUpMeta.state === "OVERDUE" ? "error.light" : "divider",
                            backgroundColor:
                              followUpMeta.state === "OVERDUE" ? "rgba(244, 67, 54, 0.04)" : "background.paper",
                            opacity: isDragging ? 0.45 : 1,
                            transform: isDragging ? "scale(0.98)" : "none",
                            transition: theme.transitions.create(["opacity", "transform"], {
                              duration: theme.transitions.duration.shorter,
                            }),
                          }}
                        >
                          <Stack spacing={0.85}>
                            <Typography fontWeight={700}>{lead.fullName || "-"}</Typography>
                            <Typography variant="body2" color="text.secondary">
                              {lead.phoneNumber || "-"}
                            </Typography>
                            <Typography variant="body2">
                              {lead.interestedProgramName || lead.interestedProgramLabel || "No interested program"}
                            </Typography>
                            <Stack direction="row" spacing={0.6} useFlexGap flexWrap="wrap">
                              <Chip size="small" variant="outlined" label={lead.assignedStaffName || "Unassigned"} />
                              <Chip size="small" color={followUpMeta.color} label={followUpMeta.label} />
                            </Stack>
                          </Stack>
                        </Paper>
                      );
                    })
                  ) : (
                    <Paper
                      variant="outlined"
                      sx={{
                        p: 2,
                        borderRadius: 2.5,
                        borderStyle: "dashed",
                        color: "text.secondary",
                        textAlign: "center",
                      }}
                    >
                      No leads in this stage.
                    </Paper>
                  )}
                </Stack>
              </Stack>
            </Paper>
          ))}
        </Box>
      </Box>
    </Stack>
  );

  const followUpsContent = (
    <Stack spacing={2}>
      {[
        { key: "OVERDUE", title: "Overdue", description: "Follow-ups that already slipped past the planned date." },
        { key: "TODAY", title: "Due Today", description: "Leads that need attention before the day closes." },
        { key: "UPCOMING", title: "Upcoming", description: "Planned follow-ups coming up next." },
        { key: "UNSCHEDULED", title: "Needs Scheduling", description: "Leads without any next follow-up date." },
      ].map((section) => (
        <DetailSection key={section.key} title={section.title} description={section.description}>
          {followUpGroups[section.key]?.length ? (
            <Stack spacing={1}>
              {followUpGroups[section.key].map((lead) => {
                const meta = getFollowUpMeta(lead.nextFollowUpAt || lead.nextFollowUpDate, lead.followUpState);
                return (
                  <Paper key={lead.id} variant="outlined" sx={{ p: 1.5, borderRadius: 2.5 }}>
                    <Stack
                      direction={{ xs: "column", md: "row" }}
                      justifyContent="space-between"
                      spacing={1.25}
                      alignItems={{ md: "center" }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Button
                          variant="text"
                          sx={{ px: 0, py: 0, minWidth: 0, textTransform: "none", fontWeight: 700 }}
                          onClick={() => handleOpenDetail(lead)}
                        >
                          {lead.fullName || "-"}
                        </Button>
                        <Typography variant="body2" color="text.secondary">
                          {lead.phoneNumber || "-"}{" "}
                          {lead.interestedProgramName || lead.interestedProgramLabel
                            ? `| ${lead.interestedProgramName || lead.interestedProgramLabel}`
                            : ""}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center">
                        <Chip size="small" variant="outlined" label={lead.assignedStaffName || "Unassigned"} />
                        <LeadStatusChip status={lead.status} statusKey={lead.statusKey} variant="outlined" />
                        <Chip
                          size="small"
                          color={meta.color}
                          icon={<EventAvailable sx={{ fontSize: 14 }} />}
                          label={lead.nextFollowUpAt ? formatDate(lead.nextFollowUpAt) : meta.label}
                        />
                      </Stack>
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>
          ) : (
            <Typography variant="body2" color="text.secondary">
              No leads in this bucket.
            </Typography>
          )}
        </DetailSection>
      ))}
    </Stack>
  );

  const sourcesContent = (
    <Grid container spacing={2}>
      {sourcesSummary.length ? (
        sourcesSummary.map((source) => {
          const conversionRate = source.count > 0 ? Math.round((source.convertedCount / source.count) * 100) : 0;
          return (
            <Grid item xs={12} md={6} lg={4} key={source.source}>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 3, height: "100%" }}>
                <Stack spacing={1.35}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                    <Typography variant="subtitle1" fontWeight={700}>
                      {formatLabel(source.source)}
                    </Typography>
                    <Chip size="small" variant="outlined" label={`${conversionRate}% conv.`} />
                  </Stack>
                  <Grid container spacing={1.5}>
                    <Grid item xs={6}>
                      <SummaryMetric label="Leads" value={source.count} />
                    </Grid>
                    <Grid item xs={6}>
                      <SummaryMetric label="Converted" value={source.convertedCount} tone="success" />
                    </Grid>
                  </Grid>
                  <Typography variant="body2" color="text.secondary">
                    Use this as the base view for future source analytics and campaign ROI.
                  </Typography>
                </Stack>
              </Paper>
            </Grid>
          );
        })
      ) : (
        <Grid item xs={12}>
          <Paper variant="outlined" sx={{ p: 3, borderRadius: 3, textAlign: "center" }}>
            <Typography variant="subtitle1" fontWeight={700}>
              No source data yet
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Source summary will appear here once leads start flowing through the CRM.
            </Typography>
          </Paper>
        </Grid>
      )}
    </Grid>
  );

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle="Track enquiries, stay ahead of follow-ups, and convert warm prospects into paying clients."
        actions={
          <Button variant="contained" startIcon={<Add />} onClick={handleOpenCreate}>
            Add Lead
          </Button>
        }
      />

      <Stack spacing={2}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        {insightsError ? <Alert severity="warning">{insightsError}</Alert> : null}

        <Paper sx={{ px: 1, py: 0.5 }}>
          <Tabs
            value={activeView}
            onChange={handleSetView}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
          >
            {LEAD_VIEW_OPTIONS.map((option) => (
              <Tab key={option.value} value={option.value} label={option.label} />
            ))}
          </Tabs>
        </Paper>

        {insightsLoading && activeView !== "all" ? (
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="body2" color="text.secondary">
              Loading lead insights...
            </Typography>
          </Paper>
        ) : null}

        {activeView === "all" ? allLeadsContent : null}
        {activeView === "pipeline" ? pipelineContent : null}
        {activeView === "follow-ups" ? followUpsContent : null}
        {activeView === "sources" ? sourcesContent : null}
      </Stack>

      <LeadFormDialog
        open={formOpen}
        onClose={handleCloseForm}
        onSubmit={handleSubmit}
        form={form}
        setForm={setForm}
        errors={formErrors}
        setErrors={setFormErrors}
        staffOptions={staffOptions}
        programs={programs}
        sourceOptions={sourceOptions}
        submitting={formBusy}
        isEditing={Boolean(editingLeadId)}
      />

      <LeadDetailsDrawer
        open={detailOpen}
        onClose={handleCloseDetail}
        lead={detailLead}
        loading={detailLoading}
        error={detailError}
        onEdit={handleOpenEdit}
        onMarkContacted={(lead) => handleStatusUpdate(lead, "CONTACTED")}
        onConvert={handleOpenConvert}
        onViewClient={handleViewClient}
        onMarkLost={(lead) => handleStatusUpdate(lead, "CLOSED_LOST")}
        actionBusy={Boolean(detailLead?.id) && actionBusyKey.startsWith(`${detailLead.id}:`)}
      />

      <LeadConversionDialog
        open={convertOpen}
        onClose={handleCloseConvert}
        onSubmit={handleSubmitConversion}
        form={conversionForm}
        setForm={setConversionForm}
        errors={conversionErrors}
        setErrors={setConversionErrors}
        programs={programs}
        submitting={conversionBusy}
        lead={convertingLead}
      />

      <Snackbar
        open={snackbar.open}
        autoHideDuration={3500}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        sx={{ zIndex: (muiTheme) => muiTheme.zIndex.modal + 20, mt: 1 }}
      >
        <Alert severity={snackbar.severity} onClose={handleCloseSnackbar} variant="filled" sx={{ width: "100%" }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </>
  );
}

export default LeadsPage;

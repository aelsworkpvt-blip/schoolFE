import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  FormControl,
  FormControlLabel,
  FormHelperText,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Switch,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  Add,
  CheckCircleOutline,
  Edit,
  PersonOff,
  RemoveRedEye,
  UploadFile,
} from "@mui/icons-material";
import PageHeader from "../components/common/PageHeader";
import ResponsiveDialog from "../components/common/ResponsiveDialog";
import ServerTable from "../components/common/ServerTable";
import useServerTable from "../hooks/useServerTable";
import { normalizeApiError } from "../api/helpers";
import {
  createTrainer,
  getTrainerById,
  getTrainers,
  updateTrainer,
  updateTrainerStatus,
} from "../api/services/trainerService";
import { formatCurrency, formatDate } from "../utils/format";

const GENDER_OPTIONS = ["MALE", "FEMALE", "OTHER"];
const TRAINER_TYPE_OPTIONS = ["PERSONAL", "FLOOR", "GROUP", "SPECIALIST", "FREELANCE"];
const TRAINER_STATUS_OPTIONS = ["ACTIVE", "INACTIVE"];
const WORKING_DAY_OPTIONS = [
  { value: "MON", label: "Mon" },
  { value: "TUE", label: "Tue" },
  { value: "WED", label: "Wed" },
  { value: "THU", label: "Thu" },
  { value: "FRI", label: "Fri" },
  { value: "SAT", label: "Sat" },
  { value: "SUN", label: "Sun" },
];
const PAYMENT_MODEL_OPTIONS = ["FIXED", "PER_SESSION", "COMMISSION"];

function createDefaultTrainerForm() {
  return {
    fullName: "",
    phoneNumber: "",
    whatsappNumber: "",
    email: "",
    gender: "",
    photo: "",
    trainerType: "PERSONAL",
    specializationDraft: "",
    specializations: [],
    experienceYears: "",
    workingDays: [],
    workingHoursStart: "",
    workingHoursEnd: "",
    status: "ACTIVE",
    compensationEnabled: false,
    paymentModel: "FIXED",
    fixedAmount: "",
    perSessionRate: "",
    commissionPercent: "",
  };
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

function formatExperience(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return "-";
  }
  return `${parsed} year${parsed === 1 ? "" : "s"}`;
}

function formatWorkingDays(values) {
  const days = Array.isArray(values) ? values : [];
  if (!days.length) {
    return "-";
  }

  return days
    .map((value) => WORKING_DAY_OPTIONS.find((item) => item.value === value)?.label || value)
    .join(", ");
}

function formatTimeRange(start, end) {
  if (!start && !end) {
    return "-";
  }
  if (!start || !end) {
    return `${start || "-"} - ${end || "-"}`;
  }
  return `${start} - ${end}`;
}

function getTrainerInitials(value) {
  const name = String(value || "").trim();
  if (!name) {
    return "T";
  }

  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function getTrainerStatusColor(status) {
  return String(status || "").toUpperCase() === "ACTIVE" ? "success" : "default";
}

function resolvePaymentMetricLabel(paymentModel) {
  if (paymentModel === "PER_SESSION") {
    return "Per Session Rate";
  }
  if (paymentModel === "COMMISSION") {
    return "Commission Percent";
  }
  return "Fixed Amount";
}

function resolvePaymentMetricValue(trainer) {
  if (!trainer?.compensationEnabled) {
    return "-";
  }
  if (trainer.paymentModel === "PER_SESSION") {
    return trainer.perSessionRate != null ? formatCurrency(trainer.perSessionRate) : "-";
  }
  if (trainer.paymentModel === "COMMISSION") {
    return trainer.commissionPercent != null ? `${trainer.commissionPercent}%` : "-";
  }
  return trainer.fixedAmount != null ? formatCurrency(trainer.fixedAmount) : "-";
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

function mapTrainerToForm(trainer) {
  return {
    fullName: trainer?.fullName || "",
    phoneNumber: trainer?.phoneNumber || "",
    whatsappNumber: trainer?.whatsappNumber || "",
    email: trainer?.email || "",
    gender: trainer?.gender || "",
    photo: trainer?.photo || "",
    trainerType: trainer?.trainerType || "PERSONAL",
    specializationDraft: "",
    specializations: Array.isArray(trainer?.specializations) ? trainer.specializations : [],
    experienceYears:
      trainer?.experienceYears === null || trainer?.experienceYears === undefined
        ? ""
        : String(trainer.experienceYears),
    workingDays: Array.isArray(trainer?.workingDays) ? trainer.workingDays : [],
    workingHoursStart: trainer?.workingHoursStart || "",
    workingHoursEnd: trainer?.workingHoursEnd || "",
    status: trainer?.status || "ACTIVE",
    compensationEnabled: Boolean(trainer?.compensationEnabled),
    paymentModel: trainer?.paymentModel || "FIXED",
    fixedAmount:
      trainer?.fixedAmount === null || trainer?.fixedAmount === undefined ? "" : String(trainer.fixedAmount),
    perSessionRate:
      trainer?.perSessionRate === null || trainer?.perSessionRate === undefined
        ? ""
        : String(trainer.perSessionRate),
    commissionPercent:
      trainer?.commissionPercent === null || trainer?.commissionPercent === undefined
        ? ""
        : String(trainer.commissionPercent),
  };
}

function buildTrainerPayload(form) {
  const experienceYears =
    form.experienceYears === ""
      ? null
      : Number.isFinite(Number(form.experienceYears))
        ? Number(form.experienceYears)
        : null;
  const fixedAmount =
    form.fixedAmount === "" ? null : Number.isFinite(Number(form.fixedAmount)) ? Number(form.fixedAmount) : null;
  const perSessionRate =
    form.perSessionRate === ""
      ? null
      : Number.isFinite(Number(form.perSessionRate))
        ? Number(form.perSessionRate)
        : null;
  const commissionPercent =
    form.commissionPercent === ""
      ? null
      : Number.isFinite(Number(form.commissionPercent))
        ? Number(form.commissionPercent)
        : null;

  return {
    fullName: form.fullName.trim(),
    phoneNumber: form.phoneNumber.trim(),
    whatsappNumber: form.whatsappNumber.trim(),
    email: form.email.trim(),
    gender: form.gender,
    photo: form.photo,
    trainerType: form.trainerType,
    specializations: form.specializations,
    experienceYears,
    workingDays: form.workingDays,
    workingHoursStart: form.workingHoursStart,
    workingHoursEnd: form.workingHoursEnd,
    status: form.status,
    compensationEnabled: Boolean(form.compensationEnabled),
    paymentModel: form.compensationEnabled ? form.paymentModel : "",
    fixedAmount: form.compensationEnabled && form.paymentModel === "FIXED" ? fixedAmount : null,
    perSessionRate:
      form.compensationEnabled && form.paymentModel === "PER_SESSION" ? perSessionRate : null,
    commissionPercent:
      form.compensationEnabled && form.paymentModel === "COMMISSION" ? commissionPercent : null,
  };
}

function validateTrainerForm(form) {
  const errors = {};
  const emailValue = String(form.email || "").trim();

  if (!String(form.fullName || "").trim()) {
    errors.fullName = "Full name is required.";
  }
  if (!String(form.phoneNumber || "").trim()) {
    errors.phoneNumber = "Phone number is required.";
  }
  if (emailValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
    errors.email = "Enter a valid email address.";
  }
  if (form.experienceYears !== "") {
    const value = Number(form.experienceYears);
    if (!Number.isFinite(value) || value < 0) {
      errors.experienceYears = "Experience must be 0 or more.";
    }
  }
  if ((form.workingHoursStart && !form.workingHoursEnd) || (!form.workingHoursStart && form.workingHoursEnd)) {
    errors.workingHoursStart = "Both start and end time are required.";
    errors.workingHoursEnd = "Both start and end time are required.";
  }
  if (form.workingHoursStart && form.workingHoursEnd && form.workingHoursStart >= form.workingHoursEnd) {
    errors.workingHoursEnd = "End time must be later than start time.";
  }

  if (form.compensationEnabled) {
    if (!form.paymentModel) {
      errors.paymentModel = "Select a payment model.";
    }
    if (form.paymentModel === "FIXED") {
      const value = Number(form.fixedAmount);
      if (!Number.isFinite(value) || value < 0) {
        errors.fixedAmount = "Enter a valid fixed amount.";
      }
    }
    if (form.paymentModel === "PER_SESSION") {
      const value = Number(form.perSessionRate);
      if (!Number.isFinite(value) || value < 0) {
        errors.perSessionRate = "Enter a valid per session rate.";
      }
    }
    if (form.paymentModel === "COMMISSION") {
      const value = Number(form.commissionPercent);
      if (!Number.isFinite(value) || value < 0 || value > 100) {
        errors.commissionPercent = "Commission percent must be between 0 and 100.";
      }
    }
  }

  return errors;
}

function TrainerFormDialog({
  open,
  onClose,
  onSubmit,
  form,
  setForm,
  errors,
  setErrors,
  isEditing,
  submitting,
  photoInputRef,
  onPhotoFileChange,
  onAddSpecialization,
  onRemoveSpecialization,
  onSpecializationKeyDown,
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

  const paymentMetricField =
    form.paymentModel === "PER_SESSION"
      ? {
          name: "perSessionRate",
          label: "Per Session Rate",
          helperText: errors.perSessionRate || "",
          value: form.perSessionRate,
        }
      : form.paymentModel === "COMMISSION"
        ? {
            name: "commissionPercent",
            label: "Commission Percent",
            helperText: errors.commissionPercent || "",
            value: form.commissionPercent,
          }
        : {
            name: "fixedAmount",
            label: "Fixed Amount",
            helperText: errors.fixedAmount || "",
            value: form.fixedAmount,
          };

  return (
    <ResponsiveDialog open={open} onClose={submitting ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>{isEditing ? "Edit Trainer" : "Add Trainer"}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2} mt={0}>
          <Grid item xs={12}>
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={2}
                alignItems={{ xs: "flex-start", sm: "center" }}
              >
                <Avatar
                  src={form.photo || undefined}
                  sx={{
                    width: 72,
                    height: 72,
                    bgcolor: "primary.main",
                    color: "primary.contrastText",
                    fontWeight: 700,
                    fontSize: "1.25rem",
                  }}
                >
                  {getTrainerInitials(form.fullName)}
                </Avatar>
                <Stack spacing={0.6} sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography variant="subtitle1" fontWeight={700}>
                    Profile Photo
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Keep the trainer profile consistent with the client detail cards.
                  </Typography>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1} useFlexGap>
                    <Button variant="outlined" startIcon={<UploadFile />} onClick={() => photoInputRef.current?.click()}>
                      Upload Photo
                    </Button>
                    {form.photo ? (
                      <Button variant="text" color="inherit" onClick={() => updateField("photo", "")}>
                        Remove Photo
                      </Button>
                    ) : null}
                  </Stack>
                </Stack>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={onPhotoFileChange}
                />
              </Stack>
            </Paper>
          </Grid>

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
              error={Boolean(errors.email)}
              helperText={errors.email || ""}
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
                <MenuItem value="">Select gender</MenuItem>
                {GENDER_OPTIONS.map((option) => (
                  <MenuItem key={option} value={option}>
                    {formatLabel(option)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={4}>
            <FormControl fullWidth>
              <InputLabel>Trainer Type</InputLabel>
              <Select
                label="Trainer Type"
                value={form.trainerType}
                onChange={(event) => updateField("trainerType", event.target.value)}
              >
                {TRAINER_TYPE_OPTIONS.map((option) => (
                  <MenuItem key={option} value={option}>
                    {formatLabel(option)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={4}>
            <FormControl fullWidth>
              <InputLabel>Status</InputLabel>
              <Select
                label="Status"
                value={form.status}
                onChange={(event) => updateField("status", event.target.value)}
              >
                {TRAINER_STATUS_OPTIONS.map((option) => (
                  <MenuItem key={option} value={option}>
                    {formatLabel(option)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={4}>
            <TextField
              label="Experience (years)"
              type="number"
              value={form.experienceYears}
              onChange={(event) => updateField("experienceYears", event.target.value)}
              fullWidth
              inputProps={{ min: 0 }}
              error={Boolean(errors.experienceYears)}
              helperText={errors.experienceYears || ""}
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <FormControl fullWidth>
              <InputLabel>Working Days</InputLabel>
              <Select
                multiple
                label="Working Days"
                value={form.workingDays}
                onChange={(event) =>
                  updateField(
                    "workingDays",
                    typeof event.target.value === "string" ? event.target.value.split(",") : event.target.value
                  )
                }
                renderValue={(selected) => formatWorkingDays(selected)}
              >
                {WORKING_DAY_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={4}>
            <TextField
              label="Working Hours Start"
              type="time"
              value={form.workingHoursStart}
              onChange={(event) => updateField("workingHoursStart", event.target.value)}
              fullWidth
              InputLabelProps={{ shrink: true }}
              error={Boolean(errors.workingHoursStart)}
              helperText={errors.workingHoursStart || ""}
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <TextField
              label="Working Hours End"
              type="time"
              value={form.workingHoursEnd}
              onChange={(event) => updateField("workingHoursEnd", event.target.value)}
              fullWidth
              InputLabelProps={{ shrink: true }}
              error={Boolean(errors.workingHoursEnd)}
              helperText={errors.workingHoursEnd || ""}
            />
          </Grid>
          <Grid item xs={12} md={8}>
            <TextField
              label="Specializations"
              placeholder="Type a specialization and press Enter"
              value={form.specializationDraft}
              onChange={(event) => updateField("specializationDraft", event.target.value)}
              onKeyDown={onSpecializationKeyDown}
              fullWidth
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <Button variant="outlined" fullWidth sx={{ height: "100%" }} onClick={onAddSpecialization}>
              Add Specialization
            </Button>
          </Grid>
          <Grid item xs={12}>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {form.specializations.length ? (
                form.specializations.map((item) => (
                  <Chip key={item} label={item} onDelete={() => onRemoveSpecialization(item)} />
                ))
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No specializations added yet.
                </Typography>
              )}
            </Stack>
          </Grid>

          <Grid item xs={12}>
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Stack spacing={2}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.compensationEnabled}
                      onChange={(event) => updateField("compensationEnabled", event.target.checked)}
                    />
                  }
                  label="Enable compensation tracking"
                />

                {form.compensationEnabled ? (
                  <Grid container spacing={2}>
                    <Grid item xs={12} md={6}>
                      <FormControl fullWidth error={Boolean(errors.paymentModel)}>
                        <InputLabel>Payment Model</InputLabel>
                        <Select
                          label="Payment Model"
                          value={form.paymentModel}
                          onChange={(event) => updateField("paymentModel", event.target.value)}
                        >
                          {PAYMENT_MODEL_OPTIONS.map((option) => (
                            <MenuItem key={option} value={option}>
                              {formatLabel(option)}
                            </MenuItem>
                          ))}
                        </Select>
                        {errors.paymentModel ? <FormHelperText>{errors.paymentModel}</FormHelperText> : null}
                      </FormControl>
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <TextField
                        label={paymentMetricField.label}
                        type="number"
                        value={paymentMetricField.value}
                        onChange={(event) => updateField(paymentMetricField.name, event.target.value)}
                        fullWidth
                        inputProps={
                          paymentMetricField.name === "commissionPercent" ? { min: 0, max: 100 } : { min: 0 }
                        }
                        error={Boolean(errors[paymentMetricField.name])}
                        helperText={paymentMetricField.helperText}
                      />
                    </Grid>
                  </Grid>
                ) : (
                  <Alert severity="info">Compensation tracking is disabled for this trainer.</Alert>
                )}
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
          {submitting ? "Saving..." : isEditing ? "Update Trainer" : "Create Trainer"}
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}

function TrainerDetailsDrawer({
  open,
  onClose,
  trainer,
  loading,
  error,
  onEdit,
  onToggleStatus,
  actionBusy,
}) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const isActive = String(trainer?.status || "").toUpperCase() === "ACTIVE";
  const specializations = Array.isArray(trainer?.specializations) ? trainer.specializations : [];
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
          width: { xs: "100%", md: 1320 },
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
              Trainer Details
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Profile, availability, and compensation setup.
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1}>
            {trainer ? (
              <Button variant="outlined" startIcon={<Edit />} onClick={() => onEdit(trainer)}>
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
        {!trainer && !loading && !error ? (
          <Typography color="text.secondary">No details available.</Typography>
        ) : loading ? (
          <Typography color="text.secondary">Loading trainer details...</Typography>
        ) : error ? (
          <Alert severity="error">{error}</Alert>
        ) : (
          <Stack spacing={2.5} sx={{ flex: { md: 1 }, minHeight: 0 }}>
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
                          src={trainer.photo || undefined}
                          sx={{
                            width: { xs: 56, md: 64 },
                            height: { xs: 56, md: 64 },
                            bgcolor: "primary.main",
                            color: "primary.contrastText",
                            fontWeight: 700,
                          }}
                        >
                          {getTrainerInitials(trainer.fullName)}
                        </Avatar>
                        <Stack spacing={0.5} sx={{ minWidth: 0 }}>
                          <Typography variant={isMobile ? "h5" : "h4"} fontWeight={800}>
                            {trainer.fullName || "-"}
                          </Typography>
                          <Typography variant="body2" color="primary.main" fontWeight={700}>
                            {trainer.trainerCode || "-"}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            {trainer.phoneNumber || trainer.email || "-"}
                          </Typography>
                          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                            <Chip
                              size="small"
                              label={formatLabel(trainer.status)}
                              color={getTrainerStatusColor(trainer.status)}
                            />
                            <Chip size="small" variant="outlined" label={formatLabel(trainer.trainerType)} />
                          </Stack>
                        </Stack>
                      </Stack>
                    </Stack>

                    <Grid container spacing={1.5}>
                      <Grid item xs={12} sm={6} md={12}>
                        <SummaryMetric label="Experience" value={formatExperience(trainer.experienceYears)} tone="accent" />
                      </Grid>
                      <Grid item xs={12} sm={6} md={12}>
                        <SummaryMetric
                          label="Working Days"
                          value={Array.isArray(trainer.workingDays) ? trainer.workingDays.length : 0}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6} md={12}>
                        <SummaryMetric
                          label="Working Hours"
                          value={formatTimeRange(trainer.workingHoursStart, trainer.workingHoursEnd)}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6} md={12}>
                        <SummaryMetric
                          label="Payment Model"
                          value={trainer.compensationEnabled ? formatLabel(trainer.paymentModel) : "Disabled"}
                          tone={trainer.compensationEnabled ? "default" : "critical"}
                        />
                      </Grid>
                    </Grid>
                  </Stack>
                </Paper>

                <Paper variant="outlined" sx={{ p: { xs: 2, md: 2.25 }, borderRadius: 3 }}>
                  <Stack spacing={1.5}>
                    <Button
                      variant={isActive ? "outlined" : "contained"}
                      color={isActive ? "error" : "success"}
                      startIcon={isActive ? <PersonOff /> : <CheckCircleOutline />}
                      disabled={actionBusy}
                      onClick={() => onToggleStatus(trainer)}
                    >
                      {actionBusy ? "Updating..." : isActive ? "Deactivate Trainer" : "Activate Trainer"}
                    </Button>
                    <Button variant="outlined" startIcon={<Edit />} onClick={() => onEdit(trainer)}>
                      Edit Trainer
                    </Button>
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
                    <DetailSection title="Work Info" description="Role, schedule, and coaching focus.">
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6}>
                          <DetailField label="Trainer Type" value={formatLabel(trainer.trainerType)} />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <DetailField label="Experience" value={formatExperience(trainer.experienceYears)} />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <DetailField label="Working Days" value={formatWorkingDays(trainer.workingDays)} />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <DetailField
                            label="Working Hours"
                            value={formatTimeRange(trainer.workingHoursStart, trainer.workingHoursEnd)}
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <DetailField label="Specializations">
                            {specializations.length ? (
                              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                                {specializations.map((item) => (
                                  <Chip key={item} label={item} variant="outlined" size="small" />
                                ))}
                              </Stack>
                            ) : (
                              <Typography variant="body1" color="text.disabled">
                                -
                              </Typography>
                            )}
                          </DetailField>
                        </Grid>
                      </Grid>
                    </DetailSection>
                  </Grid>
                  <Grid item xs={12}>
                    <DetailSection title="Contact / Personal Info" description="Reachability and trainer profile details.">
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6} md={3}>
                          <DetailField label="Trainer Code" value={trainer.trainerCode} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                          <DetailField label="Phone" value={trainer.phoneNumber} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                          <DetailField label="WhatsApp Number" value={trainer.whatsappNumber} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                          <DetailField label="Email" value={trainer.email} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                          <DetailField label="Gender" value={formatLabel(trainer.gender, "-")} />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <DetailField
                            label="Status"
                            children={
                              <Chip
                                size="small"
                                label={formatLabel(trainer.status)}
                                color={getTrainerStatusColor(trainer.status)}
                              />
                            }
                          />
                        </Grid>
                      </Grid>
                    </DetailSection>
                  </Grid>
                  <Grid item xs={12}>
                    <DetailSection title="Compensation" description="Conditional payout information.">
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6}>
                          <DetailField label="Tracking" value={trainer.compensationEnabled ? "Enabled" : "Disabled"} />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <DetailField
                            label="Payment Model"
                            value={trainer.compensationEnabled ? formatLabel(trainer.paymentModel) : "-"}
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <DetailField
                            label={trainer.compensationEnabled ? resolvePaymentMetricLabel(trainer.paymentModel) : "Payment Metric"}
                            value={resolvePaymentMetricValue(trainer)}
                            emphasis={trainer.compensationEnabled ? "strong" : "default"}
                          />
                        </Grid>
                      </Grid>
                    </DetailSection>
                  </Grid>
                  <Grid item xs={12}>
                    <DetailSection title="System Info" description="Record timestamps from the backend.">
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6}>
                          <DetailField label="Created At" value={formatDate(trainer.createdAt)} />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <DetailField label="Updated At" value={formatDate(trainer.updatedAt)} />
                        </Grid>
                      </Grid>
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

function TrainersPage() {
  const theme = useTheme();
  const photoInputRef = useRef(null);
  const [searchInput, setSearchInput] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingTrainerId, setEditingTrainerId] = useState("");
  const [form, setForm] = useState(createDefaultTrainerForm);
  const [formErrors, setFormErrors] = useState({});
  const [formBusy, setFormBusy] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailTrainer, setDetailTrainer] = useState(null);
  const [rowActionBusyId, setRowActionBusyId] = useState("");
  const [snackbar, setSnackbar] = useState({ open: false, severity: "success", message: "" });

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
  } = useServerTable(getTrainers, {
    initialQuery: {
      sortBy: "createdAt",
      sortOrder: "desc",
      filters: {
        status: "",
        trainerType: "",
      },
    },
  });

  useEffect(() => {
    const timeout = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(timeout);
  }, [searchInput, setSearch]);

  const showSnackbar = useCallback((severity, message) => {
    setSnackbar({
      open: true,
      severity,
      message,
    });
  }, []);

  const resetFormState = useCallback(() => {
    setForm(createDefaultTrainerForm());
    setFormErrors({});
    setEditingTrainerId("");
  }, []);

  const loadTrainer = useCallback(async (trainerId) => {
    return await getTrainerById(trainerId);
  }, []);

  const handleCloseSnackbar = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  const handleCloseForm = () => {
    if (formBusy) {
      return;
    }
    setFormOpen(false);
    resetFormState();
  };

  const handleCloseDetail = () => {
    setDetailOpen(false);
    setDetailTrainer(null);
    setDetailError("");
  };

  const handleOpenCreate = () => {
    resetFormState();
    setFormOpen(true);
  };

  const handleOpenEdit = useCallback(
    async (trainerId) => {
      try {
        setFormBusy(true);
        const trainer = await loadTrainer(trainerId);
        setEditingTrainerId(trainer.id);
        setForm(mapTrainerToForm(trainer));
        setFormErrors({});
        setFormOpen(true);
      } catch (err) {
        showSnackbar("error", normalizeApiError(err, "Unable to load trainer"));
      } finally {
        setFormBusy(false);
      }
    },
    [loadTrainer, showSnackbar]
  );

  const handleEditFromDetail = useCallback(
    async (trainer) => {
      handleCloseDetail();
      await handleOpenEdit(trainer.id);
    },
    [handleOpenEdit]
  );

  const handleOpenDetail = useCallback(
    async (trainerId) => {
      setDetailOpen(true);
      setDetailLoading(true);
      setDetailError("");
      try {
        const trainer = await loadTrainer(trainerId);
        setDetailTrainer(trainer);
      } catch (err) {
        setDetailTrainer(null);
        setDetailError(normalizeApiError(err, "Unable to load trainer details"));
      } finally {
        setDetailLoading(false);
      }
    },
    [loadTrainer]
  );

  const handleAddSpecialization = useCallback(() => {
    const value = String(form.specializationDraft || "").trim();
    if (!value) {
      return;
    }

    setForm((prev) => ({
      ...prev,
      specializations: Array.from(new Set([...prev.specializations, value])),
      specializationDraft: "",
    }));
  }, [form.specializationDraft]);

  const handleRemoveSpecialization = useCallback((target) => {
    setForm((prev) => ({
      ...prev,
      specializations: prev.specializations.filter((item) => item !== target),
    }));
  }, []);

  const handleSpecializationKeyDown = (event) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      handleAddSpecialization();
    }
  };

  const handlePhotoFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Unable to read selected image"));
        reader.readAsDataURL(file);
      });

      setForm((prev) => ({ ...prev, photo: dataUrl }));
    } catch (err) {
      showSnackbar("error", normalizeApiError(err, "Unable to load profile photo"));
    } finally {
      event.target.value = "";
    }
  };

  const handleSubmit = async () => {
    const validation = validateTrainerForm(form);
    setFormErrors(validation);
    if (Object.keys(validation).length) {
      return;
    }

    setFormBusy(true);
    try {
      const payload = buildTrainerPayload(form);
      const savedTrainer = editingTrainerId
        ? await updateTrainer(editingTrainerId, payload)
        : await createTrainer(payload);

      if (detailTrainer?.id === savedTrainer.id) {
        setDetailTrainer(savedTrainer);
      }

      setFormOpen(false);
      resetFormState();
      reload();
      showSnackbar("success", `Trainer ${editingTrainerId ? "updated" : "created"} successfully.`);
    } catch (err) {
      showSnackbar(
        "error",
        normalizeApiError(err, `Unable to ${editingTrainerId ? "update" : "create"} trainer`)
      );
    } finally {
      setFormBusy(false);
    }
  };

  const handleToggleStatus = useCallback(
    async (trainer) => {
      const currentStatus = String(trainer?.status || "").toUpperCase();
      const nextStatus = currentStatus === "ACTIVE" ? "INACTIVE" : "ACTIVE";

      setRowActionBusyId(trainer.id);
      try {
        const updatedTrainer = await updateTrainerStatus(trainer.id, nextStatus);
        if (detailTrainer?.id === trainer.id) {
          setDetailTrainer(updatedTrainer);
        }
        reload();
        showSnackbar(
          "success",
          `Trainer ${nextStatus === "ACTIVE" ? "activated" : "deactivated"} successfully.`
        );
      } catch (err) {
        showSnackbar("error", normalizeApiError(err, "Unable to update trainer status"));
      } finally {
        setRowActionBusyId("");
      }
    },
    [detailTrainer?.id, reload, showSnackbar]
  );

  const columns = useMemo(
    () => [
      {
        id: "fullName",
        label: "Trainer",
        sortable: true,
        minWidth: 260,
        render: (_, row) => (
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Avatar
              src={row.photo || undefined}
              sx={{
                width: 36,
                height: 36,
                bgcolor: "primary.main",
                color: "primary.contrastText",
                fontWeight: 700,
              }}
            >
              {getTrainerInitials(row.fullName)}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography fontWeight={700} noWrap>
                {row.fullName || "-"}
              </Typography>
              <Typography variant="body2" color="primary.main" noWrap>
                {row.trainerCode || "-"}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {row.phoneNumber || row.email || "-"}
              </Typography>
            </Box>
          </Stack>
        ),
      },
      {
        id: "trainerType",
        label: "Trainer Type",
        sortable: true,
        minWidth: 150,
        render: (value) => (
          <Chip size="small" label={formatLabel(value)} variant="outlined" />
        ),
      },
      {
        id: "experienceYears",
        label: "Experience",
        sortable: true,
        minWidth: 120,
        render: (value) => formatExperience(value),
      },
      {
        id: "availability",
        label: "Availability",
        minWidth: 220,
        render: (_, row) => (
          <Stack spacing={0.35}>
            <Typography variant="body2">{formatWorkingDays(row.workingDays)}</Typography>
            <Typography variant="body2" color="text.secondary">
              {formatTimeRange(row.workingHoursStart, row.workingHoursEnd)}
            </Typography>
          </Stack>
        ),
      },
      {
        id: "status",
        label: "Status",
        sortable: true,
        minWidth: 120,
        render: (value) => (
          <Chip label={formatLabel(value)} size="small" color={getTrainerStatusColor(value)} />
        ),
      },
      {
        id: "actions",
        label: "Actions",
        minWidth: 120,
        render: (_, row) => (
          <Stack direction="row" spacing={0.5}>
            <IconButton size="small" onClick={() => handleOpenDetail(row.id)} title="View trainer">
              <RemoveRedEye fontSize="small" />
            </IconButton>
            <IconButton size="small" onClick={() => handleOpenEdit(row.id)} title="Edit trainer">
              <Edit fontSize="small" />
            </IconButton>
          </Stack>
        ),
      },
    ],
    [handleOpenDetail, handleOpenEdit]
  );

  const renderMobileTrainerCard = useCallback(
    (row) => (
      <Paper
        variant="outlined"
        onClick={() => handleOpenDetail(row.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            handleOpenDetail(row.id);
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
              bgcolor: row.status === "ACTIVE" ? "primary.light" : "grey.500",
              color: "#fff",
              fontSize: "0.78rem",
              fontWeight: 700,
            }}
          >
            {getTrainerInitials(row.fullName)}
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
                label={formatLabel(row.status)}
                color={getTrainerStatusColor(row.status)}
                variant="filled"
                sx={{ height: 23, "& .MuiChip-label": { px: 1.1, fontSize: "0.64rem" } }}
              />
            </Stack>
            <Typography variant="caption" color="text.secondary" noWrap>
              {`${row.trainerCode || "-"} | ${formatLabel(row.trainerType)}`}
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center" mt={0.45} flexWrap="wrap">
              <Typography variant="caption" color="text.secondary">
                {row.phoneNumber || "-"}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {formatExperience(row.experienceYears)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {formatLabel(row.trainerType)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {formatTimeRange(row.workingHoursStart, row.workingHoursEnd)}
              </Typography>
            </Stack>
          </Box>
        </Stack>
      </Paper>
    ),
    [handleOpenDetail, theme.palette.mode]
  );

  return (
    <>
      <PageHeader
        title="Trainers"
        subtitle="Manage trainer profiles, availability, and payout setup."
        actions={
          <Button variant="contained" startIcon={<Add />} onClick={handleOpenCreate}>
            Add Trainer
          </Button>
        }
      />

      <Stack spacing={2}>
        {error ? <Alert severity="error">{error}</Alert> : null}

        <Paper sx={{ p: 2 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} md={5}>
              <TextField
                fullWidth
                label="Search by code, name, phone, email"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={query.filters.status || ""}
                  label="Status"
                  onChange={(event) => setFilter("status", event.target.value)}
                >
                  <MenuItem value="">All</MenuItem>
                  {TRAINER_STATUS_OPTIONS.map((status) => (
                    <MenuItem key={status} value={status}>
                      {formatLabel(status)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={4}>
              <FormControl fullWidth>
                <InputLabel>Trainer Type</InputLabel>
                <Select
                  value={query.filters.trainerType || ""}
                  label="Trainer Type"
                  onChange={(event) => setFilter("trainerType", event.target.value)}
                >
                  <MenuItem value="">All</MenuItem>
                  {TRAINER_TYPE_OPTIONS.map((type) => (
                    <MenuItem key={type} value={type}>
                      {formatLabel(type)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </Paper>

        <ServerTable
          columns={columns}
          rows={rows}
          loading={loading}
          page={query.page}
          rowsPerPage={query.limit}
          total={total}
          sortBy={query.sortBy}
          sortOrder={query.sortOrder}
          onPageChange={setPage}
          onRowsPerPageChange={setLimit}
          onSortChange={toggleSort}
          emptyMessage="No trainers found."
          mobileCardRenderer={renderMobileTrainerCard}
        />
      </Stack>

      <TrainerFormDialog
        open={formOpen}
        onClose={handleCloseForm}
        onSubmit={handleSubmit}
        form={form}
        setForm={setForm}
        errors={formErrors}
        setErrors={setFormErrors}
        isEditing={Boolean(editingTrainerId)}
        submitting={formBusy}
        photoInputRef={photoInputRef}
        onPhotoFileChange={handlePhotoFileChange}
        onAddSpecialization={handleAddSpecialization}
        onRemoveSpecialization={handleRemoveSpecialization}
        onSpecializationKeyDown={handleSpecializationKeyDown}
      />

      <TrainerDetailsDrawer
        open={detailOpen}
        onClose={handleCloseDetail}
        trainer={detailTrainer}
        loading={detailLoading}
        error={detailError}
        onEdit={handleEditFromDetail}
        onToggleStatus={handleToggleStatus}
        actionBusy={Boolean(detailTrainer?.id) && rowActionBusyId === detailTrainer.id}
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

export default TrainersPage;

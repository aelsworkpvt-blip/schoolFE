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
  FormControlLabel,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Switch,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import {
  Add,
  CheckCircleOutline,
  Close,
  Edit,
  PersonOff,
  UploadFile,
} from "@mui/icons-material";
import PageHeader from "../components/common/PageHeader";
import ResponsiveDialog from "../components/common/ResponsiveDialog";
import ServerTable from "../components/common/ServerTable";
import useServerTable from "../hooks/useServerTable";
import { useAuth } from "../auth/AuthContext";
import { normalizeApiError } from "../api/helpers";
import {
  createTrainer,
  getTrainerById,
  getTrainers,
  updateTrainer,
  updateTrainerStatus,
} from "../api/services/trainerService";
import { formatCurrency } from "../utils/format";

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

const defaultTrainerForm = {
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
  const parts = name.split(/\s+/).filter(Boolean);
  return parts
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

function buildTrainerPayload(form, gymId) {
  const experienceYears =
    form.experienceYears === "" ? null : Number.isFinite(Number(form.experienceYears)) ? Number(form.experienceYears) : null;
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
    gymId,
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

function SummaryCard({ label, value, tone = "default" }) {
  const toneStyles = {
    default: {
      background:
        "linear-gradient(180deg, rgba(91,122,255,0.08) 0%, rgba(91,122,255,0.02) 100%)",
      borderColor: "divider",
    },
    success: {
      background:
        "linear-gradient(180deg, rgba(25,118,210,0.12) 0%, rgba(46,125,50,0.04) 100%)",
      borderColor: "rgba(46,125,50,0.25)",
    },
    muted: {
      background: "linear-gradient(180deg, rgba(148,163,184,0.1) 0%, rgba(148,163,184,0.03) 100%)",
      borderColor: "rgba(148,163,184,0.2)",
    },
  };
  const style = toneStyles[tone] || toneStyles.default;

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2.25,
        borderRadius: 3,
        background: style.background,
        borderColor: style.borderColor,
      }}
    >
      <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 0.6, fontWeight: 700 }}>
        {label}
      </Typography>
      <Typography variant="h5" fontWeight={800} sx={{ mt: 0.8 }}>
        {value}
      </Typography>
    </Paper>
  );
}

function SectionCard({ title, subtitle, children }) {
  return (
    <Paper sx={{ p: 3, borderRadius: 4 }}>
      <Stack spacing={0.5} sx={{ mb: 2.5 }}>
        <Typography variant="h6" fontWeight={700}>
          {title}
        </Typography>
        {subtitle ? (
          <Typography variant="body2" color="text.secondary">
            {subtitle}
          </Typography>
        ) : null}
      </Stack>
      {children}
    </Paper>
  );
}

function DetailItem({ label, value, subtleEmpty = false }) {
  const empty = value === null || value === undefined || String(value).trim() === "";
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 0.8, fontWeight: 700 }}>
        {label}
      </Typography>
      <Typography
        sx={{
          mt: 0.7,
          fontSize: "1.05rem",
          fontWeight: 700,
          color: empty && subtleEmpty ? "text.secondary" : "text.primary",
        }}
      >
        {empty ? "-" : value}
      </Typography>
    </Box>
  );
}

function TrainersPage() {
  const theme = useTheme();
  const { user } = useAuth();
  const gymId = useMemo(() => resolveGymId(user), [user]);
  const photoInputRef = useRef(null);

  const [summary, setSummary] = useState({ total: 0, active: 0, inactive: 0 });
  const [summaryReloadTick, setSummaryReloadTick] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState("create");
  const [editingTrainerId, setEditingTrainerId] = useState("");
  const [form, setForm] = useState(defaultTrainerForm);
  const [formErrors, setFormErrors] = useState({});
  const [formBusy, setFormBusy] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailTrainer, setDetailTrainer] = useState(null);
  const [rowActionBusyId, setRowActionBusyId] = useState("");
  const [snackbar, setSnackbar] = useState({ open: false, severity: "success", message: "" });

  const fetchTrainers = useCallback(
    (query) =>
      getTrainers({
        ...query,
        filters: {
          ...query.filters,
          gymId,
        },
      }),
    [gymId]
  );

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
  } = useServerTable(fetchTrainers, {
    initialQuery: {
      sortBy: "createdAt",
      sortOrder: "desc",
      filters: {
        status: "",
        gymId: "",
      },
    },
  });

  useEffect(() => {
    if (gymId) {
      setFilter("gymId", gymId);
    }
  }, [gymId, setFilter]);

  const refreshSummary = useCallback(async () => {
    if (!gymId) {
      setSummary({ total: 0, active: 0, inactive: 0 });
      return;
    }

    try {
      const payload = await getTrainers({
        page: 0,
        limit: 1000,
        search: "",
        sortBy: "createdAt",
        sortOrder: "desc",
        filters: { gymId },
      });
      const allRows = payload?.rows || [];
      const active = allRows.filter((item) => item.status === "ACTIVE").length;
      setSummary({
        total: allRows.length,
        active,
        inactive: allRows.length - active,
      });
    } catch {
      setSummary({ total: 0, active: 0, inactive: 0 });
    }
  }, [gymId]);

  useEffect(() => {
    refreshSummary();
  }, [refreshSummary, summaryReloadTick]);

  const showSnackbar = useCallback((severity, message) => {
    setSnackbar({
      open: true,
      severity,
      message,
    });
  }, []);

  const refreshListState = useCallback(() => {
    reload();
    setSummaryReloadTick((prev) => prev + 1);
  }, [reload]);

  const resetFormState = useCallback(() => {
    setForm(defaultTrainerForm);
    setFormErrors({});
    setEditingTrainerId("");
    setFormMode("create");
  }, []);

  const handleCloseSnackbar = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  const handleOpenCreate = () => {
    resetFormState();
    setFormOpen(true);
  };

  const loadTrainer = useCallback(async (trainerId) => {
    const payload = await getTrainerById(trainerId);
    return payload;
  }, []);

  const handleOpenEdit = useCallback(
    async (trainerId) => {
      try {
        setFormBusy(true);
        const trainer = await loadTrainer(trainerId);
        setFormMode("edit");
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

  const handleFieldChange = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setFormErrors((prev) => {
      if (!prev[name]) {
        return prev;
      }
      return {
        ...prev,
        [name]: "",
      };
    });
  };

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

  const handleRemoveSpecialization = (target) => {
    setForm((prev) => ({
      ...prev,
      specializations: prev.specializations.filter((item) => item !== target),
    }));
  };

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
      handleFieldChange("photo", dataUrl);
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

    if (!gymId) {
      showSnackbar("error", "Gym details are missing in this login. Please re-login.");
      return;
    }

    setFormBusy(true);
    try {
      const payload = buildTrainerPayload(form, gymId);
      const savedTrainer =
        formMode === "edit"
          ? await updateTrainer(editingTrainerId, payload)
          : await createTrainer(payload);

      if (detailTrainer?.id === savedTrainer.id) {
        setDetailTrainer(savedTrainer);
      }
      setFormOpen(false);
      resetFormState();
      refreshListState();
      showSnackbar("success", `Trainer ${formMode === "edit" ? "updated" : "created"} successfully.`);
    } catch (err) {
      showSnackbar(
        "error",
        normalizeApiError(err, `Unable to ${formMode === "edit" ? "update" : "create"} trainer`)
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
        refreshListState();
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
    [detailTrainer?.id, refreshListState, showSnackbar]
  );

  const columns = useMemo(
    () => [
      {
        id: "fullName",
        label: "Trainer",
        sortable: true,
        minWidth: 240,
        render: (_, row) => (
          <Stack spacing={0.35}>
            <Typography fontWeight={700}>{row.fullName || "-"}</Typography>
            <Typography variant="body2" color="text.secondary">
              {row.phoneNumber || "-"}
            </Typography>
          </Stack>
        ),
      },
      {
        id: "trainerType",
        label: "Trainer Type",
        sortable: true,
        render: (value) => formatLabel(value),
      },
      {
        id: "specializations",
        label: "Specialization",
        minWidth: 220,
        render: (value) => {
          const items = Array.isArray(value) ? value : [];
          if (!items.length) {
            return "-";
          }
          return (
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
              {items.slice(0, 2).map((item) => (
                <Chip key={item} label={item} size="small" variant="outlined" />
              ))}
              {items.length > 2 ? <Chip label={`+${items.length - 2}`} size="small" /> : null}
            </Stack>
          );
        },
      },
      {
        id: "experienceYears",
        label: "Experience",
        sortable: true,
        render: (value) => formatExperience(value),
      },
      {
        id: "workingDays",
        label: "Working Days",
        minWidth: 180,
        render: (value) => formatWorkingDays(value),
      },
      {
        id: "status",
        label: "Status",
        sortable: true,
        render: (value) => (
          <Chip label={formatLabel(value)} size="small" color={getTrainerStatusColor(value)} />
        ),
      },
      {
        id: "actions",
        label: "Actions",
        minWidth: 250,
        render: (_, row) => (
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button size="small" variant="outlined" onClick={() => handleOpenDetail(row.id)}>
              View
            </Button>
            <Button size="small" variant="outlined" onClick={() => handleOpenEdit(row.id)}>
              Edit
            </Button>
            <Button
              size="small"
              variant={row.status === "ACTIVE" ? "outlined" : "contained"}
              color={row.status === "ACTIVE" ? "error" : "success"}
              disabled={rowActionBusyId === row.id}
              onClick={() => handleToggleStatus(row)}
            >
              {row.status === "ACTIVE" ? "Deactivate" : "Activate"}
            </Button>
          </Stack>
        ),
      },
    ],
    [handleOpenDetail, handleOpenEdit, handleToggleStatus, rowActionBusyId]
  );

  const renderMobileCard = useCallback(
    (row) => (
      <Paper
        sx={{
          p: 2,
          borderRadius: 3,
          backgroundColor:
            theme.palette.mode === "dark" ? "rgba(31,43,62,0.95)" : theme.palette.background.paper,
          border: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Avatar
              src={row.photo || undefined}
              sx={{
                width: 52,
                height: 52,
                bgcolor: theme.palette.primary.main,
                color: theme.palette.primary.contrastText,
                fontWeight: 700,
              }}
            >
              {getTrainerInitials(row.fullName)}
            </Avatar>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography fontWeight={700} noWrap>
                {row.fullName || "-"}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {row.phoneNumber || "-"}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {formatLabel(row.trainerType)} • {formatExperience(row.experienceYears)}
              </Typography>
            </Box>
            <Chip label={formatLabel(row.status)} size="small" color={getTrainerStatusColor(row.status)} />
          </Stack>

          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Chip size="small" variant="outlined" label={formatWorkingDays(row.workingDays)} />
            {Array.isArray(row.specializations) && row.specializations.length ? (
              <Chip size="small" variant="outlined" label={row.specializations[0]} />
            ) : null}
          </Stack>

          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button size="small" variant="outlined" onClick={() => handleOpenDetail(row.id)}>
              View
            </Button>
            <Button size="small" variant="outlined" onClick={() => handleOpenEdit(row.id)}>
              Edit
            </Button>
            <Button
              size="small"
              variant={row.status === "ACTIVE" ? "outlined" : "contained"}
              color={row.status === "ACTIVE" ? "error" : "success"}
              disabled={rowActionBusyId === row.id}
              onClick={() => handleToggleStatus(row)}
            >
              {row.status === "ACTIVE" ? "Deactivate" : "Activate"}
            </Button>
          </Stack>
        </Stack>
      </Paper>
    ),
    [handleOpenDetail, handleOpenEdit, handleToggleStatus, rowActionBusyId, theme]
  );

  const detailPrimaryActionLabel =
    detailTrainer?.status === "ACTIVE" ? "Deactivate Trainer" : "Activate Trainer";

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Trainers"
        subtitle="Create trainer profiles, manage schedules, and keep activation status under control."
        actions={
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={handleOpenCreate}
            disabled={!gymId}
          >
            Add Trainer
          </Button>
        }
      />

      {!gymId ? (
        <Alert severity="warning">Gym details are missing in this login. Please re-login.</Alert>
      ) : null}

      <Alert severity="info">
        Trainer management is available in the frontend now. Data is currently stored locally in
        this browser until backend trainer APIs are added.
      </Alert>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" },
          gap: 2,
        }}
      >
        <SummaryCard label="Total Trainers" value={summary.total} />
        <SummaryCard label="Active Trainers" value={summary.active} tone="success" />
        <SummaryCard label="Inactive Trainers" value={summary.inactive} tone="muted" />
      </Box>

      <Paper sx={{ p: 2.25, borderRadius: 4 }}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
          <TextField
            fullWidth
            placeholder="Search by trainer name, phone, email, or specialization"
            value={query.search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <TextField
            select
            label="Status"
            value={query.filters.status || ""}
            onChange={(event) => setFilter("status", event.target.value)}
            sx={{ minWidth: { md: 220 } }}
          >
            <MenuItem value="">All statuses</MenuItem>
            {TRAINER_STATUS_OPTIONS.map((status) => (
              <MenuItem key={status} value={status}>
                {formatLabel(status)}
              </MenuItem>
            ))}
          </TextField>
        </Stack>
      </Paper>

      {error ? <Alert severity="error">{error}</Alert> : null}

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
        emptyMessage="No trainers found"
        mobileCardRenderer={renderMobileCard}
      />

      <ResponsiveDialog
        open={formOpen}
        onClose={handleCloseForm}
        fullWidth
        maxWidth="md"
        PaperProps={{
          sx: {
            borderRadius: { xs: 0, sm: 4 },
          },
        }}
      >
        <DialogTitle>{formMode === "edit" ? "Edit Trainer" : "Create Trainer"}</DialogTitle>
        <DialogContent dividers sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack spacing={3}>
            <SectionCard
              title="Basic Info"
              subtitle="Keep the trainer identity and contact details clean and complete."
            >
              <Stack spacing={2.5}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={2}
                  alignItems={{ xs: "stretch", sm: "center" }}
                >
                  <Avatar
                    src={form.photo || undefined}
                    sx={{
                      width: 88,
                      height: 88,
                      bgcolor: theme.palette.primary.main,
                      color: theme.palette.primary.contrastText,
                      fontWeight: 700,
                      fontSize: "1.6rem",
                    }}
                  >
                    {getTrainerInitials(form.fullName)}
                  </Avatar>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25} flexWrap="wrap" useFlexGap>
                    <Button
                      variant="outlined"
                      startIcon={<UploadFile />}
                      onClick={() => photoInputRef.current?.click()}
                    >
                      Upload Photo
                    </Button>
                    {form.photo ? (
                      <Button variant="text" color="inherit" onClick={() => handleFieldChange("photo", "")}>
                        Remove Photo
                      </Button>
                    ) : null}
                  </Stack>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={handlePhotoFileChange}
                  />
                </Stack>

                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" },
                    gap: 2,
                  }}
                >
                  <TextField
                    label="Full Name"
                    value={form.fullName}
                    onChange={(event) => handleFieldChange("fullName", event.target.value)}
                    error={Boolean(formErrors.fullName)}
                    helperText={formErrors.fullName}
                    required
                    fullWidth
                  />
                  <TextField
                    label="Phone Number"
                    value={form.phoneNumber}
                    onChange={(event) => handleFieldChange("phoneNumber", event.target.value)}
                    error={Boolean(formErrors.phoneNumber)}
                    helperText={formErrors.phoneNumber}
                    required
                    fullWidth
                  />
                  <TextField
                    label="WhatsApp Number"
                    value={form.whatsappNumber}
                    onChange={(event) => handleFieldChange("whatsappNumber", event.target.value)}
                    fullWidth
                  />
                  <TextField
                    label="Email"
                    value={form.email}
                    onChange={(event) => handleFieldChange("email", event.target.value)}
                    error={Boolean(formErrors.email)}
                    helperText={formErrors.email}
                    fullWidth
                  />
                  <TextField
                    select
                    label="Gender"
                    value={form.gender}
                    onChange={(event) => handleFieldChange("gender", event.target.value)}
                    fullWidth
                  >
                    <MenuItem value="">Select gender</MenuItem>
                    {GENDER_OPTIONS.map((option) => (
                      <MenuItem key={option} value={option}>
                        {formatLabel(option)}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    label="Status"
                    value={form.status}
                    onChange={(event) => handleFieldChange("status", event.target.value)}
                    fullWidth
                  >
                    {TRAINER_STATUS_OPTIONS.map((option) => (
                      <MenuItem key={option} value={option}>
                        {formatLabel(option)}
                      </MenuItem>
                    ))}
                  </TextField>
                </Box>
              </Stack>
            </SectionCard>

            <SectionCard title="Work Info" subtitle="Capture schedule, role, and capability details.">
              <Stack spacing={2.25}>
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" },
                    gap: 2,
                  }}
                >
                  <TextField
                    select
                    label="Trainer Type"
                    value={form.trainerType}
                    onChange={(event) => handleFieldChange("trainerType", event.target.value)}
                    fullWidth
                  >
                    {TRAINER_TYPE_OPTIONS.map((option) => (
                      <MenuItem key={option} value={option}>
                        {formatLabel(option)}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    label="Experience (years)"
                    type="number"
                    value={form.experienceYears}
                    onChange={(event) => handleFieldChange("experienceYears", event.target.value)}
                    error={Boolean(formErrors.experienceYears)}
                    helperText={formErrors.experienceYears}
                    inputProps={{ min: 0 }}
                    fullWidth
                  />
                  <TextField
                    select
                    label="Working Days"
                    value={form.workingDays}
                    onChange={(event) => handleFieldChange("workingDays", event.target.value)}
                    SelectProps={{
                      multiple: true,
                      renderValue: (selected) => formatWorkingDays(selected),
                    }}
                    fullWidth
                  >
                    {WORKING_DAY_OPTIONS.map((option) => (
                      <MenuItem key={option.value} value={option.value}>
                        {option.label}
                      </MenuItem>
                    ))}
                  </TextField>
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                      gap: 1.5,
                    }}
                  >
                    <TextField
                      label="Working Hours Start"
                      type="time"
                      value={form.workingHoursStart}
                      onChange={(event) => handleFieldChange("workingHoursStart", event.target.value)}
                      error={Boolean(formErrors.workingHoursStart)}
                      helperText={formErrors.workingHoursStart}
                      InputLabelProps={{ shrink: true }}
                      fullWidth
                    />
                    <TextField
                      label="Working Hours End"
                      type="time"
                      value={form.workingHoursEnd}
                      onChange={(event) => handleFieldChange("workingHoursEnd", event.target.value)}
                      error={Boolean(formErrors.workingHoursEnd)}
                      helperText={formErrors.workingHoursEnd}
                      InputLabelProps={{ shrink: true }}
                      fullWidth
                    />
                  </Box>
                </Box>

                <Stack spacing={1.2}>
                  <TextField
                    label="Specialization"
                    placeholder="Type a specialization and press Enter"
                    value={form.specializationDraft}
                    onChange={(event) => handleFieldChange("specializationDraft", event.target.value)}
                    onKeyDown={handleSpecializationKeyDown}
                    fullWidth
                  />
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    {form.specializations.map((item) => (
                      <Chip key={item} label={item} onDelete={() => handleRemoveSpecialization(item)} />
                    ))}
                    <Button variant="outlined" size="small" onClick={handleAddSpecialization}>
                      Add Specialization
                    </Button>
                  </Stack>
                </Stack>
              </Stack>
            </SectionCard>

            <SectionCard
              title="Compensation"
              subtitle="Enable this only when trainer payout tracking is required."
            >
              <Stack spacing={2.25}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.compensationEnabled}
                      onChange={(event) => handleFieldChange("compensationEnabled", event.target.checked)}
                    />
                  }
                  label="Enable payment model"
                />

                {form.compensationEnabled ? (
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" },
                      gap: 2,
                    }}
                  >
                    <TextField
                      select
                      label="Payment Model"
                      value={form.paymentModel}
                      onChange={(event) => handleFieldChange("paymentModel", event.target.value)}
                      error={Boolean(formErrors.paymentModel)}
                      helperText={formErrors.paymentModel}
                      fullWidth
                    >
                      {PAYMENT_MODEL_OPTIONS.map((option) => (
                        <MenuItem key={option} value={option}>
                          {formatLabel(option)}
                        </MenuItem>
                      ))}
                    </TextField>

                    {form.paymentModel === "FIXED" ? (
                      <TextField
                        label="Fixed Amount"
                        type="number"
                        value={form.fixedAmount}
                        onChange={(event) => handleFieldChange("fixedAmount", event.target.value)}
                        error={Boolean(formErrors.fixedAmount)}
                        helperText={formErrors.fixedAmount}
                        inputProps={{ min: 0 }}
                        fullWidth
                      />
                    ) : null}

                    {form.paymentModel === "PER_SESSION" ? (
                      <TextField
                        label="Per Session Rate"
                        type="number"
                        value={form.perSessionRate}
                        onChange={(event) => handleFieldChange("perSessionRate", event.target.value)}
                        error={Boolean(formErrors.perSessionRate)}
                        helperText={formErrors.perSessionRate}
                        inputProps={{ min: 0 }}
                        fullWidth
                      />
                    ) : null}

                    {form.paymentModel === "COMMISSION" ? (
                      <TextField
                        label="Commission Percent"
                        type="number"
                        value={form.commissionPercent}
                        onChange={(event) => handleFieldChange("commissionPercent", event.target.value)}
                        error={Boolean(formErrors.commissionPercent)}
                        helperText={formErrors.commissionPercent}
                        inputProps={{ min: 0, max: 100 }}
                        fullWidth
                      />
                    ) : null}
                  </Box>
                ) : (
                  <Typography color="text.secondary">
                    Compensation tracking is disabled for this trainer.
                  </Typography>
                )}
              </Stack>
            </SectionCard>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={handleCloseForm} disabled={formBusy}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSubmit} disabled={formBusy}>
            {formBusy
              ? formMode === "edit"
                ? "Saving..."
                : "Creating..."
              : formMode === "edit"
                ? "Save Trainer"
                : "Create Trainer"}
          </Button>
        </DialogActions>
      </ResponsiveDialog>

      <Drawer
        anchor="right"
        open={detailOpen}
        onClose={handleCloseDetail}
        PaperProps={{
          sx: {
            width: { xs: "100%", lg: 1240 },
            maxWidth: "100%",
            backgroundImage: "none",
            display: "flex",
            flexDirection: "column",
          },
        }}
      >
        <Box
          sx={{
            px: { xs: 2, sm: 3 },
            py: 2.25,
            borderBottom: `1px solid ${theme.palette.divider}`,
            display: "flex",
            alignItems: { xs: "flex-start", sm: "center" },
            justifyContent: "space-between",
            gap: 2,
            flexWrap: "wrap",
          }}
        >
          <Box>
            <Typography variant="h5" fontWeight={700}>
              Trainer Details
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Profile, work setup, and compensation snapshot.
            </Typography>
          </Box>

          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {detailTrainer ? (
              <Button startIcon={<Edit />} onClick={() => handleOpenEdit(detailTrainer.id)}>
                Edit
              </Button>
            ) : null}
            <Button startIcon={<Close />} onClick={handleCloseDetail}>
              Close
            </Button>
          </Stack>
        </Box>

        <Box sx={{ flex: 1, overflow: "auto", p: { xs: 2, sm: 3 } }}>
          {detailLoading ? (
            <Typography color="text.secondary">Loading trainer details...</Typography>
          ) : detailError ? (
            <Alert severity="error">{detailError}</Alert>
          ) : detailTrainer ? (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", lg: "320px minmax(0, 1fr)" },
                gap: 3,
              }}
            >
              <Stack spacing={3} sx={{ alignSelf: "start", position: { lg: "sticky" }, top: { lg: 0 } }}>
                <Paper
                  sx={{
                    p: 3,
                    borderRadius: 5,
                    background:
                      "linear-gradient(180deg, rgba(25,118,210,0.14) 0%, rgba(25,118,210,0.02) 100%)",
                  }}
                >
                  <Stack spacing={2.5}>
                    <Stack direction="row" spacing={2} alignItems="center">
                      <Avatar
                        src={detailTrainer.photo || undefined}
                        sx={{
                          width: 72,
                          height: 72,
                          bgcolor: theme.palette.primary.main,
                          color: theme.palette.primary.contrastText,
                          fontWeight: 700,
                          fontSize: "1.5rem",
                        }}
                      >
                        {getTrainerInitials(detailTrainer.fullName)}
                      </Avatar>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="h4" fontWeight={800} sx={{ lineHeight: 1.05 }}>
                          {detailTrainer.fullName || "-"}
                        </Typography>
                        <Typography variant="body1" color="text.secondary">
                          {detailTrainer.phoneNumber || "-"}
                        </Typography>
                      </Box>
                    </Stack>

                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      <Chip
                        label={formatLabel(detailTrainer.status)}
                        color={getTrainerStatusColor(detailTrainer.status)}
                      />
                      <Chip label={formatLabel(detailTrainer.trainerType)} variant="outlined" />
                    </Stack>

                    <Box
                      sx={{
                        display: "grid",
                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                        gap: 1.5,
                      }}
                    >
                      <Paper variant="outlined" sx={{ p: 1.8, borderRadius: 3 }}>
                        <Typography variant="caption" color="text.secondary" fontWeight={700}>
                          Experience
                        </Typography>
                        <Typography variant="h6" fontWeight={800} sx={{ mt: 0.8 }}>
                          {formatExperience(detailTrainer.experienceYears)}
                        </Typography>
                      </Paper>
                      <Paper variant="outlined" sx={{ p: 1.8, borderRadius: 3 }}>
                        <Typography variant="caption" color="text.secondary" fontWeight={700}>
                          Working Days
                        </Typography>
                        <Typography variant="h6" fontWeight={800} sx={{ mt: 0.8 }}>
                          {Array.isArray(detailTrainer.workingDays) ? detailTrainer.workingDays.length : 0}
                        </Typography>
                      </Paper>
                      <Paper variant="outlined" sx={{ p: 1.8, borderRadius: 3 }}>
                        <Typography variant="caption" color="text.secondary" fontWeight={700}>
                          Working Hours
                        </Typography>
                        <Typography variant="h6" fontWeight={800} sx={{ mt: 0.8 }}>
                          {formatTimeRange(detailTrainer.workingHoursStart, detailTrainer.workingHoursEnd)}
                        </Typography>
                      </Paper>
                      <Paper variant="outlined" sx={{ p: 1.8, borderRadius: 3 }}>
                        <Typography variant="caption" color="text.secondary" fontWeight={700}>
                          Payment Model
                        </Typography>
                        <Typography variant="h6" fontWeight={800} sx={{ mt: 0.8 }}>
                          {detailTrainer.compensationEnabled ? formatLabel(detailTrainer.paymentModel) : "-"}
                        </Typography>
                      </Paper>
                    </Box>
                  </Stack>
                </Paper>

                <Paper sx={{ p: 2.5, borderRadius: 4 }}>
                  <Stack spacing={1.2}>
                    <Button
                      startIcon={detailTrainer.status === "ACTIVE" ? <PersonOff /> : <CheckCircleOutline />}
                      variant={detailTrainer.status === "ACTIVE" ? "outlined" : "contained"}
                      color={detailTrainer.status === "ACTIVE" ? "error" : "success"}
                      disabled={rowActionBusyId === detailTrainer.id}
                      onClick={() => handleToggleStatus(detailTrainer)}
                    >
                      {detailPrimaryActionLabel}
                    </Button>
                    <Button variant="outlined" startIcon={<Edit />} onClick={() => handleOpenEdit(detailTrainer.id)}>
                      Edit Trainer
                    </Button>
                  </Stack>
                </Paper>
              </Stack>

              <Stack spacing={3}>
                <SectionCard title="Basic Info" subtitle="Identity and contact details.">
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" },
                      gap: 2.5,
                    }}
                  >
                    <DetailItem label="Full Name" value={detailTrainer.fullName} />
                    <DetailItem label="Phone Number" value={detailTrainer.phoneNumber} />
                    <DetailItem label="WhatsApp Number" value={detailTrainer.whatsappNumber} subtleEmpty />
                    <DetailItem label="Email" value={detailTrainer.email} subtleEmpty />
                    <DetailItem label="Gender" value={formatLabel(detailTrainer.gender, "-")} subtleEmpty />
                    <DetailItem label="Status" value={formatLabel(detailTrainer.status)} />
                  </Box>
                </SectionCard>

                <SectionCard title="Work Info" subtitle="Role, skills, and schedule setup.">
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" },
                      gap: 2.5,
                    }}
                  >
                    <DetailItem label="Trainer Type" value={formatLabel(detailTrainer.trainerType)} />
                    <DetailItem label="Experience" value={formatExperience(detailTrainer.experienceYears)} subtleEmpty />
                    <DetailItem label="Working Days" value={formatWorkingDays(detailTrainer.workingDays)} subtleEmpty />
                    <DetailItem
                      label="Working Hours"
                      value={formatTimeRange(detailTrainer.workingHoursStart, detailTrainer.workingHoursEnd)}
                      subtleEmpty
                    />
                    <Box sx={{ gridColumn: { xs: "auto", md: "1 / -1" } }}>
                      <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 0.8, fontWeight: 700 }}>
                        Specialization
                      </Typography>
                      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                        {Array.isArray(detailTrainer.specializations) && detailTrainer.specializations.length ? (
                          detailTrainer.specializations.map((item) => (
                            <Chip key={item} label={item} variant="outlined" />
                          ))
                        ) : (
                          <Typography sx={{ fontSize: "1.05rem", fontWeight: 700, color: "text.secondary" }}>
                            -
                          </Typography>
                        )}
                      </Stack>
                    </Box>
                  </Box>
                </SectionCard>

                <SectionCard title="Compensation" subtitle="Conditional payout information.">
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" },
                      gap: 2.5,
                    }}
                  >
                    <DetailItem
                      label="Payment Model"
                      value={detailTrainer.compensationEnabled ? formatLabel(detailTrainer.paymentModel) : "-"}
                      subtleEmpty
                    />
                    <DetailItem
                      label={resolvePaymentMetricLabel(detailTrainer.paymentModel)}
                      value={resolvePaymentMetricValue(detailTrainer)}
                      subtleEmpty
                    />
                  </Box>
                </SectionCard>
              </Stack>
            </Box>
          ) : null}
        </Box>
      </Drawer>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={3000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity={snackbar.severity} onClose={handleCloseSnackbar} variant="filled">
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Stack>
  );
}

export default TrainersPage;

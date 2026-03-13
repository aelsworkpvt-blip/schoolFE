import { useEffect, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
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
  Switch,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import { Add, Edit, RemoveRedEye } from "@mui/icons-material";
import { useAuth } from "../auth/AuthContext";
import PageHeader from "../components/common/PageHeader";
import ResponsiveDialog from "../components/common/ResponsiveDialog";
import ServerTable from "../components/common/ServerTable";
import useServerTable from "../hooks/useServerTable";
import { createProgram, getPrograms, updateProgram } from "../api/services/programService";
import { DURATION_TYPES } from "../api/endpoints";
import { formatCurrency } from "../utils/format";
import { normalizeApiError } from "../api/helpers";

const PRICE_FIELDS = [
  { key: "weeklyPrice", label: "Weekly Price", shortLabel: "WEEKLY" },
  { key: "monthlyPrice", label: "Monthly Price", shortLabel: "MONTHLY" },
  { key: "quarterlyPrice", label: "Quarterly Price", shortLabel: "QUARTERLY" },
  { key: "annualPrice", label: "Annual Price", shortLabel: "ANNUAL" },
  { key: "customPrice", label: "Custom Price", shortLabel: "CUSTOM" },
];

const defaultProgramForm = {
  name: "",
  description: "",
  weeklyPrice: "",
  monthlyPrice: "",
  quarterlyPrice: "",
  annualPrice: "",
  customPrice: "",
  admissionFee: "",
  customDurationDays: "",
  activeStatus: true,
};

function parseOptionalPositiveNumber(value) {
  if (value === "" || value === null || value === undefined) {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return NaN;
  }
  return parsed;
}

function parseOptionalNonNegativeNumber(value) {
  if (value === "" || value === null || value === undefined) {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return NaN;
  }
  return parsed;
}

function parseRequiredDurationDays(value) {
  if (value === "" || value === null || value === undefined) {
    return NaN;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 3650) {
    return NaN;
  }
  return parsed;
}

function normalizeDurationList(durations = []) {
  if (!Array.isArray(durations)) {
    return [];
  }
  return durations
    .map((value) => String(value || "").toUpperCase())
    .filter((value, index, source) => DURATION_TYPES.includes(value) && source.indexOf(value) === index);
}

function getPricingEntries(program = {}) {
  return PRICE_FIELDS.map((field) => {
    const value = program[field.key];
    return {
      ...field,
      value:
        value === null || value === undefined || value === ""
          ? null
          : Number.isFinite(Number(value))
            ? Number(value)
            : null,
    };
  });
}

function ProgramFormDialog({
  open,
  onClose,
  onSubmit,
  form,
  setForm,
  errors,
  setErrors,
  loading,
  editing,
}) {
  const update = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      const shouldClearPricingGroup = PRICE_FIELDS.some((field) => field.key === name);
      const shouldClearCustomDuration = name === "customPrice" && value === "";
      if (
        !prev[name] &&
        !prev.pricingGroup &&
        !(shouldClearCustomDuration && prev.customDurationDays)
      ) {
        return prev;
      }
      const next = { ...prev };
      delete next[name];
      if (shouldClearPricingGroup) {
        delete next.pricingGroup;
      }
      if (shouldClearCustomDuration) {
        delete next.customDurationDays;
      }
      return next;
    });
  };
  const customPriceEnabled = form.customPrice !== "";
  const parsedCustomDurationDays = parseRequiredDurationDays(form.customDurationDays);
  const customDurationInvalid =
    customPriceEnabled &&
    String(form.customDurationDays || "").trim() !== "" &&
    Number.isNaN(parsedCustomDurationDays);
  const customDurationHasError = Boolean(errors.customDurationDays) || customDurationInvalid;
  const customDurationHelperText = errors.customDurationDays
    ? errors.customDurationDays
    : "Required when Custom Price is set (1 to 3650 days).";

  return (
    <ResponsiveDialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{editing ? "Edit Program" : "Add Program"}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2} mt={0}>
          <Grid item xs={12}>
            <TextField
              label="Program Name"
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
              fullWidth
              required
              error={Boolean(errors.name)}
              helperText={errors.name || ""}
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              label="Description"
              value={form.description}
              onChange={(event) => update("description", event.target.value)}
              fullWidth
              multiline
              minRows={3}
            />
          </Grid>
          <Grid item xs={12}>
            <Typography variant="subtitle2" color="text.secondary">
              Duration Pricing
            </Typography>
            {errors.pricingGroup ? (
              <FormHelperText error sx={{ ml: 0 }}>
                {errors.pricingGroup}
              </FormHelperText>
            ) : null}
          </Grid>
          {PRICE_FIELDS.map((field) => (
            <Grid item xs={12} md={6} key={field.key}>
              <TextField
                type="number"
                label={field.label}
                value={form[field.key]}
                onChange={(event) => update(field.key, event.target.value)}
                fullWidth
                inputProps={{ min: 0, step: "0.01" }}
                error={Boolean(errors[field.key])}
                helperText={errors[field.key] || ""}
              />
            </Grid>
          ))}
          <Grid item xs={12} md={6}>
            <TextField
              type="number"
              label="Admission Fee"
              value={form.admissionFee}
              onChange={(event) => update("admissionFee", event.target.value)}
              fullWidth
              inputProps={{ min: 0, step: "0.01" }}
              error={Boolean(errors.admissionFee)}
              helperText={errors.admissionFee || ""}
            />
          </Grid>
          {customPriceEnabled ? (
            <Grid item xs={12} md={6}>
              <TextField
                type="number"
                label="Custom Duration Days"
                value={form.customDurationDays}
                onChange={(event) => update("customDurationDays", event.target.value)}
                fullWidth
                required
                error={customDurationHasError}
                inputProps={{ min: 1, max: 3650, step: 1 }}
                helperText={customDurationHelperText}
              />
            </Grid>
          ) : null}
          <Grid item xs={12} md={6}>
            <FormControl fullWidth>
              <InputLabel>Status</InputLabel>
              <Select
                label="Status"
                value={String(form.activeStatus)}
                onChange={(event) => update("activeStatus", event.target.value === "true")}
              >
                <MenuItem value="true">Active</MenuItem>
                <MenuItem value="false">Inactive</MenuItem>
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={onSubmit} variant="contained" disabled={loading}>
          {loading ? "Saving..." : editing ? "Update Program" : "Create Program"}
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}

function ProgramDetailsDialog({ open, onClose, program, onEdit, onToggleStatus, togglingStatus }) {
  const pricingEntries = getPricingEntries(program || {});
  const displayDurations = normalizeDurationList(program?.availableDurations || []);
  return (
    <ResponsiveDialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Program Details</DialogTitle>
      <DialogContent dividers>
        {!program ? (
          <Typography color="text.secondary">No details available.</Typography>
        ) : (
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <Typography variant="body2" color="text.secondary">
                Program Name
              </Typography>
              <Typography fontWeight={700}>{program.name || "-"}</Typography>
            </Grid>
            <Grid item xs={12}>
              <Typography variant="body2" color="text.secondary">
                Description
              </Typography>
              <Typography>{program.description || "-"}</Typography>
            </Grid>
            <Grid item xs={12} md={6}>
              <Typography variant="body2" color="text.secondary">
                Available Durations
              </Typography>
              <Typography>{displayDurations.length ? displayDurations.join(", ") : "-"}</Typography>
            </Grid>
            <Grid item xs={12} md={6}>
              <Typography variant="body2" color="text.secondary">
                Status
              </Typography>
              <Chip
                size="small"
                label={program.activeStatus ? "ACTIVE" : "INACTIVE"}
                color={program.activeStatus ? "success" : "default"}
                variant="filled"
              />
            </Grid>
            {pricingEntries.map((entry) => (
              <Grid item xs={12} sm={6} md={4} key={entry.key}>
                <Typography variant="body2" color="text.secondary">
                  {entry.label}
                </Typography>
                <Typography>{entry.value === null ? "-" : formatCurrency(entry.value)}</Typography>
              </Grid>
            ))}
            <Grid item xs={12} sm={6} md={4}>
              <Typography variant="body2" color="text.secondary">
                Custom Duration Days
              </Typography>
              <Typography>{program.customDurationDays || "-"}</Typography>
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <Typography variant="body2" color="text.secondary">
                Admission Fee
              </Typography>
              <Typography>{formatCurrency(program.admissionFee || 0)}</Typography>
            </Grid>
          </Grid>
        )}
      </DialogContent>
      <DialogActions>
        {program ? (
          <Button variant="outlined" startIcon={<Edit />} onClick={() => onEdit(program)}>
            Edit
          </Button>
        ) : null}
        {program ? (
          <Button
            variant="contained"
            color={program.activeStatus ? "warning" : "success"}
            onClick={() => onToggleStatus(program)}
            disabled={togglingStatus}
          >
            {togglingStatus ? "Updating..." : program.activeStatus ? "Deactivate" : "Activate"}
          </Button>
        ) : null}
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}

function ProgramsPage() {
  const theme = useTheme();
  const isDarkMode = theme.palette.mode === "dark";
  const { refreshSession } = useAuth();
  const [searchInput, setSearchInput] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [formData, setFormData] = useState(defaultProgramForm);
  const [formErrors, setFormErrors] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [selectedProgram, setSelectedProgram] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [pageError, setPageError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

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
  } = useServerTable(getPrograms, {
    initialQuery: {
      sortBy: "createdAt",
      sortOrder: "desc",
      filters: { status: "" },
    },
  });

  useEffect(() => {
    const timeout = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(timeout);
  }, [searchInput, setSearch]);

  const openCreate = () => {
    setEditingId(null);
    setFormData(defaultProgramForm);
    setFormErrors({});
    setFormOpen(true);
  };

  const closeFormDialog = () => {
    setFormOpen(false);
    setFormErrors({});
  };

  const openEdit = (row) => {
    setEditingId(row.id);
    setFormData({
      ...defaultProgramForm,
      ...row,
      weeklyPrice: row.weeklyPrice ?? "",
      monthlyPrice: row.monthlyPrice ?? "",
      quarterlyPrice: row.quarterlyPrice ?? "",
      annualPrice: row.annualPrice ?? "",
      customPrice: row.customPrice ?? "",
      admissionFee: row.admissionFee ?? "",
      customDurationDays: row.customDurationDays ?? "",
      activeStatus: Boolean(row.activeStatus ?? true),
    });
    setFormErrors({});
    setFormOpen(true);
  };

  const openDetail = (row) => {
    setSelectedProgram(row);
    setDetailOpen(true);
  };

  const handleSubmit = async () => {
    setPageError("");
    setSuccessMessage("");
    const validationErrors = {};
    if (!String(formData.name || "").trim()) {
      validationErrors.name = "Program name is required.";
    }

    const parsedPrices = {};
    for (const field of PRICE_FIELDS) {
      const parsed = parseOptionalPositiveNumber(formData[field.key]);
      if (Number.isNaN(parsed)) {
        validationErrors[field.key] = `${field.label} must be a positive number.`;
        parsedPrices[field.key] = undefined;
        continue;
      }
      parsedPrices[field.key] = parsed;
    }

    const configuredPriceCount = Object.values(parsedPrices).filter((value) => value !== undefined).length;
    if (configuredPriceCount === 0) {
      validationErrors.pricingGroup = "At least one duration price is required.";
    }

    if (parsedPrices.customPrice !== undefined) {
      const parsedCustomDurationDays = parseRequiredDurationDays(formData.customDurationDays);
      if (Number.isNaN(parsedCustomDurationDays)) {
        validationErrors.customDurationDays =
          "Custom duration days is required and must be between 1 and 3650.";
      } else {
        parsedPrices.customDurationDays = parsedCustomDurationDays;
      }
    } else {
      parsedPrices.customDurationDays = undefined;
    }

    const parsedAdmissionFee = parseOptionalNonNegativeNumber(formData.admissionFee);
    if (Number.isNaN(parsedAdmissionFee)) {
      validationErrors.admissionFee = "Admission Fee must be a non-negative number.";
    }

    setFormErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setPageError(
        validationErrors.name ||
          validationErrors.pricingGroup ||
          validationErrors.admissionFee ||
          validationErrors.customDurationDays ||
          "Please correct the highlighted fields."
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: String(formData.name || "").trim(),
        description: String(formData.description || "").trim() || undefined,
        activeStatus: Boolean(formData.activeStatus),
        admissionFee: parsedAdmissionFee ?? 0,
        ...parsedPrices,
      };
      if (editingId) {
        await updateProgram(editingId, payload);
        setSuccessMessage("Program updated.");
      } else {
        await createProgram(payload);
        await refreshSession();
        setSuccessMessage("Program created.");
      }
      closeFormDialog();
      reload();
    } catch (err) {
      setPageError(normalizeApiError(err, "Unable to save program"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (row) => {
    setPageError("");
    setTogglingStatus(true);
    try {
      await updateProgram(row.id, {
        ...row,
        activeStatus: !row.activeStatus,
      });
      await refreshSession();
      setSuccessMessage("Program status updated.");
      setSelectedProgram((prev) =>
        prev?.id === row.id ? { ...prev, activeStatus: !prev.activeStatus } : prev
      );
      reload();
    } catch (err) {
      setPageError(normalizeApiError(err, "Unable to update program status"));
    } finally {
      setTogglingStatus(false);
    }
  };

  const formatDurations = (row) => {
    const durations = normalizeDurationList(row.availableDurations || []);
    return durations.length ? durations.join(", ") : row.durationType || "-";
  };

  const formatPricing = (row) => {
    const configured = getPricingEntries(row)
      .filter((entry) => entry.value !== null)
      .map((entry) => `${entry.shortLabel}: ${formatCurrency(entry.value)}`);
    configured.push(`ADMISSION: ${formatCurrency(row.admissionFee || 0)}`);
    return configured.length ? configured.join(" | ") : "-";
  };

  const getStartingPrice = (row) => {
    const values = getPricingEntries(row)
      .map((entry) => entry.value)
      .filter((value) => value !== null);
    if (!values.length) {
      return null;
    }
    return Math.min(...values);
  };

  const columns = [
    { id: "name", label: "Program", minWidth: 200, sortable: true },
    { id: "description", label: "Description", minWidth: 240 },
    {
      id: "availableDurations",
      label: "Durations",
      minWidth: 220,
      render: (_, row) => formatDurations(row),
    },
    {
      id: "pricing",
      label: "Pricing",
      minWidth: 280,
      render: (_, row) => (
        <Typography variant="body2" sx={{ whiteSpace: "normal" }}>
          {formatPricing(row)}
        </Typography>
      ),
    },
    {
      id: "activeStatus",
      label: "Status",
      minWidth: 110,
      render: (value, row) => (
        <Chip
          size="small"
          label={(value ?? row.activeStatus) ? "ACTIVE" : "INACTIVE"}
          color={(value ?? row.activeStatus) ? "success" : "default"}
          variant="filled"
        />
      ),
    },
    {
      id: "actions",
      label: "Actions",
      minWidth: 220,
      render: (_, row) => (
        <Stack direction="row" spacing={0.5}>
          <IconButton size="small" onClick={() => openDetail(row)} title="View program">
            <RemoveRedEye fontSize="small" />
          </IconButton>
          <IconButton size="small" onClick={() => openEdit(row)} title="Edit program">
            <Edit fontSize="small" />
          </IconButton>
          <Button size="small" variant="outlined" onClick={() => handleToggleStatus(row)}>
            {row.activeStatus ? "Deactivate" : "Activate"}
          </Button>
        </Stack>
      ),
    },
  ];

  const renderMobileProgramCard = (row) => {
    const statusLabel = row.activeStatus ? "ACTIVE" : "INACTIVE";
    const initials = (row.name || "?")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
    const startingPrice = getStartingPrice(row);

    return (
      <Paper
        variant="outlined"
        onClick={() => openDetail(row)}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openDetail(row);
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
            boxShadow: isDarkMode
              ? "0 12px 22px rgba(4, 8, 18, 0.45)"
              : "0 16px 26px rgba(65, 58, 126, 0.14)",
            borderColor: isDarkMode ? "rgba(167,179,205,0.2)" : "rgba(122,102,255,0.44)",
            backgroundColor: isDarkMode ? "rgba(20,26,38,0.9)" : "#ffffff",
          },
          "&:active": {
            transform: "translateY(0px)",
          },
        }}
      >
        <Stack direction="row" spacing={1.1} alignItems="center">
          <Avatar
            sx={{
              width: 34,
              height: 34,
              bgcolor: row.activeStatus ? "primary.light" : "grey.400",
              color: "#fff",
              fontSize: "0.78rem",
              fontWeight: 700,
            }}
          >
            {initials}
          </Avatar>
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
              <Typography variant="subtitle1" fontWeight={700} noWrap sx={{ lineHeight: 1.15 }}>
                {row.name || "-"}
              </Typography>
              <Chip
                size="small"
                label={statusLabel}
                color={row.activeStatus ? "success" : "default"}
                variant="filled"
                sx={{ height: 23, "& .MuiChip-label": { px: 1.1, fontSize: "0.64rem" } }}
              />
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
              {formatDurations(row)}
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center" mt={0.45}>
              <Typography variant="caption" color="text.secondary" noWrap>
                {startingPrice === null ? "-" : `From ${formatCurrency(startingPrice)}`}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap>
                {`Admission ${formatCurrency(row.admissionFee || 0)}`}
              </Typography>
            </Stack>
          </Box>
          <Switch
            size="small"
            checked={Boolean(row.activeStatus)}
            color="warning"
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => {
              event.stopPropagation();
              handleToggleStatus(row);
            }}
            inputProps={{
              "aria-label": row.activeStatus ? "Deactivate program" : "Activate program",
            }}
          />
        </Stack>
      </Paper>
    );
  };

  return (
    <>
      <PageHeader
        title="Programs"
        subtitle="Configure gym plans with duration-based pricing."
        actions={
          <Button variant="contained" startIcon={<Add />} onClick={openCreate}>
            Add Program
          </Button>
        }
      />
      <Stack spacing={2}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        <Paper sx={{ p: 2 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} md={8}>
              <TextField
                label="Search programs"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                fullWidth
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={query.filters.status || ""}
                  label="Status"
                  onChange={(event) => setFilter("status", event.target.value)}
                >
                  <MenuItem value="">All</MenuItem>
                  <MenuItem value="ACTIVE">ACTIVE</MenuItem>
                  <MenuItem value="INACTIVE">INACTIVE</MenuItem>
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
          emptyMessage="No programs found."
          mobileCardRenderer={renderMobileProgramCard}
        />
      </Stack>
      <ProgramFormDialog
        open={formOpen}
        onClose={closeFormDialog}
        onSubmit={handleSubmit}
        form={formData}
        setForm={setFormData}
        errors={formErrors}
        setErrors={setFormErrors}
        loading={submitting}
        editing={Boolean(editingId)}
      />
      <ProgramDetailsDialog
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        program={selectedProgram}
        onEdit={(program) => {
          setDetailOpen(false);
          openEdit(program);
        }}
        onToggleStatus={handleToggleStatus}
        togglingStatus={togglingStatus}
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

export default ProgramsPage;

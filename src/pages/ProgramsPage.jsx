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
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import { Add, Edit, RemoveRedEye } from "@mui/icons-material";
import PageHeader from "../components/common/PageHeader";
import ResponsiveDialog from "../components/common/ResponsiveDialog";
import ServerTable from "../components/common/ServerTable";
import useServerTable from "../hooks/useServerTable";
import { createProgram, getPrograms, updateProgram } from "../api/services/programService";
import { DURATION_TYPES } from "../api/endpoints";
import { formatCurrency } from "../utils/format";
import { normalizeApiError } from "../api/helpers";

const defaultProgramForm = {
  name: "",
  description: "",
  durationType: "MONTHLY",
  price: "",
  activeStatus: true,
};

function ProgramFormDialog({ open, onClose, onSubmit, form, setForm, loading, editing }) {
  const update = (name, value) => setForm((prev) => ({ ...prev, [name]: value }));

  return (
    <ResponsiveDialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{editing ? "Edit Program" : "Add Program"}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2} mt={0}>
          <Grid item xs={12}>
            <TextField
              label="Program Name"
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              fullWidth
              required
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              label="Description"
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
              fullWidth
              multiline
              minRows={3}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <FormControl fullWidth required>
              <InputLabel>Duration Type</InputLabel>
              <Select
                label="Duration Type"
                value={form.durationType}
                onChange={(e) => update("durationType", e.target.value)}
              >
                {DURATION_TYPES.map((type) => (
                  <MenuItem key={type} value={type}>
                    {type}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              type="number"
              label="Price"
              value={form.price}
              onChange={(e) => update("price", e.target.value)}
              fullWidth
              required
            />
          </Grid>
          <Grid item xs={12}>
            <FormControl fullWidth>
              <InputLabel>Status</InputLabel>
              <Select
                label="Status"
                value={String(form.activeStatus)}
                onChange={(e) => update("activeStatus", e.target.value === "true")}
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

function ProgramDetailsDialog({
  open,
  onClose,
  program,
  onEdit,
  onToggleStatus,
  togglingStatus,
}) {
  return (
    <ResponsiveDialog open={open} onClose={onClose} fullWidth maxWidth="sm">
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
            <Grid item xs={12} sm={6}>
              <Typography variant="body2" color="text.secondary">
                Duration
              </Typography>
              <Typography>{program.durationType || "-"}</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="body2" color="text.secondary">
                Price
              </Typography>
              <Typography>{formatCurrency(program.price)}</Typography>
            </Grid>
            <Grid item xs={12}>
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
            {togglingStatus
              ? "Updating..."
              : program.activeStatus
                ? "Deactivate"
                : "Activate"}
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
  const [searchInput, setSearchInput] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [formData, setFormData] = useState(defaultProgramForm);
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
    setFormOpen(true);
  };

  const openEdit = (row) => {
    setEditingId(row.id);
    setFormData({
      ...defaultProgramForm,
      ...row,
      price: row.price ?? "",
      activeStatus: Boolean(row.activeStatus ?? true),
    });
    setFormOpen(true);
  };

  const openDetail = (row) => {
    setSelectedProgram(row);
    setDetailOpen(true);
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.durationType || formData.price === "") {
      setPageError("Please fill required fields for program.");
      return;
    }
    setSubmitting(true);
    setPageError("");
    try {
      const payload = {
        ...formData,
        price: Number(formData.price),
      };
      if (editingId) {
        await updateProgram(editingId, payload);
        setSuccessMessage("Program updated.");
      } else {
        await createProgram(payload);
        setSuccessMessage("Program created.");
      }
      setFormOpen(false);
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

  const columns = [
      { id: "name", label: "Program", minWidth: 200, sortable: true },
      { id: "description", label: "Description", minWidth: 260 },
      {
        id: "durationType",
        label: "Duration",
        minWidth: 120,
        sortable: true,
      },
      {
        id: "price",
        label: "Price",
        minWidth: 120,
        sortable: true,
        render: (value) => formatCurrency(value),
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
            <Typography variant="caption" color="text.secondary" noWrap>
              {(row.durationType || "-").toUpperCase()}
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center" mt={0.45}>
              <Typography variant="caption" color="text.secondary" noWrap>
                {formatCurrency(row.price)}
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
              "aria-label":
                row.activeStatus ? "Deactivate program" : "Activate program",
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
        subtitle="Configure gym plans and package pricing."
        actions={
          <Button variant="contained" startIcon={<Add />} onClick={openCreate}>
            Add Program
          </Button>
        }
      />
      <Stack spacing={2}>
        {pageError ? <Alert severity="error" onClose={() => setPageError("")}>{pageError}</Alert> : null}
        {successMessage ? (
          <Alert severity="success" onClose={() => setSuccessMessage("")}>
            {successMessage}
          </Alert>
        ) : null}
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
        onClose={() => setFormOpen(false)}
        onSubmit={handleSubmit}
        form={formData}
        setForm={setFormData}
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
    </>
  );
}

export default ProgramsPage;

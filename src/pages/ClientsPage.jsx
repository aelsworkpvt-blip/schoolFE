import { useEffect, useMemo, useState } from "react";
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
  TextField,
  Typography,
} from "@mui/material";
import {
  Add,
  Edit,
  RemoveRedEye,
} from "@mui/icons-material";
import PageHeader from "../components/common/PageHeader";
import ResponsiveDialog from "../components/common/ResponsiveDialog";
import ServerTable from "../components/common/ServerTable";
import useServerTable from "../hooks/useServerTable";
import {
  createClient,
  getClientById,
  getClients,
  updateClient,
  updateClientStatus,
} from "../api/services/clientService";
import { getPrograms } from "../api/services/programService";
import { getClientPayments } from "../api/services/paymentService";
import {
  ATTENDANCE_STATUSES,
  DURATION_TYPES,
  MEMBERSHIP_STATUSES,
} from "../api/endpoints";
import { formatDate, formatCurrency } from "../utils/format";
import { normalizeApiError } from "../api/helpers";
import { useAuth } from "../auth/AuthContext";
import {
  getClientMembershipStatus,
  getGymBillingPolicy,
} from "../api/services/membershipService";

const GENDER_OPTIONS = ["MALE", "FEMALE", "OTHER"];
const DEFAULT_STATUS_POLICY = {
  allowBlockedStatus: true,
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

function mergeMembershipData(client = {}, membership = {}) {
  const membershipState = membership.membershipState || client.membershipState || client.status || "ACTIVE";
  const paymentStatus = membership.paymentStatus || client.paymentStatus || "";
  const durationType =
    membership.durationType ||
    client.durationType ||
    client.paymentCycle ||
    membership.policyApplied?.durationType ||
    client.policyApplied?.durationType ||
    "MONTHLY";
  const merged = {
    ...client,
    membershipState,
    paymentStatus,
    durationType,
    paymentCycle: durationType,
    customDurationDays:
      membership.customDurationDays ?? client.customDurationDays ?? null,
    membershipStatus: membership.membershipStatus || client.membershipStatus || "",
    attendanceStatus: membership.attendanceStatus || client.attendanceStatus || "",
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
  };

  return merged;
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
  programs,
  isEditing,
  submitting,
}) {
  const updateField = (name, value) => setForm((prev) => ({ ...prev, [name]: value }));
  const selectedProgram = programs.find((program) => String(program.id) === String(form.programId));
  const availableDurations = (
    Array.isArray(selectedProgram?.availableDurations) && selectedProgram.availableDurations.length
      ? selectedProgram.availableDurations
      : selectedProgram?.durationType
        ? [selectedProgram.durationType]
        : DURATION_TYPES
  )
    .map((duration) => String(duration || "").toUpperCase())
    .filter((duration, index, source) => DURATION_TYPES.includes(duration) && source.indexOf(duration) === index);
  const selectedDuration = String(form.durationType || "").toUpperCase();
  const showCustomDuration = selectedDuration === "CUSTOM";
  const customDurationValue = Number(form.customDurationDays);
  const customDurationInvalid =
    showCustomDuration &&
    (!Number.isInteger(customDurationValue) || customDurationValue <= 0 || customDurationValue > 3650);

  return (
    <ResponsiveDialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{isEditing ? "Edit Client" : "Add Client"}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2} mt={0}>
          <Grid item xs={12} md={6}>
            <TextField
              label="Full Name"
              value={form.fullName}
              onChange={(e) => updateField("fullName", e.target.value)}
              fullWidth
              required
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Phone Number"
              value={form.phoneNumber}
              onChange={(e) => updateField("phoneNumber", e.target.value)}
              fullWidth
              required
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
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <FormControl fullWidth required>
              <InputLabel>Program / Package</InputLabel>
              <Select
                label="Program / Package"
                value={form.programId}
                onChange={(event) => {
                  const nextProgramId = event.target.value;
                  const nextProgram = programs.find(
                    (program) => String(program.id) === String(nextProgramId)
                  );
                  const nextDurations = (
                    Array.isArray(nextProgram?.availableDurations) &&
                    nextProgram.availableDurations.length
                      ? nextProgram.availableDurations
                      : nextProgram?.durationType
                        ? [nextProgram.durationType]
                        : DURATION_TYPES
                  )
                    .map((duration) => String(duration || "").toUpperCase())
                    .filter(
                      (duration, index, source) =>
                        DURATION_TYPES.includes(duration) && source.indexOf(duration) === index
                    );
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
                }}
              >
                {programs.map((program) => (
                  <MenuItem key={program.id} value={program.id}>
                    {program.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={6}>
            <FormControl fullWidth required>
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
                }}
              >
                {availableDurations.map((duration) => (
                  <MenuItem key={duration} value={duration}>
                    {duration}
                  </MenuItem>
                ))}
              </Select>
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
                error={customDurationInvalid}
                helperText={
                  customDurationInvalid
                    ? "Enter a valid custom duration between 1 and 3650 days."
                    : "Required for custom duration."
                }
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
              multiline
              minRows={3}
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

function ClientDetailsDialog({
  open,
  onClose,
  client,
  paymentRows,
  loadingPayments,
  onEdit,
  onToggleStatus,
  togglingStatus,
  onRefreshMembershipStatus,
  canBlockClient,
}) {
  return (
    <ResponsiveDialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Client Details</DialogTitle>
      <DialogContent dividers>
        {!client ? (
          <Typography color="text.secondary">No details available.</Typography>
        ) : (
          <Stack spacing={2}>
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Full Name
                </Typography>
                <Typography fontWeight={600}>{client.fullName || "-"}</Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Member Code
                </Typography>
                <Typography fontWeight={600}>{client.memberCode || "-"}</Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Phone
                </Typography>
                <Typography>{client.phoneNumber || client.phone || "-"}</Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Program
                </Typography>
                <Typography>{client.program?.name || client.programName || "-"}</Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Duration
                </Typography>
                <Typography>{client.durationType || client.paymentCycle || "-"}</Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Next Payment Date
                </Typography>
                <Typography>{formatDate(client.nextPaymentDate)}</Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Membership Status
                </Typography>
                <Chip
                  size="small"
                  label={client.membershipStatus || "UNKNOWN"}
                  color={getMembershipStatusColor(client.membershipStatus)}
                  variant="filled"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Attendance Status
                </Typography>
                <Chip
                  size="small"
                  label={client.attendanceStatus || "UNKNOWN"}
                  color={getAttendanceStatusColor(client.attendanceStatus)}
                  variant="filled"
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Next Due Date
                </Typography>
                <Typography>{formatDate(client.nextDueDate || client.nextPaymentDate)}</Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Outstanding
                </Typography>
                <Typography>{formatCurrency(client.totalOutstanding || 0)}</Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Overdue Months
                </Typography>
                <Typography>{client.overdueMonths ?? 0}</Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Payment Signal
                </Typography>
                <Typography>{client.paymentStatus || "-"}</Typography>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="body2" color="text.secondary">
                  Last Attendance
                </Typography>
                <Typography>{formatDate(client.lastAttendanceDate)}</Typography>
              </Grid>
              {client.statusReason ? (
                <Grid item xs={12}>
                  <Typography variant="body2" color="text.secondary">
                    Reason
                  </Typography>
                  <Typography>{client.statusReason}</Typography>
                </Grid>
              ) : null}
            </Grid>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} flexWrap="wrap">
              <Button size="small" variant="outlined" onClick={() => onRefreshMembershipStatus(client)}>
                Refresh Status
              </Button>
              {canBlockClient ? (
                <Button
                  size="small"
                  variant="outlined"
                  color={client.status === "ACTIVE" ? "error" : "success"}
                  disabled={togglingStatus}
                  onClick={() => onToggleStatus(client)}
                >
                  {togglingStatus
                    ? "Updating..."
                    : client.status === "ACTIVE"
                      ? "Block"
                      : "Unblock"}
                </Button>
              ) : null}
            </Stack>
            <Box>
              <Typography variant="subtitle1" fontWeight={700} gutterBottom>
                Payment History
              </Typography>
              {loadingPayments ? (
                <Typography color="text.secondary">Loading payment history...</Typography>
              ) : paymentRows.length ? (
                <Stack spacing={1}>
                  {paymentRows.map((item) => (
                    <Paper key={item.id} sx={{ p: 1.5 }}>
                      <Grid container spacing={1}>
                        <Grid item xs={12} md={4}>
                          <Typography variant="body2" color="text.secondary">
                            Due Date
                          </Typography>
                          <Typography>{formatDate(item.dueDate)}</Typography>
                        </Grid>
                        <Grid item xs={12} md={4}>
                          <Typography variant="body2" color="text.secondary">
                            Amount
                          </Typography>
                          <Typography>{formatCurrency(item.amount)}</Typography>
                        </Grid>
                        <Grid item xs={12} md={4}>
                          <Typography variant="body2" color="text.secondary">
                            Status
                          </Typography>
                          <Chip
                            size="small"
                            label={item.status || "-"}
                            color={
                              item.status === "PAID"
                                ? "success"
                                : item.status === "OVERDUE"
                                  ? "error"
                                  : "warning"
                            }
                          />
                        </Grid>
                      </Grid>
                    </Paper>
                  ))}
                </Stack>
              ) : (
                <Typography color="text.secondary">No payment history found.</Typography>
              )}
            </Box>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {client ? (
          <Button variant="outlined" startIcon={<Edit />} onClick={() => onEdit(client)}>
            Edit
          </Button>
        ) : null}
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}

function ClientsPage() {
  const { user } = useAuth();
  const gymId = resolveGymId(user);
  const [searchInput, setSearchInput] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [formData, setFormData] = useState(defaultClientForm);
  const [editingClientId, setEditingClientId] = useState(null);
  const [selectedClient, setSelectedClient] = useState(null);
  const [programs, setPrograms] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [pageError, setPageError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [paymentRows, setPaymentRows] = useState([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [statusPolicy, setStatusPolicy] = useState(DEFAULT_STATUS_POLICY);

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

  const derivedRows = useMemo(() => rows.map((row) => mergeMembershipData(row, {})), [rows]);

  const openAddDialog = () => {
    setEditingClientId(null);
    setFormData(defaultClientForm);
    setFormOpen(true);
  };

  const openEditDialog = async (row) => {
    setPageError("");
    try {
      const detail = await getClientById(row.id);
      setEditingClientId(row.id);
      setFormData({
        ...defaultClientForm,
        ...detail,
        programId: detail.programId || detail.program?.id || "",
        durationType: detail.durationType || detail.paymentCycle || "MONTHLY",
        customDurationDays: detail.customDurationDays || "",
        joinDate: detail.joinDate ? String(detail.joinDate).slice(0, 10) : "",
      });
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

  const refreshMembershipStatus = async (client) => {
    if (!client?.id) {
      return;
    }
    setPageError("");
    try {
      const membership = await getClientMembershipStatus(client.id);
      setSelectedClient((prev) =>
        prev?.id === client.id ? mergeMembershipData(prev, membership) : prev
      );
      setSuccessMessage("Membership status refreshed.");
    } catch (err) {
      setPageError(normalizeApiError(err, "Unable to refresh membership status"));
    }
  };

  const openDetailDialog = async (row) => {
    setPageError("");
    setLoadingPayments(true);
    setPaymentRows([]);
    try {
      const [detail, payments, membershipStatus] = await Promise.all([
        getClientById(row.id),
        getClientPayments(row.id, { page: 0, limit: 8, sortBy: "dueDate", sortOrder: "desc" }),
        fetchClientMembershipStatus(row.id),
      ]);
      setSelectedClient(mergeMembershipData(detail, membershipStatus || {}));
      setPaymentRows(payments.rows || []);
      setDetailOpen(true);
    } catch (err) {
      setPageError(normalizeApiError(err, "Unable to load client details"));
    } finally {
      setLoadingPayments(false);
    }
  };

  const handleSaveClient = async () => {
    setPageError("");
    setSuccessMessage("");
    const requiredFields = [
      formData.fullName,
      formData.phoneNumber,
      formData.joinDate,
      formData.programId,
      formData.durationType,
    ];
    if (requiredFields.some((value) => !value)) {
      setPageError("Please fill all mandatory fields.");
      return;
    }
    const customDurationDays = Number(formData.customDurationDays);
    if (
      formData.durationType === "CUSTOM" &&
      (!Number.isInteger(customDurationDays) || customDurationDays <= 0 || customDurationDays > 3650)
    ) {
      setPageError("Custom duration days is required and must be between 1 and 3650.");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ...formData,
        durationType: String(formData.durationType || "").toUpperCase(),
        customDurationDays:
          String(formData.durationType || "").toUpperCase() === "CUSTOM"
            ? customDurationDays
            : undefined,
        age: formData.age ? Number(formData.age) : undefined,
      };
      if (editingClientId) {
        await updateClient(editingClientId, payload);
        setSuccessMessage("Client updated successfully.");
      } else {
        await createClient(payload);
        setSuccessMessage("Client added successfully.");
      }
      setFormOpen(false);
      reload();
    } catch (err) {
      setPageError(normalizeApiError(err, "Unable to save client"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (row) => {
    if (!statusPolicy.allowBlockedStatus) {
      setPageError("Blocked status is disabled in gym policy.");
      return;
    }
    const nextStatus = row.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setPageError("");
    setTogglingStatus(true);
    try {
      await updateClientStatus(row.id, nextStatus);
      setSuccessMessage(nextStatus === "INACTIVE" ? "Client blocked." : "Client unblocked.");
      setSelectedClient((prev) =>
        prev?.id === row.id
          ? mergeMembershipData({ ...prev, status: nextStatus }, {})
          : prev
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
        render: (_, row) => row.programName || row.program?.name || "-",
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
            boxShadow: "0 16px 26px rgba(65, 58, 126, 0.14)",
            borderColor: "rgba(122,102,255,0.44)",
            backgroundColor: "#ffffff",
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
            <Stack direction="row" spacing={1} alignItems="center" mt={0.45}>
              <Typography variant="caption" color="text.secondary">
                Next: {formatDate(row.nextPaymentDate, "DD MMM")}
              </Typography>
              <Chip
                size="small"
                label={attendanceStatus}
                color={getAttendanceStatusColor(attendanceStatus)}
                variant="filled"
                sx={{ height: 20, "& .MuiChip-label": { px: 0.8, fontSize: "0.58rem" } }}
              />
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
          <Button variant="contained" startIcon={<Add />} onClick={openAddDialog}>
            Add Client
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
        onClose={() => setFormOpen(false)}
        onSubmit={handleSaveClient}
        form={formData}
        setForm={setFormData}
        programs={programs}
        isEditing={Boolean(editingClientId)}
        submitting={submitting}
      />
      <ClientDetailsDialog
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        client={selectedClient}
        paymentRows={paymentRows}
        loadingPayments={loadingPayments}
        onEdit={(client) => {
          setDetailOpen(false);
          openEditDialog(client);
        }}
        onToggleStatus={handleToggleStatus}
        togglingStatus={togglingStatus}
        onRefreshMembershipStatus={refreshMembershipStatus}
        canBlockClient={Boolean(statusPolicy.allowBlockedStatus)}
      />
    </>
  );
}

export default ClientsPage;

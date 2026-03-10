import { useEffect, useMemo, useState } from "react";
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
  MEMBERSHIP_STATUSES,
} from "../api/endpoints";
import { formatDate, formatCurrency } from "../utils/format";
import { normalizeApiError } from "../api/helpers";
import { useAuth } from "../auth/AuthContext";
import {
  getClientMembershipStatus,
  getGymBillingPolicy,
} from "../api/services/membershipService";

const PAYMENT_CYCLES = ["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "CUSTOM"];
const GENDER_OPTIONS = ["MALE", "FEMALE", "OTHER"];
const DEFAULT_STATUS_POLICY = {
  gracePeriodDays: 0,
  attendanceInactiveAfterDays: 7,
  attendanceDormantAfterDays: 30,
  allowFreezeStatus: true,
  allowBlockedStatus: true,
};

const defaultClientForm = {
  fullName: "",
  phoneNumber: "",
  joinDate: "",
  programId: "",
  paymentCycle: "MONTHLY",
  nextPaymentDate: "",
  whatsappNumber: "",
  email: "",
  gender: "",
  age: "",
  address: "",
  emergencyContact: "",
  notes: "",
  photo: "",
};

function normalizeStatusValue(value) {
  return String(value || "").trim().toUpperCase();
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

function normalizePositiveInt(value, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(0, Math.floor(parsed));
}

function getDaysFromToday(dateValue) {
  if (!dateValue) {
    return null;
  }
  const parsed = dayjs(dateValue);
  if (!parsed.isValid()) {
    return null;
  }
  return dayjs().startOf("day").diff(parsed.startOf("day"), "day");
}

function deriveMembershipStatus(client = {}, policy = DEFAULT_STATUS_POLICY) {
  const allowFreezeStatus = policy.allowFreezeStatus ?? policy.enableFreezeStatus ?? true;
  const allowBlockedStatus = policy.allowBlockedStatus ?? policy.enableBlockedStatus ?? true;
  const explicitMembershipStatus = normalizeStatusValue(client.membershipStatus);
  if (
    MEMBERSHIP_STATUSES.includes(explicitMembershipStatus) &&
    !(
      (explicitMembershipStatus === "FROZEN" && !allowFreezeStatus) ||
      (explicitMembershipStatus === "BLOCKED" && !allowBlockedStatus)
    )
  ) {
    return explicitMembershipStatus;
  }

  const membershipState = normalizeStatusValue(client.membershipState);
  const clientStatus = normalizeStatusValue(client.status);
  const statusReason = normalizeStatusValue(client.statusReason);
  if (allowFreezeStatus && membershipState === "FROZEN") {
    return "FROZEN";
  }
  if (membershipState === "RENEWAL_REQUIRED") {
    return "EXPIRED";
  }
  if (
    allowBlockedStatus &&
    (membershipState === "BLOCKED" ||
      statusReason.includes("BLOCK") ||
      clientStatus === "INACTIVE")
  ) {
    return "BLOCKED";
  }

  const paymentStatus = normalizeStatusValue(client.paymentStatus);
  if (paymentStatus === "PAID") {
    return "ACTIVE";
  }

  const daysPastDue = getDaysFromToday(client.dueDate || client.nextDueDate || client.nextPaymentDate);
  const graceDays = normalizePositiveInt(
    policy.gracePeriodDays ?? policy.membershipGraceDays,
    DEFAULT_STATUS_POLICY.gracePeriodDays
  );
  if (daysPastDue !== null) {
    if (daysPastDue <= 0) {
      return "ACTIVE";
    }
    if (daysPastDue <= graceDays) {
      return "GRACE";
    }
    return "EXPIRED";
  }

  if (paymentStatus === "OVERDUE") {
    return graceDays > 0 ? "GRACE" : "EXPIRED";
  }
  return "ACTIVE";
}

function deriveAttendanceStatus(client = {}, policy = DEFAULT_STATUS_POLICY) {
  const explicitAttendanceStatus = normalizeStatusValue(client.attendanceStatus);
  if (ATTENDANCE_STATUSES.includes(explicitAttendanceStatus)) {
    return explicitAttendanceStatus;
  }

  const inactiveAfterDays = Math.max(
    1,
    normalizePositiveInt(
      policy.attendanceInactiveAfterDays ?? policy.inactiveAfterDays,
      DEFAULT_STATUS_POLICY.attendanceInactiveAfterDays
    )
  );
  const dormantAfterDays = Math.max(
    inactiveAfterDays + 1,
    normalizePositiveInt(
      policy.attendanceDormantAfterDays ?? policy.dormantAfterDays,
      DEFAULT_STATUS_POLICY.attendanceDormantAfterDays
    )
  );

  const daysAway = getDaysFromToday(client.lastAttendanceDate || client.joinDate);
  if (daysAway === null) {
    return "INACTIVE";
  }
  if (daysAway > dormantAfterDays) {
    return "DORMANT";
  }
  if (daysAway > inactiveAfterDays) {
    return "INACTIVE";
  }
  return "ACTIVE";
}

function mergeMembershipData(client = {}, membership = {}, policy = DEFAULT_STATUS_POLICY) {
  const membershipState = membership.membershipState || client.membershipState || client.status || "ACTIVE";
  const paymentStatus = membership.paymentStatus || client.paymentStatus || "";
  const merged = {
    ...client,
    membershipState,
    paymentStatus,
    membershipStatus: membership.membershipStatus || client.membershipStatus || "",
    attendanceStatus: membership.attendanceStatus || client.attendanceStatus || "",
    lastAttendanceDate: membership.lastAttendanceDate || client.lastAttendanceDate || "",
    dueDate: membership.dueDate || client.dueDate || membership.nextDueDate || client.nextDueDate || "",
    nextDueDate:
      membership.nextDueDate ||
      membership.dueDate ||
      client.nextDueDate ||
      client.dueDate ||
      client.nextPaymentDate ||
      "",
    overdueMonths: Number(membership.overdueMonths ?? client.overdueMonths ?? 0),
    totalOutstanding: Number(membership.totalOutstanding ?? client.totalOutstanding ?? 0),
    attendanceAllowed: membership.attendanceAllowed ?? client.attendanceAllowed,
    statusReason: membership.reason || membership.statusReason || client.statusReason || "",
    policyApplied: membership.policyApplied || client.policyApplied || "",
    absentMonths: Number(membership.absentMonths ?? client.absentMonths ?? 0),
  };

  return {
    ...merged,
    membershipStatus: deriveMembershipStatus(merged, policy),
    attendanceStatus: deriveAttendanceStatus(merged, policy),
  };
}

function deriveNextPaymentDate(joinDate, paymentCycle, customDurationDays) {
  if (!joinDate) {
    return "";
  }
  const parsed = dayjs(joinDate);
  if (!parsed.isValid()) {
    return "";
  }
  if (paymentCycle === "WEEKLY") {
    return parsed.add(7, "day").format("YYYY-MM-DD");
  }
  if (paymentCycle === "QUARTERLY") {
    return parsed.add(3, "month").format("YYYY-MM-DD");
  }
  if (paymentCycle === "YEARLY") {
    return parsed.add(1, "year").format("YYYY-MM-DD");
  }
  if (paymentCycle === "CUSTOM") {
    if (!Number.isFinite(Number(customDurationDays)) || Number(customDurationDays) <= 0) {
      return "";
    }
    return parsed.add(Number(customDurationDays), "day").format("YYYY-MM-DD");
  }
  return parsed.add(1, "month").format("YYYY-MM-DD");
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
  const customDurationDays = Number(selectedProgram?.durationDays);
  const customDurationInvalid = form.paymentCycle === "CUSTOM" && (!Number.isFinite(customDurationDays) || customDurationDays <= 0);
  const derivedNextPaymentDate = deriveNextPaymentDate(form.joinDate, form.paymentCycle, customDurationDays);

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
                onChange={(e) => updateField("programId", e.target.value)}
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
              <InputLabel>Payment Cycle</InputLabel>
              <Select
                label="Payment Cycle"
                value={form.paymentCycle}
                onChange={(e) => updateField("paymentCycle", e.target.value)}
              >
                {PAYMENT_CYCLES.map((cycle) => (
                  <MenuItem key={cycle} value={cycle}>
                    {cycle}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              type="date"
              label="Next Payment Date (Auto)"
              value={derivedNextPaymentDate || form.nextPaymentDate}
              fullWidth
              InputLabelProps={{ shrink: true }}
              InputProps={{ readOnly: true }}
              error={customDurationInvalid}
              helperText={
                customDurationInvalid
                  ? "Selected program must have valid durationDays for CUSTOM cycle."
                  : "Calculated from join date and payment cycle."
              }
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
                  Payment Cycle
                </Typography>
                <Typography>{client.paymentCycle || "-"}</Typography>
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
        const inactiveAfterDays = Math.max(
          1,
          normalizePositiveInt(
            data?.attendanceInactiveAfterDays ?? data?.inactiveAfterDays,
            DEFAULT_STATUS_POLICY.attendanceInactiveAfterDays
          )
        );
        const dormantAfterDays = Math.max(
          inactiveAfterDays + 1,
          normalizePositiveInt(
            data?.attendanceDormantAfterDays ?? data?.dormantAfterDays,
            DEFAULT_STATUS_POLICY.attendanceDormantAfterDays
          )
        );
        setStatusPolicy({
          gracePeriodDays: normalizePositiveInt(
            data?.gracePeriodDays ?? data?.membershipGraceDays,
            DEFAULT_STATUS_POLICY.gracePeriodDays
          ),
          attendanceInactiveAfterDays: inactiveAfterDays,
          attendanceDormantAfterDays: dormantAfterDays,
          allowFreezeStatus: data?.allowFreezeStatus ?? data?.enableFreezeStatus ?? true,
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

  const derivedRows = useMemo(
    () => rows.map((row) => mergeMembershipData(row, {}, statusPolicy)),
    [rows, statusPolicy]
  );

  useEffect(() => {
    setSelectedClient((prev) => (prev ? mergeMembershipData(prev, {}, statusPolicy) : prev));
  }, [statusPolicy]);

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
        joinDate: detail.joinDate ? String(detail.joinDate).slice(0, 10) : "",
        nextPaymentDate: (detail.nextPaymentDate || detail.nextDueDate || detail.dueDate)
          ? String(detail.nextPaymentDate || detail.nextDueDate || detail.dueDate).slice(0, 10)
          : "",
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
        prev?.id === client.id ? mergeMembershipData(prev, membership, statusPolicy) : prev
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
      setSelectedClient(mergeMembershipData(detail, membershipStatus || {}, statusPolicy));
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
      formData.paymentCycle,
    ];
    if (requiredFields.some((value) => !value)) {
      setPageError("Please fill all mandatory fields.");
      return;
    }
    const selectedProgram = programs.find((program) => String(program.id) === String(formData.programId));
    const customDurationDays = Number(selectedProgram?.durationDays);
    if (
      formData.paymentCycle === "CUSTOM" &&
      (!Number.isFinite(customDurationDays) || customDurationDays <= 0)
    ) {
      setPageError("Selected program must have valid duration days for custom payment cycle.");
      return;
    }
    const computedNextPaymentDate = deriveNextPaymentDate(
      formData.joinDate,
      formData.paymentCycle,
      customDurationDays
    );
    const resolvedNextPaymentDate = computedNextPaymentDate || formData.nextPaymentDate || "";
    if (!resolvedNextPaymentDate) {
      setPageError("Unable to calculate next payment date. Please verify join date and payment cycle.");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ...formData,
        nextPaymentDate: resolvedNextPaymentDate,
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
          ? mergeMembershipData({ ...prev, status: nextStatus }, {}, statusPolicy)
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
      { id: "paymentCycle", label: "Cycle", minWidth: 120 },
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
        render: (value, row) => {
          const finalValue = value || deriveMembershipStatus(row, statusPolicy) || "UNKNOWN";
          return (
            <Chip
              size="small"
              label={finalValue}
              color={getMembershipStatusColor(finalValue)}
              variant="filled"
            />
          );
        },
      },
      {
        id: "attendanceStatus",
        label: "Attendance",
        minWidth: 130,
        render: (value, row) => {
          const finalValue = value || deriveAttendanceStatus(row, statusPolicy) || "UNKNOWN";
          return (
          <Chip
            size="small"
              label={finalValue}
              color={getAttendanceStatusColor(finalValue)}
              variant="filled"
          />
          );
        },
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
    const membershipStatus = row.membershipStatus || deriveMembershipStatus(row, statusPolicy);
    const attendanceStatus = row.attendanceStatus || deriveAttendanceStatus(row, statusPolicy);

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

import { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  Divider,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormHelperText,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import PageHeader from "../components/common/PageHeader";
import ResponsiveDialog from "../components/common/ResponsiveDialog";
import ServerTable from "../components/common/ServerTable";
import useServerTable from "../hooks/useServerTable";
import { getPayments, markPaymentPaid } from "../api/services/paymentService";
import { PAYMENT_METHODS, PAYMENT_STATUSES } from "../api/endpoints";
import { formatCurrency, formatDate } from "../utils/format";
import { normalizeApiError } from "../api/helpers";

const defaultPayForm = {
  paymentMethod: "CASH",
  reference: "",
};
const FORM_GRID_SX = { width: "100%", m: 0 };
const SNAPSHOT_FETCH_LIMIT = 200;

function parseValidDate(value) {
  if (!value) {
    return null;
  }
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed : null;
}

function isPaidStatus(status) {
  return String(status || "").toUpperCase() === "PAID";
}

function normalizePaymentStatus(status) {
  return String(status || "PENDING").toUpperCase();
}

function getDerivedPaymentBucket(row = {}) {
  const normalized = normalizePaymentStatus(row.status);
  const hasPaidProof = Boolean(parseValidDate(row.paidDate || row.paidAt));
  if (hasPaidProof) {
    return "PAID";
  }

  const paymentDate = parseValidDate(row.paymentDate);
  if (normalized === "PAID") {
    if (!paymentDate) {
      return "PENDING";
    }
    if (dayjs().startOf("day").isAfter(paymentDate.startOf("day"))) {
      return "OVERDUE";
    }
    return "PENDING";
  }

  if (paymentDate && dayjs().startOf("day").isAfter(paymentDate.startOf("day"))) {
    return "OVERDUE";
  }

  if (normalized === "OVERDUE") {
    return "OVERDUE";
  }
  return "PENDING";
}

function getPaymentStatusColor(status) {
  const value = String(status || "PENDING").toUpperCase();
  if (value === "PAID") {
    return "success";
  }
  if (value === "OVERDUE" || value === "UNPAID") {
    return "error";
  }
  return "warning";
}

function getPaymentStatusLabel(status) {
  return String(status || "").toUpperCase() || "-";
}

function getOverdueDays(dueDate) {
  if (!dueDate) {
    return 0;
  }
  const parsed = dayjs(dueDate);
  if (!parsed.isValid()) {
    return 0;
  }
  return dayjs().startOf("day").diff(parsed.startOf("day"), "day");
}

function getOverdueDaysValue(dueDate) {
  return Math.max(0, getOverdueDays(dueDate));
}

async function getPaymentSnapshot(query = {}) {
  const collectedRows = [];
  let page = 0;
  let total = 0;

  do {
    const result = await getPayments({
      page,
      limit: SNAPSHOT_FETCH_LIMIT,
      search: query.search || "",
      filters: query.filters || {},
    });
    const nextRows = result?.rows || [];
    total = Number(result?.total || 0);
    collectedRows.push(...nextRows);
    if (!nextRows.length) {
      break;
    }
    page += 1;
  } while (collectedRows.length < total);

  return collectedRows;
}

function MarkPaidDialog({ open, row, form, setForm, errors, setErrors, onClose, onSubmit, loading }) {
  if (!row) {
    return null;
  }

  const theme = useTheme();
  const isDarkMode = theme.palette.mode === "dark";
  const clientName = row.clientName || row.client?.fullName || "-";
  const status = getDerivedPaymentBucket(row);
  const update = (name, value) => {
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
    <ResponsiveDialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>
        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1.5}>
          <Box>
            <Typography variant="h6" fontWeight={700}>
              Complete Payment
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Confirm payment details before marking this record as paid.
            </Typography>
          </Box>
          <Chip
            size="small"
            label={getPaymentStatusLabel(status)}
            color={getPaymentStatusColor(status)}
            variant="filled"
          />
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} mt={0.25}>
          <Paper
            variant="outlined"
            sx={{
              p: 1.6,
              background:
                isDarkMode
                  ? "linear-gradient(145deg, rgba(96,82,188,0.14), rgba(44,66,108,0.16) 54%, rgba(31,43,62,0.95))"
                  : "linear-gradient(145deg, rgba(122,102,255,0.05), rgba(82,199,255,0.05) 54%, rgba(255,255,255,0.94))",
            }}
          >
            <Stack spacing={1}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="body2" color="text.secondary">
                  Client
                </Typography>
                <Typography fontWeight={700}>{clientName}</Typography>
              </Stack>
              <Divider />
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="body2" color="text.secondary">
                  Amount
                </Typography>
                <Typography fontWeight={700}>{formatCurrency(row.amount)}</Typography>
              </Stack>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="body2" color="text.secondary">
                  Next Payment Date
                </Typography>
                <Typography>{formatDate(row.nextPaymentDate || row.dueDate)}</Typography>
              </Stack>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="body2" color="text.secondary">
                  Due Date
                </Typography>
                <Typography>{formatDate(row.dueDate)}</Typography>
              </Stack>
            </Stack>
          </Paper>

          <Grid container spacing={2} sx={FORM_GRID_SX}>
            <Grid item xs={12} md={6}>
              <FormControl fullWidth required error={Boolean(errors.paymentMethod)}>
                <InputLabel>Payment Method</InputLabel>
                <Select
                  label="Payment Method"
                  value={form.paymentMethod}
                  onChange={(event) => update("paymentMethod", event.target.value)}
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
            <Grid item xs={12} md={6}>
              <TextField
                label="Receipt / Reference"
                value={form.reference}
                onChange={(event) => update("reference", event.target.value)}
                fullWidth
              />
            </Grid>
          </Grid>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button variant="contained" onClick={onSubmit} disabled={loading}>
          {loading ? "Processing..." : "Confirm Pay"}
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}

function PaymentsPage() {
  const theme = useTheme();
  const isDarkMode = theme.palette.mode === "dark";
  const [searchInput, setSearchInput] = useState("");
  const [actionLoadingKey, setActionLoadingKey] = useState("");
  const [pageError, setPageError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [payDialogOpen, setPayDialogOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [payForm, setPayForm] = useState(defaultPayForm);
  const [payFormErrors, setPayFormErrors] = useState({});
  const [snapshotRows, setSnapshotRows] = useState(null);
  const [snapshotRefreshKey, setSnapshotRefreshKey] = useState(0);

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
  } = useServerTable(getPayments, {
    initialQuery: {
      filters: { status: "" },
    },
  });

  useEffect(() => {
    const timeout = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(timeout);
  }, [searchInput, setSearch]);

  useEffect(() => {
    let isCurrent = true;

    const loadSnapshot = async () => {
      try {
        const nextRows = await getPaymentSnapshot({
          search: query.search,
          filters: query.filters,
        });
        if (!isCurrent) {
          return;
        }
        setSnapshotRows(nextRows);
      } catch {
        if (!isCurrent) {
          return;
        }
        setSnapshotRows(null);
      }
    };

    loadSnapshot();
    return () => {
      isCurrent = false;
    };
  }, [query.search, JSON.stringify(query.filters || {}), snapshotRefreshKey]);

  useEffect(() => {
    if (loading) {
      return;
    }
    const pageSize = Number(query.limit) || 10;
    const lastPage = Math.max(0, Math.ceil(Number(total || 0) / pageSize) - 1);
    if (query.page > lastPage) {
      setPage(lastPage);
    }
  }, [loading, query.limit, query.page, total, setPage]);

  const pageSnapshot = useMemo(() => {
    const snapshotSource = snapshotRows || rows;
    return snapshotSource.reduce(
      (acc, row) => {
        const status = getDerivedPaymentBucket(row);
        if (status === "PAID") {
          acc.paidCount += 1;
          acc.paidAmount += Number(row.amount || 0);
        } else if (status === "OVERDUE") {
          acc.overdueCount += 1;
          acc.overdueAmount += Number(row.amount || 0);
        } else {
          acc.pendingCount += 1;
          acc.pendingAmount += Number(row.amount || 0);
        }
        return acc;
      },
      {
        paidCount: 0,
        paidAmount: 0,
        pendingCount: 0,
        overdueCount: 0,
        pendingAmount: 0,
        overdueAmount: 0,
      }
    );
  }, [rows, snapshotRows]);

  const openPayDialog = (row) => {
    setPageError("");
    setPayFormErrors({});
    setSelectedPayment(row);
    setPayForm({
      paymentMethod: row.paymentMethod || "CASH",
      reference: row.reference || "",
    });
    setPayDialogOpen(true);
  };

  const closePayDialog = () => {
    if (selectedPayment && actionLoadingKey === `${selectedPayment.id}:PAY`) {
      return;
    }
    setPayDialogOpen(false);
    setSelectedPayment(null);
    setPayForm(defaultPayForm);
    setPayFormErrors({});
  };

  const handleConfirmPay = async () => {
    if (!selectedPayment?.id) {
      return;
    }
    const validationErrors = {};
    if (!String(payForm.paymentMethod || "").trim()) {
      validationErrors.paymentMethod = "Payment method is required.";
    }
    setPayFormErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setPageError("Payment method is required.");
      return;
    }

    setPageError("");
    const loadingKey = `${selectedPayment.id}:PAY`;
    setActionLoadingKey(loadingKey);
    try {
      await markPaymentPaid(selectedPayment.id, {
        paidAt: new Date().toISOString(),
        paymentMethod: payForm.paymentMethod,
        reference: payForm.reference?.trim() || undefined,
      });
      setSuccessMessage("Payment completed.");
      setSnapshotRefreshKey((prev) => prev + 1);
      closePayDialog();
      reload();
    } catch (err) {
      setPageError(normalizeApiError(err, "Unable to process payment"));
    } finally {
      setActionLoadingKey("");
    }
  };

  const renderPaymentActions = (row, mobile = false) => {
    const status = getDerivedPaymentBucket(row);
    const isPaid = isPaidStatus(status);
    const loadingKey = `${row.id}:PAY`;
    const isActionLoading = actionLoadingKey === loadingKey;
    const isGlobalLoading = Boolean(actionLoadingKey);

    return (
      <Stack direction={mobile ? "column" : "row"} spacing={1}>
        <Button
          size="small"
          variant={isPaid ? "outlined" : "contained"}
          color={isPaid ? "success" : "primary"}
          onClick={() => openPayDialog(row)}
          disabled={isPaid || (isGlobalLoading ? !isActionLoading : false)}
          fullWidth={mobile}
        >
          {isActionLoading ? "Processing..." : isPaid ? "Paid" : "Pay"}
        </Button>
      </Stack>
    );
  };

  const renderMobilePaymentCard = (row) => {
    const clientName = row.clientName || row.client?.fullName || "-";
    const status = getDerivedPaymentBucket(row);
    const isPaid = isPaidStatus(status);
    const overdueDays = getOverdueDaysValue(row.dueDate);
    const initials = (clientName || "?")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();

    return (
      <Paper
        variant="outlined"
        sx={{
          px: 1.35,
          py: 1.1,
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
        <Stack spacing={1}>
          <Stack direction="row" spacing={1.1} alignItems="center">
            <Avatar
              sx={{
                width: 34,
                height: 34,
                bgcolor: "primary.light",
                color: "#fff",
                fontSize: "0.78rem",
                fontWeight: 700,
              }}
            >
              {initials || "?"}
            </Avatar>
            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
              <Typography variant="subtitle1" fontWeight={700} noWrap sx={{ lineHeight: 1.15 }}>
                {clientName}
              </Typography>
            </Box>
            <Chip
              size="small"
              label={getPaymentStatusLabel(status)}
              color={getPaymentStatusColor(status)}
              sx={{ height: 23, "& .MuiChip-label": { px: 1.1, fontSize: "0.64rem" } }}
            />
          </Stack>
          {!isPaid ? (
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography variant="caption" color="text.secondary">
                Overdue Days
              </Typography>
              <Chip
                size="small"
                label={String(overdueDays)}
                color={overdueDays > 0 ? "error" : "default"}
                sx={{ height: 22, "& .MuiChip-label": { px: 1, fontSize: "0.62rem" } }}
              />
            </Stack>
          ) : null}
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Amount
            </Typography>
            <Typography variant="body2" fontWeight={700}>
              {formatCurrency(row.amount)}
            </Typography>
          </Stack>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Next Payment Date
            </Typography>
            <Typography variant="body2">{formatDate(row.nextPaymentDate || row.dueDate)}</Typography>
          </Stack>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Due Date
            </Typography>
            <Typography variant="body2">{formatDate(row.dueDate)}</Typography>
          </Stack>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Duration
            </Typography>
            <Typography variant="body2">{row.durationType || row.paymentCycle || "-"}</Typography>
          </Stack>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Paid Date
            </Typography>
            <Typography variant="body2">{formatDate(row.paidDate)}</Typography>
          </Stack>
          {renderPaymentActions(row, true)}
        </Stack>
      </Paper>
    );
  };

  const columns = [
    {
      id: "clientName",
      label: "Client",
      minWidth: 180,
      sortable: true,
      render: (_, row) => {
        const clientName = row.clientName || row.client?.fullName || "-";
        return (
          <Stack spacing={0.2}>
            <Typography variant="body2" fontWeight={700}>
              {clientName}
            </Typography>
          </Stack>
        );
      },
    },
    {
      id: "amount",
      label: "Amount",
      minWidth: 120,
      sortable: true,
      render: (value) => formatCurrency(value),
    },
    {
      id: "status",
      label: "Status",
      minWidth: 120,
      sortable: true,
      render: (_, row) => {
        const status = getDerivedPaymentBucket(row);
        return (
        <Chip
          size="small"
          label={getPaymentStatusLabel(status)}
          color={getPaymentStatusColor(status)}
        />
        );
      },
    },
    {
      id: "overdueDays",
      label: "Overdue Days",
      minWidth: 130,
      render: (_, row) => {
        if (isPaidStatus(getDerivedPaymentBucket(row))) {
          return (
            <Typography variant="body2" color="text.secondary">
              -
            </Typography>
          );
        }
        const overdueDays = getOverdueDaysValue(row.dueDate);
        return (
          <Chip
            size="small"
            label={String(overdueDays)}
            color={overdueDays > 0 ? "error" : "default"}
          />
        );
      },
    },
    {
      id: "nextPaymentDate",
      label: "Payment Date",
      minWidth: 150,
      render: (value, row) => formatDate(value || row.dueDate),
    },
    {
      id: "dueDate",
      label: "Due Date",
      minWidth: 130,
      sortable: true,
      render: (value) => formatDate(value),
    },
    {
      id: "durationType",
      label: "Duration",
      minWidth: 120,
      render: (value, row) => value || row.durationType || row.paymentCycle || "-",
    },
    {
      id: "paidDate",
      label: "Paid Date",
      minWidth: 130,
      render: (value) => formatDate(value),
    },
    {
      id: "paymentMethod",
      label: "Method",
      minWidth: 120,
      render: (value) => value || "-",
    },
    {
      id: "reference",
      label: "Reference",
      minWidth: 150,
      sortable: true,
      render: (value) => value || "-",
    },
    {
      id: "actions",
      label: "Actions",
      minWidth: 160,
      render: (_, row) => renderPaymentActions(row),
    },
  ];

  return (
    <>
      <PageHeader
        title="Payments"
        subtitle="Track dues by client and mark pending records as paid."
      />
      <Stack spacing={2}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        <Paper
          sx={{
            p: 2,
            background:
              isDarkMode
                ? "linear-gradient(140deg, rgba(97,83,189,0.17), rgba(46,71,112,0.2) 52%, rgba(29,41,59,0.96))"
                : "linear-gradient(140deg, rgba(122,102,255,0.08), rgba(82,199,255,0.08) 52%, rgba(255,255,255,0.95))",
          }}
        >
          <Grid container spacing={2}>
            <Grid item xs={12} sm={4}>
              <Paper
                variant="outlined"
                sx={{ p: 1.25, height: "100%", minHeight: 72, display: "flex", flexDirection: "column", justifyContent: "space-between" }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2" color="text.secondary">
                    Pending
                  </Typography>
                  <Chip size="small" label={String(pageSnapshot.pendingCount)} color="warning" />
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  {formatCurrency(pageSnapshot.pendingAmount)}
                </Typography>
              </Paper>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Paper
                variant="outlined"
                sx={{ p: 1.25, height: "100%", minHeight: 72, display: "flex", flexDirection: "column", justifyContent: "space-between" }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2" color="text.secondary">
                    Overdue
                  </Typography>
                  <Chip size="small" label={String(pageSnapshot.overdueCount)} color="error" />
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  {formatCurrency(pageSnapshot.overdueAmount)}
                </Typography>
              </Paper>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Paper
                variant="outlined"
                sx={{ p: 1.25, height: "100%", minHeight: 72, display: "flex", flexDirection: "column", justifyContent: "space-between" }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2" color="text.secondary">
                    Paid
                  </Typography>
                  <Chip size="small" label={String(pageSnapshot.paidCount)} color="success" />
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  {formatCurrency(pageSnapshot.paidAmount)}
                </Typography>
              </Paper>
            </Grid>
          </Grid>
        </Paper>
        <Paper sx={{ p: 2 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} md={8}>
              <TextField
                fullWidth
                label="Search by client name or reference"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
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
                  {PAYMENT_STATUSES.map((status) => (
                    <MenuItem key={status} value={status}>
                      {getPaymentStatusLabel(status)}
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
          emptyMessage="No payment records found."
          mobileCardRenderer={renderMobilePaymentCard}
        />
      </Stack>
      <MarkPaidDialog
        open={payDialogOpen}
        row={selectedPayment}
        form={payForm}
        setForm={setPayForm}
        errors={payFormErrors}
        setErrors={setPayFormErrors}
        onClose={closePayDialog}
        onSubmit={handleConfirmPay}
        loading={Boolean(selectedPayment && actionLoadingKey === `${selectedPayment.id}:PAY`)}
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

export default PaymentsPage;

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
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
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

function isPaidStatus(status) {
  return String(status || "").toUpperCase() === "PAID";
}

function normalizePaymentStatus(status) {
  return String(status || "PENDING").toUpperCase();
}

function getPaymentStatusColor(status) {
  const value = normalizePaymentStatus(status);
  if (value === "PAID") {
    return "success";
  }
  if (value === "OVERDUE") {
    return "error";
  }
  return "warning";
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

function MarkPaidDialog({ open, row, form, setForm, onClose, onSubmit, loading }) {
  if (!row) {
    return null;
  }

  const theme = useTheme();
  const isDarkMode = theme.palette.mode === "dark";
  const clientName = row.clientName || row.client?.fullName || "-";
  const status = normalizePaymentStatus(row.status);
  const update = (name, value) => setForm((prev) => ({ ...prev, [name]: value }));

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
            label={status}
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
              <FormControl fullWidth required>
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
      sortBy: "dueDate",
      sortOrder: "desc",
      filters: { status: "" },
    },
  });

  useEffect(() => {
    const timeout = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(timeout);
  }, [searchInput, setSearch]);

  const pageSnapshot = useMemo(() => {
    return rows.reduce(
      (acc, row) => {
        const status = normalizePaymentStatus(row.status);
        if (status === "PAID") {
          acc.paidCount += 1;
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
        pendingCount: 0,
        overdueCount: 0,
        pendingAmount: 0,
        overdueAmount: 0,
      }
    );
  }, [rows]);

  const openPayDialog = (row) => {
    setPageError("");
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
  };

  const handleConfirmPay = async () => {
    if (!selectedPayment?.id) {
      return;
    }
    if (!payForm.paymentMethod) {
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
      closePayDialog();
      reload();
    } catch (err) {
      setPageError(normalizeApiError(err, "Unable to process payment"));
    } finally {
      setActionLoadingKey("");
    }
  };

  const renderPaymentActions = (row, mobile = false) => {
    const isPaid = isPaidStatus(row.status);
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
    const status = normalizePaymentStatus(row.status);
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
            boxShadow: "0 16px 26px rgba(65, 58, 126, 0.14)",
            borderColor: "rgba(122,102,255,0.44)",
            backgroundColor: "#ffffff",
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
              <Typography variant="caption" color="text.secondary" noWrap>
                {`Member: ${row.memberCode || "-"}`}
              </Typography>
            </Box>
            <Chip
              size="small"
              label={status}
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
      render: (_, row) => row.clientName || row.client?.fullName || "-",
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
      render: (value) => (
        <Chip
          size="small"
          label={normalizePaymentStatus(value)}
          color={getPaymentStatusColor(value)}
        />
      ),
    },
    {
      id: "overdueDays",
      label: "Overdue Days",
      minWidth: 130,
      render: (_, row) => {
        if (isPaidStatus(row.status)) {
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
      label: "Next Payment Date",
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
        {pageError ? <Alert severity="error" onClose={() => setPageError("")}>{pageError}</Alert> : null}
        {successMessage ? (
          <Alert severity="success" onClose={() => setSuccessMessage("")}>
            {successMessage}
          </Alert>
        ) : null}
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
          <Stack spacing={1.3}>
            <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1}>
              <Typography variant="subtitle1" fontWeight={700}>
                Page Snapshot
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Showing {rows.length} records on this page
              </Typography>
            </Stack>
            <Grid container spacing={1} sx={FORM_GRID_SX}>
              <Grid item xs={12} sm={4}>
                <Paper variant="outlined" sx={{ p: 1.1 }}>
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
                <Paper variant="outlined" sx={{ p: 1.1 }}>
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
                <Paper variant="outlined" sx={{ p: 1.1 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="body2" color="text.secondary">
                      Paid
                    </Typography>
                    <Chip size="small" label={String(pageSnapshot.paidCount)} color="success" />
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    Ready records are hidden from Pay action.
                  </Typography>
                </Paper>
              </Grid>
            </Grid>
          </Stack>
        </Paper>
        <Paper sx={{ p: 2 }}>
          <Stack spacing={1.5}>
            <Typography variant="subtitle1" fontWeight={700}>
              Search & Filters
            </Typography>
          <Grid container spacing={2} sx={FORM_GRID_SX}>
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
                      {status}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
          </Stack>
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
        onClose={closePayDialog}
        onSubmit={handleConfirmPay}
        loading={Boolean(selectedPayment && actionLoadingKey === `${selectedPayment.id}:PAY`)}
      />
    </>
  );
}

export default PaymentsPage;

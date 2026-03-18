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
import { getClientPayments, getPayments, markPaymentPaid } from "../api/services/paymentService";
import { PAYMENT_METHODS, PAYMENT_STATUSES } from "../api/endpoints";
import { formatCurrency, formatDate } from "../utils/format";
import { normalizeApiError } from "../api/helpers";

const defaultPayForm = {
  paymentMethod: "CASH",
  reference: "",
};
const FORM_GRID_SX = { width: "100%", m: 0 };
const HISTORY_DATE_PRESETS = [
  { key: "6M", label: "6 Months" },
  { key: "1Y", label: "1 Year" },
  { key: "2Y", label: "2 Years" },
  { key: "CUSTOM", label: "Custom" },
];
const PRESET_RANGE_DAYS = {
  "6M": 183,
  "1Y": 365,
  "2Y": 730,
};
const DURATION_CYCLE_DAYS = {
  WEEKLY: 7,
  MONTHLY: 30,
  QUARTERLY: 90,
  ANNUAL: 365,
};

function normalizeDurationType(value) {
  const normalized = String(value || "")
    .trim()
    .toUpperCase();
  if (normalized === "YEARLY") {
    return "ANNUAL";
  }
  if (Object.prototype.hasOwnProperty.call(DURATION_CYCLE_DAYS, normalized)) {
    return normalized;
  }
  return "MONTHLY";
}

function getDurationLabel(value) {
  const normalized = normalizeDurationType(value);
  if (normalized === "WEEKLY") {
    return "Weekly";
  }
  if (normalized === "MONTHLY") {
    return "Monthly";
  }
  if (normalized === "QUARTERLY") {
    return "Quarterly";
  }
  if (normalized === "ANNUAL") {
    return "Annual";
  }
  return "Custom";
}

function getRowDurationType(row, fallbackDuration = "MONTHLY") {
  return normalizeDurationType(
    row?.durationType || row?.paymentCycle || row?.client?.durationType || row?.client?.paymentCycle || fallbackDuration
  );
}

function parseValidDate(value) {
  if (!value) {
    return null;
  }
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed : null;
}

function getBillingPeriodLabel(row, fallbackDuration = "MONTHLY") {
  const durationType = getRowDurationType(row, fallbackDuration);
  const cycleStart = parseValidDate(row?.cycleStartDate || row?.cycleStart || row?.periodStartDate);
  const cycleEnd = parseValidDate(row?.cycleEndDate || row?.cycleEnd || row?.periodEndDate);
  const anchor =
    cycleStart ||
    parseValidDate(row?.dueDate) ||
    parseValidDate(row?.nextPaymentDate) ||
    parseValidDate(row?.paymentDate) ||
    cycleEnd;

  if (!anchor) {
    return "-";
  }

  if (durationType === "WEEKLY") {
    const weekAnchor = cycleStart || anchor;
    const weekNumber = Math.max(1, Math.min(5, Math.ceil(weekAnchor.date() / 7)));
    return `${weekAnchor.format("MMMM YYYY")} W${weekNumber}`;
  }

  if (durationType === "MONTHLY") {
    return anchor.format("MMMM YYYY");
  }

  if (durationType === "QUARTERLY") {
    if (cycleStart && cycleEnd) {
      return `${cycleStart.format("MMM YYYY")} to ${cycleEnd.format("MMM YYYY")}`;
    }
    const quarterStartMonth = Math.floor(anchor.month() / 3) * 3;
    const quarterStart = dayjs(anchor).month(quarterStartMonth).startOf("month");
    const quarterEnd = dayjs(quarterStart).add(2, "month").endOf("month");
    return `${quarterStart.format("MMM YYYY")} to ${quarterEnd.format("MMM YYYY")}`;
  }

  if (durationType === "ANNUAL") {
    if (cycleStart && cycleEnd) {
      return `${cycleStart.format("MMM YYYY")} to ${cycleEnd.format("MMM YYYY")}`;
    }
    const annualStart = dayjs(anchor).subtract(1, "year");
    return `${annualStart.format("MMM YYYY")} to ${anchor.format("MMM YYYY")}`;
  }

  if (cycleStart && cycleEnd) {
    return `${cycleStart.format("DD MMM YYYY")} to ${cycleEnd.format("DD MMM YYYY")}`;
  }
  return anchor.format("DD MMM YYYY");
}

function getCustomRangeDays(dateFrom, dateTo) {
  if (!dateFrom || !dateTo) {
    return null;
  }
  const from = dayjs(dateFrom);
  const to = dayjs(dateTo);
  if (!from.isValid() || !to.isValid() || from.isAfter(to, "day")) {
    return null;
  }
  return Math.max(1, to.startOf("day").diff(from.startOf("day"), "day") + 1);
}

function estimateHistoryLimit({
  presetKey,
  durationType,
  dateFrom,
  dateTo,
  fallbackLimit = 10,
}) {
  let rangeDays = PRESET_RANGE_DAYS[presetKey] || null;
  if (presetKey === "CUSTOM") {
    rangeDays = getCustomRangeDays(dateFrom, dateTo);
  }
  if (!rangeDays) {
    return fallbackLimit;
  }

  const normalizedDuration = normalizeDurationType(durationType);
  const cycleDays = DURATION_CYCLE_DAYS[normalizedDuration] || 30;
  const estimated = Math.ceil(rangeDays / cycleDays) + 4;
  return Math.max(10, Math.min(500, estimated));
}

function getHistoryPresetRange(preset) {
  if (preset === "1Y") {
    return { dateFrom: dayjs().subtract(1, "year").format("YYYY-MM-DD"), dateTo: "" };
  }
  if (preset === "2Y") {
    return { dateFrom: dayjs().subtract(2, "year").format("YYYY-MM-DD"), dateTo: "" };
  }
  if (preset === "6M") {
    return { dateFrom: dayjs().subtract(6, "month").format("YYYY-MM-DD"), dateTo: "" };
  }
  return { dateFrom: "", dateTo: "" };
}

const createDefaultHistoryQuery = (presetKey = "6M", durationType = "MONTHLY") => ({
  page: 0,
  limit: estimateHistoryLimit({ presetKey, durationType }),
  sortBy: "dueDate",
  sortOrder: "desc",
  search: "",
  filters: {
    status: "",
    ...getHistoryPresetRange(presetKey),
  },
});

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

function getDisplayPaymentStatus(row = {}) {
  const bucket = getDerivedPaymentBucket(row);
  if (bucket === "OVERDUE") {
    return "UNPAID";
  }
  return bucket;
}

function getHistoryAnchorDate(row = {}) {
  const paidAnchor = parseValidDate(row.paidDate || row.paidAt);
  if (paidAnchor) {
    return paidAnchor;
  }

  const primaryPeriodAnchor =
    parseValidDate(row.paymentDate) ||
    parseValidDate(row.cycleStartDate);
  if (primaryPeriodAnchor) {
    return primaryPeriodAnchor;
  }

  return (
    parseValidDate(row.dueDate) ||
    parseValidDate(row.nextPaymentDate) ||
    parseValidDate(row.cycleEndDate)
  );
}

function isPastOrCurrentHistoryRow(row = {}) {
  const anchor = getHistoryAnchorDate(row);
  if (!anchor) {
    return true;
  }
  return !anchor.startOf("day").isAfter(dayjs().startOf("day"));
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

function MarkPaidDialog({ open, row, form, setForm, errors, setErrors, onClose, onSubmit, loading }) {
  if (!row) {
    return null;
  }

  const theme = useTheme();
  const isDarkMode = theme.palette.mode === "dark";
  const clientName = row.clientName || row.client?.fullName || "-";
  const status = normalizePaymentStatus(row.status);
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
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
  const [historyClient, setHistoryClient] = useState(null);
  const [historyQuery, setHistoryQuery] = useState(createDefaultHistoryQuery);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historySearchInput, setHistorySearchInput] = useState("");
  const [historyPreset, setHistoryPreset] = useState("6M");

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
  }, [rows]);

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

  const openHistoryDialog = (row) => {
    const clientId = row.clientId || row.client?.id;
    if (!clientId) {
      setPageError("Client ID is missing for this payment.");
      return;
    }
    const durationType =
      row.durationType || row.paymentCycle || row.client?.durationType || row.client?.paymentCycle || "MONTHLY";
    setHistoryClient({
      id: clientId,
      name: row.clientName || row.client?.fullName || "-",
      memberCode: row.memberCode || row.client?.memberCode || "-",
      durationType,
    });
    setHistorySearchInput("");
    setHistoryPreset("6M");
    setHistoryQuery(createDefaultHistoryQuery("6M", durationType));
    setHistoryRows([]);
    setHistoryTotal(0);
    setHistoryError("");
    setHistoryDialogOpen(true);
  };

  const closeHistoryDialog = () => {
    setHistoryDialogOpen(false);
    setHistoryClient(null);
    setHistoryRows([]);
    setHistoryTotal(0);
    setHistoryError("");
    setHistorySearchInput("");
    setHistoryPreset("6M");
  };

  const setHistoryFilter = (name, value) => {
    setHistoryQuery((prev) => ({
      ...prev,
      page: 0,
      limit:
        historyPreset === "CUSTOM" && (name === "dateFrom" || name === "dateTo")
          ? estimateHistoryLimit({
              presetKey: "CUSTOM",
              durationType: historyClient?.durationType,
              dateFrom: name === "dateFrom" ? value : prev.filters.dateFrom,
              dateTo: name === "dateTo" ? value : prev.filters.dateTo,
              fallbackLimit: prev.limit,
            })
          : prev.limit,
      filters: {
        ...prev.filters,
        [name]: value,
      },
    }));
  };

  const applyHistoryPreset = (presetKey) => {
    setHistoryPreset(presetKey);
    if (presetKey === "CUSTOM") {
      return;
    }
    const range = getHistoryPresetRange(presetKey);
    setHistoryQuery((prev) => ({
      ...prev,
      page: 0,
      limit: estimateHistoryLimit({
        presetKey,
        durationType: historyClient?.durationType,
        fallbackLimit: prev.limit,
      }),
      filters: {
        ...prev.filters,
        ...range,
      },
    }));
  };

  const setHistoryPage = (value) => {
    setHistoryQuery((prev) => ({
      ...prev,
      page: value,
    }));
  };

  const setHistoryLimit = (value) => {
    setHistoryQuery((prev) => ({
      ...prev,
      page: 0,
      limit: value,
    }));
  };

  const toggleHistorySort = (field) => {
    setHistoryQuery((prev) => ({
      ...prev,
      page: 0,
      sortBy: field,
      sortOrder: prev.sortBy === field && prev.sortOrder === "asc" ? "desc" : "asc",
    }));
  };

  useEffect(() => {
    if (!historyDialogOpen) {
      return undefined;
    }
    const timeout = setTimeout(() => {
      setHistoryQuery((prev) =>
        prev.search === historySearchInput
          ? prev
          : {
              ...prev,
              page: 0,
              search: historySearchInput,
            }
      );
    }, 350);
    return () => clearTimeout(timeout);
  }, [historyDialogOpen, historySearchInput]);

  useEffect(() => {
    if (!historyDialogOpen || !historyClient?.id) {
      return undefined;
    }
    if (historyPreset === "CUSTOM" && (!historyQuery.filters.dateFrom || !historyQuery.filters.dateTo)) {
      setHistoryError("For custom range, both From and To dates are required.");
      setHistoryRows([]);
      setHistoryTotal(0);
      return undefined;
    }
    if (
      historyQuery.filters.dateFrom &&
      historyQuery.filters.dateTo &&
      dayjs(historyQuery.filters.dateFrom).isAfter(dayjs(historyQuery.filters.dateTo), "day")
    ) {
      setHistoryError("From date cannot be after To date.");
      setHistoryRows([]);
      setHistoryTotal(0);
      return undefined;
    }

    let isCurrent = true;
    const loadHistory = async () => {
      setHistoryLoading(true);
      setHistoryError("");
      try {
        const result = await getClientPayments(historyClient.id, historyQuery);
        if (!isCurrent) {
          return;
        }
        const nextRows = result?.rows || [];
        const visibleRows = nextRows.filter((row) => isPastOrCurrentHistoryRow(row));
        setHistoryRows(visibleRows);
        setHistoryTotal(visibleRows.length);
      } catch (err) {
        if (!isCurrent) {
          return;
        }
        setHistoryRows([]);
        setHistoryTotal(0);
        setHistoryError(normalizeApiError(err, "Unable to load client payment history"));
      } finally {
        if (isCurrent) {
          setHistoryLoading(false);
        }
      }
    };

    loadHistory();
    return () => {
      isCurrent = false;
    };
  }, [historyClient?.id, historyDialogOpen, historyPreset, historyQuery]);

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
      if (
        historyDialogOpen &&
        historyClient?.id &&
        String(historyClient.id) === String(selectedPayment.clientId || selectedPayment.client?.id || "")
      ) {
        setHistoryQuery((prev) => ({ ...prev }));
      }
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
        <Button
          size="small"
          variant="outlined"
          onClick={() => openHistoryDialog(row)}
          fullWidth={mobile}
        >
          History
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

  const renderMobileHistoryCard = (row) => {
    const status = getDisplayPaymentStatus(row);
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
        <Stack spacing={0.8}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography variant="caption" color="text.secondary">
                Payment Date
              </Typography>
              <Typography variant="body2">{formatDate(row.paymentDate || row.nextPaymentDate || row.dueDate)}</Typography>
          </Stack>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Due Date
            </Typography>
            <Typography variant="body2">{formatDate(row.dueDate)}</Typography>
          </Stack>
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
              Status
            </Typography>
            <Chip size="small" label={status} color={getPaymentStatusColor(status)} />
          </Stack>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Paid Date
            </Typography>
            <Typography variant="body2">{formatDate(row.paidDate)}</Typography>
          </Stack>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Method
            </Typography>
            <Typography variant="body2">{row.paymentMethod || "-"}</Typography>
          </Stack>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Reference
            </Typography>
            <Typography variant="body2" noWrap sx={{ maxWidth: "58%" }}>
              {row.reference || "-"}
            </Typography>
          </Stack>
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

  const historyColumns = [
    {
      id: "paymentDate",
      label: "Payment Date",
      minWidth: 170,
      render: (_, row) => formatDate(row.paymentDate || row.nextPaymentDate || row.dueDate),
    },
    {
      id: "dueDate",
      label: "Due Date",
      minWidth: 130,
      sortable: true,
      render: (value) => formatDate(value),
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
      render: (_, row) => (
        <Chip
          size="small"
          label={getDisplayPaymentStatus(row)}
          color={getPaymentStatusColor(getDisplayPaymentStatus(row))}
        />
      ),
    },
    {
      id: "paidDate",
      label: "Paid Date",
      minWidth: 130,
      sortable: true,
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
                      {status}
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
      <ResponsiveDialog open={historyDialogOpen} onClose={closeHistoryDialog} fullWidth maxWidth="lg">
        <DialogTitle>
          <Stack spacing={0.5}>
            <Typography variant="h6" fontWeight={700}>
              Client Payment History
            </Typography>
            <Stack direction="row" spacing={0.8} useFlexGap flexWrap="wrap" alignItems="center">
              <Typography variant="body2" color="text.secondary">
                {historyClient?.name || "-"}
              </Typography>
              {historyClient?.memberCode ? (
                <Chip size="small" variant="outlined" label={`Member ID: ${historyClient.memberCode}`} />
              ) : null}
              {historyClient?.durationType ? (
                <Chip
                  size="small"
                  variant="outlined"
                  color="primary"
                  label={getDurationLabel(historyClient.durationType)}
                />
              ) : null}
            </Stack>
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {historyError ? <Alert severity="error">{historyError}</Alert> : null}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                    {HISTORY_DATE_PRESETS.map((preset) => (
                      <Chip
                        key={preset.key}
                        label={preset.label}
                        clickable
                        color={historyPreset === preset.key ? "primary" : "default"}
                        variant={historyPreset === preset.key ? "filled" : "outlined"}
                        onClick={() => applyHistoryPreset(preset.key)}
                      />
                    ))}
                  </Stack>
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    label="Search by reference"
                    value={historySearchInput}
                    onChange={(event) => setHistorySearchInput(event.target.value)}
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={2}>
                  <TextField
                    fullWidth
                    type="date"
                    label="From"
                    value={historyQuery.filters.dateFrom || ""}
                    required={historyPreset === "CUSTOM"}
                    disabled={historyPreset !== "CUSTOM"}
                    onChange={(event) => {
                      setHistoryPreset("CUSTOM");
                      setHistoryFilter("dateFrom", event.target.value);
                    }}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={2}>
                  <TextField
                    fullWidth
                    type="date"
                    label="To"
                    value={historyQuery.filters.dateTo || ""}
                    required={historyPreset === "CUSTOM"}
                    disabled={historyPreset !== "CUSTOM"}
                    onChange={(event) => {
                      setHistoryPreset("CUSTOM");
                      setHistoryFilter("dateTo", event.target.value);
                    }}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={12} md={2}>
                  <FormControl fullWidth>
                    <InputLabel>Status</InputLabel>
                    <Select
                      value={historyQuery.filters.status || ""}
                      label="Status"
                      onChange={(event) => setHistoryFilter("status", event.target.value)}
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
                <Grid item xs={12} md={2}>
                  <Button
                    variant="outlined"
                    fullWidth
                    onClick={() => {
                      setHistorySearchInput("");
                      setHistoryPreset("6M");
                      setHistoryQuery(createDefaultHistoryQuery("6M", historyClient?.durationType));
                    }}
                  >
                    Reset
                  </Button>
                </Grid>
              </Grid>
            </Paper>
            <ServerTable
              columns={historyColumns}
              rows={historyRows}
              loading={historyLoading}
              page={historyQuery.page}
              rowsPerPage={historyQuery.limit}
              total={historyTotal}
              sortBy={historyQuery.sortBy}
              sortOrder={historyQuery.sortOrder}
              onPageChange={setHistoryPage}
              onRowsPerPageChange={setHistoryLimit}
              onSortChange={toggleHistorySort}
              emptyMessage="No payment history found for this client."
              mobileCardRenderer={renderMobileHistoryCard}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeHistoryDialog}>Close</Button>
        </DialogActions>
      </ResponsiveDialog>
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

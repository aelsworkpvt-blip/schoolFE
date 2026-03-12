import { useEffect, useMemo, useRef, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { QrCodeScanner, Refresh } from "@mui/icons-material";
import { BrowserMultiFormatReader } from "@zxing/browser";
import PageHeader from "../components/common/PageHeader";
import ServerTable from "../components/common/ServerTable";
import { getAttendanceHistory, scanAttendance } from "../api/services/attendanceService";
import { formatDate } from "../utils/format";
import { normalizeApiError } from "../api/helpers";
const FORM_GRID_SX = { width: "100%", m: 0 };

function getAttendanceBlockReason(error) {
  return (
    error?.response?.data?.error?.details?.reason ||
    error?.response?.data?.error?.code ||
    ""
  );
}

function AttendancePage() {
  const defaultDateTo = dayjs().format("YYYY-MM-DD");
  const defaultDateFrom = dayjs().format("YYYY-MM-DD");
  const videoRef = useRef(null);
  const scannerRef = useRef(null);
  const scannedRef = useRef(false);
  const [manualCode, setManualCode] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFrom, setDateFrom] = useState(defaultDateFrom);
  const [dateTo, setDateTo] = useState(defaultDateTo);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [sortBy, setSortBy] = useState("checkInTime");
  const [sortOrder, setSortOrder] = useState("desc");
  const [isScanning, setIsScanning] = useState(false);
  const [rows, setRows] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingSubmit, setLoadingSubmit] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const loadAttendanceHistory = async (range = {}) => {
    const nextDateFrom = range.dateFrom ?? dateFrom;
    const nextDateTo = range.dateTo ?? dateTo;
    if (nextDateFrom && nextDateTo && dayjs(nextDateFrom).isAfter(dayjs(nextDateTo), "day")) {
      setError("From date cannot be after to date.");
      return;
    }
    setLoadingList(true);
    setError("");
    try {
      const result = await getAttendanceHistory({
        page: 0,
        limit: 1000,
        sortBy: "checkInTime",
        sortOrder: "desc",
        filters: {
          dateFrom: nextDateFrom || "",
          dateTo: nextDateTo || "",
        },
      });
      setRows(result?.rows || []);
      setPage(0);
    } catch (err) {
      setError(normalizeApiError(err, "Unable to load attendance history"));
    } finally {
      setLoadingList(false);
    }
  };

  const handleApplyDateRange = () => {
    loadAttendanceHistory({ dateFrom, dateTo });
  };

  const handleResetDateRange = () => {
    setDateFrom(defaultDateFrom);
    setDateTo(defaultDateTo);
    loadAttendanceHistory({ dateFrom: defaultDateFrom, dateTo: defaultDateTo });
  };

  useEffect(() => {
    loadAttendanceHistory({ dateFrom: defaultDateFrom, dateTo: defaultDateTo });
    return () => {
      if (scannerRef.current) {
        scannerRef.current.reset();
      }
    };
  }, []);

  const submitMemberCode = async (memberCode) => {
    if (!memberCode) {
      setError("Member code is required.");
      return;
    }
    setLoadingSubmit(true);
    setError("");
    setSuccessMessage("");
    try {
      const result = await scanAttendance(memberCode);
      const action = result?.action || result?.status || "Attendance updated";
      const name = result?.clientName || result?.fullName || "";
      setSuccessMessage(`${action}${name ? ` for ${name}` : ""}`);
      setManualCode("");
      await loadAttendanceHistory();
    } catch (err) {
      const reason = getAttendanceBlockReason(err);
      const baseMessage = normalizeApiError(err, "Unable to process attendance scan");
      setError(reason ? `${baseMessage} (${reason})` : baseMessage);
    } finally {
      setLoadingSubmit(false);
    }
  };

  const startScanner = async () => {
    setError("");
    setSuccessMessage("");
    scannedRef.current = false;
    try {
      const reader = new BrowserMultiFormatReader();
      scannerRef.current = reader;
      setIsScanning(true);
      const devices = await BrowserMultiFormatReader.listVideoInputDevices();
      if (!devices.length) {
        throw new Error("No camera device found.");
      }
      await reader.decodeFromVideoDevice(devices[0].deviceId, videoRef.current, (result) => {
        if (result && !scannedRef.current) {
          scannedRef.current = true;
          const text = result.getText();
          stopScanner();
          submitMemberCode(text);
        }
      });
    } catch (err) {
      stopScanner();
      setError(normalizeApiError(err, "Unable to access camera scanner"));
    }
  };

  const stopScanner = () => {
    setIsScanning(false);
    if (scannerRef.current) {
      scannerRef.current.reset();
      scannerRef.current = null;
    }
  };

  const getComputedStatus = (record) => (
    record.checkOutTime || record.checkOut ? "COMPLETED" : "CHECKED_IN"
  );

  const filteredRows = useMemo(() => {
    const search = searchInput.trim().toLowerCase();
    const result = rows.filter((record) => {
      const computedStatus = getComputedStatus(record);
      if (statusFilter && statusFilter !== computedStatus) {
        return false;
      }
      if (!search) {
        return true;
      }
      const name = (record.clientName || record.fullName || "").toLowerCase();
      const memberCode = (record.memberCode || "").toLowerCase();
      return name.includes(search) || memberCode.includes(search);
    });

    const sorted = [...result].sort((a, b) => {
      const valueA = a[sortBy];
      const valueB = b[sortBy];
      const normalizedA = valueA ? String(valueA).toLowerCase() : "";
      const normalizedB = valueB ? String(valueB).toLowerCase() : "";
      const order = normalizedA.localeCompare(normalizedB);
      return sortOrder === "asc" ? order : -order;
    });

    return sorted;
  }, [rows, searchInput, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    const maxPage = Math.max(0, Math.ceil(filteredRows.length / rowsPerPage) - 1);
    if (page > maxPage) {
      setPage(maxPage);
    }
  }, [filteredRows.length, rowsPerPage, page]);

  const pagedRows = useMemo(() => {
    const start = page * rowsPerPage;
    return filteredRows.slice(start, start + rowsPerPage);
  }, [filteredRows, page, rowsPerPage]);

  const handleRowsPerPageChange = (event) => {
    setRowsPerPage(Number(event.target.value));
    setPage(0);
  };

  const handleSortChange = (field) => {
    const nextOrder = sortBy !== field ? "asc" : sortOrder === "asc" ? "desc" : "asc";
    setSortBy(field);
    setSortOrder(nextOrder);
    setPage(0);
  };

  const attendanceColumns = [
    {
      id: "memberCode",
      label: "Member",
      minWidth: 140,
      sortable: true,
      render: (value) => value || "-",
    },
    {
      id: "clientName",
      label: "Name",
      minWidth: 180,
      sortable: true,
      render: (_, row) => row.clientName || row.fullName || "-",
    },
    {
      id: "checkInTime",
      label: "Check In",
      minWidth: 130,
      sortable: true,
      render: (value, row) => formatDate(value || row.checkIn, "hh:mm A"),
    },
    {
      id: "checkOutTime",
      label: "Check Out",
      minWidth: 130,
      sortable: true,
      render: (value, row) => formatDate(value || row.checkOut, "hh:mm A"),
    },
    {
      id: "status",
      label: "Status",
      minWidth: 140,
      render: (_, row) => {
        const computedStatus = getComputedStatus(row);
        const isCompleted = computedStatus === "COMPLETED";
        return (
          <Chip
            label={isCompleted ? "COMPLETED" : "CHECKED IN"}
            size="small"
            color={isCompleted ? "success" : "primary"}
          />
        );
      },
    },
  ];

  const renderMobileAttendanceCard = (row) => {
    const name = row.clientName || row.fullName || "-";
    const status = getComputedStatus(row);
    const isCompleted = status === "COMPLETED";
    const initials = (name || "?")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((chunk) => chunk[0])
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
                {name}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap>
                {`Member: ${row.memberCode || "-"}`}
              </Typography>
            </Box>
            <Chip
              size="small"
              label={isCompleted ? "COMPLETED" : "CHECKED IN"}
              color={isCompleted ? "success" : "primary"}
              sx={{ height: 23, "& .MuiChip-label": { px: 1.1, fontSize: "0.64rem" } }}
            />
          </Stack>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Check In
            </Typography>
            <Typography variant="body2">{formatDate(row.checkInTime || row.checkIn, "hh:mm A")}</Typography>
          </Stack>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Check Out
            </Typography>
            <Typography variant="body2">{formatDate(row.checkOutTime || row.checkOut, "hh:mm A")}</Typography>
          </Stack>
        </Stack>
      </Paper>
    );
  };

  return (
    <>
      <PageHeader
        title="Attendance"
        subtitle="Process check-ins/check-outs and keep attendance history for follow-up and reports."
        actions={
          <Button variant="outlined" startIcon={<Refresh />} onClick={() => loadAttendanceHistory()}>
            Refresh List
          </Button>
        }
      />
      <Stack spacing={2}>
        <Grid container spacing={2} sx={FORM_GRID_SX}>
          <Grid item xs={12} lg={6}>
            <Paper sx={{ p: 2 }}>
              <Stack spacing={2}>
                <Typography variant="h6" fontWeight={700}>
                  QR Scan Check-In / Check-Out
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  First scan of the day will check-in, second scan checks out.
                </Typography>
                <Paper
                  variant="outlined"
                  sx={{
                    p: 1,
                    backgroundColor: "#111827",
                    minHeight: 240,
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <video
                    ref={videoRef}
                    style={{ width: "100%", maxHeight: 260, borderRadius: 8 }}
                  />
                </Paper>
                <Stack direction="row" spacing={1}>
                  {isScanning ? (
                    <Button color="warning" variant="contained" onClick={stopScanner} fullWidth>
                      Stop Scanner
                    </Button>
                  ) : (
                    <Button
                      variant="contained"
                      startIcon={<QrCodeScanner />}
                      onClick={startScanner}
                      fullWidth
                    >
                      Start Scanner
                    </Button>
                  )}
                </Stack>
              </Stack>
            </Paper>
          </Grid>
          <Grid item xs={12} lg={6}>
            <Paper sx={{ p: 2 }}>
              <Stack spacing={2}>
                <Typography variant="h6" fontWeight={700}>
                  Manual Member Code Entry
                </Typography>
                <TextField
                  label="Member Code"
                  value={manualCode}
                  onChange={(event) => setManualCode(event.target.value)}
                  fullWidth
                />
                <Button
                  variant="outlined"
                  onClick={() => submitMemberCode(manualCode)}
                  disabled={loadingSubmit}
                  fullWidth
                >
                  {loadingSubmit ? "Submitting..." : "Submit Code"}
                </Button>
              </Stack>
            </Paper>
          </Grid>
        </Grid>
        <Paper sx={{ p: 2 }}>
          <Typography variant="h6" fontWeight={700} mb={2}>
            Attendance History
          </Typography>
          <Stack spacing={2}>
            <Grid container spacing={2} sx={FORM_GRID_SX}>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  label="Search by member code or name"
                  value={searchInput}
                  onChange={(event) => {
                    setSearchInput(event.target.value);
                    setPage(0);
                  }}
                />
              </Grid>
              <Grid item xs={12} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Status</InputLabel>
                  <Select
                    value={statusFilter}
                    label="Status"
                    onChange={(event) => {
                      setStatusFilter(event.target.value);
                      setPage(0);
                    }}
                  >
                    <MenuItem value="">All</MenuItem>
                    <MenuItem value="CHECKED_IN">CHECKED IN</MenuItem>
                    <MenuItem value="COMPLETED">COMPLETED</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <TextField
                  fullWidth
                  type="date"
                  label="From"
                  value={dateFrom}
                  onChange={(event) => setDateFrom(event.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <TextField
                  fullWidth
                  type="date"
                  label="To"
                  value={dateTo}
                  onChange={(event) => setDateTo(event.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
              </Grid>
              <Grid item xs={12} md={2}>
                <Stack direction="row" spacing={1}>
                  <Button variant="outlined" onClick={handleApplyDateRange} fullWidth>
                    Apply
                  </Button>
                  <Button variant="text" onClick={handleResetDateRange} fullWidth>
                    Reset
                  </Button>
                </Stack>
              </Grid>
            </Grid>
            <ServerTable
              columns={attendanceColumns}
              rows={pagedRows}
              loading={loadingList}
              page={page}
              rowsPerPage={rowsPerPage}
              total={filteredRows.length}
              sortBy={sortBy}
              sortOrder={sortOrder}
              onPageChange={setPage}
              onRowsPerPageChange={handleRowsPerPageChange}
              onSortChange={handleSortChange}
              emptyMessage="No attendance records found for the selected range."
              mobileCardRenderer={renderMobileAttendanceCard}
            />
          </Stack>
        </Paper>
      </Stack>
      <Snackbar
        open={Boolean(error)}
        autoHideDuration={5000}
        onClose={() => setError("")}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        sx={{ zIndex: (theme) => theme.zIndex.modal + 20, mt: 1 }}
      >
        <Alert
          onClose={() => setError("")}
          severity="error"
          variant="filled"
          sx={{ width: "100%" }}
        >
          {error}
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

export default AttendancePage;

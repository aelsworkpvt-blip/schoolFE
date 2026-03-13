import { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Avatar,
  Box,
  Button,
  ButtonBase,
  Chip,
  Divider,
  FormControl,
  Grid,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Popover,
  Select,
  Snackbar,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import {
  CalendarMonth,
  ChevronLeft,
  ChevronRight,
  QrCodeScanner,
  Refresh,
} from "@mui/icons-material";
import { BrowserMultiFormatReader } from "@zxing/browser";
import PageHeader from "../components/common/PageHeader";
import ServerTable from "../components/common/ServerTable";
import useServerTable from "../hooks/useServerTable";
import { getAttendanceHistory, scanAttendance } from "../api/services/attendanceService";
import { formatDate } from "../utils/format";
import { normalizeApiError } from "../api/helpers";

const DEFAULT_ATTENDANCE_HISTORY_DAYS = 35;
const CALENDAR_WEEK_DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const CALENDAR_DAY_FORMAT = "YYYY-MM-DD";
const FORM_GRID_SX = { width: "100%", m: 0 };

const RANGE_PICKER_PRESETS = [
  { key: "TODAY", label: "Today" },
  { key: "YESTERDAY", label: "Yesterday" },
  { key: "THIS_WEEK", label: "This Week" },
  { key: "LAST_WEEK", label: "Last Week" },
  { key: "THIS_MONTH", label: "This Month" },
  { key: "LAST_35_DAYS", label: `Last ${DEFAULT_ATTENDANCE_HISTORY_DAYS} Days` },
  { key: "CUSTOM", label: "Custom" },
];

function buildPresetRange(key, referenceDate = dayjs()) {
  const today = referenceDate.startOf("day");

  if (key === "TODAY") {
    return { start: today, end: today };
  }
  if (key === "YESTERDAY") {
    const yesterday = today.subtract(1, "day");
    return { start: yesterday, end: yesterday };
  }
  if (key === "THIS_WEEK") {
    return { start: today.startOf("week"), end: today };
  }
  if (key === "LAST_WEEK") {
    const lastWeekStart = today.startOf("week").subtract(1, "week");
    return { start: lastWeekStart, end: lastWeekStart.endOf("week").startOf("day") };
  }
  if (key === "THIS_MONTH") {
    return { start: today.startOf("month"), end: today };
  }
  if (key === "LAST_35_DAYS") {
    return { start: today.subtract(DEFAULT_ATTENDANCE_HISTORY_DAYS - 1, "day"), end: today };
  }
  return null;
}

function normalizeRange(startDay, endDay) {
  if (!startDay || !endDay) {
    return { start: startDay || endDay || null, end: endDay || startDay || null };
  }
  if (startDay.isAfter(endDay, "day")) {
    return { start: endDay.startOf("day"), end: startDay.startOf("day") };
  }
  return { start: startDay.startOf("day"), end: endDay.startOf("day") };
}

function getMatchingPresetKey(dateFrom, dateTo) {
  if (!dateFrom || !dateTo) {
    return "CUSTOM";
  }

  const from = dayjs(dateFrom);
  const to = dayjs(dateTo);
  const matchedPreset = RANGE_PICKER_PRESETS.find((preset) => {
    if (preset.key === "CUSTOM") {
      return false;
    }
    const range = buildPresetRange(preset.key);
    return (
      range &&
      from.isSame(range.start, "day") &&
      to.isSame(range.end, "day")
    );
  });

  return matchedPreset?.key || "CUSTOM";
}

function formatDateRangeLabel(dateFrom, dateTo) {
  if (!dateFrom || !dateTo) {
    return "";
  }
  const from = dayjs(dateFrom);
  const to = dayjs(dateTo);
  if (!from.isValid() || !to.isValid()) {
    return "";
  }
  if (from.isSame(to, "day")) {
    return from.format("MMM D, YYYY");
  }
  return `${from.format("MMM D, YYYY")} - ${to.format("MMM D, YYYY")}`;
}

function getVisibleCalendarDays(month) {
  const monthStart = month.startOf("month");
  const gridStart = monthStart.startOf("week");
  return Array.from({ length: 42 }, (_, index) => gridStart.add(index, "day"));
}

function getAttendanceBlockReason(error) {
  return (
    error?.response?.data?.error?.details?.reason ||
    error?.response?.data?.error?.code ||
    ""
  );
}

function getAttendanceSessionState(record = {}) {
  const normalized = String(record.status || record.state || "")
    .trim()
    .toUpperCase();
  if (normalized === "OPEN" || normalized === "CLOSED") {
    return normalized;
  }
  return "";
}

function AttendancePage() {
  const theme = useTheme();
  const isCalendarCompact = useMediaQuery(theme.breakpoints.down("md"));
  const defaultDateTo = dayjs().format("YYYY-MM-DD");
  const defaultDateFrom = dayjs()
    .subtract(DEFAULT_ATTENDANCE_HISTORY_DAYS - 1, "day")
    .format("YYYY-MM-DD");
  const videoRef = useRef(null);
  const scannerRef = useRef(null);
  const scannedRef = useRef(false);
  const [manualCode, setManualCode] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [dateFrom, setDateFrom] = useState(defaultDateFrom);
  const [dateTo, setDateTo] = useState(defaultDateTo);
  const [isScanning, setIsScanning] = useState(false);
  const [loadingSubmit, setLoadingSubmit] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [rangePickerAnchorEl, setRangePickerAnchorEl] = useState(null);
  const [draftDateFrom, setDraftDateFrom] = useState(defaultDateFrom);
  const [draftDateTo, setDraftDateTo] = useState(defaultDateTo);
  const [draftPreset, setDraftPreset] = useState("LAST_35_DAYS");
  const [visibleMonth, setVisibleMonth] = useState(dayjs(defaultDateFrom).startOf("month"));
  const [pendingRangeStart, setPendingRangeStart] = useState(null);
  const {
    query,
    rows,
    total,
    loading,
    error: listError,
    setSearch,
    setPage,
    setLimit,
    setFilter,
    toggleSort,
    reload,
    setQuery,
  } = useServerTable(getAttendanceHistory, {
    initialQuery: {
      sortBy: "checkInAt",
      sortOrder: "desc",
      filters: {
        status: "",
        dateFrom: defaultDateFrom,
        dateTo: defaultDateTo,
      },
    },
  });

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.reset();
      }
    };
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(timeout);
  }, [searchInput, setSearch]);

  const refreshAttendanceList = () => {
    if (query.page !== 0) {
      setPage(0);
      return;
    }
    reload();
  };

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
      refreshAttendanceList();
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

  const getComputedStatus = (record) => {
    const sessionState = getAttendanceSessionState(record);
    if (sessionState === "CLOSED") {
      return "COMPLETED";
    }
    if (sessionState === "OPEN") {
      return "CHECKED_IN";
    }
    return record.checkOutTime || record.checkOut ? "COMPLETED" : "CHECKED_IN";
  };

  const rangePickerOpen = Boolean(rangePickerAnchorEl);
  const appliedRangeLabel = formatDateRangeLabel(dateFrom, dateTo);
  const draftRangeLabel = formatDateRangeLabel(draftDateFrom, draftDateTo);

  const openRangePicker = (event) => {
    setRangePickerAnchorEl(event.currentTarget);
    setDraftDateFrom(dateFrom);
    setDraftDateTo(dateTo);
    setDraftPreset(getMatchingPresetKey(dateFrom, dateTo));
    setVisibleMonth(dayjs(dateFrom || defaultDateFrom).startOf("month"));
    setPendingRangeStart(null);
  };

  const closeRangePicker = () => {
    setRangePickerAnchorEl(null);
    setPendingRangeStart(null);
  };

  const handlePresetRangeSelect = (presetKey) => {
    setDraftPreset(presetKey);
    setPendingRangeStart(null);
    if (presetKey === "CUSTOM") {
      return;
    }
    const range = buildPresetRange(presetKey);
    if (!range) {
      return;
    }
    setDraftDateFrom(range.start.format(CALENDAR_DAY_FORMAT));
    setDraftDateTo(range.end.format(CALENDAR_DAY_FORMAT));
    setVisibleMonth(range.start.startOf("month"));
  };

  const handleCalendarDaySelect = (day) => {
    const normalizedDay = day.startOf("day");
    setDraftPreset("CUSTOM");
    if (!pendingRangeStart) {
      setPendingRangeStart(normalizedDay);
      setDraftDateFrom(normalizedDay.format(CALENDAR_DAY_FORMAT));
      setDraftDateTo(normalizedDay.format(CALENDAR_DAY_FORMAT));
      return;
    }
    const { start, end } = normalizeRange(pendingRangeStart, normalizedDay);
    setDraftDateFrom(start.format(CALENDAR_DAY_FORMAT));
    setDraftDateTo(end.format(CALENDAR_DAY_FORMAT));
    setPendingRangeStart(null);
  };

  const applyDraftRange = () => {
    if (draftDateFrom && draftDateTo && dayjs(draftDateFrom).isAfter(dayjs(draftDateTo), "day")) {
      setError("From date cannot be after to date.");
      return;
    }
    setDateFrom(draftDateFrom);
    setDateTo(draftDateTo);
    closeRangePicker();
    setQuery((prev) => ({
      ...prev,
      page: 0,
      filters: {
        ...prev.filters,
        dateFrom: draftDateFrom || "",
        dateTo: draftDateTo || "",
      },
    }));
  };

  const renderCalendar = (month, navigationMode) => {
    const draftStart = draftDateFrom ? dayjs(draftDateFrom) : null;
    const draftEnd = draftDateTo ? dayjs(draftDateTo) : null;
    const days = getVisibleCalendarDays(month);

    return (
      <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 3, flex: 1, minWidth: 0 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
          {navigationMode === "both" || navigationMode === "left" ? (
            <IconButton size="small" onClick={() => setVisibleMonth((prev) => prev.subtract(1, "month"))}>
              <ChevronLeft fontSize="small" />
            </IconButton>
          ) : (
            <Box sx={{ width: 32 }} />
          )}
          <Typography variant="subtitle2" fontWeight={700}>
            {month.format("MMMM YYYY")}
          </Typography>
          {navigationMode === "both" || navigationMode === "right" ? (
            <IconButton size="small" onClick={() => setVisibleMonth((prev) => prev.add(1, "month"))}>
              <ChevronRight fontSize="small" />
            </IconButton>
          ) : (
            <Box sx={{ width: 32 }} />
          )}
        </Stack>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 0.75 }}>
          {CALENDAR_WEEK_DAYS.map((label) => (
            <Typography
              key={`${month.format("YYYY-MM")}-${label}`}
              variant="caption"
              color="text.secondary"
              textAlign="center"
              sx={{ fontWeight: 700 }}
            >
              {label}
            </Typography>
          ))}
          {days.map((day) => {
            const isOutsideMonth = !day.isSame(month, "month");
            const isSelectedStart = Boolean(draftStart?.isSame(day, "day"));
            const isSelectedEnd = Boolean(draftEnd?.isSame(day, "day"));
            const isSelected = isSelectedStart || isSelectedEnd;
            const isInRange =
              Boolean(draftStart && draftEnd) &&
              day.isAfter(draftStart, "day") &&
              day.isBefore(draftEnd, "day");
            const isToday = day.isSame(dayjs(), "day");

            return (
              <ButtonBase
                key={day.format("YYYY-MM-DD")}
                onClick={() => handleCalendarDaySelect(day)}
                sx={{
                  width: "100%",
                  height: 38,
                  borderRadius: isSelected ? "999px" : 2,
                  border: isToday && !isSelected ? "1px solid" : "1px solid transparent",
                  borderColor: isToday && !isSelected ? theme.palette.primary.light : "transparent",
                  backgroundColor: isSelected
                    ? theme.palette.primary.main
                    : isInRange
                      ? alpha(theme.palette.primary.main, 0.16)
                      : "transparent",
                  color: isSelected
                    ? "#fff"
                    : isOutsideMonth
                      ? "text.disabled"
                      : "text.primary",
                  fontSize: "0.9rem",
                  fontWeight: isSelected || isToday ? 700 : 500,
                  "&:hover": {
                    backgroundColor: isSelected
                      ? theme.palette.primary.dark
                      : isInRange
                        ? alpha(theme.palette.primary.main, 0.22)
                        : "action.hover",
                  },
                }}
              >
                {day.date()}
              </ButtonBase>
            );
          })}
        </Box>
      </Paper>
    );
  };

  const attendanceColumns = [
    {
      id: "memberCode",
      label: "Member",
      minWidth: 140,
      render: (value) => value || "-",
    },
    {
      id: "clientName",
      label: "Name",
      minWidth: 180,
      render: (_, row) => row.clientName || row.fullName || "-",
    },
    {
      id: "checkInAt",
      label: "Check In",
      minWidth: 130,
      sortable: true,
      render: (_, row) => formatDate(row.checkInTime || row.checkIn, "hh:mm A"),
    },
    {
      id: "checkOutTime",
      label: "Check Out",
      minWidth: 130,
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
          <Button variant="outlined" startIcon={<Refresh />} onClick={refreshAttendanceList}>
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
                  onChange={(event) => setSearchInput(event.target.value)}
                />
              </Grid>
              <Grid item xs={12} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Status</InputLabel>
                  <Select
                    value={query.filters.status || ""}
                    label="Status"
                    onChange={(event) => setFilter("status", event.target.value)}
                  >
                    <MenuItem value="">All</MenuItem>
                    <MenuItem value="OPEN">CHECKED IN</MenuItem>
                    <MenuItem value="CLOSED">COMPLETED</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <Stack spacing={0.75}>
                  <TextField
                    fullWidth
                    label="Date Range"
                    value={appliedRangeLabel}
                    onClick={openRangePicker}
                    inputProps={{ readOnly: true }}
                    InputProps={{
                      readOnly: true,
                      endAdornment: (
                        <InputAdornment position="end">
                          <CalendarMonth color="action" fontSize="small" />
                        </InputAdornment>
                      ),
                      sx: { cursor: "pointer" },
                    }}
                  />
                  <Typography variant="caption" color="text.secondary">
                    Defaulting to the last {DEFAULT_ATTENDANCE_HISTORY_DAYS} days. Older custom
                    ranges are still available.
                  </Typography>
                </Stack>
              </Grid>
            </Grid>
            {listError ? <Alert severity="error">{listError}</Alert> : null}
            <Popover
              open={rangePickerOpen}
              anchorEl={rangePickerAnchorEl}
              onClose={closeRangePicker}
              anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
              transformOrigin={{ vertical: "top", horizontal: "left" }}
              PaperProps={{
                sx: {
                  mt: 1,
                  borderRadius: 3,
                  overflow: "hidden",
                  width: { xs: "calc(100vw - 32px)", md: 860 },
                  maxWidth: "calc(100vw - 32px)",
                },
              }}
            >
              <Stack
                direction={{ xs: "column", md: "row" }}
                divider={<Divider orientation={isCalendarCompact ? "horizontal" : "vertical"} flexItem />}
              >
                <Box sx={{ width: { xs: "100%", md: 190 }, p: 1.5 }}>
                  <Stack spacing={0.5}>
                    {RANGE_PICKER_PRESETS.map((preset) => (
                      <Button
                        key={preset.key}
                        variant={draftPreset === preset.key ? "contained" : "text"}
                        color={draftPreset === preset.key ? "primary" : "inherit"}
                        onClick={() => handlePresetRangeSelect(preset.key)}
                        sx={{
                          justifyContent: "flex-start",
                          px: 1.25,
                          py: 0.9,
                          textTransform: "none",
                          fontWeight: draftPreset === preset.key ? 700 : 500,
                        }}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </Stack>
                </Box>
                <Box sx={{ flex: 1, p: 1.5 }}>
                  <Stack spacing={1.5}>
                    <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
                      {renderCalendar(visibleMonth, isCalendarCompact ? "both" : "left")}
                      {!isCalendarCompact
                        ? renderCalendar(visibleMonth.add(1, "month"), "right")
                        : null}
                    </Stack>
                    <Stack
                      direction={{ xs: "column", sm: "row" }}
                      justifyContent="space-between"
                      alignItems={{ xs: "flex-start", sm: "center" }}
                      spacing={1}
                    >
                      <Typography variant="body2" color="text.secondary">
                        {draftRangeLabel || "Select a start and end date"}
                      </Typography>
                      <Stack direction="row" spacing={1}>
                        <Button variant="text" onClick={closeRangePicker}>
                          Cancel
                        </Button>
                        <Button variant="contained" color="primary" onClick={applyDraftRange}>
                          Apply
                        </Button>
                      </Stack>
                    </Stack>
                  </Stack>
                </Box>
              </Stack>
            </Popover>
            <ServerTable
              columns={attendanceColumns}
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

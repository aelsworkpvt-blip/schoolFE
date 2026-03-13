import { useMemo, useRef, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Box,
  Button,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormHelperText,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { UploadFile } from "@mui/icons-material";
import ResponsiveDialog from "../common/ResponsiveDialog";
import { DURATION_TYPES } from "../../api/endpoints";
import { importClients } from "../../api/services/clientService";
import { normalizeApiError } from "../../api/helpers";
import { formatCurrency } from "../../utils/format";

const GENDER_OPTIONS = ["MALE", "FEMALE", "OTHER"];
const CLIENT_STATUS_OPTIONS = ["ACTIVE", "INACTIVE"];
const IMPORT_LIMIT = 200;
const PREVIEW_LIMIT = 6;
const IMPORT_FIELD_ALIASES = {
  fullName: ["fullname", "full name", "name", "clientname", "client name"],
  phone: ["phone", "phone number", "phonenumber", "mobile", "mobile number", "mobilenumber", "contact", "contactnumber"],
  email: ["email", "email address", "emailaddress", "mail"],
  gender: ["gender", "sex"],
  dateOfBirth: ["dateofbirth", "date of birth", "dob", "birthdate", "birth date"],
  joinDate: ["joindate", "join date", "joinedat", "joiningdate", "joining date"],
  nextPaymentDate: [
    "nextpaymentdate",
    "next payment date",
    "paymentdate",
    "payment date",
    "nextduedate",
    "next due date",
    "duedate",
    "due date",
  ],
  notes: ["notes", "note", "remark", "remarks", "comment", "comments"],
  status: ["status", "clientstatus", "client status"],
};

const IMPORT_HEADER_LOOKUP = Object.entries(IMPORT_FIELD_ALIASES).reduce((acc, [field, aliases]) => {
  for (const alias of aliases) {
    acc[normalizeHeader(alias)] = field;
  }
  return acc;
}, {});

const defaultImportForm = {
  packageId: "",
  durationType: "MONTHLY",
  customDurationDays: "",
  defaultPrice: "",
  defaultJoinDate: "",
  defaultPaymentDate: "",
};

function normalizeHeader(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function normalizeDurationType(value) {
  const normalized = String(value || "")
    .trim()
    .toUpperCase();
  if (normalized === "YEARLY") {
    return "ANNUAL";
  }
  return DURATION_TYPES.includes(normalized) ? normalized : "MONTHLY";
}

function getProgramAvailableDurations(program) {
  return (
    Array.isArray(program?.availableDurations) && program.availableDurations.length
      ? program.availableDurations
      : program?.durationType
        ? [program.durationType]
        : DURATION_TYPES
  )
    .map((duration) => String(duration || "").toUpperCase())
    .filter((duration, index, source) => DURATION_TYPES.includes(duration) && source.indexOf(duration) === index);
}

function getProgramFeeByDuration(program, durationType) {
  if (!program) {
    return null;
  }
  const normalized = normalizeDurationType(durationType);
  const rawValue =
    normalized === "WEEKLY"
      ? program.weeklyPrice
      : normalized === "MONTHLY"
        ? program.monthlyPrice
        : normalized === "QUARTERLY"
          ? program.quarterlyPrice
          : normalized === "ANNUAL"
            ? program.annualPrice
            : normalized === "CUSTOM"
              ? program.customPrice
              : program.price;
  const parsed = Number(rawValue);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  const fallback = Number(program?.price);
  return Number.isFinite(fallback) && fallback > 0 ? fallback : null;
}

function toOptionalText(value) {
  if (value === undefined || value === null) {
    return "";
  }
  const normalized = String(value).trim();
  return normalized;
}

function normalizeEnum(value, allowedValues) {
  const normalized = toOptionalText(value).toUpperCase();
  return allowedValues.includes(normalized) ? normalized : "";
}

function parseDateValue(value) {
  if (value === undefined || value === null || value === "") {
    return "";
  }

  if (value instanceof Date) {
    const parsedDate = dayjs(value);
    return parsedDate.isValid() ? parsedDate.format("YYYY-MM-DD") : "";
  }

  const raw = toOptionalText(value);
  if (!raw) {
    return "";
  }

  const direct = dayjs(raw);
  if (direct.isValid()) {
    return direct.format("YYYY-MM-DD");
  }

  const dayMonthYear = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dayMonthYear) {
    const day = dayMonthYear[1].padStart(2, "0");
    const month = dayMonthYear[2].padStart(2, "0");
    const year = dayMonthYear[3].length === 2 ? `20${dayMonthYear[3]}` : dayMonthYear[3];
    const normalized = `${year}-${month}-${day}`;
    const parsed = dayjs(normalized);
    return parsed.isValid() ? parsed.format("YYYY-MM-DD") : "";
  }

  return "";
}

function isRowCompletelyEmpty(row = {}) {
  return Object.values(row).every((value) => {
    if (value === undefined || value === null) {
      return true;
    }
    return String(value).trim() === "";
  });
}

function compactObject(source) {
  return Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== null && value !== "")
  );
}

function mapSpreadsheetRow(rawRow, rowNumber) {
  const aliasedRow = {};
  for (const [header, value] of Object.entries(rawRow || {})) {
    const field = IMPORT_HEADER_LOOKUP[normalizeHeader(header)];
    if (!field || aliasedRow[field] !== undefined) {
      continue;
    }
    aliasedRow[field] = value;
  }

  if (isRowCompletelyEmpty(aliasedRow)) {
    return null;
  }

  const errors = [];
  const fullName = toOptionalText(aliasedRow.fullName);
  const phone = toOptionalText(aliasedRow.phone);
  const email = toOptionalText(aliasedRow.email);
  const notes = toOptionalText(aliasedRow.notes);
  const gender = normalizeEnum(aliasedRow.gender, GENDER_OPTIONS);
  const status = normalizeEnum(aliasedRow.status, CLIENT_STATUS_OPTIONS);
  const dateOfBirth = parseDateValue(aliasedRow.dateOfBirth);
  const joinDate = parseDateValue(aliasedRow.joinDate);
  const nextPaymentDate = parseDateValue(aliasedRow.nextPaymentDate);

  if (!fullName) {
    errors.push("Full Name is required.");
  }
  if (toOptionalText(aliasedRow.gender) && !gender) {
    errors.push("Gender must be MALE, FEMALE, or OTHER.");
  }
  if (toOptionalText(aliasedRow.status) && !status) {
    errors.push("Status must be ACTIVE or INACTIVE.");
  }
  if (toOptionalText(aliasedRow.dateOfBirth) && !dateOfBirth) {
    errors.push("Date Of Birth is invalid.");
  }
  if (toOptionalText(aliasedRow.joinDate) && !joinDate) {
    errors.push("Join Date is invalid.");
  }
  if (toOptionalText(aliasedRow.nextPaymentDate) && !nextPaymentDate) {
    errors.push("Next Payment Date is invalid.");
  }

  return {
    rowNumber,
    fullName,
    phone,
    email,
    gender,
    dateOfBirth,
    joinDate,
    nextPaymentDate,
    notes,
    status,
    errors,
  };
}

async function parseImportFile(file) {
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: "array",
    cellDates: true,
  });
  const [firstSheetName] = workbook.SheetNames || [];
  if (!firstSheetName) {
    throw new Error("No sheet found in the selected file.");
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json(sheet, {
    defval: "",
    raw: false,
    dateNF: "yyyy-mm-dd",
  });

  const parsedRows = rawRows
    .map((rawRow, index) => mapSpreadsheetRow(rawRow, index + 1))
    .filter(Boolean);

  return {
    sheetName: firstSheetName,
    rows: parsedRows,
  };
}

function RowPreviewCard({ row }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.25 }}>
      <Stack spacing={0.65}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
          <Typography variant="subtitle2" fontWeight={700}>
            Row {row.rowNumber}
          </Typography>
          <Chip
            size="small"
            label={row.errors.length ? "Needs Fix" : "Ready"}
            color={row.errors.length ? "error" : "success"}
            variant={row.errors.length ? "filled" : "outlined"}
          />
        </Stack>
        <Typography variant="body2" fontWeight={600}>
          {row.fullName || "-"}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {[
            row.phone ? `Phone: ${row.phone}` : "",
            row.email ? `Email: ${row.email}` : "",
            row.joinDate ? `Join: ${row.joinDate}` : "",
            row.nextPaymentDate ? `Next Pay: ${row.nextPaymentDate}` : "",
          ]
            .filter(Boolean)
            .join(" | ") || "No optional fields"}
        </Typography>
        {row.errors.length ? (
          <Stack spacing={0.35}>
            {row.errors.map((error) => (
              <Typography key={error} variant="caption" color="error.main">
                {error}
              </Typography>
            ))}
          </Stack>
        ) : null}
      </Stack>
    </Paper>
  );
}

function ClientImportDialog({ open, onClose, programs, onImported }) {
  const [formData, setFormData] = useState(defaultImportForm);
  const [formErrors, setFormErrors] = useState({});
  const [pageError, setPageError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [fileName, setFileName] = useState("");
  const [sheetName, setSheetName] = useState("");
  const [parsedRows, setParsedRows] = useState([]);
  const [importResult, setImportResult] = useState(null);
  const fileInputRef = useRef(null);

  const selectedProgram = programs.find((program) => String(program.id) === String(formData.packageId));
  const availableDurations = useMemo(
    () => getProgramAvailableDurations(selectedProgram),
    [selectedProgram]
  );
  const resolvedDurationType = availableDurations.includes(formData.durationType)
    ? formData.durationType
    : availableDurations[0] || "MONTHLY";
  const validRows = parsedRows.filter((row) => row.errors.length === 0);
  const invalidRows = parsedRows.filter((row) => row.errors.length > 0);

  const resetState = () => {
    setFormData(defaultImportForm);
    setFormErrors({});
    setPageError("");
    setSubmitting(false);
    setParsing(false);
    setFileName("");
    setSheetName("");
    setParsedRows([]);
    setImportResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClose = () => {
    if (submitting) {
      return;
    }
    resetState();
    onClose();
  };

  const updateField = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
    setFormErrors((prev) => {
      if (!prev[name]) {
        return prev;
      }
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const updateProgram = (programId) => {
    const program = programs.find((item) => String(item.id) === String(programId));
    const durations = getProgramAvailableDurations(program);
    const nextDuration = durations.includes(formData.durationType)
      ? formData.durationType
      : durations[0] || "MONTHLY";
    const nextPrice = getProgramFeeByDuration(program, nextDuration);
    setFormData((prev) => ({
      ...prev,
      packageId: programId,
      durationType: nextDuration,
      customDurationDays: nextDuration === "CUSTOM" ? prev.customDurationDays : "",
      defaultPrice: nextPrice === null ? "" : String(nextPrice),
    }));
    setFormErrors((prev) => {
      const next = { ...prev };
      delete next.packageId;
      delete next.durationType;
      delete next.customDurationDays;
      delete next.defaultPrice;
      return next;
    });
  };

  const updateDuration = (durationType) => {
    const normalized = normalizeDurationType(durationType);
    const nextPrice = getProgramFeeByDuration(selectedProgram, normalized);
    setFormData((prev) => ({
      ...prev,
      durationType: normalized,
      customDurationDays: normalized === "CUSTOM" ? prev.customDurationDays : "",
      defaultPrice: nextPrice === null ? prev.defaultPrice : String(nextPrice),
    }));
    setFormErrors((prev) => {
      const next = { ...prev };
      delete next.durationType;
      delete next.customDurationDays;
      delete next.defaultPrice;
      return next;
    });
  };

  const handleFileSelect = async (event) => {
    const [file] = Array.from(event.target.files || []);
    if (!file) {
      return;
    }

    setPageError("");
    setImportResult(null);
    setParsing(true);

    try {
      const parsed = await parseImportFile(file);
      if (!parsed.rows.length) {
        throw new Error("No importable rows found. Check the header row and file contents.");
      }
      if (parsed.rows.length > IMPORT_LIMIT) {
        throw new Error(`Only up to ${IMPORT_LIMIT} rows can be imported at one time.`);
      }
      setFileName(file.name);
      setSheetName(parsed.sheetName);
      setParsedRows(parsed.rows);
    } catch (error) {
      setFileName(file.name);
      setSheetName("");
      setParsedRows([]);
      setPageError(normalizeApiError(error, "Unable to parse import file"));
    } finally {
      setParsing(false);
    }
  };

  const validateForm = () => {
    const nextErrors = {};
    const defaultPrice = Number(formData.defaultPrice);
    const customDurationDays = Number(formData.customDurationDays);

    if (!formData.packageId) {
      nextErrors.packageId = "Program / Package is required.";
    }
    if (!formData.durationType) {
      nextErrors.durationType = "Duration is required.";
    }
    if (formData.durationType === "CUSTOM" && (!Number.isInteger(customDurationDays) || customDurationDays <= 0)) {
      nextErrors.customDurationDays = "Custom duration days must be greater than 0.";
    }
    if (!Number.isFinite(defaultPrice) || defaultPrice <= 0) {
      nextErrors.defaultPrice = "Default price must be greater than 0.";
    }
    if (!parsedRows.length) {
      nextErrors.rows = "Select a CSV or XLSX file with at least one import row.";
    } else if (!validRows.length) {
      nextErrors.rows = "Fix the invalid rows in the file before importing.";
    } else if (invalidRows.length) {
      nextErrors.rows = "Some rows need correction before import.";
    }

    setFormErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async () => {
    setPageError("");
    if (!validateForm()) {
      return;
    }

    const payload = compactObject({
      packageId: formData.packageId,
      durationType: formData.durationType,
      ...(formData.durationType === "CUSTOM"
        ? { customDurationDays: Number(formData.customDurationDays) }
        : {}),
      defaultPrice: Number(formData.defaultPrice),
      defaultJoinDate: formData.defaultJoinDate,
      defaultPaymentDate: formData.defaultPaymentDate,
      rows: validRows.map((row) =>
        compactObject({
          fullName: row.fullName,
          phone: row.phone,
          email: row.email,
          gender: row.gender,
          dateOfBirth: row.dateOfBirth,
          joinDate: row.joinDate,
          nextPaymentDate: row.nextPaymentDate,
          notes: row.notes,
          status: row.status,
        })
      ),
    });

    setSubmitting(true);
    try {
      const result = await importClients(payload);
      setImportResult(result);
      onImported?.(result);
      if (!result?.failedCount) {
        handleClose();
      }
    } catch (error) {
      setPageError(normalizeApiError(error, "Unable to import clients"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ResponsiveDialog open={open} onClose={handleClose} fullWidth maxWidth="lg">
      <DialogTitle>Import Clients</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.25}>
          <Alert severity="info">
            CSV and XLSX files are parsed in the browser and submitted as JSON. This is not a file-upload API.
          </Alert>
          {pageError ? <Alert severity="error">{pageError}</Alert> : null}
          {formErrors.rows ? <Alert severity="warning">{formErrors.rows}</Alert> : null}

          <Paper variant="outlined" sx={{ p: 1.75 }}>
            <Stack spacing={2}>
              <Typography variant="subtitle1" fontWeight={700}>
                Import Defaults
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <FormControl fullWidth required error={Boolean(formErrors.packageId)}>
                    <InputLabel>Program / Package</InputLabel>
                    <Select
                      value={formData.packageId}
                      label="Program / Package"
                      onChange={(event) => updateProgram(event.target.value)}
                    >
                      {programs.map((program) => (
                        <MenuItem key={program.id} value={program.id}>
                          {program.name}
                        </MenuItem>
                      ))}
                    </Select>
                    {formErrors.packageId ? <FormHelperText>{formErrors.packageId}</FormHelperText> : null}
                  </FormControl>
                </Grid>
                <Grid item xs={12} md={3}>
                  <FormControl fullWidth required error={Boolean(formErrors.durationType)}>
                    <InputLabel>Duration</InputLabel>
                    <Select
                      value={resolvedDurationType}
                      label="Duration"
                      onChange={(event) => updateDuration(event.target.value)}
                    >
                      {availableDurations.map((duration) => (
                        <MenuItem key={duration} value={duration}>
                          {duration}
                        </MenuItem>
                      ))}
                    </Select>
                    {formErrors.durationType ? <FormHelperText>{formErrors.durationType}</FormHelperText> : null}
                  </FormControl>
                </Grid>
                <Grid item xs={12} md={3}>
                  <TextField
                    label="Default Price"
                    type="number"
                    value={formData.defaultPrice}
                    onChange={(event) => updateField("defaultPrice", event.target.value)}
                    fullWidth
                    required
                    error={Boolean(formErrors.defaultPrice)}
                    helperText={formErrors.defaultPrice || (selectedProgram ? `Program fee ${formatCurrency(formData.defaultPrice || 0)}` : "")}
                    inputProps={{ min: 1, step: 1 }}
                  />
                </Grid>
                {resolvedDurationType === "CUSTOM" ? (
                  <Grid item xs={12} md={4}>
                    <TextField
                      label="Custom Duration Days"
                      type="number"
                      value={formData.customDurationDays}
                      onChange={(event) => updateField("customDurationDays", event.target.value)}
                      fullWidth
                      required
                      error={Boolean(formErrors.customDurationDays)}
                      helperText={formErrors.customDurationDays || ""}
                      inputProps={{ min: 1, step: 1 }}
                    />
                  </Grid>
                ) : null}
                <Grid item xs={12} md={resolvedDurationType === "CUSTOM" ? 4 : 6}>
                  <TextField
                    type="date"
                    label="Default Join Date"
                    value={formData.defaultJoinDate}
                    onChange={(event) => updateField("defaultJoinDate", event.target.value)}
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={12} md={resolvedDurationType === "CUSTOM" ? 4 : 6}>
                  <TextField
                    type="date"
                    label="Default Payment Date"
                    value={formData.defaultPaymentDate}
                    onChange={(event) => updateField("defaultPaymentDate", event.target.value)}
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                    helperText="Optional. If blank and row payment date is blank, no pending payment row is created."
                  />
                </Grid>
              </Grid>
            </Stack>
          </Paper>

          <Paper variant="outlined" sx={{ p: 1.75 }}>
            <Stack spacing={1.5}>
              <Stack
                direction={{ xs: "column", md: "row" }}
                spacing={1}
                justifyContent="space-between"
                alignItems={{ xs: "flex-start", md: "center" }}
              >
                <Box>
                  <Typography variant="subtitle1" fontWeight={700}>
                    Spreadsheet
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Supported headers: fullName, phone, email, gender, dateOfBirth, joinDate, nextPaymentDate, notes, status.
                  </Typography>
                </Box>
                <Button
                  variant="outlined"
                  startIcon={<UploadFile />}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={parsing || submitting}
                >
                  {parsing ? "Parsing..." : "Choose CSV / XLSX"}
                </Button>
              </Stack>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                hidden
                onChange={handleFileSelect}
              />
              <Typography variant="body2" color="text.secondary">
                {fileName
                  ? `Selected: ${fileName}${sheetName ? ` | Sheet: ${sheetName}` : ""}`
                  : "No file selected yet."}
              </Typography>
              {parsedRows.length ? (
                <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                  <Chip size="small" label={`Rows ${parsedRows.length}`} color="primary" variant="outlined" />
                  <Chip size="small" label={`Ready ${validRows.length}`} color="success" variant="outlined" />
                  <Chip size="small" label={`Needs Fix ${invalidRows.length}`} color="error" variant="outlined" />
                </Stack>
              ) : null}
              {parsedRows.length ? (
                <Stack spacing={1}>
                  {parsedRows.slice(0, PREVIEW_LIMIT).map((row) => (
                    <RowPreviewCard key={row.rowNumber} row={row} />
                  ))}
                  {parsedRows.length > PREVIEW_LIMIT ? (
                    <Typography variant="caption" color="text.secondary">
                      Showing first {PREVIEW_LIMIT} rows only.
                    </Typography>
                  ) : null}
                </Stack>
              ) : null}
            </Stack>
          </Paper>

          {importResult ? (
            <Paper variant="outlined" sx={{ p: 1.75 }}>
              <Stack spacing={1.5}>
                <Alert severity={importResult.failedCount ? "warning" : "success"}>
                  Imported {importResult.importedCount} of {importResult.totalRows} rows.
                </Alert>
                <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                  <Chip size="small" label={`Imported ${importResult.importedCount}`} color="success" />
                  <Chip size="small" label={`Failed ${importResult.failedCount}`} color={importResult.failedCount ? "error" : "default"} />
                </Stack>
                <Divider />
                <Typography variant="subtitle2" fontWeight={700}>
                  Defaults Applied
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {[
                    importResult.defaultsApplied?.programName || "-",
                    importResult.defaultsApplied?.durationType || "-",
                    importResult.defaultsApplied?.price ? formatCurrency(importResult.defaultsApplied.price) : "-",
                    importResult.defaultsApplied?.defaultJoinDate
                      ? `Join ${importResult.defaultsApplied.defaultJoinDate}`
                      : "",
                    importResult.defaultsApplied?.defaultPaymentDate
                      ? `Pay ${importResult.defaultsApplied.defaultPaymentDate}`
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" | ")}
                </Typography>
                {Array.isArray(importResult.imported) && importResult.imported.length ? (
                  <Box>
                    <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                      Imported Rows
                    </Typography>
                    <Stack spacing={1}>
                      {importResult.imported.slice(0, 5).map((item) => (
                        <Paper key={`${item.rowNumber}-${item.id}`} variant="outlined" sx={{ p: 1.1 }}>
                          <Typography variant="body2" fontWeight={700}>
                            Row {item.rowNumber}: {item.fullName}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {[
                              item.membershipCode ? `Code ${item.membershipCode}` : "",
                              item.programName ? item.programName : "",
                              item.nextPaymentDate ? `Next ${item.nextPaymentDate}` : "No pending payment",
                            ]
                              .filter(Boolean)
                              .join(" | ")}
                          </Typography>
                        </Paper>
                      ))}
                    </Stack>
                  </Box>
                ) : null}
                {Array.isArray(importResult.failures) && importResult.failures.length ? (
                  <Box>
                    <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                      Failures
                    </Typography>
                    <Stack spacing={1}>
                      {importResult.failures.slice(0, 5).map((item) => (
                        <Paper key={`${item.rowNumber}-${item.code}`} variant="outlined" sx={{ p: 1.1 }}>
                          <Typography variant="body2" fontWeight={700}>
                            Row {item.rowNumber}: {item.fullName || "Unnamed row"}
                          </Typography>
                          <Typography variant="caption" color="error.main">
                            {item.message}
                          </Typography>
                        </Paper>
                      ))}
                    </Stack>
                  </Box>
                ) : null}
              </Stack>
            </Paper>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={submitting}>
          Close
        </Button>
        <Button variant="contained" onClick={handleSubmit} disabled={submitting || parsing}>
          {submitting ? "Importing..." : "Import Clients"}
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}

export default ClientImportDialog;

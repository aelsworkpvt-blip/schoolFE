import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Grid,
  Paper,
  Snackbar,
  Stack,
  Typography,
} from "@mui/material";
import { Download } from "@mui/icons-material";
import PageHeader from "../components/common/PageHeader";
import { exportReportCsv, getReportSummary } from "../api/services/reportService";
import { formatCurrency } from "../utils/format";
import { normalizeApiError } from "../api/helpers";

const EXPORT_OPTIONS = [
  { key: "clients", label: "Member Summary CSV" },
  { key: "pending-payments", label: "Pending Payments CSV" },
  { key: "attendance", label: "Attendance Summary CSV" },
];

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function ReportsPage() {
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [exportingType, setExportingType] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const loadSummary = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getReportSummary();
      setSummary(data || {});
    } catch (err) {
      setError(normalizeApiError(err, "Unable to load report summary"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  const handleExport = async (type) => {
    setExportingType(type);
    setError("");
    setSuccessMessage("");
    try {
      const blob = await exportReportCsv(type);
      const dateStamp = new Date().toISOString().slice(0, 10);
      saveBlob(blob, `${type}-${dateStamp}.csv`);
      setSuccessMessage(`${type} export downloaded.`);
    } catch (err) {
      setError(normalizeApiError(err, "Unable to export CSV"));
    } finally {
      setExportingType("");
    }
  };

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="View business summaries and export CSV reports."
      />
      <Stack spacing={2}>
        <Paper sx={{ p: 2 }}>
          <Typography variant="h6" fontWeight={700} mb={2}>
            Business Summary
          </Typography>
          {loading ? (
            <Typography color="text.secondary">Loading report summary...</Typography>
          ) : (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6} md={3}>
                <Typography variant="body2" color="text.secondary">
                  Total Members
                </Typography>
                <Typography variant="h5" fontWeight={700}>
                  {summary.totalMembers ?? 0}
                </Typography>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Typography variant="body2" color="text.secondary">
                  Pending Payments
                </Typography>
                <Typography variant="h5" fontWeight={700}>
                  {summary.pendingPayments ?? 0}
                </Typography>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Typography variant="body2" color="text.secondary">
                  Overdue Payments
                </Typography>
                <Typography variant="h5" fontWeight={700}>
                  {summary.overduePayments ?? 0}
                </Typography>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Typography variant="body2" color="text.secondary">
                  Pending Amount
                </Typography>
                <Typography variant="h5" fontWeight={700}>
                  {formatCurrency(summary.pendingAmount ?? 0)}
                </Typography>
              </Grid>
            </Grid>
          )}
        </Paper>
        <Paper sx={{ p: 2 }}>
          <Typography variant="h6" fontWeight={700} mb={2}>
            Export CSV
          </Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} flexWrap="wrap">
            {EXPORT_OPTIONS.map((option) => (
              <Button
                key={option.key}
                variant="contained"
                startIcon={<Download />}
                onClick={() => handleExport(option.key)}
                disabled={Boolean(exportingType)}
              >
                {exportingType === option.key ? "Exporting..." : option.label}
              </Button>
            ))}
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

export default ReportsPage;

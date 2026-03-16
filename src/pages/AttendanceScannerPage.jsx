import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Grid,
  Paper,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { QrCodeScanner } from "@mui/icons-material";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { scanAttendance } from "../api/services/attendanceService";
import { normalizeApiError } from "../api/helpers";

const FORM_GRID_SX = { width: "100%", m: 0 };

function getAttendanceBlockReason(error) {
  return (
    error?.response?.data?.error?.details?.reason ||
    error?.response?.data?.error?.code ||
    ""
  );
}

function AttendanceScannerPage() {
  const videoRef = useRef(null);
  const scannerRef = useRef(null);
  const scannedRef = useRef(false);
  const [manualCode, setManualCode] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  const [loadingSubmit, setLoadingSubmit] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.reset();
      }
    };
  }, []);

  const submitMemberCode = async (memberCode) => {
    if (!String(memberCode || "").trim()) {
      setError("Member code is required.");
      return;
    }

    setLoadingSubmit(true);
    setError("");
    setSuccessMessage("");
    try {
      const result = await scanAttendance(String(memberCode).trim());
      const action = result?.action || result?.status || "Attendance updated";
      const name = result?.clientName || result?.fullName || "";
      setSuccessMessage(`${action}${name ? ` for ${name}` : ""}`);
      setManualCode("");
    } catch (err) {
      const reason = getAttendanceBlockReason(err);
      const baseMessage = normalizeApiError(err, "Unable to process attendance scan");
      setError(reason ? `${baseMessage} (${reason})` : baseMessage);
    } finally {
      setLoadingSubmit(false);
    }
  };

  const stopScanner = () => {
    setIsScanning(false);
    if (scannerRef.current) {
      scannerRef.current.reset();
      scannerRef.current = null;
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
          stopScanner();
          submitMemberCode(result.getText());
        }
      });
    } catch (err) {
      stopScanner();
      setError(normalizeApiError(err, "Unable to access camera scanner"));
    }
  };

  return (
    <>
      <Paper sx={{ p: 2.25 }}>
        <Stack spacing={2}>
          <Box>
            <Typography variant="h6" fontWeight={700}>
              Scanner & Member Code Entry
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Scan the QR code or enter a member code manually to check in or check out.
            </Typography>
          </Box>
          <Grid container spacing={2} sx={FORM_GRID_SX}>
            <Grid item xs={12} lg={7}>
              <Paper sx={{ p: 2 }}>
                <Stack spacing={2}>
                  <Box>
                    <Typography variant="h6" fontWeight={700}>
                      QR Scan Check-In / Check-Out
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      First scan of the day will check-in, second scan checks out.
                    </Typography>
                  </Box>
                  <Paper
                    variant="outlined"
                    sx={{
                      p: 1,
                      backgroundColor: "#111827",
                      minHeight: 280,
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    <video ref={videoRef} style={{ width: "100%", maxHeight: 300, borderRadius: 8 }} />
                  </Paper>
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
              </Paper>
            </Grid>
            <Grid item xs={12} lg={5}>
              <Paper sx={{ p: 2, height: "100%" }}>
                <Stack spacing={2}>
                  <Box>
                    <Typography variant="h6" fontWeight={700}>
                      Manual Member Code Entry
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Use this when the scanner is unavailable or the QR code is not readable.
                    </Typography>
                  </Box>
                  <TextField
                    label="Member Code"
                    value={manualCode}
                    onChange={(event) => setManualCode(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        submitMemberCode(manualCode);
                      }
                    }}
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
        </Stack>
      </Paper>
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

export default AttendanceScannerPage;

import { useState } from "react";
import { Link as RouterLink, Navigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Link,
  Paper,
  Stack,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { useAuth } from "../auth/AuthContext";
import { resolveOnboardingPath } from "../auth/onboarding";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ForgotPasswordPage() {
  const theme = useTheme();
  const isDarkMode = theme.palette.mode === "dark";
  const { isAuthenticated, onboarding, forgotPassword, loading, bootstrapping } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [successData, setSuccessData] = useState(null);

  if (bootstrapping) {
    return (
      <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={resolveOnboardingPath(onboarding)} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) {
      return;
    }

    const normalizedEmail = String(email || "").trim();
    setError("");
    setSuccessData(null);

    if (!normalizedEmail) {
      setFieldError("Email is required.");
      return;
    }
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setFieldError("Enter a valid email address.");
      return;
    }

    setFieldError("");
    const result = await forgotPassword({ email: normalizedEmail });
    if (result.success) {
      setSuccessData(result.data || {});
      return;
    }

    setFieldError(result.fieldErrors?.email || "");
    setError(result.message || "Unable to submit password reset request");
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        px: 2,
        background:
          isDarkMode
            ? "radial-gradient(circle at 14% 10%, rgba(133,113,255,0.28), transparent 32%), radial-gradient(circle at 84% 82%, rgba(93,206,255,0.18), transparent 34%), linear-gradient(135deg, #0d1320 0%, #182233 58%, #0c1019 100%)"
            : "radial-gradient(circle at 14% 10%, rgba(133,113,255,0.42), transparent 32%), radial-gradient(circle at 84% 82%, rgba(93,206,255,0.24), transparent 34%), linear-gradient(135deg, #f7f5ff 0%, #eef3ff 65%, #f4f7ff 100%)",
      }}
    >
      <Container maxWidth="sm">
        <Paper
          sx={{
            p: { xs: 3, sm: 4 },
            border: "1px solid",
            borderColor: isDarkMode
              ? alpha(theme.palette.primary.light, 0.16)
              : alpha(theme.palette.primary.main, 0.14),
            boxShadow: isDarkMode
              ? "0 28px 64px rgba(2, 6, 14, 0.46)"
              : "0 24px 60px rgba(61, 48, 136, 0.16)",
            background:
              isDarkMode
                ? "linear-gradient(180deg, rgba(22,31,46,0.98) 0%, rgba(18,26,39,0.98) 100%)"
                : "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(248,249,255,0.98) 100%)",
          }}
        >
          <Stack spacing={2}>
            <Typography variant="h4" fontWeight={700}>
              Reset Password
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Enter your admin email. If it exists, reset instructions will be sent.
            </Typography>
            {error ? <Alert severity="error">{error}</Alert> : null}
            {successData ? (
              <Alert severity="success">
                If that email exists, reset instructions were sent.
              </Alert>
            ) : null}
            {successData?.resetLink ? (
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Stack spacing={0.75}>
                  <Typography variant="subtitle2" fontWeight={700}>
                    Local Dev Reset Link
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Backend is returning a dev reset link for local testing.
                  </Typography>
                  <Link href={successData.resetLink} underline="hover">
                    {successData.resetLink}
                  </Link>
                </Stack>
              </Paper>
            ) : null}
            <Box component="form" onSubmit={handleSubmit}>
              <Stack spacing={2}>
                <TextField
                  label="Email"
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (fieldError) {
                      setFieldError("");
                    }
                  }}
                  error={Boolean(fieldError)}
                  helperText={fieldError || " "}
                  disabled={loading}
                  autoComplete="email"
                  required
                />
                <Button type="submit" variant="contained" disabled={loading}>
                  {loading ? "Sending..." : "Send Reset Instructions"}
                </Button>
                <Typography variant="body2" color="text.secondary" textAlign="center">
                  Remembered your password?{" "}
                  <Link component={RouterLink} to="/login" underline="hover">
                    Back to sign in
                  </Link>
                </Typography>
              </Stack>
            </Box>
          </Stack>
        </Paper>
      </Container>
    </Box>
  );
}

export default ForgotPasswordPage;

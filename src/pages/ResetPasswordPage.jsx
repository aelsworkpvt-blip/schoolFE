import { useMemo, useState } from "react";
import { Link as RouterLink, Navigate, useNavigate, useSearchParams } from "react-router-dom";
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
} from "@mui/material";
import { useAuth } from "../auth/AuthContext";
import { resolveOnboardingPath } from "../auth/onboarding";

function ResetPasswordPage() {
  const { isAuthenticated, onboarding, resetPassword, loading, bootstrapping } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = useMemo(() => String(searchParams.get("token") || "").trim(), [searchParams]);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");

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

    setError("");
    if (!token) {
      setError("Reset link is invalid or expired");
      return;
    }
    if (!password) {
      setFieldError("Password is required.");
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setFieldError("Password must be between 8 and 128 characters.");
      return;
    }

    setFieldError("");
    const result = await resetPassword({ token, password });
    if (result.success) {
      navigate(resolveOnboardingPath(result.onboarding), { replace: true });
      return;
    }

    setFieldError(result.fieldErrors?.password || "");
    setError(result.message || "Unable to reset password");
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background:
          "radial-gradient(circle at 16% 10%, rgba(133,113,255,0.44), transparent 32%), radial-gradient(circle at 84% 80%, rgba(93,206,255,0.24), transparent 34%), linear-gradient(135deg, #131126 0%, #1d1a36 65%, #121022 100%)",
      }}
    >
      <Container maxWidth="sm">
        <Paper
          sx={{
            p: { xs: 3, sm: 4 },
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(248,249,255,0.98) 100%)",
          }}
        >
          <Stack spacing={2}>
            <Typography variant="h4" fontWeight={700}>
              Set New Password
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Choose a new password for your admin account. Successful reset signs you in
              automatically.
            </Typography>
            {!token ? (
              <Alert severity="error">Reset link is invalid or expired</Alert>
            ) : null}
            {error ? <Alert severity="error">{error}</Alert> : null}
            <Box component="form" onSubmit={handleSubmit}>
              <Stack spacing={2}>
                <TextField
                  label="New Password"
                  type="password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (fieldError) {
                      setFieldError("");
                    }
                  }}
                  error={Boolean(fieldError)}
                  helperText={fieldError || "Use 8 to 128 characters."}
                  disabled={loading || !token}
                  autoComplete="new-password"
                  required
                />
                <Button type="submit" variant="contained" disabled={loading || !token}>
                  {loading ? "Resetting..." : "Reset Password"}
                </Button>
                <Typography variant="body2" color="text.secondary" textAlign="center">
                  Need a new link?{" "}
                  <Link component={RouterLink} to="/forgot-password" underline="hover">
                    Request another reset email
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

export default ResetPasswordPage;

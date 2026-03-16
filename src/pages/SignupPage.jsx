import { useState } from "react";
import { Link as RouterLink, Navigate, useNavigate } from "react-router-dom";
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

const defaultForm = {
  gymName: "",
  name: "",
  email: "",
  password: "",
};

function validateSignupForm(form) {
  const nextErrors = {};
  const gymName = String(form.gymName || "").trim();
  const name = String(form.name || "").trim();
  const email = String(form.email || "").trim();
  const password = String(form.password || "");

  if (!gymName) {
    nextErrors.gymName = "Gym name is required.";
  } else if (gymName.length < 2 || gymName.length > 120) {
    nextErrors.gymName = "Gym name must be between 2 and 120 characters.";
  }

  if (name && (name.length < 2 || name.length > 120)) {
    nextErrors.name = "Name must be between 2 and 120 characters.";
  }

  if (!email) {
    nextErrors.email = "Email is required.";
  } else if (!EMAIL_PATTERN.test(email)) {
    nextErrors.email = "Enter a valid email address.";
  }

  if (!password) {
    nextErrors.password = "Password is required.";
  } else if (password.length < 8 || password.length > 128) {
    nextErrors.password = "Password must be between 8 and 128 characters.";
  }

  return nextErrors;
}

function SignupPage() {
  const theme = useTheme();
  const isDarkMode = theme.palette.mode === "dark";
  const { isAuthenticated, onboarding, loading, register, bootstrapping } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(defaultForm);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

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

  const updateField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => {
      if (!prev[name]) {
        return prev;
      }
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) {
      return;
    }

    const validationErrors = validateSignupForm(form);
    setFieldErrors(validationErrors);
    setError("");
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    const payload = {
      gymName: String(form.gymName || "").trim(),
      email: String(form.email || "").trim(),
      password: form.password,
      ...(String(form.name || "").trim() ? { name: String(form.name || "").trim() } : {}),
    };

    const result = await register(payload);
    if (result.success) {
      navigate(resolveOnboardingPath(result.onboarding), { replace: true });
      return;
    }

    setFieldErrors(result.fieldErrors || {});
    setError(result.message || "Unable to complete registration");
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
            ? "radial-gradient(circle at 15% 12%, rgba(253, 189, 102, 0.18), transparent 32%), radial-gradient(circle at 84% 78%, rgba(101, 196, 255, 0.16), transparent 34%), linear-gradient(135deg, #0c1320 0%, #162235 58%, #0b1019 100%)"
            : "radial-gradient(circle at 15% 12%, rgba(253, 189, 102, 0.24), transparent 32%), radial-gradient(circle at 84% 78%, rgba(101, 196, 255, 0.2), transparent 34%), linear-gradient(135deg, #f7f9ff 0%, #edf4ff 58%, #f5f8ff 100%)",
      }}
    >
      <Container maxWidth="sm">
        <Paper
          sx={{
            p: { xs: 3, sm: 4 },
            border: "1px solid",
            borderColor: isDarkMode ? alpha(theme.palette.primary.light, 0.16) : alpha(theme.palette.primary.main, 0.14),
            boxShadow: isDarkMode
              ? "0 28px 64px rgba(2, 6, 14, 0.46)"
              : "0 24px 60px rgba(61, 48, 136, 0.16)",
            background:
              isDarkMode
                ? "linear-gradient(180deg, rgba(22,31,46,0.98) 0%, rgba(18,26,39,0.98) 100%)"
                : "linear-gradient(180deg, rgba(255,255,255,0.97) 0%, rgba(245,249,255,0.98) 100%)",
          }}
        >
          <Stack spacing={2}>
            <Typography variant="h4" fontWeight={700}>
              Create Gym Admin Account
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Register your gym and first admin account. Trial details from the backend will be
              stored automatically after signup.
            </Typography>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <Box component="form" onSubmit={handleSubmit}>
              <Stack spacing={2}>
                <TextField
                  label="Gym Name"
                  name="gymName"
                  value={form.gymName}
                  onChange={(event) => updateField("gymName", event.target.value)}
                  error={Boolean(fieldErrors.gymName)}
                  helperText={fieldErrors.gymName || " "}
                  required
                  autoComplete="organization"
                  disabled={loading}
                />
                <TextField
                  label="Admin Name"
                  name="name"
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  error={Boolean(fieldErrors.name)}
                  helperText={fieldErrors.name || "Optional"}
                  autoComplete="name"
                  disabled={loading}
                />
                <TextField
                  label="Email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={(event) => updateField("email", event.target.value)}
                  error={Boolean(fieldErrors.email)}
                  helperText={fieldErrors.email || " "}
                  required
                  autoComplete="email"
                  disabled={loading}
                />
                <TextField
                  label="Password"
                  name="password"
                  type="password"
                  value={form.password}
                  onChange={(event) => updateField("password", event.target.value)}
                  error={Boolean(fieldErrors.password)}
                  helperText={fieldErrors.password || "Use 8 to 128 characters."}
                  required
                  autoComplete="new-password"
                  disabled={loading}
                />
                <Button type="submit" variant="contained" disabled={loading}>
                  {loading ? "Creating account..." : "Create Gym Account"}
                </Button>
                <Typography variant="body2" color="text.secondary" textAlign="center">
                  Already have an admin account?{" "}
                  <Link component={RouterLink} to="/login" underline="hover">
                    Sign in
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

export default SignupPage;

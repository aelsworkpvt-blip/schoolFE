import { useState } from "react";
import { Link as RouterLink, Navigate, useLocation, useNavigate } from "react-router-dom";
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

function LoginPage() {
  const theme = useTheme();
  const isDarkMode = theme.palette.mode === "dark";
  const { isAuthenticated, onboarding, login, loading, bootstrapping } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState("");
  const [credentials, setCredentials] = useState({
    email: "",
    password: "",
  });

  const from = location.state?.from?.pathname || "/dashboard";
  const authenticatedRedirect = resolveOnboardingPath(onboarding, from);

  if (bootstrapping) {
    return (
      <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={authenticatedRedirect} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    const result = await login(credentials);
    if (result.success) {
      navigate(resolveOnboardingPath(result.onboarding, from), { replace: true });
      return;
    }
    setError(result.message);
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
            ? "radial-gradient(circle at 13% 10%, rgba(133,113,255,0.28), transparent 35%), radial-gradient(circle at 88% 85%, rgba(93,206,255,0.18), transparent 34%), linear-gradient(135deg, #0d1320 0%, #182233 58%, #0c1019 100%)"
            : "radial-gradient(circle at 13% 10%, rgba(133,113,255,0.45), transparent 35%), radial-gradient(circle at 88% 85%, rgba(93,206,255,0.3), transparent 34%), linear-gradient(135deg, #f7f5ff 0%, #eef3ff 65%, #f4f7ff 100%)",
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
                : "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(248,249,255,0.98) 100%)",
          }}
        >
          <Stack spacing={2}>
            <Typography variant="h4" fontWeight={700}>
              Gym Management System
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Sign in with your admin email and password.
            </Typography>
            {error ? <Alert severity="error">{error}</Alert> : null}
            <Box component="form" onSubmit={handleSubmit}>
              <Stack spacing={2}>
                <TextField
                  label="Email"
                  name="email"
                  type="email"
                  value={credentials.email}
                  onChange={(event) =>
                    setCredentials((prev) => ({ ...prev, email: event.target.value }))
                  }
                  required
                  disabled={loading}
                />
                <TextField
                  label="Password"
                  name="password"
                  type="password"
                  value={credentials.password}
                  onChange={(event) =>
                    setCredentials((prev) => ({ ...prev, password: event.target.value }))
                  }
                  required
                  disabled={loading}
                />
                <Button type="submit" variant="contained" disabled={loading}>
                  {loading ? "Signing in..." : "Sign In"}
                </Button>
                <Typography variant="body2" color="text.secondary" textAlign="center">
                  <Link component={RouterLink} to="/forgot-password" underline="hover">
                    Forgot password?
                  </Link>
                </Typography>
                <Typography variant="body2" color="text.secondary" textAlign="center">
                  New gym?{" "}
                  <Link component={RouterLink} to="/signup" underline="hover">
                    Create your admin account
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

export default LoginPage;

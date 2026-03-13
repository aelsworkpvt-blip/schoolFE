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
} from "@mui/material";
import { useAuth } from "../auth/AuthContext";
import { resolveOnboardingPath } from "../auth/onboarding";

function LoginPage() {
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
        background:
          "radial-gradient(circle at 13% 10%, rgba(133,113,255,0.45), transparent 35%), radial-gradient(circle at 88% 85%, rgba(93,206,255,0.3), transparent 34%), linear-gradient(135deg, #131126 0%, #1d1a36 65%, #121022 100%)",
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

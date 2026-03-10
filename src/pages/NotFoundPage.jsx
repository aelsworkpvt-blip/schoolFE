import { Button, Paper, Stack, Typography } from "@mui/material";
import { Link } from "react-router-dom";

function NotFoundPage() {
  return (
    <Stack minHeight="100vh" alignItems="center" justifyContent="center" p={2}>
      <Paper sx={{ p: 4, width: "100%", maxWidth: 420 }}>
        <Stack spacing={2} textAlign="center">
          <Typography variant="h4" fontWeight={700}>
            404
          </Typography>
          <Typography color="text.secondary">
            The page you are looking for does not exist.
          </Typography>
          <Button component={Link} to="/dashboard" variant="contained">
            Go to Dashboard
          </Button>
        </Stack>
      </Paper>
    </Stack>
  );
}

export default NotFoundPage;


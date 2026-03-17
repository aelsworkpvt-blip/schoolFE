import { Button, Paper, Stack, Typography } from "@mui/material";
import { NavLink } from "react-router-dom";
import PageHeader from "../components/common/PageHeader";

function ModulePlaceholderPage({
  title = "Module",
  subtitle = "This module is ready in navigation and can be implemented next.",
}) {
  return (
    <Stack spacing={2}>
      <PageHeader title={title} subtitle={subtitle} />
      <Paper sx={{ p: 3 }}>
        <Stack spacing={1.5}>
          <Typography variant="h6" fontWeight={700}>
            Coming Soon
          </Typography>
          <Typography color="text.secondary">
            This page has been added to the menu structure so navigation is ready. The actual
            workflow for {title.toLowerCase()} can be built next.
          </Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
            <Button component={NavLink} to="/dashboard" variant="contained">
              Back to Dashboard
            </Button>
          </Stack>
        </Stack>
      </Paper>
    </Stack>
  );
}

export default ModulePlaceholderPage;

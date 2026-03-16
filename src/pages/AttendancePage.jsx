import { History, QrCodeScanner } from "@mui/icons-material";
import { Button, Paper, Stack } from "@mui/material";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import PageHeader from "../components/common/PageHeader";

const attendanceSections = [
  {
    label: "Scanner",
    to: "/attendance/scanner",
    icon: <QrCodeScanner fontSize="small" />,
  },
  {
    label: "History",
    to: "/attendance/history",
    icon: <History fontSize="small" />,
  },
];

function AttendancePage() {
  const location = useLocation();

  return (
    <>
      <PageHeader
        title="Attendance"
        subtitle="Use separate workspaces for live scans and attendance history."
      />
      <Paper sx={{ p: 1, borderRadius: 3, mb: 2 }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
          {attendanceSections.map((section) => {
            const isActive = location.pathname.startsWith(section.to);
            return (
              <Button
                key={section.to}
                component={NavLink}
                to={section.to}
                startIcon={section.icon}
                variant={isActive ? "contained" : "text"}
                color={isActive ? "primary" : "inherit"}
                sx={{
                  justifyContent: "flex-start",
                  px: 1.5,
                  py: 1.15,
                  borderRadius: 2,
                }}
              >
                {section.label}
              </Button>
            );
          })}
        </Stack>
      </Paper>
      <Outlet />
    </>
  );
}

export default AttendancePage;

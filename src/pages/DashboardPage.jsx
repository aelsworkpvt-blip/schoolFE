import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Chip,
  Divider,
  Grid,
  Paper,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import {
  Group,
  GroupAdd,
  Payments,
  HowToReg,
  WarningAmber,
  TrendingUp,
  Insights,
} from "@mui/icons-material";
import PageHeader from "../components/common/PageHeader";
import StatCard from "../components/common/StatCard";
import { getDashboardSummary } from "../api/services/dashboardService";
import { formatCurrency } from "../utils/format";
import { normalizeApiError } from "../api/helpers";

function MiniMetric({ icon, label, value, helper, tone = "default" }) {
  const toneStyles =
    tone === "warning"
      ? { backgroundColor: "rgba(207,125,27,0.06)" }
      : tone === "error"
        ? { backgroundColor: "rgba(211,67,98,0.06)" }
        : tone === "success"
          ? { backgroundColor: "rgba(14,166,111,0.06)" }
          : { backgroundColor: "rgba(122,102,255,0.05)" };

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.75,
        height: "100%",
        ...toneStyles,
      }}
    >
      <Stack spacing={1.1}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <Box
            sx={{
              width: 28,
              height: 28,
              borderRadius: "50%",
              display: "grid",
              placeItems: "center",
              bgcolor: "#fff",
            }}
          >
            {icon}
          </Box>
          <Typography variant="body2" color="text.secondary">
            {label}
          </Typography>
        </Stack>
        <Typography variant="h5" fontWeight={700}>
          {value}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {helper}
        </Typography>
      </Stack>
    </Paper>
  );
}

function DashboardPage() {
  const theme = useTheme();
  const isDarkMode = theme.palette.mode === "dark";
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchSummary = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getDashboardSummary();
      setSummary(data || {});
    } catch (err) {
      setError(normalizeApiError(err, "Unable to load dashboard summary"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  const totalMembers = summary.totalMembers ?? summary.membersTotal ?? 0;
  const activeMembers = summary.activeMembers ?? summary.membersActive ?? 0;
  const pendingPayments = summary.pendingPayments ?? summary.pendingCount ?? 0;
  const todayAttendance = summary.todayAttendance ?? summary.attendanceToday ?? 0;
  const pendingAmount = summary.pendingAmount ?? summary.totalPendingAmount ?? 0;
  const overduePayments = summary.overduePayments ?? summary.overdueCount ?? 0;
  const inactiveOrDormantMembers =
    summary.inactiveOrDormantMembers ?? summary.inactiveMembers ?? 0;
  const monthlyCollections = summary.monthlyCollections ?? summary.totalCollections ?? 0;
  const activeRate = totalMembers > 0 ? Math.round((activeMembers / totalMembers) * 100) : 0;

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Track key gym metrics, membership health, and today operations."
      />
      <Stack spacing={2}>
        {error ? <Alert severity="error">{error}</Alert> : null}

        <Paper
          sx={{
            p: 2.25,
            background:
              isDarkMode
                ? "linear-gradient(135deg, rgba(97,83,189,0.18), rgba(47,70,112,0.22) 44%, rgba(30,42,60,0.96))"
                : "linear-gradient(135deg, rgba(122,102,255,0.08), rgba(82,199,255,0.08) 44%, rgba(255,255,255,0.92))",
          }}
        >
          <Stack direction={{ xs: "column", md: "row" }} spacing={1} justifyContent="space-between">
            <Box>
              <Typography variant="h6" fontWeight={700}>
                Snapshot
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Current member and collections overview.
              </Typography>
            </Box>
            <Chip
              label={loading ? "Refreshing" : "Live"}
              color={loading ? "warning" : "success"}
              variant={loading ? "outlined" : "filled"}
              sx={{ alignSelf: { xs: "flex-start", md: "center" } }}
            />
          </Stack>
          <Divider sx={{ my: 1.75 }} />
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6} md={3}>
              <StatCard
                label="Total Members"
                value={totalMembers}
                helper="All registered members"
                icon={<Group color="primary" />}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <StatCard
                label="Active Members"
                value={activeMembers}
                helper={`Active rate: ${activeRate}%`}
                icon={<GroupAdd color="success" />}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <StatCard
                label="Pending Payments"
                value={pendingPayments}
                helper={`Pending amount: ${formatCurrency(pendingAmount)}`}
                icon={<Payments color="warning" />}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <StatCard
                label="Today's Attendance"
                value={todayAttendance}
                helper="Check-ins completed today"
                icon={<HowToReg color="secondary" />}
              />
            </Grid>
          </Grid>
        </Paper>

        <Paper sx={{ p: 2.25 }}>
          <Typography variant="h6" fontWeight={700}>
            Financial & Risk Insights
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4, mb: 1.6 }}>
            Monitor risk-heavy metrics and monthly collection momentum.
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} md={4}>
              <MiniMetric
                icon={<WarningAmber fontSize="small" color="warning" />}
                label="Overdue Payments"
                value={overduePayments}
                helper="Payments past due date"
                tone={overduePayments > 0 ? "error" : "default"}
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <MiniMetric
                icon={<Insights fontSize="small" color="primary" />}
                label="Inactive / Dormant Members"
                value={inactiveOrDormantMembers}
                helper="Members needing reactivation"
                tone={inactiveOrDormantMembers > 0 ? "warning" : "success"}
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <MiniMetric
                icon={<TrendingUp fontSize="small" color="success" />}
                label="Total Collections (Month)"
                value={formatCurrency(monthlyCollections)}
                helper="Collected in current month"
                tone="success"
              />
            </Grid>
          </Grid>
        </Paper>
      </Stack>
    </>
  );
}

export default DashboardPage;

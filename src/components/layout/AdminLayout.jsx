import { useMemo, useState } from "react";
import {
  AppBar,
  Avatar,
  Box,
  Button,
  ButtonBase,
  Chip,
  CssBaseline,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Toolbar,
  Typography,
  useTheme,
} from "@mui/material";
import {
  Dashboard,
  DarkMode,
  Group,
  FitnessCenter,
  LightMode,
  ManageAccounts,
  PersonSearch,
  Payments,
  QrCodeScanner,
  Assessment,
  NotificationsActive,
  Business,
  Settings,
  SportsGymnastics,
  Logout as LogoutIcon,
  Menu as MenuIcon,
  KeyboardArrowDown,
  Close,
} from "@mui/icons-material";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { useColorMode } from "../../theme/ColorModeContext";
import { formatDate } from "../../utils/format";

const drawerWidth = 248;
const shellGutterX = { xs: 1.5, sm: 3 };
const shellGutterY = { xs: 1, sm: 1.5 };

function AdminLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileAnchorEl, setProfileAnchorEl] = useState(null);
  const [dismissedBannerKey, setDismissedBannerKey] = useState("");
  const { user, subscription, onboarding, logout } = useAuth();
  const { mode, toggleColorMode } = useColorMode();
  const location = useLocation();
  const navigate = useNavigate();
  const theme = useTheme();
  const isDark = mode === "dark";
  const isProfileMenuOpen = Boolean(profileAnchorEl);

  const displayName = useMemo(() => {
    const value = user?.fullName || user?.name || user?.username || user?.email || "Admin";
    const normalized = String(value || "").trim();
    return normalized || "Admin";
  }, [user]);

  const roleLabel = useMemo(() => {
    const value = user?.role || user?.userRole || user?.userType || "Admin";
    const normalized = String(value || "Admin").trim().replace(/_/g, " ");
    return normalized.replace(/\b\w/g, (match) => match.toUpperCase()) || "Admin";
  }, [user]);

  const avatarSrc = user?.avatarUrl || user?.avatar || user?.profileImage || user?.photo || user?.image;
  const avatarInitial = displayName.charAt(0).toUpperCase();
  const showCreateProgramPrompt =
    onboarding?.completed === false &&
    String(onboarding?.nextStep || "").trim().toUpperCase() === "CREATE_FIRST_PROGRAM";
  const subscriptionBanner = useMemo(() => {
    const status = String(subscription?.status || "").trim().toUpperCase();
    if (status !== "TRIAL") {
      return null;
    }

    const daysRemaining = Number(subscription?.trialDaysRemaining);
    const remainingLabel = Number.isFinite(daysRemaining)
      ? `${daysRemaining} day${daysRemaining === 1 ? "" : "s"} remaining`
      : "Trial active";
    const endsAt = subscription?.trialEndsAt ? formatDate(subscription.trialEndsAt, "DD MMM YYYY") : "";
    return {
      chipLabel: "TRIAL",
      chipColor: "primary",
      title: remainingLabel,
      detail: endsAt ? `Ends ${endsAt}` : "",
    };
  }, [subscription]);
  const bannerKey = [
    showCreateProgramPrompt ? "create-program" : "",
    subscriptionBanner?.chipLabel || "",
    subscriptionBanner?.title || "",
    subscriptionBanner?.detail || "",
  ]
    .filter(Boolean)
    .join("|");
  const showShellBanner = Boolean(bannerKey) && dismissedBannerKey !== bannerKey;

  const navItems = useMemo(
    () => [
      { label: "", items: [{ label: "Dashboard", to: "/dashboard", icon: <Dashboard /> }] },
      {
        label: "Sales",
        items: [
          { label: "Leads", to: "/leads", icon: <PersonSearch /> },
          { label: "Reminders", to: "/reminders", icon: <NotificationsActive /> },
        ],
      },
      {
        label: "Members",
        items: [
          { label: "Clients", to: "/clients", icon: <Group /> },
          { label: "Attendance", to: "/attendance", icon: <QrCodeScanner /> },
          { label: "Payments", to: "/payments", icon: <Payments /> },
        ],
      },
      {
        label: "Operations",
        items: [
          { label: "Programs", to: "/programs", icon: <FitnessCenter /> },
          { label: "Trainers", to: "/trainers", icon: <SportsGymnastics /> },
          { label: "Admins", to: "/admins", icon: <ManageAccounts /> },
        ],
      },
      { label: "", items: [{ label: "Reports", to: "/reports", icon: <Assessment /> }] },
      {
        label: "Settings",
        items: [
          { label: "Gym Profile", to: "/gym-profile", icon: <Business /> },
          { label: "Billing Policy", to: "/billing-policy", icon: <Settings /> },
        ],
      },
    ],
    []
  );

  const isNavItemActive = (targetPath) =>
    location.pathname === targetPath || location.pathname.startsWith(`${targetPath}/`);

  const drawer = (
    <Box
      sx={{
        height: "100%",
        color: "#f8f8ff",
        background:
          isDark
            ? "linear-gradient(180deg, #1a2232 0%, #171f2e 44%, #151c2a 100%)"
            : "linear-gradient(180deg, rgba(133,113,255,0.95) 0%, rgba(103,81,244,0.95) 42%, rgba(47,54,92,0.98) 100%)",
      }}
    >
      <Toolbar sx={{ py: 1 }}>
        <Box display="flex" alignItems="center" gap={1.2}>
          <Avatar
            sx={{
              width: 36,
              height: 36,
              fontWeight: 700,
              bgcolor: "rgba(255,255,255,0.2)",
            }}
          >
            G
          </Avatar>
          <Box>
            <Typography variant="subtitle2" fontWeight={700}>
              Gym Admin
            </Typography>
            <Typography variant="caption" sx={{ color: "rgba(248,248,255,0.78)" }}>
              Business Console
            </Typography>
          </Box>
        </Box>
      </Toolbar>
      <List sx={{ px: 1.2, py: 1 }}>
        {navItems.map((section, sectionIndex) => (
          <Box key={`${section.label || "standalone"}-${sectionIndex}`} sx={{ mb: sectionIndex === navItems.length - 1 ? 0 : 1.1 }}>
            {section.label ? (
              <Typography
                variant="caption"
                sx={{
                  display: "block",
                  px: 1.7,
                  pb: 0.55,
                  pt: 0.5,
                  color: "rgba(248,248,255,0.56)",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  fontWeight: 700,
                }}
              >
                {section.label}
              </Typography>
            ) : null}
            {section.items.map((item) => {
              const active = isNavItemActive(item.to);
              return (
                <ListItemButton
                  key={item.to}
                  component={NavLink}
                  to={item.to}
                  selected={active}
                  sx={{
                    mb: 0.35,
                    borderRadius: 0,
                    color: "rgba(255,255,255,0.9)",
                    pl: section.label ? 2.1 : 1.3,
                    "& .MuiListItemIcon-root": {
                      color: "inherit",
                      minWidth: 34,
                    },
                    "& .MuiListItemText-primary": {
                      fontSize: "0.92rem",
                      fontWeight: active ? 700 : 500,
                    },
                    "&.Mui-selected": {
                      backgroundColor: isDark ? theme.palette.primary.main : "rgba(255,255,255,0.2)",
                      color: "#ffffff",
                    },
                    "&.Mui-selected:hover, &:hover": {
                      backgroundColor: isDark
                        ? "rgba(155,140,255,0.82)"
                        : "rgba(255,255,255,0.2)",
                    },
                  }}
                  onClick={() => setMobileOpen(false)}
                >
                  <ListItemIcon>{item.icon}</ListItemIcon>
                  <ListItemText primary={item.label} />
                </ListItemButton>
              );
            })}
          </Box>
        ))}
      </List>
    </Box>
  );

  return (
    <Box
      sx={{
        display: "flex",
        minHeight: "100vh",
        width: "100%",
        maxWidth: "100vw",
        overflowX: "hidden",
      }}
    >
      <CssBaseline />
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          width: { xs: "100%", sm: `calc(100% - ${drawerWidth}px)` },
          ml: { sm: `${drawerWidth}px` },
          borderRadius: 0,
        }}
      >
        <Toolbar sx={{ px: shellGutterX }}>
          <IconButton
            color="inherit"
            edge="start"
            onClick={() => setMobileOpen((prev) => !prev)}
            sx={{ mr: 2, display: { sm: "none" } }}
          >
            <MenuIcon />
          </IconButton>
          <Box sx={{ flexGrow: 1 }} />
          <IconButton
            color="inherit"
            onClick={toggleColorMode}
            sx={{
              mr: 1,
            }}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {isDark ? <LightMode fontSize="small" /> : <DarkMode fontSize="small" />}
          </IconButton>
          <ButtonBase
            onClick={(event) => setProfileAnchorEl(event.currentTarget)}
            sx={{
              borderRadius: 1.8,
              px: { xs: 0.8, sm: 1.1 },
              py: 0.55,
              ml: 0.35,
              backgroundColor: isDark ? "rgba(23, 29, 40, 0.92)" : "rgba(248, 249, 255, 0.95)",
              color: isDark ? "#dbe4ff" : "#2e3557",
              display: "inline-flex",
              alignItems: "center",
              gap: { xs: 0.45, sm: 0.8 },
            }}
          >
            <Avatar
              src={avatarSrc}
              sx={{
                width: { xs: 28, sm: 32 },
                height: { xs: 28, sm: 32 },
                fontSize: "0.86rem",
                fontWeight: 700,
                bgcolor: isDark ? "rgba(155,140,255,0.86)" : "#6f5cf2",
              }}
            >
              {avatarInitial}
            </Avatar>
            <Box
              sx={{
                display: { xs: "none", sm: "block" },
                textAlign: "left",
                lineHeight: 1.1,
              }}
            >
              <Typography sx={{ fontSize: "0.86rem", fontWeight: 700 }}>
                {displayName}
              </Typography>
              <Typography sx={{ fontSize: "0.68rem", opacity: 0.75 }}>
                {roleLabel}
              </Typography>
            </Box>
            <KeyboardArrowDown
              sx={{
                fontSize: 18,
                color: isDark ? "rgba(220,228,252,0.9)" : "rgba(55,64,98,0.8)",
              }}
            />
          </ButtonBase>
          <Menu
            anchorEl={profileAnchorEl}
            open={isProfileMenuOpen}
            onClose={() => setProfileAnchorEl(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            transformOrigin={{ vertical: "top", horizontal: "right" }}
            PaperProps={{
              sx: {
                mt: 0.9,
                minWidth: 168,
              },
            }}
          >
            <MenuItem
              onClick={() => {
                setProfileAnchorEl(null);
                navigate("/gym-profile");
              }}
            >
              <ListItemIcon>
                <Business fontSize="small" />
              </ListItemIcon>
              <ListItemText>Gym Profile</ListItemText>
            </MenuItem>
            <MenuItem
              onClick={() => {
                setProfileAnchorEl(null);
                logout();
              }}
            >
              <ListItemIcon>
                <LogoutIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Logout</ListItemText>
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>
      <Box component="nav" sx={{ width: { xs: 0, sm: drawerWidth }, flexShrink: 0 }}>
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: "block", sm: "none" },
            "& .MuiDrawer-paper": {
              boxSizing: "border-box",
              width: drawerWidth,
              borderRight: 0,
              borderRadius: 0,
            },
          }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: "none", sm: "block" },
            "& .MuiDrawer-paper": {
              boxSizing: "border-box",
              width: drawerWidth,
              borderRight: 0,
              backgroundImage: "none",
              borderRadius: 0,
            },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: { xs: "100%", sm: `calc(100% - ${drawerWidth}px)` },
          maxWidth: { xs: "100%", sm: `calc(100% - ${drawerWidth}px)` },
          mt: { xs: 7, sm: 8 },
          px: shellGutterX,
          py: shellGutterY,
          overflowX: "hidden",
        }}
      >
        <Box
          sx={{
            width: "100%",
            minHeight: "calc(100vh - 84px)",
            overflowX: "hidden",
          }}
        >
          {showShellBanner ? (
            <Paper
              variant="outlined"
              sx={{
                mb: 2,
                p: 1.75,
                background: isDark
                  ? "linear-gradient(135deg, rgba(96,82,188,0.18), rgba(34,51,79,0.9) 55%, rgba(24,31,44,0.96))"
                  : "linear-gradient(135deg, rgba(122,102,255,0.08), rgba(82,199,255,0.08) 52%, rgba(255,255,255,0.94))",
              }}
            >
              <Stack
                direction={{ xs: "column", md: "row" }}
                spacing={1.5}
                justifyContent="space-between"
                alignItems={{ xs: "flex-start", md: "center" }}
              >
                <Stack spacing={0.8}>
                  {subscriptionBanner ? (
                    <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
                      <Chip
                        size="small"
                        label={subscriptionBanner.chipLabel}
                        color={subscriptionBanner.chipColor}
                      />
                      <Typography variant="subtitle2" fontWeight={700}>
                        {subscriptionBanner.title}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {subscriptionBanner.detail}
                      </Typography>
                    </Stack>
                  ) : null}
                  {showCreateProgramPrompt ? (
                    <Box>
                      <Typography variant="subtitle2" fontWeight={700}>
                        Next step: Create First Program
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Set up your first program to start assigning memberships.
                      </Typography>
                    </Box>
                  ) : null}
                </Stack>
                <Stack direction="row" spacing={0.75} alignItems="center">
                  {showCreateProgramPrompt ? (
                    <Button component={NavLink} to="/programs" variant="contained">
                      Create First Program
                    </Button>
                  ) : null}
                  <IconButton
                    size="small"
                    onClick={() => setDismissedBannerKey(bannerKey)}
                    aria-label="Close banner"
                    sx={{
                      color: "text.secondary",
                      borderRadius: 2,
                    }}
                  >
                    <Close fontSize="small" />
                  </IconButton>
                </Stack>
              </Stack>
            </Paper>
          ) : null}
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}

export default AdminLayout;

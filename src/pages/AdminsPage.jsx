import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  FormControl,
  FormControlLabel,
  FormHelperText,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Switch,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  Add,
  CheckCircleOutline,
  Edit,
  PersonOff,
  RemoveRedEye,
  UploadFile,
} from "@mui/icons-material";
import PageHeader from "../components/common/PageHeader";
import ResponsiveDialog from "../components/common/ResponsiveDialog";
import ServerTable from "../components/common/ServerTable";
import useServerTable from "../hooks/useServerTable";
import { normalizeApiError } from "../api/helpers";
import {
  createAdmin,
  getAdminById,
  getAdmins,
  updateAdmin,
  updateAdminStatus,
} from "../api/services/adminService";
import { formatDate } from "../utils/format";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ADMIN_ROLE_OPTIONS = [
  { value: "ADMIN", label: "Admin" },
  { value: "MANAGER", label: "Manager" },
  { value: "RECEPTIONIST", label: "Receptionist" },
];
const ADMIN_STATUS_OPTIONS = ["ACTIVE", "INACTIVE", "SUSPENDED"];

function createDefaultAdminForm() {
  return {
    fullName: "",
    email: "",
    phoneNumber: "",
    whatsappNumber: "",
    role: "ADMIN",
    status: "ACTIVE",
    twoFactorEnabled: false,
    photo: "",
    notes: "",
    password: "",
    confirmPassword: "",
  };
}

function formatLabel(value, fallback = "-") {
  const normalized = String(value || "").trim();
  if (!normalized) {
    return fallback;
  }
  return normalized
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function getAdminInitials(value) {
  const name = String(value || "").trim();
  if (!name) {
    return "A";
  }
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function getAdminStatusColor(status) {
  const normalized = String(status || "").toUpperCase();
  if (normalized === "ACTIVE") {
    return "success";
  }
  if (normalized === "SUSPENDED") {
    return "warning";
  }
  return "default";
}

function getAdminRoleColor(role) {
  const normalized = String(role || "").toUpperCase();
  if (normalized === "OWNER") {
    return "secondary";
  }
  if (normalized === "ADMIN") {
    return "primary";
  }
  if (normalized === "MANAGER") {
    return "info";
  }
  return "default";
}

function isEmptyDetailValue(value) {
  return value === undefined || value === null || value === "";
}

function DetailField({ label, value, children, emphasis = "default", preserveWhitespace = false }) {
  const resolvedValue = isEmptyDetailValue(value) ? "-" : value;
  const isEmpty = !children && resolvedValue === "-";
  const color =
    emphasis === "critical" && !isEmpty
      ? "error.main"
      : isEmpty
        ? "text.disabled"
        : "text.primary";

  return (
    <Stack spacing={0.45} sx={{ minWidth: 0 }}>
      <Typography
        variant="caption"
        sx={{
          color: "text.secondary",
          fontWeight: 700,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
        }}
      >
        {label}
      </Typography>
      {children || (
        <Typography
          variant={emphasis === "strong" || emphasis === "critical" ? "subtitle1" : "body1"}
          fontWeight={emphasis === "strong" || emphasis === "critical" ? 700 : 500}
          color={color}
          sx={{
            wordBreak: "break-word",
            whiteSpace: preserveWhitespace ? "pre-wrap" : "normal",
          }}
        >
          {resolvedValue}
        </Typography>
      )}
    </Stack>
  );
}

function DetailSection({ title, description, children, sx = {} }) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 2, md: 2.5 },
        borderRadius: 3,
        height: "100%",
        backgroundColor: "background.paper",
        ...sx,
      }}
    >
      <Stack spacing={2}>
        <Box>
          <Typography variant="subtitle1" fontWeight={700}>
            {title}
          </Typography>
          {description ? (
            <Typography variant="body2" color="text.secondary">
              {description}
            </Typography>
          ) : null}
        </Box>
        {children}
      </Stack>
    </Paper>
  );
}

function SummaryMetric({ label, value, tone = "default" }) {
  const theme = useTheme();
  const toneStyles =
    tone === "critical"
      ? {
          backgroundColor:
            theme.palette.mode === "dark" ? "rgba(244, 67, 54, 0.16)" : "rgba(244, 67, 54, 0.08)",
          valueColor: "error.main",
        }
      : tone === "accent"
        ? {
            backgroundColor:
              theme.palette.mode === "dark" ? "rgba(25, 118, 210, 0.18)" : "rgba(25, 118, 210, 0.08)",
            valueColor: "primary.main",
          }
        : {
            backgroundColor:
              theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.05)" : "rgba(15, 23, 42, 0.03)",
            valueColor: "text.primary",
          };

  return (
    <Box
      sx={{
        p: 1.5,
        borderRadius: 2.5,
        border: "1px solid",
        borderColor: "divider",
        backgroundColor: toneStyles.backgroundColor,
        height: "100%",
      }}
    >
      <Stack spacing={0.5}>
        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          {label}
        </Typography>
        <Typography variant="subtitle1" fontWeight={700} color={toneStyles.valueColor} sx={{ wordBreak: "break-word" }}>
          {isEmptyDetailValue(value) ? "-" : value}
        </Typography>
      </Stack>
    </Box>
  );
}

function mapAdminToForm(admin) {
  return {
    fullName: admin?.fullName || "",
    email: admin?.email || "",
    phoneNumber: admin?.phoneNumber || "",
    whatsappNumber: admin?.whatsappNumber || "",
    role: admin?.role || "ADMIN",
    status: admin?.status || "ACTIVE",
    twoFactorEnabled: Boolean(admin?.twoFactorEnabled),
    photo: admin?.photo || "",
    notes: admin?.notes || "",
    password: "",
    confirmPassword: "",
  };
}

function buildAdminPayload(form, isEditing) {
  return {
    fullName: String(form.fullName || "").trim(),
    email: String(form.email || "").trim(),
    phoneNumber: String(form.phoneNumber || "").trim(),
    whatsappNumber: String(form.whatsappNumber || "").trim(),
    role: String(form.role || "").trim(),
    status: String(form.status || "").trim(),
    twoFactorEnabled: Boolean(form.twoFactorEnabled),
    photo: String(form.photo || "").trim(),
    notes: String(form.notes || "").trim(),
    ...(String(form.password || "").trim() || !isEditing ? { password: form.password } : {}),
  };
}

function validateAdminForm(form, isEditing) {
  const errors = {};
  const fullName = String(form.fullName || "").trim();
  const email = String(form.email || "").trim();
  const phoneDigits = String(form.phoneNumber || "").replace(/\D/g, "");
  const password = String(form.password || "");
  const confirmPassword = String(form.confirmPassword || "");

  if (!fullName) {
    errors.fullName = "Full name is required.";
  } else if (fullName.length < 2 || fullName.length > 120) {
    errors.fullName = "Full name must be between 2 and 120 characters.";
  }
  if (!email) {
    errors.email = "Email is required.";
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  if (!phoneDigits) {
    errors.phoneNumber = "Phone number is required.";
  } else if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    errors.phoneNumber = "Phone number must be between 7 and 15 digits.";
  }
  if (!String(form.role || "").trim()) {
    errors.role = "Role is required.";
  }
  if (!String(form.status || "").trim()) {
    errors.status = "Status is required.";
  }

  if (!isEditing) {
    if (!password) {
      errors.password = "Password is required.";
    } else if (password.length < 8 || password.length > 128) {
      errors.password = "Password must be between 8 and 128 characters.";
    }
    if (!confirmPassword) {
      errors.confirmPassword = "Confirm password is required.";
    } else if (password !== confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }
  } else if (password) {
    if (password.length < 8 || password.length > 128) {
      errors.password = "Password must be between 8 and 128 characters.";
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }
  }

  return errors;
}

function AdminFormDialog({
  open,
  onClose,
  onSubmit,
  form,
  setForm,
  errors,
  setErrors,
  isEditing,
  submitting,
  photoInputRef,
  onPhotoFileChange,
}) {
  const updateField = (name, value) => {
    setForm((prev) => {
      return { ...prev, [name]: value };
    });
    setErrors((prev) => {
      const keysToClear = name === "password" ? ["password", "confirmPassword"] : [name];
      if (!keysToClear.some((key) => prev[key])) {
        return prev;
      }
      const next = { ...prev };
      keysToClear.forEach((key) => delete next[key]);
      return next;
    });
  };

  return (
    <ResponsiveDialog open={open} onClose={submitting ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>{isEditing ? "Edit Admin" : "Add Admin"}</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2} mt={0}>
          <Grid item xs={12}>
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={2}
                alignItems={{ xs: "flex-start", sm: "center" }}
              >
                <Avatar
                  src={form.photo || undefined}
                  sx={{
                    width: 72,
                    height: 72,
                    bgcolor: "primary.main",
                    color: "primary.contrastText",
                    fontWeight: 700,
                    fontSize: "1.25rem",
                  }}
                >
                  {getAdminInitials(form.fullName)}
                </Avatar>
                <Stack spacing={0.6} sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography variant="subtitle1" fontWeight={700}>
                    Profile Photo
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Use a clear avatar so staff access reviews stay easy and auditable.
                  </Typography>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1} useFlexGap>
                    <Button variant="outlined" startIcon={<UploadFile />} onClick={() => photoInputRef.current?.click()}>
                      Upload Photo
                    </Button>
                    {form.photo ? (
                      <Button variant="text" color="inherit" onClick={() => updateField("photo", "")}>
                        Remove Photo
                      </Button>
                    ) : null}
                  </Stack>
                </Stack>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={onPhotoFileChange}
                />
              </Stack>
            </Paper>
          </Grid>
          <Grid item xs={12}>
            <Alert severity="info">Employee code is auto-generated by the backend.</Alert>
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              label="Full Name"
              value={form.fullName}
              onChange={(event) => updateField("fullName", event.target.value)}
              fullWidth
              required
              error={Boolean(errors.fullName)}
              helperText={errors.fullName || ""}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Email"
              type="email"
              value={form.email}
              onChange={(event) => updateField("email", event.target.value)}
              fullWidth
              required
              error={Boolean(errors.email)}
              helperText={errors.email || ""}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Phone Number"
              value={form.phoneNumber}
              onChange={(event) => updateField("phoneNumber", event.target.value)}
              fullWidth
              required
              error={Boolean(errors.phoneNumber)}
              helperText={errors.phoneNumber || ""}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="WhatsApp Number"
              value={form.whatsappNumber}
              onChange={(event) => updateField("whatsappNumber", event.target.value)}
              fullWidth
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <FormControl fullWidth error={Boolean(errors.role)}>
              <InputLabel>Role</InputLabel>
              <Select
                label="Role"
                value={form.role}
                onChange={(event) => updateField("role", event.target.value)}
              >
                {ADMIN_ROLE_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </Select>
              {errors.role ? <FormHelperText>{errors.role}</FormHelperText> : null}
            </FormControl>
          </Grid>
          <Grid item xs={12} md={6}>
            <FormControl fullWidth error={Boolean(errors.status)}>
              <InputLabel>Status</InputLabel>
              <Select
                label="Status"
                value={form.status}
                onChange={(event) => updateField("status", event.target.value)}
              >
                {ADMIN_STATUS_OPTIONS.map((option) => (
                  <MenuItem key={option} value={option}>
                    {formatLabel(option)}
                  </MenuItem>
                ))}
              </Select>
              {errors.status ? <FormHelperText>{errors.status}</FormHelperText> : null}
            </FormControl>
          </Grid>

          <Grid item xs={12}>
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Stack spacing={2}>
                <Box>
                  <Typography variant="subtitle1" fontWeight={700}>
                    Access Settings
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Permission mapping is postponed for a later phase. Only the basic admin account is created right now.
                  </Typography>
                </Box>

                <FormControlLabel
                  control={
                    <Switch
                      checked={form.twoFactorEnabled}
                      onChange={(event) => updateField("twoFactorEnabled", event.target.checked)}
                    />
                  }
                  label="Require two-factor authentication"
                />
              </Stack>
            </Paper>
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              label="Password"
              type="password"
              value={form.password}
              onChange={(event) => updateField("password", event.target.value)}
              fullWidth
              required={!isEditing}
              error={Boolean(errors.password)}
              helperText={errors.password || (isEditing ? "Leave blank to keep current password." : "Use 8 to 128 characters.")}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              label="Confirm Password"
              type="password"
              value={form.confirmPassword}
              onChange={(event) => updateField("confirmPassword", event.target.value)}
              fullWidth
              required={!isEditing || Boolean(form.password)}
              error={Boolean(errors.confirmPassword)}
              helperText={errors.confirmPassword || " "}
            />
          </Grid>

          <Grid item xs={12}>
            <TextField
              label="Notes"
              value={form.notes}
              onChange={(event) => updateField("notes", event.target.value)}
              fullWidth
              multiline
              minRows={3}
              placeholder="Operational notes, handover context, or restrictions."
            />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button variant="contained" onClick={onSubmit} disabled={submitting}>
          {submitting ? "Saving..." : isEditing ? "Update Admin" : "Create Admin"}
        </Button>
      </DialogActions>
    </ResponsiveDialog>
  );
}

function AdminDetailsDrawer({
  open,
  onClose,
  admin,
  loading,
  error,
  onEdit,
  onToggleStatus,
  actionBusy,
}) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const isActive = String(admin?.status || "").toUpperCase() === "ACTIVE";
  const drawerScrollbarSx =
    theme.palette.mode === "dark"
      ? {
          scrollbarWidth: "thin",
          scrollbarColor: "rgba(151, 163, 189, 0.42) rgba(255, 255, 255, 0.05)",
          "&::-webkit-scrollbar": {
            width: 10,
            height: 10,
          },
          "&::-webkit-scrollbar-track": {
            backgroundColor: "rgba(255, 255, 255, 0.05)",
            borderRadius: 999,
          },
          "&::-webkit-scrollbar-thumb": {
            backgroundColor: "rgba(151, 163, 189, 0.42)",
            borderRadius: 999,
            border: "2px solid rgba(29, 39, 56, 0.92)",
          },
          "&::-webkit-scrollbar-thumb:hover": {
            backgroundColor: "rgba(192, 202, 229, 0.52)",
          },
        }
      : {
          scrollbarWidth: "thin",
          scrollbarColor: "rgba(122, 102, 255, 0.28) rgba(122, 102, 255, 0.08)",
          "&::-webkit-scrollbar": {
            width: 10,
            height: 10,
          },
          "&::-webkit-scrollbar-track": {
            backgroundColor: "rgba(122, 102, 255, 0.08)",
            borderRadius: 999,
          },
          "&::-webkit-scrollbar-thumb": {
            backgroundColor: "rgba(122, 102, 255, 0.28)",
            borderRadius: 999,
            border: "2px solid rgba(244, 246, 255, 0.98)",
          },
          "&::-webkit-scrollbar-thumb:hover": {
            backgroundColor: "rgba(122, 102, 255, 0.42)",
          },
        };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: "100%", md: 1320 },
          maxWidth: "100vw",
          display: "flex",
          flexDirection: "column",
          height: "100%",
          overflow: "hidden",
        },
      }}
    >
      <DialogTitle sx={{ pb: 1 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
          <Stack spacing={0.25}>
            <Typography variant="h6" fontWeight={700}>
              Admin Details
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Identity, access level, and account status.
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1}>
            {admin ? (
              <Button variant="outlined" startIcon={<Edit />} onClick={() => onEdit(admin)}>
                Edit
              </Button>
            ) : null}
            <Button onClick={onClose}>Close</Button>
          </Stack>
        </Stack>
      </DialogTitle>
      <DialogContent
        dividers
        sx={{
          ...drawerScrollbarSx,
          display: "flex",
          flexDirection: "column",
          flex: 1,
          overflowY: { xs: "auto", md: "hidden" },
          pb: isMobile ? 10 : 3,
          minHeight: 0,
        }}
      >
        {!admin && !loading && !error ? (
          <Typography color="text.secondary">No details available.</Typography>
        ) : loading ? (
          <Typography color="text.secondary">Loading admin details...</Typography>
        ) : error ? (
          <Alert severity="error">{error}</Alert>
        ) : (
          <Stack spacing={2.5} sx={{ flex: { md: 1 }, minHeight: 0 }}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", md: "320px minmax(0, 1fr)" },
                gap: 3,
                alignItems: "start",
                height: { xs: "auto", md: "100%" },
                minHeight: { xs: "auto", md: 0 },
                flex: { md: 1 },
                overflow: { xs: "visible", md: "hidden" },
              }}
            >
              <Stack
                spacing={2}
                sx={{
                  minWidth: 0,
                  position: { md: "sticky" },
                  top: { md: 0 },
                  alignSelf: "start",
                }}
              >
                <Paper
                  variant="outlined"
                  sx={{
                    p: { xs: 2, md: 2.5 },
                    borderRadius: 4,
                    background:
                      theme.palette.mode === "dark"
                        ? "linear-gradient(140deg, rgba(25, 118, 210, 0.18), rgba(21, 101, 192, 0.1) 42%, rgba(18, 18, 18, 0.96))"
                        : "linear-gradient(140deg, rgba(25, 118, 210, 0.08), rgba(46, 125, 50, 0.05) 44%, rgba(255, 255, 255, 0.98))",
                  }}
                >
                  <Stack spacing={2.5}>
                    <Stack spacing={2}>
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Avatar
                          src={admin.photo || undefined}
                          sx={{
                            width: { xs: 56, md: 64 },
                            height: { xs: 56, md: 64 },
                            bgcolor: "primary.main",
                            color: "primary.contrastText",
                            fontWeight: 700,
                          }}
                        >
                          {getAdminInitials(admin.fullName)}
                        </Avatar>
                        <Stack spacing={0.5} sx={{ minWidth: 0 }}>
                          <Typography variant={isMobile ? "h5" : "h4"} fontWeight={800}>
                            {admin.fullName || "-"}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            {admin.email || admin.phoneNumber || "-"}
                          </Typography>
                          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                            <Chip size="small" label={formatLabel(admin.status)} color={getAdminStatusColor(admin.status)} />
                            <Chip size="small" label={formatLabel(admin.role)} color={getAdminRoleColor(admin.role)} variant="outlined" />
                          </Stack>
                        </Stack>
                      </Stack>
                    </Stack>

                    <Grid container spacing={1.5}>
                      <Grid item xs={12} sm={6} md={12}>
                        <SummaryMetric label="Role" value={formatLabel(admin.role)} tone="accent" />
                      </Grid>
                      <Grid item xs={12} sm={6} md={12}>
                        <SummaryMetric label="Status" value={formatLabel(admin.status)} />
                      </Grid>
                      <Grid item xs={12} sm={6} md={12}>
                        <SummaryMetric
                          label="2FA"
                          value={admin.twoFactorEnabled ? "Required" : "Not Required"}
                          tone={admin.twoFactorEnabled ? "accent" : "default"}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6} md={12}>
                        <SummaryMetric label="Last Login" value={formatDate(admin.lastLoginAt)} />
                      </Grid>
                    </Grid>
                  </Stack>
                </Paper>

                <Paper variant="outlined" sx={{ p: { xs: 2, md: 2.25 }, borderRadius: 3 }}>
                  <Stack spacing={1.5}>
                    <Button
                      variant={isActive ? "outlined" : "contained"}
                      color={isActive ? "error" : "success"}
                      startIcon={isActive ? <PersonOff /> : <CheckCircleOutline />}
                      disabled={actionBusy}
                      onClick={() => onToggleStatus(admin)}
                    >
                      {actionBusy ? "Updating..." : isActive ? "Deactivate Admin" : "Activate Admin"}
                    </Button>
                    <Button variant="outlined" startIcon={<Edit />} onClick={() => onEdit(admin)}>
                      Edit Admin
                    </Button>
                  </Stack>
                </Paper>
              </Stack>

              <Stack
                spacing={2}
                sx={{
                  ...drawerScrollbarSx,
                  minWidth: 0,
                  minHeight: { xs: "auto", md: 0 },
                  height: { xs: "auto", md: "100%" },
                  overflowY: { xs: "visible", md: "auto" },
                  overflowX: "hidden",
                  scrollbarGutter: { md: "stable" },
                  pb: { xs: 2, md: 10 },
                  pr: { xs: 0, md: 2 },
                }}
              >
                <Grid container spacing={2} sx={{ m: 0, width: "100%" }}>
                  <Grid item xs={12}>
                    <DetailSection title="Access Info" description="Role assignment and account security.">
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6}>
                          <DetailField label="Role" value={formatLabel(admin.role)} />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <DetailField
                            label="Status"
                            children={<Chip size="small" label={formatLabel(admin.status)} color={getAdminStatusColor(admin.status)} />}
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <DetailField label="Employee Code" value={admin.employeeCode} />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <DetailField label="2FA" value={admin.twoFactorEnabled ? "Required" : "Not Required"} />
                        </Grid>
                      </Grid>
                    </DetailSection>
                  </Grid>
                  <Grid item xs={12}>
                    <DetailSection title="Contact / Identity" description="Reachability and assigned staff identity.">
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6} md={3}>
                          <DetailField label="Email" value={admin.email} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                          <DetailField label="Phone" value={admin.phoneNumber} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                          <DetailField label="WhatsApp Number" value={admin.whatsappNumber} />
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                          <DetailField label="Last Login" value={formatDate(admin.lastLoginAt)} />
                        </Grid>
                        <Grid item xs={12}>
                          <DetailField label="Notes" value={admin.notes} preserveWhitespace />
                        </Grid>
                      </Grid>
                    </DetailSection>
                  </Grid>
                  <Grid item xs={12}>
                    <DetailSection title="System Info" description="Backend record timestamps for audit visibility.">
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6}>
                          <DetailField label="Created At" value={formatDate(admin.createdAt)} />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <DetailField label="Updated At" value={formatDate(admin.updatedAt)} />
                        </Grid>
                      </Grid>
                    </DetailSection>
                  </Grid>
                </Grid>
              </Stack>
            </Box>
          </Stack>
        )}
      </DialogContent>
    </Drawer>
  );
}

function AdminsPage() {
  const theme = useTheme();
  const photoInputRef = useRef(null);
  const [searchInput, setSearchInput] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingAdminId, setEditingAdminId] = useState("");
  const [form, setForm] = useState(createDefaultAdminForm);
  const [formErrors, setFormErrors] = useState({});
  const [formBusy, setFormBusy] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailAdmin, setDetailAdmin] = useState(null);
  const [rowActionBusyId, setRowActionBusyId] = useState("");
  const [snackbar, setSnackbar] = useState({ open: false, severity: "success", message: "" });

  const {
    query,
    rows,
    total,
    loading,
    error,
    setSearch,
    setPage,
    setLimit,
    setFilter,
    toggleSort,
    reload,
  } = useServerTable(getAdmins, {
    initialQuery: {
      sortBy: "createdAt",
      sortOrder: "desc",
      filters: {
        status: "",
        role: "",
      },
    },
  });

  useEffect(() => {
    const timeout = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(timeout);
  }, [searchInput, setSearch]);

  const showSnackbar = useCallback((severity, message) => {
    setSnackbar({
      open: true,
      severity,
      message,
    });
  }, []);

  const resetFormState = useCallback(() => {
    setForm(createDefaultAdminForm());
    setFormErrors({});
    setEditingAdminId("");
  }, []);

  const loadAdmin = useCallback(async (adminId) => {
    return await getAdminById(adminId);
  }, []);

  const handleCloseSnackbar = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  const handleCloseForm = () => {
    if (formBusy) {
      return;
    }
    setFormOpen(false);
    resetFormState();
  };

  const handleCloseDetail = () => {
    setDetailOpen(false);
    setDetailAdmin(null);
    setDetailError("");
  };

  const handleOpenCreate = () => {
    resetFormState();
    setFormOpen(true);
  };

  const handleOpenEdit = useCallback(
    async (adminId) => {
      try {
        setFormBusy(true);
        const admin = await loadAdmin(adminId);
        setEditingAdminId(admin.id);
        setForm(mapAdminToForm(admin));
        setFormErrors({});
        setFormOpen(true);
      } catch (err) {
        showSnackbar("error", normalizeApiError(err, "Unable to load admin"));
      } finally {
        setFormBusy(false);
      }
    },
    [loadAdmin, showSnackbar]
  );

  const handleEditFromDetail = useCallback(
    async (admin) => {
      handleCloseDetail();
      await handleOpenEdit(admin.id);
    },
    [handleOpenEdit]
  );

  const handleOpenDetail = useCallback(
    async (adminId) => {
      setDetailOpen(true);
      setDetailLoading(true);
      setDetailError("");
      try {
        const admin = await loadAdmin(adminId);
        setDetailAdmin(admin);
      } catch (err) {
        setDetailAdmin(null);
        setDetailError(normalizeApiError(err, "Unable to load admin details"));
      } finally {
        setDetailLoading(false);
      }
    },
    [loadAdmin]
  );

  const handlePhotoFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Unable to read selected image"));
        reader.readAsDataURL(file);
      });

      setForm((prev) => ({ ...prev, photo: dataUrl }));
    } catch (err) {
      showSnackbar("error", normalizeApiError(err, "Unable to load profile photo"));
    } finally {
      event.target.value = "";
    }
  };

  const handleSubmit = async () => {
    const isEditing = Boolean(editingAdminId);
    const validation = validateAdminForm(form, isEditing);
    setFormErrors(validation);
    if (Object.keys(validation).length) {
      return;
    }

    setFormBusy(true);
    try {
      const payload = buildAdminPayload(form, isEditing);
      const savedAdmin = isEditing
        ? await updateAdmin(editingAdminId, payload)
        : await createAdmin(payload);

      if (detailAdmin?.id === savedAdmin.id) {
        setDetailAdmin(savedAdmin);
      }

      setFormOpen(false);
      resetFormState();
      reload();
      showSnackbar("success", `Admin ${isEditing ? "updated" : "created"} successfully.`);
    } catch (err) {
      showSnackbar("error", normalizeApiError(err, `Unable to ${isEditing ? "update" : "create"} admin`));
    } finally {
      setFormBusy(false);
    }
  };

  const handleToggleStatus = useCallback(
    async (admin) => {
      const currentStatus = String(admin?.status || "").toUpperCase();
      const nextStatus = currentStatus === "ACTIVE" ? "INACTIVE" : "ACTIVE";

      setRowActionBusyId(admin.id);
      try {
        const updatedAdmin = await updateAdminStatus(admin.id, nextStatus);
        if (detailAdmin?.id === admin.id) {
          setDetailAdmin(updatedAdmin);
        }
        reload();
        showSnackbar(
          "success",
          `Admin ${nextStatus === "ACTIVE" ? "activated" : "deactivated"} successfully.`
        );
      } catch (err) {
        showSnackbar("error", normalizeApiError(err, "Unable to update admin status"));
      } finally {
        setRowActionBusyId("");
      }
    },
    [detailAdmin?.id, reload, showSnackbar]
  );

  const columns = useMemo(
    () => [
      {
        id: "fullName",
        label: "Admin",
        sortable: true,
        minWidth: 280,
        render: (_, row) => (
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Avatar
              src={row.photo || undefined}
              sx={{
                width: 36,
                height: 36,
                bgcolor: "primary.main",
                color: "primary.contrastText",
                fontWeight: 700,
              }}
            >
              {getAdminInitials(row.fullName)}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography fontWeight={700} noWrap>
                {row.fullName || "-"}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {row.email || "-"}
              </Typography>
            </Box>
          </Stack>
        ),
      },
      {
        id: "role",
        label: "Role",
        sortable: true,
        minWidth: 140,
        render: (value) => (
          <Chip size="small" label={formatLabel(value)} color={getAdminRoleColor(value)} variant="outlined" />
        ),
      },
      {
        id: "phoneNumber",
        label: "Phone",
        minWidth: 150,
        render: (value, row) => value || row.whatsappNumber || "-",
      },
      {
        id: "status",
        label: "Status",
        sortable: true,
        minWidth: 120,
        render: (value) => (
          <Chip size="small" label={formatLabel(value)} color={getAdminStatusColor(value)} />
        ),
      },
      {
        id: "actions",
        label: "Actions",
        minWidth: 120,
        render: (_, row) => (
          <Stack direction="row" spacing={0.5}>
            <IconButton size="small" onClick={() => handleOpenDetail(row.id)} title="View admin">
              <RemoveRedEye fontSize="small" />
            </IconButton>
            <IconButton size="small" onClick={() => handleOpenEdit(row.id)} title="Edit admin">
              <Edit fontSize="small" />
            </IconButton>
          </Stack>
        ),
      },
    ],
    [handleOpenDetail, handleOpenEdit]
  );

  const renderMobileAdminCard = useCallback(
    (row) => (
      <Paper
        variant="outlined"
        onClick={() => handleOpenDetail(row.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            handleOpenDetail(row.id);
          }
        }}
        sx={{
          px: 1.35,
          py: 1.1,
          cursor: "pointer",
          transition:
            "transform 220ms ease, box-shadow 220ms ease, border-color 220ms ease, background-color 220ms ease",
          "&:hover": {
            transform: "translateY(-2px)",
            boxShadow:
              theme.palette.mode === "dark"
                ? "0 12px 22px rgba(4, 8, 18, 0.45)"
                : "0 16px 26px rgba(65, 58, 126, 0.14)",
            borderColor:
              theme.palette.mode === "dark" ? "rgba(167,179,205,0.2)" : "rgba(122,102,255,0.44)",
            backgroundColor: theme.palette.mode === "dark" ? "rgba(20,26,38,0.9)" : "#ffffff",
          },
          "&:active": {
            transform: "translateY(0px)",
          },
        }}
      >
        <Stack direction="row" spacing={1.1} alignItems="center">
          <Avatar
            src={row.photo || undefined}
            sx={{
              width: 34,
              height: 34,
              bgcolor: row.status === "ACTIVE" ? "primary.light" : "grey.500",
              color: "#fff",
              fontSize: "0.78rem",
              fontWeight: 700,
            }}
          >
            {getAdminInitials(row.fullName)}
          </Avatar>
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
              <Typography
                variant="subtitle1"
                fontWeight={700}
                noWrap
                sx={{ maxWidth: "100%", lineHeight: 1.15 }}
              >
                {row.fullName || "-"}
              </Typography>
              <Chip
                size="small"
                label={formatLabel(row.status)}
                color={getAdminStatusColor(row.status)}
                variant="filled"
                sx={{ height: 23, "& .MuiChip-label": { px: 1.1, fontSize: "0.64rem" } }}
              />
            </Stack>
            <Typography variant="caption" color="text.secondary" noWrap>
              {`${row.email || "-"} | ${formatLabel(row.role)}`}
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center" mt={0.45} flexWrap="wrap">
              <Typography variant="caption" color="text.secondary">
                {row.phoneNumber || "-"}
              </Typography>
            </Stack>
          </Box>
        </Stack>
      </Paper>
    ),
    [handleOpenDetail, theme.palette.mode]
  );

  return (
    <>
      <PageHeader
        title="Admins"
        subtitle="Manage gym sub-admin accounts, operational roles, and account status."
        actions={
          <Button variant="contained" startIcon={<Add />} onClick={handleOpenCreate}>
            Add Admin
          </Button>
        }
      />

      <Stack spacing={2}>
        {error ? <Alert severity="error">{error}</Alert> : null}

        <Paper sx={{ p: 2 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} md={5}>
              <TextField
                fullWidth
                label="Search by name, email, phone"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={query.filters.status || ""}
                  label="Status"
                  onChange={(event) => setFilter("status", event.target.value)}
                >
                  <MenuItem value="">All</MenuItem>
                  {ADMIN_STATUS_OPTIONS.map((status) => (
                    <MenuItem key={status} value={status}>
                      {formatLabel(status)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={4}>
              <FormControl fullWidth>
                <InputLabel>Role</InputLabel>
                <Select
                  value={query.filters.role || ""}
                  label="Role"
                  onChange={(event) => setFilter("role", event.target.value)}
                >
                  <MenuItem value="">All</MenuItem>
                  {ADMIN_ROLE_OPTIONS.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </Paper>

        <ServerTable
          columns={columns}
          rows={rows}
          loading={loading}
          page={query.page}
          rowsPerPage={query.limit}
          total={total}
          sortBy={query.sortBy}
          sortOrder={query.sortOrder}
          onPageChange={setPage}
          onRowsPerPageChange={setLimit}
          onSortChange={toggleSort}
          emptyMessage="No admins found."
          mobileCardRenderer={renderMobileAdminCard}
        />
      </Stack>

      <AdminFormDialog
        open={formOpen}
        onClose={handleCloseForm}
        onSubmit={handleSubmit}
        form={form}
        setForm={setForm}
        errors={formErrors}
        setErrors={setFormErrors}
        isEditing={Boolean(editingAdminId)}
        submitting={formBusy}
        photoInputRef={photoInputRef}
        onPhotoFileChange={handlePhotoFileChange}
      />

      <AdminDetailsDrawer
        open={detailOpen}
        onClose={handleCloseDetail}
        admin={detailAdmin}
        loading={detailLoading}
        error={detailError}
        onEdit={handleEditFromDetail}
        onToggleStatus={handleToggleStatus}
        actionBusy={Boolean(detailAdmin?.id) && rowActionBusyId === detailAdmin.id}
      />

      <Snackbar
        open={snackbar.open}
        autoHideDuration={3500}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        sx={{ zIndex: (muiTheme) => muiTheme.zIndex.modal + 20, mt: 1 }}
      >
        <Alert severity={snackbar.severity} onClose={handleCloseSnackbar} variant="filled" sx={{ width: "100%" }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </>
  );
}

export default AdminsPage;

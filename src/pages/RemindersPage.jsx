import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Chip,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  TextField,
} from "@mui/material";
import { WhatsApp } from "@mui/icons-material";
import PageHeader from "../components/common/PageHeader";
import ServerTable from "../components/common/ServerTable";
import useServerTable from "../hooks/useServerTable";
import { getReminders, sendWhatsAppReminder } from "../api/services/reminderService";
import { normalizeApiError } from "../api/helpers";
import { formatDate, toWhatsAppLink } from "../utils/format";

const REMINDER_TYPES = [
  "PENDING_PAYMENT",
  "OVERDUE_PAYMENT",
  "INACTIVE_MEMBER",
];

const REMINDER_TYPE_LABELS = {
  PENDING_PAYMENT: "Pending Payment",
  OVERDUE_PAYMENT: "Overdue Payment",
  INACTIVE_MEMBER: "Inactive Member",
};

function getReminderTypeLabel(value) {
  return REMINDER_TYPE_LABELS[value] || value || "-";
}

function RemindersPage() {
  const [searchInput, setSearchInput] = useState("");
  const [pageError, setPageError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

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
  } = useServerTable(getReminders, {
    initialQuery: {
      sortBy: "createdAt",
      sortOrder: "desc",
      filters: { reminderType: "" },
    },
  });

  useEffect(() => {
    const timeout = setTimeout(() => setSearch(searchInput), 350);
    return () => clearTimeout(timeout);
  }, [searchInput, setSearch]);

  const handleWhatsApp = async (row) => {
    setPageError("");
    setSuccessMessage("");
    const phone = row.whatsappNumber || row.phoneNumber || row.phone;
    const message =
      row.message ||
      `Hello ${row.clientName || ""}, this is a reminder from your gym regarding ${row.reminderType || "your membership"}.`;

    try {
      const response = await sendWhatsAppReminder({
        reminderId: row.id,
        clientId: row.clientId,
        reminderType: row.reminderType,
      });
      const backendUrl = response?.url;
      if (backendUrl) {
        window.open(backendUrl, "_blank", "noopener,noreferrer");
        setSuccessMessage("Opened WhatsApp reminder URL.");
        return;
      }
      if (!phone) {
        setSuccessMessage("WhatsApp reminder marked as sent.");
        return;
      }
      const link = toWhatsAppLink(phone, message);
      window.open(link, "_blank", "noopener,noreferrer");
      setSuccessMessage("Opened WhatsApp Web fallback.");
    } catch (err) {
      if (!phone) {
        setPageError(normalizeApiError(err, "Unable to send reminder and no WhatsApp number available"));
        return;
      }
      const link = toWhatsAppLink(phone, message);
      window.open(link, "_blank", "noopener,noreferrer");
      setSuccessMessage("Opened WhatsApp Web fallback.");
    }
  };

  const columns = [
      {
        id: "clientName",
        label: "Client",
        minWidth: 180,
        sortable: true,
        render: (_, row) => row.clientName || row.client?.fullName || "-",
      },
      {
        id: "phoneNumber",
        label: "Phone",
        minWidth: 140,
        render: (_, row) => row.whatsappNumber || row.phoneNumber || "-",
      },
      {
        id: "reminderType",
        label: "Reminder Type",
        minWidth: 170,
        sortable: true,
        render: (value) => {
          const color =
            value === "OVERDUE_PAYMENT"
              ? "error"
              : value === "PENDING_PAYMENT" || value === "GRACE_MEMBERSHIP"
                ? "warning"
                : value === "EXPIRED_MEMBERSHIP" || value === "DORMANT_ATTENDANCE"
                  ? "error"
                : "default";
          return <Chip size="small" label={getReminderTypeLabel(value)} color={color} />;
        },
      },
      {
        id: "dueDate",
        label: "Due / Last Activity",
        minWidth: 160,
        sortable: true,
        render: (value, row) => formatDate(value || row.lastAttendanceDate),
      },
      {
        id: "message",
        label: "Message",
        minWidth: 300,
        render: (value) => value || "-",
      },
      {
        id: "actions",
        label: "Actions",
        minWidth: 160,
        render: (_, row) => (
          <Button
            size="small"
            variant="contained"
            startIcon={<WhatsApp />}
            onClick={() => handleWhatsApp(row)}
          >
            Send WhatsApp
          </Button>
        ),
      },
    ];

  return (
    <>
      <PageHeader
        title="Reminders"
        subtitle="Manage payment, membership, and attendance follow-ups."
        actions={
          <Button variant="outlined" onClick={reload}>
            Refresh
          </Button>
        }
      />
      <Stack spacing={2}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        <Paper sx={{ p: 2 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} md={7}>
              <TextField
                label="Search reminders"
                fullWidth
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </Grid>
            <Grid item xs={12} md={5}>
              <FormControl fullWidth>
                <InputLabel>Reminder Type</InputLabel>
                <Select
                  value={query.filters.reminderType || ""}
                  label="Reminder Type"
                  onChange={(event) => setFilter("reminderType", event.target.value)}
                >
                  <MenuItem value="">All</MenuItem>
                  {REMINDER_TYPES.map((type) => (
                    <MenuItem key={type} value={type}>
                      {getReminderTypeLabel(type)}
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
          emptyMessage="No reminders found."
        />
      </Stack>
      <Snackbar
        open={Boolean(pageError)}
        autoHideDuration={5000}
        onClose={() => setPageError("")}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        sx={{ zIndex: (theme) => theme.zIndex.modal + 20, mt: 1 }}
      >
        <Alert
          onClose={() => setPageError("")}
          severity="error"
          variant="filled"
          sx={{ width: "100%" }}
        >
          {pageError}
        </Alert>
      </Snackbar>
      <Snackbar
        open={Boolean(successMessage)}
        autoHideDuration={3500}
        onClose={() => setSuccessMessage("")}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        sx={{ zIndex: (theme) => theme.zIndex.modal + 20, mt: 1 }}
      >
        <Alert
          onClose={() => setSuccessMessage("")}
          severity="success"
          variant="filled"
          sx={{ width: "100%" }}
        >
          {successMessage}
        </Alert>
      </Snackbar>
    </>
  );
}

export default RemindersPage;

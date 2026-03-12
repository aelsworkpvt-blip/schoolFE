import {
  Box,
  Card,
  CardContent,
  CircularProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";

function ServerTable({
  columns,
  rows,
  loading,
  page,
  rowsPerPage,
  total,
  sortBy,
  sortOrder,
  onPageChange,
  onRowsPerPageChange,
  onSortChange,
  emptyMessage = "No records found",
  mobileCardRenderer = null,
}) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const isDarkMode = theme.palette.mode === "dark";
  const mobileRowsPerPageOptions = [5, 10, 25];
  const desktopRowsPerPageOptions = [10, 25, 50];

  if (
    Number.isFinite(Number(rowsPerPage)) &&
    Number(rowsPerPage) > 0 &&
    !mobileRowsPerPageOptions.includes(Number(rowsPerPage))
  ) {
    mobileRowsPerPageOptions.push(Number(rowsPerPage));
    mobileRowsPerPageOptions.sort((a, b) => a - b);
  }

  if (
    Number.isFinite(Number(rowsPerPage)) &&
    Number(rowsPerPage) > 0 &&
    !desktopRowsPerPageOptions.includes(Number(rowsPerPage))
  ) {
    desktopRowsPerPageOptions.push(Number(rowsPerPage));
    desktopRowsPerPageOptions.sort((a, b) => a - b);
  }

  if (isMobile) {
    return (
      <Paper sx={isDarkMode ? { backgroundColor: "rgba(31,43,62,0.95)" } : undefined}>
        {loading ? (
          <Box display="flex" justifyContent="center" py={4}>
            <CircularProgress size={24} />
          </Box>
        ) : rows.length ? (
          <Stack spacing={1} p={1.5}>
            {rows.map((row, index) => {
              if (mobileCardRenderer) {
                return (
                  <Box key={row.id || index}>
                    {mobileCardRenderer(row, index)}
                  </Box>
                );
              }
              return (
                <Card key={row.id || index}>
                  <CardContent sx={{ "&:last-child": { pb: 2 } }}>
                    <Stack spacing={1}>
                      {columns.map((column) => {
                        if (column.hideOnMobile) {
                          return null;
                        }
                        const value = row[column.id];
                        const rendered = column.render ? column.render(value, row) : value ?? "-";
                        const isActionColumn = column.id === "actions";

                        return (
                          <Box key={column.id}>
                            <Stack
                              direction={isActionColumn ? "column" : "row"}
                              justifyContent="space-between"
                              alignItems={isActionColumn ? "stretch" : "center"}
                              spacing={1}
                            >
                              <Typography variant="caption" color="text.secondary" fontWeight={600}>
                                {column.mobileLabel || column.label}
                              </Typography>
                              <Box
                                sx={{
                                  textAlign: isActionColumn ? "left" : "right",
                                  "& .MuiButton-root": {
                                    whiteSpace: "nowrap",
                                  },
                                  ...(isActionColumn
                                    ? {
                                        "& .MuiStack-root": {
                                          flexWrap: "wrap",
                                        },
                                      }
                                    : {}),
                                }}
                              >
                                {rendered}
                              </Box>
                            </Stack>
                          </Box>
                        );
                      })}
                    </Stack>
                  </CardContent>
                </Card>
              );
            })}
          </Stack>
        ) : (
          <Typography textAlign="center" color="text.secondary" py={4}>
            {emptyMessage}
          </Typography>
        )}
        <TablePagination
          component="div"
          rowsPerPageOptions={mobileRowsPerPageOptions}
          count={total}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={(_, nextPage) => onPageChange(nextPage)}
          onRowsPerPageChange={onRowsPerPageChange}
          sx={{
            border: "none",
            borderTop: "none",
            borderBottom: "none",
          }}
        />
      </Paper>
    );
  }

  return (
    <Paper sx={isDarkMode ? { backgroundColor: "rgba(31,43,62,0.95)" } : undefined}>
      <TableContainer
        sx={{
          overflowX: "auto",
          ...(isDarkMode
            ? {
                backgroundColor: "rgba(28,39,56,0.92)",
              }
            : {}),
        }}
      >
        <Table size="small">
          <TableHead>
            <TableRow>
              {columns.map((column) => (
                <TableCell key={column.id} align={column.align || "left"} sx={{ minWidth: column.minWidth }}>
                  {column.sortable ? (
                    <TableSortLabel
                      active={sortBy === column.id}
                      direction={sortBy === column.id ? sortOrder : "asc"}
                      onClick={() => onSortChange(column.id)}
                    >
                      {column.label}
                    </TableSortLabel>
                  ) : (
                    column.label
                  )}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={columns.length}>
                  <Box display="flex" justifyContent="center" py={4}>
                    <CircularProgress size={24} />
                  </Box>
                </TableCell>
              </TableRow>
            ) : rows.length ? (
              rows.map((row, index) => (
                <TableRow
                  hover
                  key={row.id || index}
                  sx={
                    isDarkMode
                      ? {
                          "&:hover": {
                            backgroundColor: "rgba(255,255,255,0.055)",
                          },
                        }
                      : undefined
                  }
                >
                  {columns.map((column) => {
                    const value = row[column.id];
                    return (
                      <TableCell key={column.id} align={column.align || "left"}>
                        {column.render ? column.render(value, row) : value ?? "-"}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length}>
                  <Typography textAlign="center" color="text.secondary" py={4}>
                    {emptyMessage}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        component="div"
        rowsPerPageOptions={desktopRowsPerPageOptions}
        count={total}
        rowsPerPage={rowsPerPage}
        page={page}
        onPageChange={(_, nextPage) => onPageChange(nextPage)}
        onRowsPerPageChange={onRowsPerPageChange}
        sx={{
          border: "none",
          borderTop: "none",
          borderBottom: "none",
        }}
      />
    </Paper>
  );
}

export default ServerTable;

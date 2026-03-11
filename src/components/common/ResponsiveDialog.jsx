import { Dialog, useMediaQuery, useTheme } from "@mui/material";

function ResponsiveDialog({
  fullScreenOnMobile = true,
  fullScreen,
  PaperProps,
  BackdropProps,
  ...props
}) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const resolvedFullScreen = fullScreenOnMobile ? isMobile : fullScreen;

  return (
    <Dialog
      fullScreen={resolvedFullScreen}
      PaperProps={{
        ...PaperProps,
        sx: [
          {
            backgroundColor: theme.palette.background.paper,
            backgroundImage: "none",
            opacity: 1,
          },
          ...(Array.isArray(PaperProps?.sx) ? PaperProps.sx : [PaperProps?.sx]),
        ],
      }}
      BackdropProps={{
        ...BackdropProps,
        sx: [
          {
            backgroundColor:
              theme.palette.mode === "dark"
                ? "rgba(6, 10, 20, 0.74)"
                : "rgba(27, 33, 58, 0.38)",
          },
          ...(Array.isArray(BackdropProps?.sx) ? BackdropProps.sx : [BackdropProps?.sx]),
        ],
      }}
      {...props}
    />
  );
}

export default ResponsiveDialog;

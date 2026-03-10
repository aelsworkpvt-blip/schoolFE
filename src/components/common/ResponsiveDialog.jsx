import { Dialog, useMediaQuery, useTheme } from "@mui/material";

function ResponsiveDialog({ fullScreenOnMobile = true, fullScreen, ...props }) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const resolvedFullScreen = fullScreenOnMobile ? isMobile : fullScreen;

  return <Dialog fullScreen={resolvedFullScreen} {...props} />;
}

export default ResponsiveDialog;


import { createTheme } from "@mui/material/styles";

export function createAppTheme(mode = "light") {
  const isDark = mode === "dark";

  return createTheme({
    palette: {
      mode,
      primary: {
        main: isDark ? "#9b8cff" : "#7a66ff",
        dark: isDark ? "#7b6ae6" : "#6350e8",
        light: isDark ? "#c0b7ff" : "#9c8dff",
      },
      secondary: {
        main: isDark ? "#5da8ff" : "#52c7ff",
      },
      background: {
        default: isDark ? "#0f131b" : "#f4f6ff",
        paper: isDark ? "#1d2738" : "#ffffff",
      },
      text: {
        primary: isDark ? "#eef2ff" : "#1d2242",
        secondary: isDark ? "#97a3bd" : "#6b7290",
      },
      success: {
        main: "#0ea66f",
      },
      warning: {
        main: "#cf7d1b",
      },
      error: {
        main: "#d34362",
      },
    },
    typography: {
      fontFamily: '"Plus Jakarta Sans", "Poppins", "Manrope", "Segoe UI", sans-serif',
      h4: {
        fontWeight: 700,
        letterSpacing: "-0.02em",
      },
      h5: {
        fontWeight: 700,
        letterSpacing: "-0.02em",
      },
      h6: {
        fontWeight: 700,
        letterSpacing: "-0.01em",
      },
      subtitle1: {
        fontWeight: 600,
      },
      button: {
        fontWeight: 600,
        textTransform: "none",
        letterSpacing: "0.01em",
      },
    },
    shape: {
      borderRadius: 14,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          "*": {
            scrollbarWidth: "thin",
            scrollbarColor: isDark
              ? "rgba(151, 163, 189, 0.42) rgba(255, 255, 255, 0.05)"
              : "rgba(122, 102, 255, 0.28) rgba(122, 102, 255, 0.08)",
          },
          "*::-webkit-scrollbar": {
            width: 10,
            height: 10,
          },
          "*::-webkit-scrollbar-track": {
            backgroundColor: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(122, 102, 255, 0.08)",
            borderRadius: 999,
          },
          "*::-webkit-scrollbar-thumb": {
            backgroundColor: isDark ? "rgba(151, 163, 189, 0.42)" : "rgba(122, 102, 255, 0.28)",
            borderRadius: 999,
            border: isDark
              ? "2px solid rgba(29, 39, 56, 0.92)"
              : "2px solid rgba(244, 246, 255, 0.98)",
          },
          "*::-webkit-scrollbar-thumb:hover": {
            backgroundColor: isDark ? "rgba(192, 202, 229, 0.52)" : "rgba(122, 102, 255, 0.42)",
          },
          body: {
            minHeight: "100vh",
            background: isDark
              ? "radial-gradient(circle at 8% 5%, rgba(120,102,255,0.1), rgba(15,19,27,0.96) 34%), linear-gradient(160deg, #0f131b 0%, #131927 56%, #0f131b 100%)"
              : "radial-gradient(circle at 8% 6%, rgba(122,102,255,0.16), rgba(241,244,255,0.95) 36%), linear-gradient(160deg, #f5f7ff 0%, #eef2ff 54%, #f4f7ff 100%)",
          },
          "#root": {
            minHeight: "100vh",
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundColor: isDark ? "rgba(29, 39, 56, 0.94)" : "#ffffff",
            boxShadow: isDark
              ? "0 10px 26px rgba(3, 8, 18, 0.44)"
              : "0 10px 28px rgba(56, 48, 116, 0.08)",
            borderRadius: 16,
            backgroundImage: "none",
          },
          outlined: {
            border: "none",
            ...(isDark
              ? {
                  backgroundColor: "rgba(33, 44, 63, 0.94)",
                }
              : {}),
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            border: "none",
            ...(isDark
              ? {
                  backgroundColor: "rgba(33, 44, 63, 0.94)",
                }
              : {}),
          },
          outlined: {
            border: "none",
          },
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            borderRadius: 10,
            paddingLeft: 14,
            paddingRight: 14,
          },
          outlined: {
            border: "none",
          },
          containedPrimary: {
            background: isDark
              ? "linear-gradient(110deg, #8b78ff 0%, #a693ff 52%, #7664ea 100%)"
              : "linear-gradient(110deg, #7b67ff 0%, #937dff 52%, #6a56f4 100%)",
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundColor: isDark ? "rgba(17, 23, 34, 0.9)" : "rgba(255, 255, 255, 0.84)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
          },
        },
      },
      MuiTableHead: {
        styleOverrides: {
          root: {
            backgroundColor: isDark ? "#1e2534" : "#f6f7ff",
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: {
            color: isDark ? "#b9c2e4" : "#7a7f9b",
            fontWeight: 700,
            fontSize: "0.72rem",
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            borderBottom: "none",
          },
          body: {
            borderBottom: "none",
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            transition: "background-color 180ms ease, box-shadow 180ms ease",
            ...(isDark
              ? {
                  "& fieldset": {
                    border: "none",
                  },
                  "&:hover fieldset": {
                    border: "none",
                  },
                  "&.Mui-focused fieldset": {
                    border: "none",
                  },
                  backgroundColor: "rgba(255,255,255,0.02)",
                  boxShadow: "0 6px 14px rgba(2, 6, 14, 0.24)",
                  "&:hover": {
                    backgroundColor: "rgba(255,255,255,0.04)",
                  },
                  "&.Mui-focused": {
                    backgroundColor: "rgba(255,255,255,0.05)",
                    boxShadow: "0 0 0 3px rgba(155,140,255,0.22), 0 10px 20px rgba(2, 6, 14, 0.34)",
                  },
                }
              : {
                  "& fieldset": {
                    border: "1px solid rgba(122,102,255,0.28)",
                  },
                  "&:hover fieldset": {
                    border: "1px solid rgba(122,102,255,0.42)",
                  },
                  "&.Mui-focused fieldset": {
                    border: "1px solid rgba(122,102,255,0.62)",
                  },
                  backgroundColor: "#f6f7ff",
                  boxShadow: "0 6px 14px rgba(80, 65, 175, 0.06)",
                  "&:hover": {
                    backgroundColor: "#eef2ff",
                    boxShadow: "0 8px 16px rgba(80, 65, 175, 0.08)",
                  },
                  "&.Mui-focused": {
                    backgroundColor: "#ffffff",
                    boxShadow: "0 0 0 3px rgba(122,102,255,0.16), 0 10px 20px rgba(80, 65, 175, 0.12)",
                  },
                }),
          },
          input: {
            ...(isDark
              ? {
                  color: "#e9eeff",
                }
              : {}),
          },
          notchedOutline: {
            border: isDark ? "none" : "1px solid rgba(122,102,255,0.28)",
          },
        },
      },
      MuiDivider: {
        styleOverrides: {
          root: {
            display: "none",
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          outlined: {
            border: "none",
          },
        },
      },
    },
  });
}

const theme = createAppTheme("light");

export default theme;

"use client";

// Preeti's choice (ADR-0014): calm blue on a light background.
// Contrast on white / #f5f7fa (WCAG 2.2 AA needs 4.5:1 for text, 3:1 for UI parts):
//   primary #1a4c9c  ≈ 8.0:1     text #1b1f24 ≈ 16:1     secondary text #4a5462 ≈ 7.3:1
//   error #b3261e    ≈ 6.4:1     borders #6b7685 ≈ 4.6:1 (inputs and outlined buttons)
// System fonts: no font download, so the first screen paints sooner (LCP).

import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#1a4c9c", contrastText: "#ffffff" },
    error: { main: "#b3261e" },
    text: { primary: "#1b1f24", secondary: "#4a5462" },
    background: { default: "#f5f7fa", paper: "#ffffff" },
    divider: "#d5dbe3",
  },
  typography: {
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    h1: { fontSize: "1.75rem", fontWeight: 700, lineHeight: 1.25 },
    h2: { fontSize: "1.25rem", fontWeight: 700, lineHeight: 1.3 },
    h3: { fontSize: "1rem", fontWeight: 700 },
    body1: { fontSize: "1rem", lineHeight: 1.6 },
    body2: { fontSize: "0.9375rem", lineHeight: 1.5 },
    button: { textTransform: "none", fontWeight: 600, fontSize: "1rem" },
  },
  shape: { borderRadius: 10 },
  components: {
    MuiButton: {
      // The focus ripple greys out the label; the 3px outline below marks focus instead.
      defaultProps: { disableElevation: true, disableFocusRipple: true },
      styleOverrides: {
        // At least 44px tall: comfortable to tap, well above the 24px minimum.
        root: { minHeight: 44, paddingLeft: 16, paddingRight: 16 },
        outlined: { borderColor: "#6b7685" },
      },
    },
    MuiButtonBase: {
      styleOverrides: {
        // A clear focus ring on every button, link and checkbox (never only a color change).
        root: { "&.Mui-focusVisible": { outline: "3px solid #1a4c9c", outlineOffset: 2 } },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: { notchedOutline: { borderColor: "#6b7685" } },
    },
    MuiLink: {
      defaultProps: { underline: "always" },
      styleOverrides: { root: { "&:focus-visible": { outline: "3px solid #1a4c9c", outlineOffset: 2 } } },
    },
  },
});

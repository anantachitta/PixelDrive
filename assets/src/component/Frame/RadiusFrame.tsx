import { Box, styled } from "@mui/material";

export const RadiusFrame = styled(Box, {
  shouldForwardProp: (prop) => prop !== "withBorder" && prop !== "square",
})<{
  withBorder?: boolean;
  square?: boolean;
}>(({ theme, withBorder, square }) => ({
  borderRadius: square ? 0 : theme.shape.borderRadius,
  backgroundColor:
    theme.palette.mode === "light" ? "rgba(255, 255, 255, 0.88)" : "rgba(28, 32, 38, 0.86)",
  backdropFilter: "blur(18px) saturate(150%)",
  WebkitBackdropFilter: "blur(18px) saturate(150%)",
  border: withBorder
    ? `1px solid ${theme.palette.mode === "light" ? "rgba(0, 0, 0, 0.07)" : "rgba(255, 255, 255, 0.09)"}`
    : "initial",
  transition: theme.transitions.create(["background-color", "border-color", "box-shadow"], {
    duration: theme.transitions.duration.shorter,
  }),
}));

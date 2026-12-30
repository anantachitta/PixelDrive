import {
  CloudDoneOutlined,
  CloudOffOutlined,
  CloudSyncOutlined,
  FolderOpenOutlined,
  PauseCircleOutline,
  PlayCircleOutline,
  SyncProblemOutlined,
} from "@mui/icons-material";
import { Box, Chip, Divider, IconButton, Popover, Stack, Tooltip, Typography, useTheme } from "@mui/material";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DesktopSyncStatus, getDesktopBridge, isDesktopApp } from "../../util/platform.ts";

const SyncStatusBadge = ({ compact = false }: { compact?: boolean }) => {
  const theme = useTheme();
  const navigate = useNavigate();
  const desktop = getDesktopBridge();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [syncStatus, setSyncStatus] = useState<DesktopSyncStatus>({
    state: "synced",
    localFolder: "~/PixelDrive",
    serverUrl: typeof window !== "undefined" ? window.location.origin : "",
    pendingCount: 0,
  });

  useEffect(() => {
    if (!desktop) return;
    let unsub: (() => void) | undefined;
    desktop
      .getSyncStatus()
      .then((s) => setSyncStatus(s))
      .catch(() => {});
    unsub = desktop.onSyncStatusChange((s) => setSyncStatus(s));
    return () => {
      unsub?.();
    };
  }, [desktop]);

  const statusConfig = {
    synced: {
      label: isDesktopApp() ? "Up to date" : "Cloud synced",
      color: theme.palette.success.main,
      bg: theme.palette.mode === "light" ? "rgba(16, 124, 16, 0.1)" : "rgba(108, 203, 95, 0.16)",
      Icon: CloudDoneOutlined,
    },
    syncing: {
      label: syncStatus.pendingCount > 0 ? `Syncing (${syncStatus.pendingCount})` : "Syncing...",
      color: theme.palette.primary.main,
      bg: theme.palette.mode === "light" ? "rgba(0, 120, 212, 0.1)" : "rgba(76, 194, 255, 0.16)",
      Icon: CloudSyncOutlined,
    },
    paused: {
      label: "Sync paused",
      color: theme.palette.warning.main,
      bg: theme.palette.mode === "light" ? "rgba(237, 108, 2, 0.1)" : "rgba(255, 167, 38, 0.16)",
      Icon: PauseCircleOutline,
    },
    offline: {
      label: "Offline",
      color: theme.palette.text.secondary,
      bg: theme.palette.action.hover,
      Icon: CloudOffOutlined,
    },
    error: {
      label: "Sync attention",
      color: theme.palette.error.main,
      bg: theme.palette.mode === "light" ? "rgba(211, 47, 47, 0.1)" : "rgba(244, 67, 54, 0.16)",
      Icon: SyncProblemOutlined,
    },
  }[syncStatus.state];

  const StatusIcon = statusConfig.Icon;

  return (
    <>
      <Tooltip title={isDesktopApp() ? `PixelDrive Sync · ${syncStatus.localFolder}` : "Sync & Desktop Devices"}>
        <Chip
          size="small"
          onClick={(e) => setAnchorEl(e.currentTarget)}
          icon={<StatusIcon sx={{ fontSize: 16, color: `${statusConfig.color} !important` }} />}
          label={compact ? undefined : statusConfig.label}
          sx={{
            height: 28,
            px: compact ? 0.5 : 0.75,
            borderRadius: "999px",
            fontWeight: 500,
            fontSize: "0.75rem",
            color: statusConfig.color,
            backgroundColor: statusConfig.bg,
            border: `1px solid ${theme.palette.mode === "light" ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.08)"}`,
            "& .MuiChip-label": compact ? { display: "none" } : { px: 0.75 },
            "& .MuiChip-icon": compact ? { mx: 0 } : undefined,
            WebkitAppRegion: "no-drag",
          }}
        />
      </Tooltip>
      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{
          paper: {
            sx: {
              mt: 1,
              width: 300,
              p: 2,
              borderRadius: 3,
              backdropFilter: "blur(20px)",
              border: `1px solid ${theme.palette.divider}`,
            },
          },
        }}
      >
        <Stack spacing={1.5}>
          <Stack direction="row" alignItems="center" spacing={1.25}>
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: 2,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                bgcolor: statusConfig.bg,
                color: statusConfig.color,
              }}
            >
              <StatusIcon fontSize="small" />
            </Box>
            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
              <Typography variant="subtitle2" fontWeight={600} noWrap>
                PixelDrive {statusConfig.label}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap display="block">
                {isDesktopApp() ? syncStatus.localFolder : "Real-time cloud workspace"}
              </Typography>
            </Box>
          </Stack>
          <Divider />
          {desktop ? (
            <Stack direction="row" spacing={1} justifyContent="space-between" alignItems="center">
              <Tooltip title="Open local sync folder">
                <IconButton
                  size="small"
                  onClick={() => {
                    desktop.openSyncFolder();
                    setAnchorEl(null);
                  }}
                >
                  <FolderOpenOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
              <Chip
                size="small"
                icon={syncStatus.state === "paused" ? <PlayCircleOutline /> : <PauseCircleOutline />}
                label={syncStatus.state === "paused" ? "Resume sync" : "Pause sync"}
                onClick={async () => {
                  const next = await desktop.togglePauseSync();
                  setSyncStatus(next);
                }}
                variant="outlined"
              />
            </Stack>
          ) : (
            <Typography
              variant="caption"
              color="primary"
              sx={{ cursor: "pointer", fontWeight: 500 }}
              onClick={() => {
                setAnchorEl(null);
                navigate("/connect");
              }}
            >
              Manage Desktop & WebDAV connections →
            </Typography>
          )}
        </Stack>
      </Popover>
    </>
  );
};

export default SyncStatusBadge;

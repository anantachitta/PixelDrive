import {
  AudioFileOutlined,
  DescriptionOutlined,
  FolderSharedOutlined,
  HomeOutlined,
  ImageOutlined,
  ScheduleOutlined,
  VideoLibraryOutlined,
} from "@mui/icons-material";
import { Box, Chip, useMediaQuery, useTheme } from "@mui/material";
import { useMemo } from "react";
import { useAppDispatch, useAppSelector } from "../../redux/hooks.ts";
import { navigateToPath } from "../../redux/thunks/filemanager.ts";
import { Filesystem } from "../../util/uri.ts";
import { RadiusFrame } from "../Frame/RadiusFrame.tsx";
import { FileManagerIndex } from "./FileManager.tsx";
import SyncStatusBadge from "./SyncStatusBadge.tsx";

interface QuickFilterItem {
  id: string;
  label: string;
  path: string;
  icon: typeof HomeOutlined;
  accent: string;
}

const QUICK_FILTERS: QuickFilterItem[] = [
  {
    id: "all",
    label: "All files",
    path: `cloudreve://${Filesystem.my}`,
    icon: HomeOutlined,
    accent: "#0078D4",
  },
  {
    id: "recent",
    label: "Recent",
    path: `cloudreve://${Filesystem.my}?type=file`,
    icon: ScheduleOutlined,
    accent: "#2B88D8",
  },
  {
    id: "photos",
    label: "Photos",
    path: `cloudreve://${Filesystem.my}?category=image`,
    icon: ImageOutlined,
    accent: "#038387",
  },
  {
    id: "videos",
    label: "Videos",
    path: `cloudreve://${Filesystem.my}?category=video`,
    icon: VideoLibraryOutlined,
    accent: "#8764B8",
  },
  {
    id: "docs",
    label: "Documents",
    path: `cloudreve://${Filesystem.my}?category=document`,
    icon: DescriptionOutlined,
    accent: "#CA5010",
  },
  {
    id: "audio",
    label: "Audio",
    path: `cloudreve://${Filesystem.my}?category=audio`,
    icon: AudioFileOutlined,
    accent: "#C239B3",
  },
  {
    id: "shared",
    label: "Shared with me",
    path: `cloudreve://${Filesystem.shared_with_me}`,
    icon: FolderSharedOutlined,
    accent: "#107C10",
  },
];

const HomeQuickAccess = ({ index }: { index: number }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const dispatch = useAppDispatch();
  const currentPath = useAppSelector((state) => state.fileManager[index]?.path);

  const visible = useMemo(() => {
    if (index !== FileManagerIndex.main || !currentPath) return false;
    return (
      currentPath.startsWith(`cloudreve://${Filesystem.my}`) ||
      currentPath.startsWith(`cloudreve://${Filesystem.shared_with_me}`)
    );
  }, [index, currentPath]);

  if (!visible) return null;

  return (
    <RadiusFrame
      withBorder
      sx={{
        px: isMobile ? 1 : 1.5,
        py: 0.75,
        mx: isMobile ? 1 : 0,
        display: "flex",
        alignItems: "center",
        gap: 1,
      }}
    >
      <Box
        sx={{
          display: "flex",
          gap: 0.75,
          overflowX: "auto",
          flexGrow: 1,
          minWidth: 0,
          alignItems: "center",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
        }}
      >
        {QUICK_FILTERS.map((item) => {
          const Icon = item.icon;
          const active = currentPath === item.path;
          return (
            <Chip
              key={item.id}
              clickable
              onClick={() => dispatch(navigateToPath(index, item.path))}
              icon={<Icon sx={{ fontSize: 16, color: active ? "#fff !important" : `${item.accent} !important` }} />}
              label={item.label}
              size="small"
              sx={{
                flexShrink: 0,
                height: 28,
                borderRadius: "999px",
                fontWeight: active ? 600 : 500,
                px: 0.5,
                bgcolor: active
                  ? theme.palette.primary.main
                  : theme.palette.mode === "light"
                    ? "rgba(0, 0, 0, 0.035)"
                    : "rgba(255, 255, 255, 0.05)",
                color: active ? theme.palette.primary.contrastText : theme.palette.text.primary,
                border: `1px solid ${
                  active
                    ? theme.palette.primary.main
                    : theme.palette.mode === "light"
                      ? "rgba(0, 0, 0, 0.06)"
                      : "rgba(255, 255, 255, 0.08)"
                }`,
                "&:hover": {
                  bgcolor: active
                    ? theme.palette.primary.dark
                    : theme.palette.mode === "light"
                      ? "rgba(0, 120, 212, 0.08)"
                      : "rgba(76, 194, 255, 0.12)",
                },
              }}
            />
          );
        })}
      </Box>
      <SyncStatusBadge compact={isMobile} />
    </RadiusFrame>
  );
};

export default HomeQuickAccess;

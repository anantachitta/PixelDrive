import {
  CloudDoneOutlined,
  FolderOutlined,
  ImageOutlined,
  SettingsOutlined,
  ShareOutlined,
} from "@mui/icons-material";
import { BottomNavigation, BottomNavigationAction, Paper, useMediaQuery, useTheme } from "@mui/material";
import { useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks.ts";
import { navigateToPath } from "../../../redux/thunks/filemanager.ts";
import { isAndroidApp } from "../../../util/platform.ts";
import { Filesystem } from "../../../util/uri.ts";
import { FileManagerIndex } from "../../FileManager/FileManager.tsx";

const MobileBottomNav = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const currentPath = useAppSelector((state) => state.fileManager[FileManagerIndex.main]?.path ?? "");

  const show = (isMobile || isAndroidApp()) && !location.pathname.startsWith("/admin");

  const activeTab = useMemo(() => {
    if (location.pathname.startsWith("/shares")) return "shared";
    if (location.pathname.startsWith("/tasks") || location.pathname.startsWith("/downloads")) return "tasks";
    if (location.pathname.startsWith("/settings")) return "settings";
    if (location.pathname.startsWith("/home") && currentPath.includes("category=image")) return "photos";
    return "files";
  }, [location.pathname, currentPath]);

  if (!show) return null;

  const goToFiles = (uri: string) => {
    if (!location.pathname.startsWith("/home")) {
      navigate("/home");
    }
    dispatch(navigateToPath(FileManagerIndex.main, uri));
  };

  return (
    <Paper
      elevation={0}
      sx={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: theme.zIndex.appBar,
        borderTop: `1px solid ${theme.palette.divider}`,
        backgroundColor:
          theme.palette.mode === "light" ? "rgba(255, 255, 255, 0.9)" : "rgba(22, 26, 32, 0.9)",
        backdropFilter: "blur(20px) saturate(160%)",
        WebkitBackdropFilter: "blur(20px) saturate(160%)",
        pb: "env(safe-area-inset-bottom)",
      }}
    >
      <BottomNavigation
        value={activeTab}
        showLabels
        sx={{
          bgcolor: "transparent",
          height: 60,
          "& .MuiBottomNavigationAction-root": {
            minWidth: 0,
            py: 0.75,
            "&.Mui-selected": {
              color: theme.palette.primary.main,
            },
          },
        }}
        onChange={(_, val) => {
          switch (val) {
            case "files":
              goToFiles(`cloudreve://${Filesystem.my}`);
              break;
            case "photos":
              goToFiles(`cloudreve://${Filesystem.my}?category=image`);
              break;
            case "shared":
              navigate("/shares");
              break;
            case "tasks":
              navigate("/tasks");
              break;
            case "settings":
              navigate("/settings");
              break;
          }
        }}
      >
        <BottomNavigationAction value="files" label="Files" icon={<FolderOutlined />} />
        <BottomNavigationAction value="photos" label="Photos" icon={<ImageOutlined />} />
        <BottomNavigationAction value="shared" label="Shared" icon={<ShareOutlined />} />
        <BottomNavigationAction value="tasks" label="Tasks" icon={<CloudDoneOutlined />} />
        <BottomNavigationAction value="settings" label="Settings" icon={<SettingsOutlined />} />
      </BottomNavigation>
    </Paper>
  );
};

export default MobileBottomNav;

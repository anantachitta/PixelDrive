import { Alert, AlertTitle, Button, Stack, Typography } from "@mui/material";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks.ts";
import { useCallback, useEffect, useState } from "react";
import { ConfigLoadState } from "../../../redux/siteConfigSlice.ts";
import { setHeadlessFrameLoading } from "../../../redux/globalStateSlice.ts";
import { loadSiteConfig } from "../../../redux/thunks/site.ts";
import { Outlet } from "react-router-dom";

const SessionIntro = () => {
  const dispatch = useAppDispatch();
  const loginConfigLoading = useAppSelector((state) => state.siteConfig.login.loaded);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchLoginConfig = useCallback(async () => {
    setLoadError(null);
    if (loginConfigLoading === ConfigLoadState.NotLoaded) {
      dispatch(setHeadlessFrameLoading(true));
    }
    try {
      await dispatch(loadSiteConfig("login"));
    } catch (err: any) {
      dispatch(setHeadlessFrameLoading(false));
      const status = err?.response?.status;
      setLoadError(
        status
          ? `Server returned HTTP ${status} while loading login settings.`
          : err?.message || "Unable to reach the PixelDrive backend server.",
      );
    }
  }, [dispatch, loginConfigLoading]);

  useEffect(() => {
    fetchLoginConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loginConfigLoading == ConfigLoadState.NotLoaded && !loadError) {
      dispatch(setHeadlessFrameLoading(true));
    } else {
      dispatch(setHeadlessFrameLoading(false));
    }
  }, [dispatch, loginConfigLoading, loadError]);

  if (loginConfigLoading == ConfigLoadState.NotLoaded && loadError) {
    return (
      <Stack spacing={2} sx={{ py: 1 }}>
        <Alert severity="error">
          <AlertTitle>Cannot connect to backend</AlertTitle>
          <Typography variant="body2">{loadError}</Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
            If running the dev server, start the backend or set <code>VITE_BACKEND_URL</code> before running{" "}
            <code>npm run dev</code>.
          </Typography>
        </Alert>
        <Button variant="contained" onClick={fetchLoginConfig}>
          Retry
        </Button>
      </Stack>
    );
  }

  return <>{loginConfigLoading != ConfigLoadState.NotLoaded && <Outlet />}</>;
};

export default SessionIntro;

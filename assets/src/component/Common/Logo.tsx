import { Box, Skeleton, useTheme } from "@mui/material";
import React, { useEffect, useRef } from "react";
import { useAppSelector } from "../../redux/hooks.ts";

const Logo = (props: any) => {
  const theme = useTheme();
  const imageRef = useRef<HTMLImageElement>();
  const [loaded, setLoaded] = React.useState(false);
  const { mode } = theme.palette;
  const logo = useAppSelector((state) => state.siteConfig.basic.config.logo) || "/static/img/logo.svg";
  const logo_light = useAppSelector((state) => state.siteConfig.basic.config.logo_light) || "/static/img/logo_light.svg";
  const activeSrc = mode === "light" ? logo : logo_light;
  useEffect(() => {
    if (logo == logo_light || imageRef.current?.complete) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [mode, logo, logo_light]);

  useEffect(() => {
    if (imageRef.current?.complete) {
      setLoaded(true);
    }
  }, []);

  return (
    <>
      {(!activeSrc || !loaded) && <Skeleton animation="wave" {...props} />}
      {activeSrc && (
        <Box
          ref={imageRef}
          component={"img"}
          onLoad={() => setLoaded(true)}
          src={activeSrc}
          alt="PixelDrive"
          {...props}
          sx={{
            display: loaded ? "block" : "none",
            objectFit: "contain",
            // disable drag
            userSelect: "none",
            WebkitUserDrag: "none",
            MozUserDrag: "none",
            msUserDrag: "none",
            ...props.sx,
          }}
        />
      )}
    </>
  );
};

export default Logo;

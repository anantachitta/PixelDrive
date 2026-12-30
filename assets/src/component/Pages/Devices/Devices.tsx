import { Button, Container } from "@mui/material";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { GroupPermission } from "../../../api/user.ts";
import SessionManager from "../../../session";
import Boolset from "../../../util/boolset.ts";
import Nothing from "../../Common/Nothing.tsx";
import Add from "../../Icons/Add.tsx";
import PageContainer from "../PageContainer.tsx";
import PageHeader from "../PageHeader.tsx";
import DavAccountList from "./DavAccountList.tsx";

export enum DevicePageTab {
  Dav = "dav",
}

const Devices = () => {
  const { t } = useTranslation();
  const [creatAccountDialog, setCreateAccountDialog] = useState(false);

  const webDavEnabled = useMemo(() => {
    const user = SessionManager.currentLoginOrNull();
    if (user && user.user.group?.permission) {
      return new Boolset(user.user.group.permission).enabled(GroupPermission.webdav);
    }
    return false;
  }, []);

  return (
    <PageContainer>
      <Container maxWidth="lg">
        <PageHeader
          secondaryAction={
            webDavEnabled ? (
              <Button variant={"contained"} startIcon={<Add />} onClick={() => setCreateAccountDialog(true)}>
                {t("setting.createNewAccount")}
              </Button>
            ) : undefined
          }
          title={t("application:navbar.connect")}
        />
        {webDavEnabled ? (
          <DavAccountList creatAccountDialog={creatAccountDialog} setCreateAccountDialog={setCreateAccountDialog} />
        ) : (
          <Nothing primary={t("setting.deviceNothing")} />
        )}
      </Container>
    </PageContainer>
  );
};

export default Devices;

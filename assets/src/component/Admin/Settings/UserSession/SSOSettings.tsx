import { ExpandMoreRounded } from "@mui/icons-material";
import { Accordion, AccordionDetails, FormControlLabel, Stack, styled, TextField } from "@mui/material";
import MuiAccordionSummary, { AccordionSummaryProps } from "@mui/material/AccordionSummary";
import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyledCheckbox } from "../../../Common/StyledComponents.tsx";
import { SettingContext } from "../SettingWrapper.tsx";

export const AccordionSummary = styled((props: AccordionSummaryProps) => <MuiAccordionSummary {...props} />)(
  ({ theme }) => ({
    fontSize: theme.typography.body2.fontSize,
    paddingLeft: theme.spacing(4),
    "& .MuiFormControlLabel-label": {
      fontSize: theme.typography.body2.fontSize,
    },
    "& .MuiCheckbox-root": {
      marginRight: theme.spacing(2),
    },
  }),
);

export const StyledAccordion = styled(Accordion)(({ theme }) => ({
  boxShadow: "none",
  border: `1px solid ${theme.palette.divider}`,
  "&::before": {
    display: "none",
  },
}));

interface ProviderCfg {
  enabled?: boolean;
  issuer?: string;
  client_id?: string;
  client_secret?: string;
  redirect_uri?: string;
}

const PROVIDERS = [
  { key: "sso_qq", labelKey: "vas.qqConnect", endpointLabel: "OAuth Endpoint" },
  { key: "sso_logto", labelKey: "settings.logto", endpointLabel: "Logto Endpoint URL" },
  { key: "sso_oidc", labelKey: "settings.oidc", endpointLabel: "OIDC Issuer Discovery URL" },
] as const;

const SSOSettings = () => {
  const { t } = useTranslation("dashboard");
  const { values, setSettings } = useContext(SettingContext);
  const [expanded, setExpanded] = useState<string | false>("sso_oidc");

  const readCfg = (key: string): ProviderCfg => {
    try {
      return JSON.parse(values[key] || "{}");
    } catch {
      return {};
    }
  };

  const updateCfg = (key: string, patch: Partial<ProviderCfg>) => {
    const next = { ...readCfg(key), ...patch };
    setSettings({ [key]: JSON.stringify(next) });
  };

  return (
    <>
      {PROVIDERS.map(({ key, labelKey, endpointLabel }) => {
        const cfg = readCfg(key);
        return (
          <StyledAccordion
            key={key}
            expanded={expanded === key}
            onChange={(_, isExp) => setExpanded(isExp ? key : false)}
            disableGutters
          >
            <AccordionSummary expandIcon={<ExpandMoreRounded />}>
              <FormControlLabel
                onClick={(e) => e.stopPropagation()}
                control={
                  <StyledCheckbox
                    size={"small"}
                    checked={!!cfg.enabled}
                    onChange={(e) => updateCfg(key, { enabled: e.target.checked })}
                  />
                }
                label={t(labelKey)}
              />
            </AccordionSummary>
            <AccordionDetails>
              <Stack spacing={2} sx={{ maxWidth: 520, pl: 2, pb: 1 }}>
                <TextField
                  size="small"
                  label={endpointLabel}
                  value={cfg.issuer || ""}
                  onChange={(e) => updateCfg(key, { issuer: e.target.value })}
                  fullWidth
                />
                <TextField
                  size="small"
                  label="Client ID"
                  value={cfg.client_id || ""}
                  onChange={(e) => updateCfg(key, { client_id: e.target.value })}
                  fullWidth
                />
                <TextField
                  size="small"
                  type="password"
                  label="Client Secret"
                  value={cfg.client_secret || ""}
                  onChange={(e) => updateCfg(key, { client_secret: e.target.value })}
                  fullWidth
                />
                <TextField
                  size="small"
                  label="Redirect URI"
                  value={cfg.redirect_uri || ""}
                  onChange={(e) => updateCfg(key, { redirect_uri: e.target.value })}
                  fullWidth
                />
              </Stack>
            </AccordionDetails>
          </StyledAccordion>
        );
      })}
    </>
  );
};

export default SSOSettings;

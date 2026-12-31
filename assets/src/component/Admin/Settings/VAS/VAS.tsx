import {
  Box,
  Button,
  FormControl,
  FormControlLabel,
  InputAdornment,
  Link,
  Stack,
  Switch,
  Typography,
} from "@mui/material";
import { bindTrigger, usePopupState } from "material-ui-popup-state/hooks";
import { useContext, useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { DenseFilledTextField } from "../../../Common/StyledComponents.tsx";
import SettingForm, { ProChip } from "../../../Pages/Setting/SettingForm.tsx";
import ProDialog from "../../Common/ProDialog.tsx";
import { NoMarginHelperText, SettingSection, SettingSectionContent } from "../Settings.tsx";
import { SettingContext } from "../SettingWrapper.tsx";
import GiftCodes from "./GiftCodes.tsx";
import GroupProducts from "./GroupProducts.tsx";
import PaymentProviders from "./PaymentProviders.tsx";
import StorageProducts from "./StorageProducts.tsx";
interface CurrencyOption {
  code: string;
  symbol: string;
  unit: number;
  label: string;
}

const VAS = () => {
  const { t } = useTranslation("dashboard");
  const [proOpen, setProOpen] = useState(false);
  const { formRef, setSettings, values } = useContext(SettingContext);
  const currencyPopupState = usePopupState({
    variant: "popover",
    popupId: "currencySelector",
  });
  const paymentConfig = useMemo(() => JSON.parse(values.payment || "{}"), [values.payment]);
  const storageProducts = useMemo(() => values.storage_products || "[]", [values.storage_products]);
  const groupSellData = useMemo(() => values.group_sell_data || "[]", [values.group_sell_data]);

  const onProClick = (_e: React.MouseEvent<HTMLDivElement>) => {};

  return (
    <Box component={"form"} ref={formRef}>
      <ProDialog open={proOpen} onClose={() => setProOpen(false)} />
      <Stack spacing={5}>
        <SettingSection>
          <Typography variant="h6" gutterBottom sx={{ display: "flex", alignItems: "center" }}>
            {t("settings.creditAndVAS")} <ProChip label="Pro" color="primary" size="small" />
          </Typography>
          <SettingSectionContent onClick={onProClick}>
            <SettingForm lgWidth={5}>
              <FormControl fullWidth>
                <FormControlLabel
                  control={
                    <Switch
                      checked={values.score_enabled === "1" || values.score_enabled === "true"}
                      onChange={(e) => setSettings({ score_enabled: e.target.checked ? "1" : "0" })}
                    />
                  }
                  label={t("settings.enableCredit")}
                />
                <NoMarginHelperText>{t("settings.enableCreditDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>

            <Stack spacing={2}>
              <SettingForm title={t("settings.creditPrice")} lgWidth={5}>
                <FormControl fullWidth>
                  <DenseFilledTextField
                    type="number"
                    value={values.score_price ?? "1"}
                    onChange={(e) => setSettings({ score_price: e.target.value })}
                  />
                  <NoMarginHelperText>{t("settings.creditPriceDes")}</NoMarginHelperText>
                </FormControl>
              </SettingForm>

              <SettingForm title={t("settings.shareScoreRate")} lgWidth={5}>
                <FormControl fullWidth>
                  <DenseFilledTextField
                    type="number"
                    value={values.share_score_rate ?? "80"}
                    onChange={(e) => setSettings({ share_score_rate: e.target.value })}
                  />
                  <NoMarginHelperText>{t("settings.shareScoreRateDes")}</NoMarginHelperText>
                </FormControl>
              </SettingForm>
            </Stack>

            <SettingForm title={t("vas.banBufferPeriod")} lgWidth={5}>
              <FormControl fullWidth>
                <DenseFilledTextField
                  type="number"
                  value={values.ban_buffer_period ?? "864000"}
                  onChange={(e) => setSettings({ ban_buffer_period: e.target.value })}
                />
                <NoMarginHelperText>{t("vas.banBufferPeriodDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>

            <SettingForm title={t("settings.cronNotifyUser")} lgWidth={5}>
              <FormControl fullWidth>
                <DenseFilledTextField
                  value={values.cron_notify_user ?? "@every 1h"}
                  onChange={(e) => setSettings({ cron_notify_user: e.target.value })}
                />
                <NoMarginHelperText>
                  <Trans
                    i18nKey="settings.cronDes"
                    values={{
                      des: t("settings.cronNotifyUserDes"),
                    }}
                    ns={"dashboard"}
                    components={[<Link href="https://crontab.guru/" target="_blank" rel="noopener noreferrer" />]}
                  />
                </NoMarginHelperText>
              </FormControl>
            </SettingForm>

            <SettingForm title={t("settings.cronBanUser")} lgWidth={5}>
              <FormControl fullWidth>
                <DenseFilledTextField
                  value={values.cron_ban_user ?? "@every 1h"}
                  onChange={(e) => setSettings({ cron_ban_user: e.target.value })}
                />
                <NoMarginHelperText>
                  <Trans
                    i18nKey="settings.cronDes"
                    values={{
                      des: t("settings.cronBanUserDes"),
                    }}
                    ns={"dashboard"}
                    components={[<Link href="https://crontab.guru/" target="_blank" rel="noopener noreferrer" />]}
                  />
                </NoMarginHelperText>
              </FormControl>
            </SettingForm>

            <SettingForm lgWidth={5}>
              <FormControl fullWidth>
                <FormControlLabel
                  control={
                    <Switch
                      checked={values.anonymous_purchase === "1" || values.anonymous_purchase === "true"}
                      onChange={(e) => setSettings({ anonymous_purchase: e.target.checked ? "1" : "0" })}
                    />
                  }
                  label={t("settings.anonymousPurchase")}
                />
                <NoMarginHelperText>{t("settings.anonymousPurchaseDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>

            <SettingForm lgWidth={5}>
              <FormControl fullWidth>
                <FormControlLabel
                  control={
                    <Switch
                      checked={values.shop_nav_enabled === "1" || values.shop_nav_enabled === "true"}
                      onChange={(e) => setSettings({ shop_nav_enabled: e.target.checked ? "1" : "0" })}
                    />
                  }
                  label={t("settings.shopNavEnabled")}
                />
                <NoMarginHelperText>{t("settings.shopNavEnabledDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>
          </SettingSectionContent>
        </SettingSection>

        <SettingSection>
          <Typography variant="h6" gutterBottom sx={{ display: "flex", alignItems: "center" }}>
            {t("settings.paymentSettings")} <ProChip label="Pro" color="primary" size="small" />
          </Typography>
          <SettingSectionContent onClick={onProClick}>
            <SettingForm title={t("settings.currencyCode")} lgWidth={5}>
              <FormControl fullWidth>
                <DenseFilledTextField
                  value="USD"
                  slotProps={{
                    input: {
                      readOnly: true,
                      endAdornment: (
                        <InputAdornment position="end">
                          <Button {...bindTrigger(currencyPopupState)}>{t("settings.selectCurrency")}</Button>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
                <NoMarginHelperText>{t("settings.currencyCodeDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>

            <SettingForm title={t("settings.currencySymbol")} lgWidth={5}>
              <FormControl fullWidth>
                <DenseFilledTextField value={"$"} slotProps={{ input: { readOnly: true } }} />
                <NoMarginHelperText>{t("settings.currencySymbolDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>

            <SettingForm title={t("settings.currencyUnit")} lgWidth={5}>
              <FormControl fullWidth>
                <DenseFilledTextField type="number" value={100} slotProps={{ input: { readOnly: true } }} />
                <NoMarginHelperText>{t("settings.currencyUnitDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>

            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle1" gutterBottom>
                {t("settings.paymentProviders")}
              </Typography>
              <SettingForm lgWidth={6}>
                <PaymentProviders />
              </SettingForm>
            </Box>
          </SettingSectionContent>
        </SettingSection>

        <SettingSection>
          <Typography variant="h6" gutterBottom sx={{ display: "flex", alignItems: "center" }}>
            {t("settings.storageProductSettings")} <ProChip label="Pro" color="primary" size="small" />
          </Typography>
          <SettingSectionContent onClick={onProClick}>
            <SettingForm lgWidth={12}>
              <FormControl fullWidth>
                <StorageProducts />
                <NoMarginHelperText>{t("settings.storageProductsDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>
          </SettingSectionContent>
        </SettingSection>

        <SettingSection>
          <Typography variant="h6" gutterBottom sx={{ display: "flex", alignItems: "center" }}>
            {t("settings.groupProductSettings")} <ProChip label="Pro" color="primary" size="small" />
          </Typography>
          <SettingSectionContent onClick={onProClick}>
            <SettingForm lgWidth={12}>
              <FormControl fullWidth>
                <GroupProducts />
                <NoMarginHelperText>{t("settings.groupProductsDes")}</NoMarginHelperText>
              </FormControl>
            </SettingForm>
          </SettingSectionContent>
        </SettingSection>

        <SettingSection>
          <Typography variant="h6" gutterBottom sx={{ display: "flex", alignItems: "center" }}>
            {t("giftCodes.giftCodesSettings")} <ProChip label="Pro" color="primary" size="small" />
          </Typography>
          <SettingSectionContent onClick={onProClick}>
            <GiftCodes storageProductsConfig={storageProducts} groupProductsConfig={groupSellData} />
          </SettingSectionContent>
        </SettingSection>
      </Stack>
    </Box>
  );
};

export default VAS;

import type { ConnectionStatus } from "@thinkrail/contracts";
import type { MessageKey } from "@thinkrail/locales";
import { useT } from "@thinkrail/locales/react";
import { Button } from "@thinkrail/ui/button";
import { Switch } from "@thinkrail/ui/switch";
import { useEffect, useState } from "react";
import {
	SettingsGroup,
	SettingsLine,
	SettingsNotice,
	SettingsPage,
	SettingsRow,
} from "@/settingsKit";
import { useAppStore } from "@/store";
import { getTransport } from "@/transport";
import { saveSettings } from "./saveSettings";
import { SETTING, settingProps } from "./settingsCatalog";

const TAILSCALE_STATE_TEXT = {
	unavailable: "settings.connection.tailscale.unavailable",
	offline: "settings.connection.tailscale.offline",
	error: "settings.connection.tailscale.error",
} satisfies Record<Exclude<ConnectionStatus["tailscale"]["state"], "online">, MessageKey>;

export function ConnectionSettings() {
	const t = useT();
	const enabled = useAppStore((state) => state.externalAccessEnabled);
	const connection = useAppStore((state) => state.status);
	const [status, setStatus] = useState<ConnectionStatus | null>(null);
	const [failed, setFailed] = useState(false);
	const [pending, setPending] = useState(false);
	const [revision, setRevision] = useState(0);
	useEffect(() => {
		let current = true;
		setStatus(null);
		setFailed(false);
		if (connection !== "connected") return;
		void getTransport()
			.request("connection.get", {})
			.then(
				(result) => {
					if (current) setStatus(result);
				},
				() => {
					if (current) setFailed(true);
				},
			);
		return () => {
			current = false;
		};
	}, [connection, enabled, revision]);
	const save = (externalAccessEnabled: boolean) => {
		setPending(true);
		void saveSettings({ externalAccessEnabled }, t("settings.connection.saveFailed"))
			.then(() => setRevision((value) => value + 1))
			.finally(() => setPending(false));
	};
	const active = status?.enabled ?? enabled;
	return (
		<SettingsPage
			title={t("settings.nav.connection")}
			description={t("settings.connection.description")}
			testId="settings-connection"
		>
			<SettingsGroup title={t("settings.connection.access")}>
				<SettingsRow
					{...settingProps(t, SETTING.externalAccess)}
					reset={{ changed: active, disabled: pending || !status, onReset: () => save(false) }}
					control={
						<Switch
							label={t(SETTING.externalAccess.label)}
							checked={active}
							disabled={pending || !status}
							testId="external-access-toggle"
							tabIndex={0}
							onCheckedChange={save}
						/>
					}
				/>
				<SettingsNotice variant="info">{t("settings.connection.trustedNetwork")}</SettingsNotice>
			</SettingsGroup>
			<SettingsGroup
				title={t("settings.connection.addresses")}
				action={{
					rowId: "connection-refresh",
					control: (
						<Button
							variant="outline"
							size="s"
							tabIndex={0}
							disabled={connection !== "connected" || pending}
							onClick={() => setRevision((value) => value + 1)}
						>
							{t("settings.connection.refresh")}
						</Button>
					),
				}}
			>
				{failed ? (
					<SettingsNotice variant="error">{t("settings.connection.loadFailed")}</SettingsNotice>
				) : !status ? (
					<SettingsNotice variant="info">{t("settings.connection.loading")}</SettingsNotice>
				) : !active ? (
					<SettingsNotice variant="info">{t("settings.connection.disabled")}</SettingsNotice>
				) : (
					<>
						<SettingsLine rowId="connection-lan">
							<p className="py-8 tr-text-ui text-text-default">{t("settings.connection.lan")}</p>
							{status.localUrls.length === 0 ? (
								<p className="tr-text-metadata text-text-muted">{t("settings.connection.noLan")}</p>
							) : (
								status.localUrls.map((url) => (
									<p key={url} className="py-4 tr-code-text wrap-anywhere text-text-default">
										{url}
									</p>
								))
							)}
						</SettingsLine>
						<SettingsLine rowId="connection-tailscale">
							<p className="py-8 tr-text-ui text-text-default">
								{t("settings.connection.tailscale")}
							</p>
							{status.tailscale.state === "online" ? (
								status.tailscale.urls.map((url) => (
									<p key={url} className="py-4 tr-code-text wrap-anywhere text-text-default">
										{url}
									</p>
								))
							) : (
								<p className="tr-text-metadata text-text-muted">
									{t(TAILSCALE_STATE_TEXT[status.tailscale.state])}
								</p>
							)}
						</SettingsLine>
					</>
				)}
			</SettingsGroup>
		</SettingsPage>
	);
}

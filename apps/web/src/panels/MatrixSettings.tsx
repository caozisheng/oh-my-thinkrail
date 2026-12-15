import {
	RiErrorWarningLine,
	RiLoader4Line,
	RiLogoutBoxLine,
	RiRefreshLine,
} from "@remixicon/react";
import {
	canonicalMatrixHomeserver,
	isMatrixConnectionInput,
	MATRIX_PRIVATE_NETWORK_PROTOCOL_VERSION,
	MATRIX_PROTOCOL_VERSION,
	type MatrixConnectionInput,
	type MatrixStatus,
} from "@thinkrail/contracts";
import { T, useT } from "@thinkrail/locales/react";
import { Button } from "@thinkrail/ui/button";
import { inputClass } from "@thinkrail/ui/input";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { SettingsGroup, SettingsLine, SettingsPage, SettingsRow } from "@/settingsKit";
import { useAppStore } from "@/store";
import { getTransport } from "@/transport";
import { ConfirmDialog } from "./ConfirmDialog";

function MatrixSettingsFrame({ embedded, children }: { embedded: boolean; children: ReactNode }) {
	const t = useT();
	return embedded ? (
		children
	) : (
		<SettingsPage
			title={t("settings.nav.matrix")}
			description={t("settings.matrix.pageDescription")}
			testId="settings-matrix"
		>
			{children}
		</SettingsPage>
	);
}

export function MatrixSettings({ embedded = false }: { embedded?: boolean } = {}) {
	const t = useT();
	const protocol = useAppStore((state) => state.protocolVersion);
	const [status, install] = useState<MatrixStatus | null>(null);
	const [homeserver, setHomeserver] = useState("");
	const [botUserId, setBotUserId] = useState("");
	const [controllerUserId, setControllerUserId] = useState("");
	const [mode, setMode] = useState<"password" | "access-token">("password");
	const [secret, setSecret] = useState("");
	const [acknowledged, setAcknowledged] = useState(false);
	const [networkConsent, setNetworkConsent] = useState<string | null>(null);
	const canonicalHomeserver = canonicalMatrixHomeserver(homeserver);
	const [busy, setBusy] = useState(false);
	const [failed, setFailed] = useState(false);
	const [confirmDisconnect, setConfirmDisconnect] = useState(false);
	const requestGeneration = useRef(0);
	const mutationGeneration = useRef(0);
	const mounted = useRef(false);

	const refresh = useCallback(() => {
		const generation = ++requestGeneration.current;
		getTransport()
			.request("matrix.status", {})
			.then(
				(value) => {
					if (mounted.current && generation === requestGeneration.current) install(value);
				},
				() => {
					if (mounted.current && generation === requestGeneration.current) setFailed(true);
				},
			);
	}, []);

	useEffect(() => {
		if (protocol === null || protocol < MATRIX_PROTOCOL_VERSION) return;
		mounted.current = true;
		refresh();
		const unsubscribe = getTransport().subscribe("matrix.changed", (value) => {
			requestGeneration.current++;
			install(value as MatrixStatus);
		});
		return () => {
			mounted.current = false;
			requestGeneration.current++;
			unsubscribe();
		};
	}, [refresh, protocol]);

	const request = (
		method: "matrix.configure" | "matrix.disconnect" | "matrix.sync",
		input: MatrixConnectionInput | Record<string, never>,
	) => {
		const generation = ++requestGeneration.current;
		const mutation = ++mutationGeneration.current;
		const isCurrent = () => mounted.current && generation === requestGeneration.current;
		const settle = () => {
			if (mounted.current && mutation === mutationGeneration.current) setBusy(false);
		};
		setBusy(true);
		setFailed(false);
		void getTransport()
			.request(method, input)
			.then(
				(value) => {
					if (isCurrent()) install(value);
					settle();
				},
				() => {
					if (mounted.current && mutation === mutationGeneration.current) setFailed(true);
					settle();
				},
			);
	};

	const submit = () => {
		const input = {
			operationId: crypto.randomUUID(),
			homeserver,
			botUserId,
			controllerUserId,
			plaintextAcknowledged: acknowledged,
			...(canonicalHomeserver &&
			networkConsent === canonicalHomeserver &&
			protocol !== null &&
			protocol >= MATRIX_PRIVATE_NETWORK_PROTOCOL_VERSION
				? { networkConsent: { homeserver: canonicalHomeserver } }
				: {}),
			mode,
			...(mode === "password" ? { password: secret } : { accessToken: secret }),
		} as MatrixConnectionInput;
		if (!isMatrixConnectionInput(input)) {
			setFailed(true);
			return;
		}
		setSecret("");
		void request("matrix.configure", input);
	};

	const sync = () => void request("matrix.sync", {});
	const phase = status?.phase ?? "disconnected";
	const connected = status?.hasCredential === true || Boolean(status?.operationId);
	const phaseKey = {
		authenticating: "settings.matrix.phase.authenticating",
		connected: "settings.matrix.phase.connected",
		disconnected: "settings.matrix.phase.disconnected",
		error: "settings.matrix.phase.error",
		paused: "settings.matrix.phase.paused",
		syncing: "settings.matrix.phase.syncing",
	} as const;
	const errorKeys = {
		"invalid-input": "settings.matrix.error.invalidInput",
		authentication: "settings.matrix.error.authentication",
		"identity-mismatch": "settings.matrix.error.identityMismatch",
		network: "settings.matrix.error.network",
		credentials: "settings.matrix.error.credentials",
		storage: "settings.matrix.error.storage",
		busy: "settings.matrix.error.busy",
		"reconciliation-required": "settings.matrix.error.reconciliation",
		"room-encrypted": "settings.matrix.error.encrypted",
		sync: "settings.matrix.error.sync",
	} as const;
	const secretName =
		mode === "password" ? t("settings.matrix.password") : t("settings.matrix.accessToken");

	if (protocol === null || protocol < MATRIX_PROTOCOL_VERSION) return null;
	return (
		<MatrixSettingsFrame embedded={embedded}>
			<SettingsGroup
				title={t("settings.matrix.title")}
				description={t("settings.matrix.description")}
			>
				<SettingsRow
					settingId="matrix-integration"
					label={t("settings.matrix.statusLabel")}
					description={
						<div data-testid="matrix-status" data-phase={phase} className="flex items-center gap-2">
							{phase === "authenticating" || phase === "syncing" ? (
								<RiLoader4Line className="size-16 motion-safe:animate-spin" aria-hidden />
							) : null}
							{status?.error ? (
								<RiErrorWarningLine className="size-16 text-feedback-error" aria-hidden />
							) : null}
							<span>{t(phaseKey[phase])}</span>
						</div>
					}
				/>
				{status?.error ? (
					<SettingsRow
						rowId="matrix-error-detail"
						label={t("settings.matrix.failureLabel")}
						description={t(errorKeys[status.error])}
					/>
				) : null}
				{status?.homeserver ? (
					<SettingsRow
						label={t("settings.matrix.homeserverLabel")}
						description={<span>{status.homeserver}</span>}
					/>
				) : null}
				{status?.botUserId ? (
					<SettingsRow
						label={t("settings.matrix.botLabel")}
						description={<span>{status.botUserId}</span>}
					/>
				) : null}
				{status?.controllerUserId ? (
					<SettingsRow
						label={t("settings.matrix.controllerLabel")}
						description={<span>{status.controllerUserId}</span>}
					/>
				) : null}
				{connected ? (
					<>
						<SettingsRow
							rowId="matrix-counts"
							label={t("settings.matrix.countsLabel")}
							description={
								<span>
									{t("settings.matrix.counts", {
										projects: status?.projects ?? 0,
										sessions: status?.sessions ?? 0,
										messages: status?.backfilled ?? 0,
										unknown: status?.pendingControls ?? 0,
									})}
								</span>
							}
						/>
						<SettingsRow
							label={t("settings.matrix.syncNotReadyLabel")}
							description={<span>{t("settings.matrix.syncNotReady")}</span>}
						/>
						<SettingsRow
							rowId="matrix-actions"
							label={t("settings.matrix.actions")}
							control={
								<div className="flex flex-wrap gap-8">
									<Button
										variant="outline"
										size="m"
										iconLeft={RiRefreshLine}
										disabled={busy}
										onClick={sync}
									>
										{t("settings.matrix.syncNow")}
									</Button>
									<Button
										variant="outline"
										size="m"
										iconLeft={RiLogoutBoxLine}
										disabled={busy}
										onClick={() => setConfirmDisconnect(true)}
									>
										{t("settings.matrix.disconnect")}
									</Button>
								</div>
							}
						/>
					</>
				) : (
					<>
						<SettingsRow
							rowId="matrix-homeserver"
							label={t("settings.matrix.homeserverLabel")}
							control={
								<input
									tabIndex={0}
									type="url"
									autoComplete="url"
									value={homeserver}
									onChange={(event) => setHomeserver(event.target.value)}
									aria-label={t("settings.matrix.homeserverLabel")}
									placeholder={t("settings.matrix.homeserverPlaceholder")}
									className={inputClass("l", "w-full")}
								/>
							}
						/>
						<SettingsRow
							rowId="matrix-bot"
							label={t("settings.matrix.botLabel")}
							control={
								<input
									tabIndex={0}
									value={botUserId}
									onChange={(event) => setBotUserId(event.target.value)}
									aria-label={t("settings.matrix.botLabel")}
									placeholder={t("settings.matrix.botPlaceholder")}
									className={inputClass("l", "w-full")}
								/>
							}
						/>
						<SettingsRow
							rowId="matrix-controller"
							label={t("settings.matrix.controllerLabel")}
							control={
								<input
									tabIndex={0}
									value={controllerUserId}
									onChange={(event) => setControllerUserId(event.target.value)}
									aria-label={t("settings.matrix.controllerLabel")}
									placeholder={t("settings.matrix.controllerPlaceholder")}
									className={inputClass("l", "w-full")}
								/>
							}
						/>
						<SettingsRow
							rowId="matrix-login-mode"
							label={t("settings.matrix.loginMode")}
							control={
								<div className="flex gap-8">
									<Button
										variant={mode === "password" ? "primary" : "outline"}
										size="s"
										onClick={() => {
											setMode("password");
											setSecret("");
										}}
									>
										{t("settings.matrix.passwordMode")}
									</Button>
									<Button
										variant={mode === "access-token" ? "primary" : "outline"}
										size="s"
										onClick={() => {
											setMode("access-token");
											setSecret("");
										}}
									>
										{t("settings.matrix.tokenMode")}
									</Button>
								</div>
							}
						/>
						<SettingsRow
							rowId="matrix-secret"
							label={secretName}
							control={
								<input
									tabIndex={0}
									aria-label={secretName}
									type="password"
									autoComplete={mode === "password" ? "new-password" : "off"}
									value={secret}
									onChange={(event) => setSecret(event.target.value)}
									className={inputClass("l", "w-full")}
								/>
							}
						/>
						<SettingsRow
							rowId="matrix-plaintext"
							label={t("settings.matrix.plaintextLabel")}
							description={
								<p className="text-feedback-warning">{t("settings.matrix.plaintextWarning")}</p>
							}
							control={
								<label className="flex items-start gap-8">
									<input
										tabIndex={0}
										type="checkbox"
										checked={acknowledged}
										onChange={(event) => setAcknowledged(event.target.checked)}
									/>
									<span>{t("settings.matrix.plaintextConfirm")}</span>
								</label>
							}
						/>
						{protocol >= MATRIX_PRIVATE_NETWORK_PROTOCOL_VERSION ? (
							<SettingsRow
								rowId="matrix-network-consent"
								label={t("settings.matrix.networkConsentLabel")}
								description={t("settings.matrix.networkConsentWarning")}
								control={
									<label className="flex items-start gap-8">
										<input
											tabIndex={0}
											type="checkbox"
											disabled={!canonicalHomeserver}
											checked={
												canonicalHomeserver !== null && networkConsent === canonicalHomeserver
											}
											onChange={(event) =>
												setNetworkConsent(event.target.checked ? canonicalHomeserver : null)
											}
										/>
										<span>
											{t("settings.matrix.networkConsentConfirm", {
												homeserver: canonicalHomeserver ?? homeserver,
											})}
										</span>
									</label>
								}
							/>
						) : null}
						<SettingsLine rowId="matrix-login">
							<Button
								tabIndex={0}
								variant="primary"
								size="m"
								data-testid="matrix-login-button"
								aria-busy={busy || undefined}
								disabled={busy}
								onClick={submit}
							>
								{busy ? t("settings.matrix.working") : t("settings.matrix.loginAction")}
							</Button>
						</SettingsLine>
					</>
				)}
				{failed ? (
					<SettingsRow
						label={t("settings.matrix.failureLabel")}
						description={<T i18nKey="settings.matrix.failure" />}
					/>
				) : null}
			</SettingsGroup>
			<ConfirmDialog
				open={confirmDisconnect}
				title={t("settings.matrix.disconnect")}
				description={t("settings.matrix.disconnectConfirm")}
				confirmLabel={t("settings.matrix.disconnect")}
				cancelLabel={t("common.cancel")}
				onOpenChange={setConfirmDisconnect}
				onConfirm={() => {
					setConfirmDisconnect(false);
					void request("matrix.disconnect", {});
				}}
			/>
		</MatrixSettingsFrame>
	);
}

import { RiKeyLine as KeyRound, RiLoginBoxLine as LogIn } from "@remixicon/react";
import type { ProviderStatus } from "@thinkrail/contracts";
import { useT } from "@thinkrail/locales/react";
import { Button } from "@thinkrail/ui/button";
import type { useSettingsListRow } from "@/settingsKit";

type ListRow = ReturnType<typeof useSettingsListRow>;

const COMPANION_API_KEY_PROVIDERS: Readonly<Record<string, string>> = {
	"google-ai-ultra": "google",
};

export interface PairedProviderRow {
	provider: ProviderStatus;
	apiKeyProvider?: ProviderStatus;
}

export function pairProviderRows(rows: readonly ProviderStatus[]): PairedProviderRow[] {
	const apiKeyOnlyById = new Map<string, ProviderStatus>();
	for (const row of rows) {
		if (row.canApiKey && !row.canOAuth) apiKeyOnlyById.set(row.id, row);
	}

	const pairedApiKeyIds = new Set<string>();
	const companions = new Map<string, ProviderStatus>();
	for (const row of rows) {
		if (!row.canOAuth || row.canApiKey) continue;
		const companionId = COMPANION_API_KEY_PROVIDERS[row.id];
		if (!companionId) continue;
		const companion = apiKeyOnlyById.get(companionId);
		if (!companion) continue;
		companions.set(row.id, companion);
		pairedApiKeyIds.add(companion.id);
	}

	return rows.flatMap((provider): PairedProviderRow[] => {
		if (pairedApiKeyIds.has(provider.id)) return [];
		const apiKeyProvider = companions.get(provider.id);
		return [apiKeyProvider ? { provider, apiKeyProvider } : { provider }];
	});
}

export function matchesProviderQuery(row: PairedProviderRow, query: string): boolean {
	const needle = query.trim().toLowerCase();
	if (!needle) return true;
	const matches = (provider: ProviderStatus) =>
		provider.name.toLowerCase().includes(needle) || provider.id.toLowerCase().includes(needle);
	return matches(row.provider) || (row.apiKeyProvider ? matches(row.apiKeyProvider) : false);
}

export interface ProviderRowActions {
	primary: ListRow["primaryProps"];
	side: ListRow["sideProps"];
}

export function ProviderRow({
	provider,
	apiKeyProvider,
	busy,
	onSignIn,
	onApiKey,
	actions,
}: {
	provider: ProviderStatus;
	apiKeyProvider?: ProviderStatus;
	busy: boolean;
	onSignIn: () => void;
	onApiKey: () => void;
	actions?: ProviderRowActions;
}) {
	const t = useT();
	const apiKeyTarget = apiKeyProvider ?? (provider.canApiKey ? provider : undefined);
	return (
		<div
			data-testid="provider-signin-row"
			data-provider={provider.id}
			data-configured="false"
			className="flex min-h-settings-list-row items-center gap-8 border-border-muted border-b"
		>
			<span className="min-w-0 flex-1 truncate tr-text-ui text-text-default">{provider.name}</span>
			<div className="flex shrink-0 items-center gap-4">
				{provider.canOAuth && (
					<Button
						variant="soft-primary"
						size="m"
						iconLeft={LogIn}
						data-testid="provider-signin"
						data-provider={provider.id}
						{...actions?.primary}
						disabled={busy}
						onClick={onSignIn}
					>
						{t("settings.providers.signIn")}
					</Button>
				)}
				{apiKeyTarget && (
					<Button
						variant="outline"
						size="m"
						iconLeft={KeyRound}
						data-testid="provider-apikey"
						data-provider={apiKeyTarget.id}
						{...(provider.canOAuth ? actions?.side : actions?.primary)}
						disabled={busy}
						onClick={onApiKey}
					>
						{t("settings.providers.apiKey")}
					</Button>
				)}
			</div>
		</div>
	);
}

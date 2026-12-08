import { RiQrCodeLine } from "@remixicon/react";
import { useT } from "@thinkrail/locales/react";
import { Button } from "@thinkrail/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@thinkrail/ui/popover";
import { QRCodeSVG } from "qrcode.react";

export function ConnectionAddress({ url }: { url: string }) {
	const t = useT();
	const title = t("settings.connection.qrCode", { url });
	return (
		<div className="flex flex-wrap items-center gap-8 py-4">
			<p className="min-w-0 flex-1 tr-code-text wrap-anywhere text-text-default">{url}</p>
			<Popover>
				<PopoverTrigger asChild>
					<Button
						variant="outline"
						size="s"
						iconLeft={RiQrCodeLine}
						aria-label={t("settings.connection.showQrCodeFor", { url })}
					>
						{t("settings.connection.showQrCode")}
					</Button>
				</PopoverTrigger>
				<PopoverContent align="end" aria-label={title} className="flex w-240 flex-col gap-8 p-12">
					<p className="tr-text-ui text-text-default">{t("settings.connection.scanQrCode")}</p>
					<QRCodeSVG
						value={url}
						size={192}
						marginSize={4}
						role="img"
						aria-label={title}
						className="h-auto max-w-full self-center"
					/>
					<p className="tr-code-text wrap-anywhere text-text-muted">{url}</p>
				</PopoverContent>
			</Popover>
		</div>
	);
}

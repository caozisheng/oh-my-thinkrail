import { LATEST_DOWNLOAD_URL } from "./repository";

export function initDownloadThanks(doc: Document = document): void {
	const dialog = doc.querySelector<HTMLDialogElement>("[data-download-thanks]");
	if (!dialog || dialog.dataset.downloadThanksReady === "true") return;
	dialog.dataset.downloadThanksReady = "true";
	dialog
		.querySelector("[data-download-thanks-close]")
		?.addEventListener("click", () => dialog.close());
	const downloads = new Set(
		[
			"thinkrail-desktop-darwin-arm64.dmg",
			"thinkrail-desktop-darwin-x64.dmg",
			"thinkrail-desktop-windows-x64.zip",
			"thinkrail-desktop-linux-arm64.tar.gz",
			"thinkrail-desktop-linux-x64.tar.gz",
		].map((asset) => `${LATEST_DOWNLOAD_URL}/${asset}`),
	);
	doc.addEventListener("click", (event) => {
		if (event.button !== 0 || !(event.target instanceof Element) || dialog.open) return;
		const href = event.target.closest("a[href]")?.getAttribute("href");
		if (href && downloads.has(href)) dialog.showModal();
	});
}

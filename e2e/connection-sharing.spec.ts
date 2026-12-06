import { expect, test } from "@playwright/test";
import { openSettingsSection } from "./fixtures/app";

test("sharing shows host LAN and Tailscale URLs, with a refreshable discovery failure", async ({
	page,
}) => {
	let failed = false;
	await page.routeWebSocket(/\/ws(\?|$)/, (browser) => {
		const server = browser.connectToServer();
		browser.onMessage((message) => {
			const frame = JSON.parse(String(message));
			if (frame.method !== "connection.get") return server.send(message);
			browser.send(
				JSON.stringify(
					failed
						? { id: frame.id, ok: false, error: "probe unavailable" }
						: {
								id: frame.id,
								ok: true,
								result: {
									enabled: true,
									port: 24243,
									localUrls: ["http://192.168.1.2:24243"],
									tailscale: {
										state: "online",
										urls: ["http://100.64.0.2:24243", "http://host.tail123.ts.net:24243"],
									},
								},
							},
				),
			);
		});
	});
	await page.goto("/");
	await expect(page.getByTestId("connection-status")).toHaveAttribute("data-status", "connected");
	await openSettingsSection(page, "connection");
	const section = page.getByTestId("settings-connection");
	await expect(section).toContainText("http://192.168.1.2:24243");
	await expect(section).toContainText("http://100.64.0.2:24243");
	await expect(section).toContainText("http://host.tail123.ts.net:24243");
	failed = true;
	await section.getByRole("button", { name: "Refresh addresses" }).click();
	await expect(section).toContainText("Could not load host addresses");
	await expect(page.getByTestId("external-access-toggle")).toBeDisabled();
	failed = false;
	await section.getByRole("button", { name: "Refresh addresses" }).click();
	await expect(section).toContainText("http://host.tail123.ts.net:24243");
});

test("external access defaults off, reconnects on change and synchronizes browser clients", async ({
	page,
	context,
}) => {
	await page.goto("/");
	await expect(page.getByTestId("connection-status")).toHaveAttribute("data-status", "connected");
	await openSettingsSection(page, "connection");
	const toggle = page.getByTestId("external-access-toggle");
	await expect(toggle).toBeEnabled();
	await expect(toggle).toHaveAttribute("aria-checked", "false");
	const other = await context.newPage();
	await other.goto("/");
	await expect(other.getByTestId("connection-status")).toHaveAttribute("data-status", "connected");
	await openSettingsSection(other, "connection");
	try {
		await toggle.click();
		await expect(toggle).toHaveAttribute("aria-checked", "true");
		await expect(toggle).toBeEnabled();
		await expect(other.getByTestId("external-access-toggle")).toHaveAttribute(
			"aria-checked",
			"true",
		);
		await expect(page.getByTestId("settings-connection")).toContainText("Local network");
		await page.reload();
		await openSettingsSection(page, "connection");
		await expect(toggle).toHaveAttribute("aria-checked", "true");
		await expect(toggle).toBeEnabled();
	} finally {
		if ((await toggle.getAttribute("aria-checked")) === "true") await toggle.click();
		await expect(toggle).toHaveAttribute("aria-checked", "false");
		await expect(toggle).toBeEnabled();
		await expect(other.getByTestId("external-access-toggle")).toHaveAttribute(
			"aria-checked",
			"false",
		);
		await other.close();
	}
});

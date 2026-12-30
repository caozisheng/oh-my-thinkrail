import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { desktopInstallerPlatforms } from "./installCommands";
import { LATEST_DOWNLOAD_URL } from "./repository";

test("download thanks recognizes the site's current upstream desktop links", () => {
	const source = readFileSync(new URL("./downloadThanks.ts", import.meta.url), "utf8");
	expect(source).toContain('import { LATEST_DOWNLOAD_URL } from "./repository"');
	expect(source).toContain(`].map((asset) => \`\${LATEST_DOWNLOAD_URL}/\${asset}\`)`);
	const assets = [...source.matchAll(/"(thinkrail-desktop-[^"]+)"/g)].map((match) => match[1]);
	expect(assets.map((asset) => `${LATEST_DOWNLOAD_URL}/${asset}`).sort()).toEqual(
		desktopInstallerPlatforms
			.flatMap((platform) => platform.downloads.map(({ href }) => href))
			.sort(),
	);
});

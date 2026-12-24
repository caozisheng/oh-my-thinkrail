import type { ServerExtension } from "@thinkrail/extension-sdk/server";

export default {
	name: "tomato-issue-workflow",
	title: "Tomato Issue workflow",
	description:
		"Guides Issue implementation through design, validation and delivery using the host's Issue tools.",
	extensions: [],
	skillPackages: [".."],
} satisfies ServerExtension;

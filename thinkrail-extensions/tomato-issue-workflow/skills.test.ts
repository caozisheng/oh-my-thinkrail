import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";
import { loadSkillsFromDir } from "@earendil-works/pi-coding-agent";
import manifest from "./package.json";
import extension from "./server/index";

test("discovers the Issue workflow through its extension skill package", () => {
	expect(extension.skillPackages).toEqual([manifest.name]);
	const results = manifest.pi.skills.map((root) =>
		loadSkillsFromDir({
			dir: fileURLToPath(new URL(root, import.meta.url)),
			source: manifest.name,
		}),
	);
	expect(results.flatMap((result) => result.diagnostics)).toEqual([]);
	const skills = results.flatMap((result) => result.skills);
	expect(skills).toHaveLength(1);
	expect(skills[0]).toMatchObject({
		name: extension.name,
		filePath: fileURLToPath(new URL("./skills/tomato-issue-workflow/SKILL.md", import.meta.url)),
		disableModelInvocation: false,
	});
});

import type { Element, Root } from "hast";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import type { MarkdownRehypePlugins } from "../host";
import { sourceLineRehype } from "./sourceLines";

export const DOCUMENT_ID_PREFIX = "user-content-";

export const DOCUMENT_HTML_SCHEMA: typeof defaultSchema = {
	...defaultSchema,
	clobberPrefix: DOCUMENT_ID_PREFIX,
	tagNames: [...(defaultSchema.tagNames ?? []), "mdalert"],
	attributes: {
		...defaultSchema.attributes,
		code: [
			...(defaultSchema.attributes?.code ?? []).filter(
				(attribute) => !Array.isArray(attribute) || attribute[0] !== "className",
			),
			["className", /^language-./, "math-inline", "math-display"],
		],
		mdalert: ["variant"],
		source: [...(defaultSchema.attributes?.source ?? []), "srcSet", "media", "type", "sizes"],
	},
};

function preserveMathBlocks() {
	return (tree: Root) => {
		const visit = (node: Root | Element): void => {
			for (const child of node.children) {
				if (child.type !== "element") continue;
				if (node.type === "element" && node.tagName === "pre" && child.tagName === "code") {
					const classes = child.properties.className;
					if (Array.isArray(classes) && classes.includes("language-math")) {
						child.tagName = "span";
						child.properties.className = [...classes, "math-display"];
					}
				}
				visit(child);
			}
		};
		visit(tree);
	};
}

export function documentRehypePlugins(stampOffset?: number): MarkdownRehypePlugins {
	const plugins: NonNullable<MarkdownRehypePlugins> = [
		rehypeRaw,
		[rehypeSanitize, DOCUMENT_HTML_SCHEMA],
		preserveMathBlocks,
		[rehypeKatex, { trust: false, errorColor: "var(--feedback-error)" }],
	];
	if (stampOffset !== undefined) plugins.push([sourceLineRehype, { offset: stampOffset }]);
	return plugins;
}

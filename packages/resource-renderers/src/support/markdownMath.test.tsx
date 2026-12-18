import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { TestMarkdown, testLinks } from "../testing/markdown";
import { MarkdownDocument } from "./MarkdownPreview";

function render(content: string): string {
	return renderToStaticMarkup(
		<MarkdownDocument
			content={content}
			workspaceId="ws"
			path="MATH.md"
			Markdown={TestMarkdown}
			links={testLinks}
			stampLines
		/>,
	);
}

test("documents render inline, display and fenced math with accessible MathML", () => {
	const html = render("Inline $x^2$.\n\n$$\n\\frac{a}{b}\n$$\n\n```math\nE=mc^2\n```");
	expect(html.match(/class="katex"/g)).toHaveLength(3);
	expect(html.match(/class="katex-display"/g)).toHaveLength(2);
	expect(html.match(/<math /g)).toHaveLength(3);
	expect(html).toContain('encoding="application/x-tex"');
});

test("math delimiters stay literal in inline code, ordinary fences and escaped text", () => {
	const html = render("`$x^2$`\n\n```text\n$$x$$\n```\n\nEscaped \\$literal\\$.");
	expect(html).not.toContain('class="katex"');
	expect(html).toContain("$x^2$");
	expect(html).toContain("$$x$$");
	expect(html).toContain("$literal$");
});

test("invalid math stays readable and later document blocks still render", () => {
	const html = render("$\\frac{a}$\n\n# After the error\n\n$y=1$");
	expect(html).toContain('class="katex-error"');
	expect(html).toContain("\\frac{a}");
	expect(html).toContain('id="user-content-after-the-error"');
	expect(html).toContain('class="katex"');
});

test("unknown math commands remain visible in the error color", () => {
	const html = render("$\\notARealCommand{x}$");
	expect(html).toContain("\\notARealCommand");
	expect(html).toContain("var(--feedback-error)");
});

test("display formulas preserve raw-file ranges for review and line navigation", () => {
	const html = render("---\ntitle: math\n---\n$$\nx^2\n$$\n\n```math\ny^2\n```");
	expect(html).toMatch(
		/<pre[^>]*data-md-line-start="4"[^>]*data-md-line-end="6"[^>]*><span class="katex-display"/,
	);
	expect(html).toMatch(
		/<pre[^>]*data-md-line-start="8"[^>]*data-md-line-end="10"[^>]*><span class="katex-display"/,
	);
});

test("document math keeps untrusted commands disabled and input HTML sanitized", () => {
	const html = render(
		'$\\href{javascript:alert(1)}{click}$\n\n<img src="x" onerror="bad()">\n\n<div style="position:fixed">text</div>',
	);
	expect(html).not.toContain('href="javascript:');
	expect(html).not.toContain("onerror");
	expect(html).not.toContain("position:fixed");
	expect(html).toContain("text");
});

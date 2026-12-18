import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";

export interface SourceLineRange {
	startLine: number;
	endLine: number;
}

interface SourceNode {
	type: string;
	tagName?: string;
	properties?: Record<string, unknown>;
	position?: { start: { line: number }; end: { line: number } } | undefined;
	children?: SourceNode[];
}

export function sourceLineRehype(options?: { offset?: number }): (tree: SourceNode) => void {
	const offset = options?.offset ?? 0;
	const visit = (node: SourceNode): void => {
		if (node.type === "element" && node.position && node.properties) {
			node.properties["data-md-line-start"] = node.position.start.line + offset;
			node.properties["data-md-line-end"] = node.position.end.line + offset;
		}
		for (const child of node.children ?? []) visit(child);
	};
	return visit;
}

export function sourceBlockAt(container: ParentNode, line: number): HTMLElement | null {
	let best: HTMLElement | null = null;
	let bestStart = 0;
	for (const element of container.querySelectorAll<HTMLElement>("[data-md-line-start]")) {
		const start = Number(element.dataset.mdLineStart);
		if (start <= line && start > bestStart) {
			best = element;
			bestStart = start;
		}
	}
	return best;
}

export function closedDetailsAround(element: Element, root: Element): HTMLElement[] {
	const closed: HTMLElement[] = [];
	let child = element;
	for (let node = element.parentElement; node && node !== root; node = node.parentElement) {
		if (node.tagName === "DETAILS" && !node.hasAttribute("open") && child.tagName !== "SUMMARY")
			closed.push(node);
		child = node;
	}
	return closed;
}

export function openDetailsAround(element: Element, root: Element): void {
	for (const details of closedDetailsAround(element, root)) details.setAttribute("open", "");
}

export interface StampedHeading {
	element: HTMLElement;
	line: number;
	depth: number;
	text: string;
	hidden: boolean;
}

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

// A heading's label as rendered: its text, with each image read as its alt text,
// so `# ![Overview](diagram.png)` is "Overview" rather than an empty heading.
function renderedLabel(node: Node): string {
	if (node.nodeType === TEXT_NODE) return node.nodeValue ?? "";
	if (node.nodeType === ELEMENT_NODE && (node as Element).tagName === "IMG") {
		return (node as Element).getAttribute("alt") ?? "";
	}
	return Array.from(node.childNodes, renderedLabel).join("");
}

export function stampedHeadings(container: HTMLElement): StampedHeading[] {
	return Array.from(container.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")).flatMap(
		(element) => {
			const line = Number(element.dataset.mdLineStart);
			const text = renderedLabel(element).replace(/\s+/g, " ").trim();
			if (!(line >= 1) || !text) return [];
			const depth = Number(element.tagName.slice(1));
			const hidden = closedDetailsAround(element, container).length > 0;
			return [{ element, line, depth, text, hidden }];
		},
	);
}

export function revealSourceLine(
	container: HTMLElement,
	line: number,
	onRevealed: () => void,
): () => void {
	const reveal = () => {
		const block =
			sourceBlockAt(container, line) ??
			container.querySelector<HTMLElement>("[data-md-line-start]");
		if (!block) return false;
		openDetailsAround(block, container);
		block.scrollIntoView({ block: "start" });
		onRevealed();
		return true;
	};
	if (reveal()) return () => {};
	const observer = new MutationObserver(() => {
		if (reveal()) observer.disconnect();
	});
	observer.observe(container, { childList: true, subtree: true });
	return () => observer.disconnect();
}

export function frontmatterOffset(raw: string, stripped: string): number {
	return Math.max(0, raw.split("\n").length - stripped.split("\n").length);
}

export interface LineSpan {
	start: number;
	end: number;
}

const documentParser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);

export function indivisibleSpans(stripped: string): LineSpan[] {
	const spans: LineSpan[] = [];
	const visit = (node: SourceNode): void => {
		if (["code", "table", "math"].includes(node.type) && node.position) {
			spans.push({ start: node.position.start.line, end: node.position.end.line });
			return;
		}
		for (const child of node.children ?? []) visit(child);
	};
	visit(documentParser.parse(stripped));
	return spans;
}

export function snapSplitLine(spans: readonly LineSpan[], line: number): number {
	for (const span of spans) if (line >= span.start && line < span.end) return span.end;
	return line;
}

function stampedAncestor(node: Node | null, root: HTMLElement): HTMLElement | null {
	let el = node instanceof HTMLElement ? node : (node?.parentElement ?? null);
	while (el && el !== root.parentElement) {
		if (el.hasAttribute?.("data-md-line-start")) return el;
		el = el.parentElement;
	}
	return null;
}

export function stampedSelectionLines(container: HTMLElement): SourceLineRange | null {
	const sel = window.getSelection();
	if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
	const range = sel.getRangeAt(0);
	const startBlock = stampedAncestor(range.startContainer, container);
	const endBlock = stampedAncestor(range.endContainer, container);
	if (!startBlock || !endBlock) return null;
	const num = (el: HTMLElement, attr: string) => Number(el.getAttribute(attr)) || 0;
	const startLine = num(startBlock, "data-md-line-start");
	const boundaryOnly = endBlock !== startBlock && range.endOffset === 0;
	let effectiveEnd: HTMLElement = endBlock;
	if (boundaryOnly) {
		let prev = endBlock.previousElementSibling;
		while (prev && !(prev instanceof HTMLElement && prev.hasAttribute("data-md-line-start")))
			prev = prev.previousElementSibling;
		effectiveEnd = prev instanceof HTMLElement ? prev : startBlock;
	}
	const endLine = num(effectiveEnd, "data-md-line-end");
	if (startLine < 1 || endLine < 1) return null;
	return { startLine, endLine: Math.max(startLine, endLine) };
}

const REGION_BLOCKS = "p, li, h1, h2, h3, h4, h5, h6, pre, blockquote, td, th";

export function markReviewRegions(container: HTMLElement, ranges: SourceLineRange[]): void {
	for (const el of container.querySelectorAll(".review-region"))
		el.classList.remove("review-region");
	if (ranges.length === 0) return;
	for (const el of container.querySelectorAll<HTMLElement>(REGION_BLOCKS)) {
		const start = Number(el.getAttribute("data-md-line-start")) || 0;
		const end = Number(el.getAttribute("data-md-line-end")) || 0;
		if (start < 1 || end < 1) continue;
		if (el.querySelector(REGION_BLOCKS)) continue;
		if (ranges.some((r) => start <= r.endLine && end >= r.startLine))
			el.classList.add("review-region");
	}
}

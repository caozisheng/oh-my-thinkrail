import type { Root, RootContent } from "mdast";
import { content as paragraphContent } from "micromark-core-commonmark";
import type {} from "micromark-extension-math";
import type { Code, Construct, State, Tokenizer } from "micromark-util-types";
import type { Processor, Transformer } from "unified";

const lineEnding = (code: Code) => code !== null && code < -2;

const closingDisplay: Construct = {
	partial: true,
	tokenize(effects, ok, nok) {
		return slash;
		function slash(code: Code): State | undefined {
			if (code !== 92) return nok(code);
			effects.enter("mathFlowFence");
			effects.enter("mathFlowFenceSequence");
			effects.consume(code);
			return bracket;
		}
		function bracket(code: Code): State | undefined {
			if (code !== 93) return nok(code);
			effects.consume(code);
			effects.exit("mathFlowFenceSequence");
			return after;
		}
		function after(code: Code): State | undefined {
			if (code === 32 || code === -1 || code === -2) {
				effects.consume(code);
				return after;
			}
			effects.exit("mathFlowFence");
			return ok(code);
		}
	},
};

const continuation: Construct = {
	partial: true,
	tokenize(effects, ok, nok) {
		const context = this;
		return start;
		function start(code: Code): State | undefined {
			effects.enter("lineEnding");
			effects.consume(code);
			effects.exit("lineEnding");
			return next;
		}
		function next(code: Code): State | undefined {
			return context.parser.lazy[context.now().line] ? nok(code) : ok(code);
		}
	},
};

const display: Tokenizer = function (effects, ok, nok) {
	const interrupt = this.interrupt;
	return start;
	function start(code: Code): State | undefined {
		effects.enter("mathFlow");
		effects.enter("mathFlowFence");
		effects.enter("mathFlowFenceSequence");
		effects.consume(code);
		return bracket;
	}
	function bracket(code: Code): State | undefined {
		if (code !== 91) return nok(code);
		effects.consume(code);
		effects.exit("mathFlowFenceSequence");
		effects.exit("mathFlowFence");
		return interrupt ? ok : content;
	}
	function content(code: Code): State | undefined {
		if (code === null) return after(code);
		if (lineEnding(code)) return effects.attempt(continuation, content, after)(code);
		if (code === 92) return effects.attempt(closingDisplay, after, value)(code);
		return value(code);
	}
	function value(code: Code): State | undefined {
		effects.enter("mathFlowValue");
		effects.consume(code);
		return code === 92 ? escaped : chunk;
	}
	function escaped(code: Code): State | undefined {
		if (code === null || lineEnding(code)) {
			effects.exit("mathFlowValue");
			return content(code);
		}
		effects.consume(code);
		return chunk;
	}
	function chunk(code: Code): State | undefined {
		if (code === null || lineEnding(code) || code === 92) {
			effects.exit("mathFlowValue");
			return content(code);
		}
		effects.consume(code);
		return chunk;
	}
	function after(code: Code): State | undefined {
		effects.exit("mathFlow");
		if (code !== null && !lineEnding(code)) return effects.attempt(paragraphContent, ok, nok)(code);
		return ok(code);
	}
};

const inline: Tokenizer = (effects, ok, nok) => {
	let close = 41;
	const closing: Construct = {
		partial: true,
		tokenize(effects, ok, nok) {
			return slash;
			function slash(code: Code): State | undefined {
				effects.enter("mathTextSequence");
				effects.consume(code);
				return bracket;
			}
			function bracket(code: Code): State | undefined {
				if (code !== close) return nok(code);
				effects.consume(code);
				effects.exit("mathTextSequence");
				return ok;
			}
		},
	};
	return start;
	function start(code: Code): State | undefined {
		effects.enter("mathText");
		effects.enter("mathTextSequence");
		effects.consume(code);
		return bracket;
	}
	function bracket(code: Code): State | undefined {
		if (code !== 40 && code !== 91) return nok(code);
		close = code === 40 ? 41 : 93;
		effects.consume(code);
		effects.exit("mathTextSequence");
		return content;
	}
	function content(code: Code): State | undefined {
		if (code === null) return nok(code);
		if (code === 92) return effects.attempt(closing, after, value)(code);
		effects.enter(lineEnding(code) ? "lineEnding" : "mathTextData");
		effects.consume(code);
		effects.exit(lineEnding(code) ? "lineEnding" : "mathTextData");
		return content;
	}
	function value(code: Code): State | undefined {
		effects.enter("mathTextData");
		effects.consume(code);
		return escaped;
	}
	function escaped(code: Code): State | undefined {
		if (code === null || lineEnding(code)) {
			effects.exit("mathTextData");
			return content(code);
		}
		effects.consume(code);
		effects.exit("mathTextData");
		return content;
	}
	function after(code: Code): State | undefined {
		effects.exit("mathText");
		return ok(code);
	}
};

export function remarkLatexMath(this: Processor): Transformer<Root> {
	const data = this.data();
	const extensions = data.micromarkExtensions ?? [];
	data.micromarkExtensions = extensions;
	extensions.push({
		flow: { 92: { tokenize: display, concrete: true } },
		text: { 92: { tokenize: inline } },
	});
	return (tree, file) => {
		const source = String(file);
		const visit = (node: Root | RootContent): void => {
			const start = node.position?.start.offset;
			if (
				node.type === "inlineMath" &&
				start !== undefined &&
				source.slice(start, start + 2) === "\\["
			) {
				node.data = { ...node.data, hProperties: { className: ["language-math", "math-display"] } };
			}
			if ("children" in node) for (const child of node.children) visit(child);
		};
		visit(tree);
	};
}

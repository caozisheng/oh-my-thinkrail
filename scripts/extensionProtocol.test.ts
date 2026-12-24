import { expect, test } from "bun:test";
import { ASK_DISCUSS_PROTOCOL_VERSION } from "@thinkrail/contracts";
import { ASK_DISCUSS_PROTOCOL_VERSION as rendererFloor } from "../thinkrail-extensions/ask-user-question/web/protocol";

test("the SDK-only questionnaire keeps the fork's Discuss protocol floor", () => {
	expect(rendererFloor).toBe(ASK_DISCUSS_PROTOCOL_VERSION);
});

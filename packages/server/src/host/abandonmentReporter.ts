import type { Logger } from "../log";

function formatCounts(counts: ReadonlyMap<string, number>): string {
	return [...counts].map(([method, count]) => `${method} ×${count}`).join(", ");
}

export class AbandonmentReporter {
	private readonly counts = new Map<string, number>();
	private readonly log: Pick<Logger, "debug" | "warn">;

	constructor(log: Pick<Logger, "debug" | "warn">) {
		this.log = log;
	}

	record(methods: readonly string[]): void {
		if (methods.length === 0) return;
		const batch = new Map<string, number>();
		for (const method of methods) {
			batch.set(method, (batch.get(method) ?? 0) + 1);
			this.counts.set(method, (this.counts.get(method) ?? 0) + 1);
		}
		this.log.debug(`requests abandoned before their handlers settled: ${formatCounts(batch)}`);
	}

	flush(): void {
		if (this.counts.size === 0) return;
		this.log.warn(`abandoned request summary: ${formatCounts(this.counts)}`);
		this.counts.clear();
	}
}

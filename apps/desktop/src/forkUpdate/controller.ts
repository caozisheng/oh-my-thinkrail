import type { ForkUpdateBridge, ForkUpdateState } from "@thinkrail/contracts";
import { CodedError } from "@thinkrail/shared/codedError";
import { desktopError } from "../errorReporting";
import { type ForkUpdateAdvisoryStore, shouldNotify } from "./advisory";
import { ForkInstallerError } from "./download";
import { compareForkVersion, type ForkRelease, forkReleaseUrl } from "./release";

const AUTO_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const AUTO_CHECK_JITTER_RATIO = 0.1;

type CancelSchedule = () => void;

export interface ForkUpdateControllerDependencies {
	enabled: boolean;
	version: string;
	latestRelease(): Promise<ForkRelease | null>;
	downloadInstaller?(
		release: ForkRelease,
		onProgress: (progress: NonNullable<ForkUpdateState["progress"]>) => void,
	): Promise<{ setupPath: string; stagingDirectory: string }>;
	launchInstaller?(installer: { setupPath: string; stagingDirectory: string }): Promise<void>;
	notify(version: string): void;
	openExternal(url: string): void;
	windowFocused?(): boolean;
	advisory?: ForkUpdateAdvisoryStore;
	schedule?(delayMs: number, callback: () => void): CancelSchedule;
	random?(): number;
}

export interface ForkUpdateController extends ForkUpdateBridge {
	start(): void;
	dispose(): void;
}

function defaultSchedule(delayMs: number, callback: () => void): CancelSchedule {
	const timer = setTimeout(callback, delayMs);
	return () => clearTimeout(timer);
}

export function createForkUpdateController(
	dependencies: ForkUpdateControllerDependencies,
): ForkUpdateController {
	const schedule = dependencies.schedule ?? defaultSchedule;
	const random = dependencies.random ?? Math.random;
	const listeners = new Set<(state: ForkUpdateState) => void>();
	let state: Readonly<ForkUpdateState> = Object.freeze({
		revision: 0,
		status: dependencies.enabled ? "idle" : "disabled",
		version: dependencies.version,
		availableVersion: null,
		installerAvailable: false,
		error: null,
	});
	let cancelScheduled: CancelSchedule | undefined;
	let checking = false;
	let installing = false;
	let offer: ForkRelease | null = null;
	let started = false;
	let disposed = false;

	const publish = (
		patch: Partial<
			Pick<
				ForkUpdateState,
				"status" | "availableVersion" | "installerAvailable" | "error" | "failure" | "progress"
			>
		>,
	): void => {
		if (disposed) return;
		const next = { ...state, ...patch };
		if (
			next.status === state.status &&
			next.availableVersion === state.availableVersion &&
			next.installerAvailable === state.installerAvailable &&
			next.failure === state.failure &&
			next.progress === state.progress &&
			next.error === state.error
		)
			return;
		state = Object.freeze({ ...next, revision: state.revision + 1 });
		for (const listener of listeners) {
			try {
				listener(state);
			} catch (error) {
				desktopError("forkUpdate", "fork update listener failed", error);
			}
		}
	};

	const notifyIfDue = (version: string): void => {
		const advisory = dependencies.advisory;
		const lastNotifiedVersion = advisory?.readLastNotifiedVersion() ?? null;
		if (
			!shouldNotify({
				availableVersion: version,
				windowFocused: dependencies.windowFocused?.() ?? true,
				lastNotifiedVersion,
			})
		) {
			return;
		}
		advisory?.writeLastNotifiedVersion(version);
		try {
			dependencies.notify(version);
		} catch (error) {
			desktopError("forkUpdate", "fork update notification failed", error);
		}
	};

	const accept = (release: ForkRelease | null): void => {
		if (release && compareForkVersion(state.version, release) === "newer") {
			offer = release;
			publish({
				status: "available",
				availableVersion: release.version,
				installerAvailable: Boolean(release.installer),
				error: null,
				...(state.failure ? { failure: null } : {}),
			});
			notifyIfDue(release.version);
			return;
		}
		publish({
			status: state.availableVersion === null ? "idle" : "available",
			error: null,
			...(state.failure ? { failure: null } : {}),
		});
	};

	const scheduleNextCheck = (): void => {
		if (!started || disposed) return;
		cancelScheduled?.();
		const unit = Math.min(1, Math.max(0, random()));
		const jitter = (unit * 2 - 1) * AUTO_CHECK_INTERVAL_MS * AUTO_CHECK_JITTER_RATIO;
		cancelScheduled = schedule(Math.round(AUTO_CHECK_INTERVAL_MS + jitter), () => {
			cancelScheduled = undefined;
			void runCheck();
		});
	};

	const runCheck = async (): Promise<void> => {
		if (!dependencies.enabled || disposed || checking || installing) return;
		checking = true;
		publish({ status: "checking", error: null });
		try {
			const release = await dependencies.latestRelease();
			if (!disposed && !installing) accept(release);
		} catch {
			if (!disposed && !installing)
				publish({ status: state.availableVersion === null ? "idle" : "available" });
		} finally {
			checking = false;
			scheduleNextCheck();
		}
	};

	return {
		getState: async () => ({ ...state }),
		checkNow: async () => {
			if (!dependencies.enabled || disposed) return;
			cancelScheduled?.();
			cancelScheduled = undefined;
			started = true;
			await runCheck();
		},
		installUpdate: async () => {
			const candidate = offer;
			if (
				disposed ||
				!dependencies.enabled ||
				checking ||
				installing ||
				!candidate?.installer ||
				!dependencies.downloadInstaller ||
				!dependencies.launchInstaller
			)
				return;
			installing = true;
			publish({ status: "downloading", error: null, failure: null, progress: null });
			void (async () => {
				let installingSetup = false;
				try {
					const installer = await dependencies.downloadInstaller?.(candidate, (progress) => {
						if (state.status === "downloading")
							publish({ progress: Object.freeze({ ...progress }) });
					});
					if (!installer || disposed) return;
					installingSetup = true;
					publish({ status: "installing", progress: null });
					await dependencies.launchInstaller?.(installer);
				} catch (error) {
					if (!disposed) {
						publish({
							status: "failed",
							error: installingSetup ? "install" : "download",
							failure: error instanceof ForkInstallerError ? error.reason : null,
							progress: null,
						});
					}
					desktopError(
						"forkUpdate",
						"fork installer update failed",
						error instanceof ForkInstallerError
							? error
							: new CodedError(
									installingSetup ? "FORK_UPDATE_INSTALL_FAILED" : "FORK_UPDATE_DOWNLOAD_FAILED",
									error instanceof Error ? error.message : String(error),
								),
					);
				} finally {
					installing = false;
				}
			})();
		},
		openReleases: async () => {
			const version = state.availableVersion;
			if (version === null || disposed) return;
			try {
				dependencies.openExternal(forkReleaseUrl(`v${version}`));
			} catch (error) {
				desktopError("forkUpdate", "could not open the fork releases page", error);
			}
		},
		subscribe: (listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		start: () => {
			if (!dependencies.enabled || started || disposed) return;
			started = true;
			void runCheck();
		},
		dispose: () => {
			if (disposed) return;
			disposed = true;
			cancelScheduled?.();
			cancelScheduled = undefined;
			listeners.clear();
		},
	};
}

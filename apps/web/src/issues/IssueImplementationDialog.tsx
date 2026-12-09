import { useT } from "@thinkrail/locales/react";
import { Button } from "@thinkrail/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@thinkrail/ui/dialog";
import { Switch } from "@thinkrail/ui/switch";
import { useState } from "react";

export function IssueImplementationDialog({
	title,
	autoMergeAvailable,
	onClose,
	onConfirm,
}: {
	title: string;
	autoMergeAvailable: boolean;
	onClose: () => void;
	onConfirm: (autoMerge: boolean) => void;
}) {
	const t = useT();
	const [autoMerge, setAutoMerge] = useState(false);
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent data-testid="issue-implementation-dialog" className="max-w-lg">
				<DialogHeader>
					<DialogTitle>{t("issues.implementation.title")}</DialogTitle>
					<DialogDescription>{title}</DialogDescription>
				</DialogHeader>
				{autoMergeAvailable ? (
					<div className="flex items-center justify-between gap-12">
						<div className="flex flex-col gap-4">
							<span className="tr-text-ui text-text-default">
								{t("issues.implementation.autoMerge")}
							</span>
							<span className="tr-text-metadata text-text-subtle">
								{t("issues.implementation.autoMergeHint")}
							</span>
						</div>
						<Switch
							checked={autoMerge}
							label={t("issues.implementation.autoMerge")}
							testId="issue-implementation-auto-merge"
							onCheckedChange={setAutoMerge}
						/>
					</div>
				) : null}
				<DialogFooter>
					<Button variant="outline" onClick={onClose}>
						{t("common.cancel")}
					</Button>
					<Button
						data-testid="issue-implementation-submit"
						onClick={() => onConfirm(autoMergeAvailable && autoMerge)}
					>
						{t("issues.action.implement")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

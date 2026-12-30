import { useEffect, useState } from "react";
import ProcessingHeader from "./components/processing-header";
import PipelineSteps from "./components/pipeline-steps";
import FrameGrid from "./components/frame-grid";
import QualityChart from "./components/quality-chart";
import type { StackProgress } from "../../types/stacker";

type ProcessingPhaseProps = {
  fileName: string;
  /** When the job was created; null until it has been. */
  startedAt: number | null;
  onLeave: () => void;
  progress: StackProgress;
};

function headerLabel(progress: StackProgress): string {
  switch (progress.stage) {
    case "loading":
      return "Loading";
    case "uploading":
      return "Uploading";
    case "queued":
      return progress.waitingInLine ? "Waiting in line" : "Starting";
    case "processing":
      return "Processing";
  }
}

function statusText(progress: StackProgress): string {
  switch (progress.stage) {
    case "loading":
      return "Loading your stack…";
    case "uploading":
      return `Uploading video… ${Math.round(progress.uploadedFraction * 100)}%`;
    case "queued":
      return progress.waitingInLine ? "Waiting in queue..." : "Starting…";
    case "processing":
      return "Extracting, scoring, and stacking frames…";
  }
}

export default function ProcessingPhase({
  fileName,
  startedAt,
  onLeave,
  progress,
}: ProcessingPhaseProps) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (startedAt === null) return;
    const interval = setInterval(
      () => setElapsedMs(Math.max(0, Date.now() - startedAt)),
      100,
    );
    return () => clearInterval(interval);
  }, [startedAt]);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ProcessingHeader
        fileName={fileName}
        label={headerLabel(progress)}
        leaveLabel={progress.stage === "uploading" ? "Cancel" : "Back"}
        onLeave={onLeave}
      />

      <div className="flex flex-1 overflow-hidden">
        <div className="flex flex-1 flex-col items-center justify-center gap-5">
          <FrameGrid />
          <span className="font-mono text-[11px] text-muted-foreground">
            {statusText(progress)}
          </span>
          {progress.stage === "uploading" && (
            <span className="-mt-3 text-xs text-muted-foreground">
              Keep this page open until the upload finishes.
            </span>
          )}
        </div>

        <div className="flex w-92.5 shrink-0 flex-col overflow-y-auto border-l border-border bg-card">
          <div className="border-b border-border px-6 pb-4 pt-5">
            <div className="text-sm font-semibold">Analysis Pipeline</div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              Ranking and selecting best frames
            </div>
          </div>

          <PipelineSteps progress={progress} />
          <div className="border-t border-border" />
          <QualityChart
            selection={
              progress.stage === "processing" ? progress.selection : null
            }
          />
          <div className="border-t border-border" />

          <div className="px-6 py-5">
            <div className="mb-1.5 font-mono text-[10px] text-muted-foreground">
              Elapsed
            </div>
            <div className="font-mono text-xl font-bold">
              {progress.stage === "loading"
                ? "—"
                : `${(elapsedMs / 1000).toFixed(1)}s`}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

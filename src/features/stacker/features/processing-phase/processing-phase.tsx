import { useEffect, useState } from "react";
import ProcessingHeader from "./components/processing-header";
import PipelineSteps from "./components/pipeline-steps";
import FrameGrid from "./components/frame-grid";
import QualityChart from "./components/quality-chart";
import type { StackProgress } from "../../types/stacker";

type ProcessingPhaseProps = {
  fileName: string;
  onCancel: () => void;
  progress: StackProgress;
};

function headerLabel(progress: StackProgress): string {
  switch (progress.stage) {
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
    case "uploading":
      return `Uploading video… ${Math.round(progress.uploadedFraction * 100)}%`;
    case "queued":
      return progress.waitingInLine
        ? "Waiting in line — other videos are being stacked. Yours starts shortly."
        : "Starting…";
    case "processing":
      return "Extracting, scoring, and stacking frames…";
  }
}

export default function ProcessingPhase({
  fileName,
  onCancel,
  progress,
}: ProcessingPhaseProps) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const interval = setInterval(() => setElapsedMs(Date.now() - start), 100);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ProcessingHeader
        fileName={fileName}
        label={headerLabel(progress)}
        onCancel={onCancel}
      />

      <div className="flex flex-1 overflow-hidden">
        <div className="flex flex-1 flex-col items-center justify-center gap-5">
          <FrameGrid />
          <span className="font-mono text-[11px] text-muted-foreground">
            {statusText(progress)}
          </span>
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
              {(elapsedMs / 1000).toFixed(1)}s
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DEFAULT_STACK_SETTINGS } from "@/utils/constants";
import type {
  StackerPhase,
  StackProgress,
  StackResult,
  StackSource,
} from "./types/stacker";
import ProcessingPhase from "./features/processing-phase/processing-phase";
import ResultPhase from "./features/result-phase/result-phase";
import {
  addRecentStack,
  removeRecentStack,
  setJobIdInUrl,
} from "./services/recentStacks";
import {
  resumeStack,
  StackExpiredError,
  stackVideo,
  type JobInfo,
} from "./services/stackVideo";
import { removeBackgroundGlow } from "./services/removeBackgroundGlow";

type StackerProps = {
  source: StackSource;
  onClear: () => void;
  onProceedToEnhance: (file: File) => void;
};

export default function Stacker({
  source,
  onClear,
  onProceedToEnhance,
}: StackerProps) {
  const [phase, setPhase] = useState<StackerPhase>("processing");
  const [result, setResult] = useState<StackResult | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<StackProgress>(
    source.kind === "video"
      ? { stage: "uploading", uploadedFraction: 0 }
      : { stage: "loading" },
  );
  const [job, setJob] = useState<JobInfo | null>(null);
  const [isRemovingGlow, setIsRemovingGlow] = useState(false);
  const [glowError, setGlowError] = useState<string | null>(null);
  const [glowRemovedBlob, setGlowRemovedBlob] = useState<Blob | null>(null);
  const [glowRemovedUrl, setGlowRemovedUrl] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    const controller = new AbortController();

    async function run() {
      try {
        const options = {
          signal: controller.signal,
          onProgress: (p: StackProgress) => {
            if (!ignore) setProgress(p);
          },
          onJob: (info: JobInfo) => {
            if (ignore) return;
            setJob(info);
            if (source.kind === "video") {
              // Saved before the upload, so a reload can find the job.
              addRecentStack(info);
              setJobIdInUrl(info.jobId);
            }
          },
        };
        const stackResult =
          source.kind === "video"
            ? await stackVideo(source.file, DEFAULT_STACK_SETTINGS, options)
            : await resumeStack(source.jobId, options);
        if (ignore) return;
        setResult(stackResult);
        setImageUrl(URL.createObjectURL(stackResult.imageBlob));
        setPhase("result");
      } catch (err) {
        if (ignore || controller.signal.aborted) return;
        if (err instanceof StackExpiredError && source.kind === "job") {
          removeRecentStack(source.jobId);
        }
        setError(err instanceof Error ? err.message : "Stacking failed");
      }
    }

    run();

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [source]);

  const fileName =
    source.kind === "video" ? source.file.name : (job?.fileName ?? "");
  const outputName = `${fileName.replace(/\.[^.]+$/, "")}_stacked.png`;

  const displayedBlob = glowRemovedBlob ?? result?.imageBlob ?? null;
  const displayedImageUrl = glowRemovedUrl ?? imageUrl;

  function handleDownload() {
    if (!displayedBlob) return;
    const url = URL.createObjectURL(displayedBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = outputName;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleLeaveProcessing() {
    // Cancelling an upload abandons the job. After that it finishes on the
    // server, so it stays in the recent list.
    if (progress.stage === "uploading" && job) removeRecentStack(job.jobId);
    onClear();
  }

  function handleBack() {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    if (glowRemovedUrl) URL.revokeObjectURL(glowRemovedUrl);
    onClear();
  }

  function handleEnhance() {
    if (!displayedBlob) return;
    const file = new File([displayedBlob], outputName, { type: "image/png" });
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    if (glowRemovedUrl) URL.revokeObjectURL(glowRemovedUrl);
    onProceedToEnhance(file);
  }

  async function handleRemoveBackgroundGlow() {
    if (!result) return;
    setIsRemovingGlow(true);
    setGlowError(null);
    try {
      const newBlob = await removeBackgroundGlow(result.imageBlob);
      setGlowRemovedBlob(newBlob);
      setGlowRemovedUrl(URL.createObjectURL(newBlob));
    } catch (err) {
      setGlowError(
        err instanceof Error ? err.message : "Failed to remove background glow",
      );
    } finally {
      setIsRemovingGlow(false);
    }
  }

  function handleRevertBackgroundGlow() {
    if (glowRemovedUrl) URL.revokeObjectURL(glowRemovedUrl);
    setGlowRemovedUrl(null);
    setGlowRemovedBlob(null);
    setGlowError(null);
  }

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-10">
        <p className="text-sm text-destructive">{error}</p>
        <Button variant="ghost" onClick={onClear}>
          Back
        </Button>
      </div>
    );
  }

  if (phase === "result" && result && displayedImageUrl) {
    return (
      <ResultPhase
        fileName={fileName}
        result={result}
        imageUrl={displayedImageUrl}
        mode={DEFAULT_STACK_SETTINGS.mode}
        onBack={handleBack}
        onDownload={handleDownload}
        onEnhance={handleEnhance}
        onRemoveBackgroundGlow={handleRemoveBackgroundGlow}
        onRevertBackgroundGlow={handleRevertBackgroundGlow}
        isRemovingGlow={isRemovingGlow}
        isGlowRemoved={glowRemovedUrl !== null}
        glowError={glowError}
      />
    );
  }

  return (
    <ProcessingPhase
      fileName={fileName}
      startedAt={job?.createdAt ?? null}
      onLeave={handleLeaveProcessing}
      progress={progress}
    />
  );
}

import axios from "axios";
import { api } from "@/lib/sharp-skies-api/client";
import type {
  FrameSelection,
  JobPhase,
  StackProgress,
  StackResult,
  StackSettings,
} from "../types/stacker";

// Covers time waiting in line as well as stacking: a burst of jobs above the
// worker's concurrency cap (25) queues the last ones for several minutes.
// Revisit if the cap changes.
const MAX_WAIT_MS = 15 * 60 * 1000;
const POLL_INTERVAL_MS = 2000;
// A job normally starts a few seconds after it's queued (a cold start is
// the slow case). Queued longer than this means it's behind other jobs.
const WAITING_IN_LINE_AFTER_MS = 10_000;
// A brief network blip shouldn't end a long wait.
const MAX_CONSECUTIVE_POLL_ERRORS = 3;

type CreateJobResponse = {
  job_id: string;
  upload: { url: string; fields: Record<string, string> };
  max_upload_bytes: number;
};

// quality_curve: every frame's score, best first, sampled down to ~48 points
// and scaled so the best is 1. Missing on jobs from before the worker sent it.
type SelectionFields = {
  frames_total: number;
  frames_selected: number;
  quality_curve?: number[];
};

type JobResponse = { filename?: string; created_at?: string } & (
  | { status: "pending_upload" | "queued" }
  // The selection arrives with the aligning_stacking phase.
  | ({
      status: "processing";
      phase?: JobPhase | null;
    } & Partial<SelectionFields>)
  | ({
      status: "done";
      top_percent: number;
      elapsed_ms: number;
      result_url: string;
    } & SelectionFields)
  | { status: "failed"; error?: string }
);

type DoneJob = Extract<JobResponse, { status: "done" }>;

// "expired": the server no longer has the job (deleted after 7 days).
export type StackStatus = JobResponse["status"] | "expired";

export type JobInfo = {
  jobId: string;
  fileName: string;
  createdAt: number;
};

type StackOptions = {
  signal?: AbortSignal;
  onProgress?: (progress: StackProgress) => void;
  /** Called once the job exists, before its video is uploaded. */
  onJob?: (job: JobInfo) => void;
};

/** The server no longer has this job. */
export class StackExpiredError extends Error {
  constructor() {
    super("This stack has expired. Stacks are kept for 7 days.");
  }
}

/**
 * Stack a video with the job API:
 * create a job -> upload the video straight to S3 -> start -> poll -> download.
 *
 * The video never passes through the API: `POST /jobs` returns a presigned
 * S3 form, and the finished job returns a short-lived presigned PNG URL.
 */
export async function stackVideo(
  file: File,
  settings: StackSettings,
  options: StackOptions = {},
): Promise<StackResult> {
  const { signal, onProgress, onJob } = options;
  const t0 = performance.now();
  onProgress?.({ stage: "uploading", uploadedFraction: 0 });

  const { data: job } = await api
    .post<CreateJobResponse>(
      "/jobs",
      {
        filename: file.name,
        top_percent: settings.mode === "auto" ? 0 : settings.topPercent,
      },
      { signal },
    )
    .catch(rethrow("Couldn't start stacking"));

  if (file.size > job.max_upload_bytes) {
    const maxMb = Math.floor(job.max_upload_bytes / (1024 * 1024));
    throw new Error(`This video is too large. The limit is ${maxMb} MB.`);
  }
  onJob?.({ jobId: job.job_id, fileName: file.name, createdAt: Date.now() });

  const tUpload = performance.now();
  await uploadToS3(file, job.upload, signal, (fraction) =>
    onProgress?.({ stage: "uploading", uploadedFraction: fraction }),
  );
  const uploadMs = performance.now() - tUpload;

  const tStart = performance.now();
  await api
    .post(`/jobs/${job.job_id}/start`, null, { signal })
    .catch(rethrow("Couldn't start stacking"));
  onProgress?.({ stage: "queued", waitingInLine: false });

  const done = await pollUntilDone(job.job_id, signal, onProgress);
  const startToDoneMs = performance.now() - tStart;

  const tDownload = performance.now();
  const result = await downloadResult(done, signal);
  const resultDownloadMs = performance.now() - tDownload;

  console.info("stack timings", {
    jobId: job.job_id,
    fileBytes: file.size,
    workerElapsedMs: done.elapsed_ms,
    uploadMs: Math.round(uploadMs),
    startToDoneMs: Math.round(startToDoneMs),
    resultDownloadMs: Math.round(resultDownloadMs),
    totalMs: Math.round(performance.now() - t0),
  });
  return result;
}

/** Pick up a job from earlier, whatever state it's in, using only its id. */
export async function resumeStack(
  jobId: string,
  { signal, onProgress, onJob }: StackOptions = {},
): Promise<StackResult> {
  onProgress?.({ stage: "loading" });
  const job = await fetchJob(jobId, signal).catch(
    rethrow("Couldn't load this stack"),
  );
  onJob?.({
    jobId,
    fileName: job.filename ?? "video",
    createdAt: job.created_at ? Date.parse(job.created_at) : Date.now(),
  });

  if (job.status === "done") return downloadResult(job, signal);
  if (job.status === "pending_upload") {
    // The page may have closed after the upload finished but before the job
    // was started. If the video isn't there, the API answers 409.
    await api.post(`/jobs/${jobId}/start`, null, { signal }).catch((err) => {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        throw new Error(
          "This video didn't finish uploading. Go back and choose it again.",
        );
      }
      return rethrow("Couldn't start stacking")(err);
    });
  }
  return downloadResult(
    await pollUntilDone(jobId, signal, onProgress),
    signal,
  );
}

export async function getStackStatus(
  jobId: string,
  signal?: AbortSignal,
): Promise<StackStatus> {
  try {
    return (await fetchJob(jobId, signal)).status;
  } catch (err) {
    if (err instanceof StackExpiredError) return "expired";
    throw err;
  }
}

async function fetchJob(
  jobId: string,
  signal: AbortSignal | undefined,
): Promise<JobResponse> {
  try {
    // Encoded because the id can come from the page URL.
    const { data } = await api.get<JobResponse>(
      `/jobs/${encodeURIComponent(jobId)}`,
      { signal },
    );
    return data;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) {
      throw new StackExpiredError();
    }
    throw err;
  }
}

async function downloadResult(
  done: DoneJob,
  signal: AbortSignal | undefined,
): Promise<StackResult> {
  const { data: imageBlob } = await axios
    .get<Blob>(done.result_url, { responseType: "blob", signal })
    .catch(rethrow("Couldn't download the stacked image"));
  return {
    imageBlob,
    framesTotal: done.frames_total,
    framesSelected: done.frames_selected,
    topPercent: done.top_percent,
    elapsedMs: done.elapsed_ms,
    qualityCurve: done.quality_curve ?? [],
  };
}

async function uploadToS3(
  file: File,
  upload: CreateJobResponse["upload"],
  signal: AbortSignal | undefined,
  onFraction: (fraction: number) => void,
): Promise<void> {
  // A presigned POST: every field first, then the file last, named `file`.
  const form = new FormData();
  for (const [name, value] of Object.entries(upload.fields)) {
    form.append(name, value);
  }
  form.append("file", file);

  // Plain axios, not `api`: this goes to S3, not our API.
  await axios
    .post(upload.url, form, {
      signal,
      onUploadProgress: (e) => {
        if (e.total) onFraction(e.loaded / e.total);
      },
    })
    .catch(rethrow("Couldn't upload the video"));
}

async function pollUntilDone(
  jobId: string,
  signal: AbortSignal | undefined,
  onProgress: StackOptions["onProgress"],
): Promise<DoneJob> {
  const queuedAt = Date.now();
  const deadline = queuedAt + MAX_WAIT_MS;
  let consecutiveErrors = 0;

  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS, signal);

    let job: JobResponse;
    try {
      job = await fetchJob(jobId, signal);
      consecutiveErrors = 0;
    } catch (err) {
      if (axios.isCancel(err) || err instanceof StackExpiredError) throw err;
      // A 4xx won't fix itself; keep polling through network or 5xx errors.
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      consecutiveErrors += 1;
      if (
        (status !== undefined && status < 500) ||
        consecutiveErrors >= MAX_CONSECUTIVE_POLL_ERRORS
      ) {
        rethrow("Lost track of the stacking job")(err);
      }
      continue;
    }

    switch (job.status) {
      case "done":
        return job;
      case "failed":
        throw new Error(failureMessage(job.error));
      case "processing":
        onProgress?.({
          stage: "processing",
          phase: job.phase ?? null,
          selection: toSelection(job),
        });
        break;
      default:
        onProgress?.({
          stage: "queued",
          waitingInLine: Date.now() - queuedAt > WAITING_IN_LINE_AFTER_MS,
        });
    }
  }

  throw new Error(
    "Stacking is taking longer than expected. Please try again in a few minutes.",
  );
}

function toSelection(job: Partial<SelectionFields>): FrameSelection | null {
  if (job.frames_total === undefined || job.frames_selected === undefined) {
    return null;
  }
  return {
    framesTotal: job.frames_total,
    framesSelected: job.frames_selected,
    qualityCurve: job.quality_curve ?? [],
  };
}

function failureMessage(error: string | undefined): string {
  if (error === "processing timed out") {
    return "Stacking took too long and was stopped. Try a shorter video.";
  }
  return error ? `Stacking failed: ${error}` : "Stacking failed.";
}

// Turns an axios error into an Error with a message worth showing: the
// API's `detail` when there is one, otherwise `fallback`.
function rethrow(fallback: string) {
  return (err: unknown): never => {
    if (axios.isCancel(err) || err instanceof StackExpiredError) throw err;
    if (axios.isAxiosError(err)) {
      const detail = (err.response?.data as { detail?: unknown } | undefined)
        ?.detail;
      if (typeof detail === "string") throw new Error(`${fallback}: ${detail}`);
      if (!err.response) {
        throw new Error(`${fallback}. Check your connection and try again.`);
      }
    }
    throw new Error(`${fallback}. Please try again.`);
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

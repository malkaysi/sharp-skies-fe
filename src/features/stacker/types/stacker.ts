export type StackerPhase = "processing" | "result";

export type FrameSelectionMode = "auto" | "manual";

export type StackSettings = {
  mode: FrameSelectionMode;
  topPercent: number;
};

export type JobPhase =
  | "downloading"
  | "scoring"
  | "aligning_stacking"
  | "encoding"
  | "uploading";

export type FrameSelection = {
  framesTotal: number;
  framesSelected: number;
  qualityCurve: number[];
};

export type StackSource =
  | { kind: "video"; file: File }
  | { kind: "job"; jobId: string };

export type StackProgress =
  | { stage: "loading" }
  | { stage: "uploading"; uploadedFraction: number }
  | { stage: "queued"; waitingInLine: boolean }
  | {
      stage: "processing";
      phase: JobPhase | null;
      selection: FrameSelection | null;
    };

export type StackResult = {
  imageBlob: Blob;
  framesTotal: number;
  framesSelected: number;
  topPercent: number;
  elapsedMs: number;
  qualityCurve: number[];
};

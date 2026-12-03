import { useId, useMemo } from "react";
import type { FrameSelection } from "../../../types/stacker";

type QualityChartProps = {
  selection: FrameSelection | null;
};

const PLACEHOLDER_BARS = 48;
const PLACEHOLDER_HEIGHT = 0.55;
const MIN_BAR_HEIGHT = 0.04;

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  return function random() {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export default function QualityChart({ selection }: QualityChartProps) {
  const id = useId();
  const curve = selection?.qualityCurve ?? [];
  const isSelected = selection !== null && curve.length > 0;

  const shimmerTiming = useMemo(() => {
    const random = mulberry32(hashString(id));
    return Array.from({ length: PLACEHOLDER_BARS }, () => ({
      duration: 0.9 + random() * 0.9,
      delay: random() * 1.2,
    }));
  }, [id]);

  const bars = isSelected
    ? curve.map((v) => Math.max(MIN_BAR_HEIGHT, v))
    : Array.from({ length: PLACEHOLDER_BARS }, () => PLACEHOLDER_HEIGHT);

  const cutoffIndex = isSelected
    ? Math.round(
        (bars.length * selection.framesSelected) / selection.framesTotal,
      )
    : null;

  return (
    <div className="px-6 py-5">
      <style>{`
        @keyframes quality-shimmer {
          0%, 100% { transform: scaleY(1); }
          50% { transform: scaleY(0.88); }
        }
      `}</style>
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Frame Quality
      </span>
      <div className="relative mt-3 flex h-15 items-end gap-px">
        {bars.map((v, i) => (
          <div
            key={i}
            className="flex-1 transition-[height] duration-500"
            style={{ height: `${v * 100}%` }}
          >
            <div
              className={`h-full w-full origin-bottom rounded-t-sm ${
                cutoffIndex !== null && i >= cutoffIndex
                  ? "bg-muted"
                  : "bg-primary"
              }`}
              style={
                isSelected
                  ? undefined
                  : {
                      animationName: "quality-shimmer",
                      animationDuration: `${shimmerTiming[i].duration}s`,
                      animationDelay: `${shimmerTiming[i].delay}s`,
                      animationTimingFunction: "ease-in-out",
                      animationIterationCount: "infinite",
                    }
              }
            />
          </div>
        ))}
        {cutoffIndex !== null && (
          <div
            className="absolute inset-y-0 w-px bg-amber-400/60"
            style={{ left: `${(cutoffIndex / bars.length) * 100}%` }}
          />
        )}
      </div>
      <div className="mt-1 flex justify-between">
        <span className="font-mono text-[9px] text-muted-foreground/60">
          Best
        </span>
        <span className="font-mono text-[9px] text-muted-foreground/60">
          Worst
        </span>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground/70">
        {selection
          ? `${selection.framesSelected} of ${selection.framesTotal} frames selected for stacking.`
          : "Per-frame scores are being analyzed to determine the best frames for stacking."}
      </p>
    </div>
  );
}

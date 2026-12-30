import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getRecentStacks,
  removeRecentStack,
} from "@/features/stacker/services/recentStacks";
import {
  getStackStatus,
  type StackStatus,
} from "@/features/stacker/services/stackVideo";

const REFRESH_MS = 5000;

// Expired stacks are removed from the list, so they never need a label.
type ListedStatus = Exclude<StackStatus, "expired">;

const STATUS_LABEL: Record<ListedStatus, string> = {
  pending_upload: "Upload failed",
  queued: "Waiting in line",
  processing: "Stacking…",
  done: "Ready",
  failed: "Failed",
};

const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

type RecentStacksProps = {
  onOpen: (jobId: string) => void;
};

export default function RecentStacks({ onOpen }: RecentStacksProps) {
  const [stacks, setStacks] = useState(getRecentStacks);
  const [statuses, setStatuses] = useState<Record<string, ListedStatus>>({});

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function refresh(jobIds: string[]) {
      const results = await Promise.all(
        jobIds.map(async (jobId) => {
          try {
            const status = await getStackStatus(jobId, controller.signal);
            return { jobId, status };
          } catch {
            return { jobId, status: null }; // Keep the last known status.
          }
        }),
      );
      if (controller.signal.aborted) return;

      const expired = results.filter(({ status }) => status === "expired");
      if (expired.length > 0) {
        expired.forEach(({ jobId }) => removeRecentStack(jobId));
        setStacks(getRecentStacks());
      }

      setStatuses((prev) => {
        const next = { ...prev };
        for (const { jobId, status } of results) {
          if (status && status !== "expired") next[jobId] = status;
        }
        return next;
      });

      // Only keep asking about the ones that can still change.
      const unsettled = results
        .filter(
          ({ status }) =>
            status === null || status === "queued" || status === "processing",
        )
        .map(({ jobId }) => jobId);
      if (unsettled.length > 0) {
        timer = setTimeout(() => refresh(unsettled), REFRESH_MS);
      }
    }

    const jobIds = getRecentStacks().map((s) => s.jobId);
    if (jobIds.length > 0) refresh(jobIds);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  function handleRemove(jobId: string) {
    removeRecentStack(jobId);
    setStacks(getRecentStacks());
  }

  if (stacks.length === 0) return null;

  return (
    <section className="w-full max-w-150 text-left">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        {/* `!` beats the leftover Vite template h2 styles in index.css. */}
        <h2 className="m-0! text-base! font-semibold! tracking-normal! text-foreground!">
          Recent stacks
        </h2>
        <p className="text-xs text-muted-foreground">
          Available for 7 days in this browser
        </p>
      </div>
      <ul className="mt-3 divide-y divide-border border-y border-border">
        {stacks.map((stack) => {
          const status = statuses[stack.jobId];
          return (
            <li key={stack.jobId} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onOpen(stack.jobId)}
                className="group flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-4 py-2.5 text-left"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm group-hover:underline">
                    {stack.fileName}
                  </span>
                  <time
                    dateTime={new Date(stack.createdAt).toISOString()}
                    className="mt-0.5 block whitespace-nowrap text-xs text-muted-foreground"
                  >
                    {dateFormat.format(stack.createdAt)}
                  </time>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {status ? STATUS_LABEL[status] : ""}
                </span>
              </button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remove ${stack.fileName} from this list`}
                title="Remove from this list"
                onClick={() => handleRemove(stack.jobId)}
              >
                <X size={14} />
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

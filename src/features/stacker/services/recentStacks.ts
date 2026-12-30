// Remembers stacking jobs in the browser, so a reload or a closed tab doesn't
// lose them. Only ids and labels are kept: status and results come from the API.

const STORAGE_KEY = "sharp-skies:recent-stacks";
const URL_PARAM = "job";
// Matches the API: job rows and files are deleted 7 days after creation.
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 20;

export type RecentStack = {
  jobId: string;
  fileName: string;
  createdAt: number;
};

/** Newest first, without the ones the server has deleted by now. */
export function getRecentStacks(): RecentStack[] {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "[]",
    );
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isRecentStack)
      .filter((s) => Date.now() - s.createdAt < RETENTION_MS);
  } catch {
    // Storage blocked or unreadable: behave as if there are none.
    return [];
  }
}

export function addRecentStack(stack: RecentStack): void {
  const others = getRecentStacks().filter((s) => s.jobId !== stack.jobId);
  save([stack, ...others].slice(0, MAX_ENTRIES));
}

export function removeRecentStack(jobId: string): void {
  save(getRecentStacks().filter((s) => s.jobId !== jobId));
}

/** The job this tab is showing. In the URL so each tab keeps its own. */
export function getJobIdFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get(URL_PARAM);
}

export function setJobIdInUrl(jobId: string | null): void {
  const url = new URL(window.location.href);
  if (jobId) url.searchParams.set(URL_PARAM, jobId);
  else url.searchParams.delete(URL_PARAM);
  window.history.replaceState(window.history.state, "", url);
}

function save(stacks: RecentStack[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stacks));
  } catch {
    // Storage full or blocked: stacking still works, it just isn't remembered.
  }
}

function isRecentStack(value: unknown): value is RecentStack {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Partial<RecentStack>;
  return (
    typeof s.jobId === "string" &&
    typeof s.fileName === "string" &&
    typeof s.createdAt === "number"
  );
}

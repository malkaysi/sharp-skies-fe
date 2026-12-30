import { useState } from "react";
import "./App.css";
import Shell from "./components/ui/layout/shell";
import { TooltipProvider } from "./components/ui/tooltip";
import {
  getJobIdFromUrl,
  getRecentStacks,
  setJobIdInUrl,
} from "./features/stacker/services/recentStacks";
import type { StackSource } from "./features/stacker/types/stacker";
import type { Workflow } from "./features/workflow-toggle/types";
import ProcessPage from "./pages/process-page";
import WorkflowPage from "./pages/workflow-page";
import StackPage from "./pages/stack-page";

function App() {
  // A job in the URL means this tab was showing it before a reload.
  const [stackSource, setStackSource] = useState<StackSource | null>(() => {
    const jobId = getJobIdFromUrl();
    return jobId ? { kind: "job", jobId } : null;
  });
  // Someone with stacks from earlier lands where the list of them is.
  const [workflow, setWorkflow] = useState<Workflow>(() =>
    getJobIdFromUrl() || getRecentStacks().length > 0 ? "Stack" : "Process",
  );
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);

  function handleSelectFile(file: File) {
    if (workflow === "Stack") {
      setStackSource({ kind: "video", file });
    } else {
      setSelectedImage(file);
      setImagePreviewUrl(URL.createObjectURL(file));
    }
  }

  function handleOpenStack(jobId: string) {
    setJobIdInUrl(jobId);
    setStackSource({ kind: "job", jobId });
  }

  function handleClearStack() {
    setJobIdInUrl(null);
    setStackSource(null);
  }

  function handleClearImage() {
    // Enhancing a stack keeps its job in the URL, so a reload returns to it.
    setJobIdInUrl(null);
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImagePreviewUrl(null);
    setSelectedImage(null);
  }

  function handleProceedToEnhance(file: File) {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImagePreviewUrl(URL.createObjectURL(file));
    setSelectedImage(file);
    setStackSource(null);
    setWorkflow("Process");
  }

  return (
    <>
      <TooltipProvider>
        <Shell>
          {stackSource ? (
            <StackPage
              source={stackSource}
              onClear={handleClearStack}
              onProceedToEnhance={handleProceedToEnhance}
            />
          ) : selectedImage ? (
            <ProcessPage
              selectedImage={selectedImage}
              handleClearImage={handleClearImage}
              imagePreviewUrl={imagePreviewUrl ?? ""}
            />
          ) : (
            <WorkflowPage
              workflow={workflow}
              onWorkflowChange={setWorkflow}
              onSelectFile={handleSelectFile}
              onOpenStack={handleOpenStack}
            />
          )}
        </Shell>
      </TooltipProvider>
    </>
  );
}

export default App;

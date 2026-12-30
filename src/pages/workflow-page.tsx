import Header from "@/components/ui/layout/header/header";
import type { Workflow } from "@/features/workflow-toggle/types";
import WorkflowToggle from "@/features/workflow-toggle/workflow-toggle";
import ImageUpload from "@/features/image-upload/image-upload";
import RecentStacks from "@/features/recent-stacks/recent-stacks";
import VideoUpload from "@/features/video-upload/video-upload";

type WorkflowPageProps = {
  workflow: Workflow;
  onWorkflowChange: (workflow: Workflow) => void;
  onSelectFile: (file: File) => void;
  onOpenStack: (jobId: string) => void;
};
export default function WorkflowPage({
  workflow,
  onWorkflowChange,
  onSelectFile,
  onOpenStack,
}: WorkflowPageProps) {
  return (
    <>
      <Header />

      <WorkflowToggle
        value={workflow}
        handleWorkflowChange={onWorkflowChange}
      />

      {workflow === "Stack" ? (
        <>
          <VideoUpload handleSelectVideo={onSelectFile} />
          <div className="flex justify-center px-10 pb-10">
            <RecentStacks onOpen={onOpenStack} />
          </div>
        </>
      ) : (
        <ImageUpload handleSelectImage={onSelectFile} />
      )}
    </>
  );
}

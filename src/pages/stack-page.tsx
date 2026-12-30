import Stacker from "@/features/stacker/stacker";
import type { StackSource } from "@/features/stacker/types/stacker";

type StackPageProps = {
  source: StackSource;
  onClear: () => void;
  onProceedToEnhance: (file: File) => void;
};

export default function StackPage({
  source,
  onClear,
  onProceedToEnhance,
}: StackPageProps) {
  return (
    <Stacker
      source={source}
      onClear={onClear}
      onProceedToEnhance={onProceedToEnhance}
    />
  );
}

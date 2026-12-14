import { Skeleton } from "@/components/ui/skeleton";
import { StudioPanel } from "./studio-panel";

/** The conversation and preview while a chat loads. */
export function WorkspaceSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading chat" className="grid min-h-0 flex-1 gap-4 md:grid-cols-2 xl:grid-cols-[575fr_490fr]">
      <StudioPanel>
        <div className="flex flex-1 flex-col gap-6 pt-6">
          <Skeleton radius="full" className="h-8 w-56" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-start gap-4">
              <Skeleton radius="full" className="size-10 shrink-0" />
              <Skeleton radius="lg" className="h-16 flex-1" />
            </div>
          ))}
          <Skeleton radius="full" className="mt-auto h-12 w-full" />
        </div>
      </StudioPanel>
      <StudioPanel className="max-md:hidden">
        <div className="flex flex-col gap-6 pt-6">
          <Skeleton radius="lg" className="aspect-4/5 w-full" />
          <div className="grid grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} radius="lg" className="aspect-square w-full" />
            ))}
          </div>
        </div>
      </StudioPanel>
    </div>
  );
}

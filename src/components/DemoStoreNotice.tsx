import type { StorageMode } from "@/lib/types";

export function DemoStoreNotice({ storageMode }: { storageMode?: StorageMode }) {
  if (storageMode !== "memory") return null;

  return (
    <div
      role="status"
      className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-3.5 py-1.5 text-xs font-medium text-amber-200"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
      <span>Demo data may reset (in-memory store)</span>
    </div>
  );
}

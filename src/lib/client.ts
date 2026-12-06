export function getBrowserId(): string {
  if (typeof window === "undefined") return "";
  const key = "smartqueue_browser_id";
  let id = window.localStorage.getItem(key);
  if (!id || id.length < 8) {
    id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `sq-${Math.random().toString(36).slice(2)}-${Date.now()}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}

export function formatWaitLabel(minutes: number): string {
  if (minutes <= 0) return "Now";
  if (minutes === 1) return "~1 min";
  if (minutes < 60) return `~${minutes} mins`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem > 0 ? `~${hrs}h ${rem}m` : `~${hrs}h`;
}

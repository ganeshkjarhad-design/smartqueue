import { LandingClient } from "@/components/LandingClient";
import { listServicesSummary } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { services, storageMode } = await listServicesSummary();
  return (
    <LandingClient
      initialServices={services}
      initialStorageMode={storageMode}
    />
  );
}

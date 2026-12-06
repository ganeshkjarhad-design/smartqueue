"use client";

import dynamic from "next/dynamic";
import type { NightValleyProps } from "./NightValley";

const DynamicNightValley = dynamic(() => import("./NightValley"), {
  ssr: false,
  loading: () => (
    <div
      aria-hidden="true"
      className="w-full h-full"
      style={{
        background:
          "radial-gradient(ellipse at 50% 62%, rgba(34, 211, 238, 0.12) 0%, rgba(168, 85, 247, 0.10) 35%, #030307 78%)",
      }}
    />
  ),
});

export function ValleyCanvas(props: NightValleyProps) {
  return <DynamicNightValley {...props} />;
}

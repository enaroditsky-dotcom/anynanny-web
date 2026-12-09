import { redirect } from "next/navigation";
import { anynannyNowUserFacingEnabled } from "@/lib/broadcast/now-user-facing";

/**
 * AnyNanny Now radar is not offered. The screen stays in
 * anynanny-now-radar-screen.tsx and is loaded only if the feature is turned back on.
 */
export default async function ParentBroadcastRadarPage() {
  if (!anynannyNowUserFacingEnabled()) {
    redirect("/parent/dashboard");
  }
  const { default: AnynannyNowRadarScreen } = await import("./anynanny-now-radar-screen");
  return <AnynannyNowRadarScreen />;
}

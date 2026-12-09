import { redirect } from "next/navigation";
import { anynannyNowUserFacingEnabled } from "@/lib/broadcast/now-user-facing";

/**
 * AnyNanny Now setup is not offered. The screen stays in
 * anynanny-now-setup-screen.tsx and is loaded only if the feature is turned back on.
 */
export default async function ParentBroadcastPage() {
  if (!anynannyNowUserFacingEnabled()) {
    redirect("/parent/dashboard");
  }
  const { default: AnynannyNowSetupScreen } = await import("./anynanny-now-setup-screen");
  return <AnynannyNowSetupScreen />;
}

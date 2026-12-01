import { Suspense } from "react";
import type { Metadata } from "next";
import { InteractiveDemoApp } from "@/components/demo/interactive-demo-app";

export const metadata: Metadata = {
  title: "התנסות ב־AnyNanny",
  description: "הדגמה אינטראקטיבית. כל הפעולות בסימולציה הן להמחשה בלבד."
};

export default function InteractiveDemoPage() {
  return (
    <Suspense
      fallback={
        <main dir="rtl" className="flex min-h-dvh items-center justify-center bg-[#FDFBF6] px-4 text-[#001F3F]">
          <p>טוען את ההדגמה…</p>
        </main>
      }
    >
      <InteractiveDemoApp />
    </Suspense>
  );
}

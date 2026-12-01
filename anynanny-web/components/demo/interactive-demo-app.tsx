"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DemoCounterpart } from "@/components/demo/demo-sitter-mirror";
import { DemoFeedbackForm } from "@/components/demo/demo-feedback-form";
import { DemoIntroduction } from "@/components/demo/demo-introduction";
import { DemoParentExperience } from "@/components/demo/demo-parent-experience";
import { DemoRoleScreen } from "@/components/demo/demo-role-screen";
import { DemoShellChrome } from "@/components/demo/demo-shell-chrome";
import { DemoShiftStage } from "@/components/demo/demo-shift-stage";
import { useDemoClock } from "@/components/demo/use-demo-clock";
import { demoFeedbackEntrySource } from "@/lib/demo/feedback/entry-source";
import { createDemoSubmissionId } from "@/lib/demo/feedback/submission-id";
import type { DemoFeedbackEntrySource, DemoFeedbackRole } from "@/lib/demo/feedback/types";
import { demoCompletionCta } from "@/lib/demo/shell/completion-cta";
import { resolveDemoExitPath } from "@/lib/demo/shell/exit-path";
import {
  acceptIncomingBooking,
  chooseParentRole,
  chooseSitterRole,
  confirmDemoPaymentReceipt,
  confirmParentArrival,
  confirmParentShiftEnd,
  createInteractiveDemoModel,
  goToDashboard,
  goToSearch,
  markDemoArrival,
  openSitterProfile,
  pauseInteractiveDemo,
  reportCashPayment,
  requestDemoShiftEnd,
  restartInteractiveDemo,
  resumeInteractiveDemo,
  returnToRoleSelection,
  sendBookingRequest,
  submitParentRating,
  submitParentSearch,
  submitSitterFamilyRating,
  tryOtherRole,
  updateSearchForm,
  type InteractiveDemoModel
} from "@/lib/demo/shell/parent-flow";
import type { DemoIsraelSearchFields } from "@/lib/demo/shell/search-clock";

type FeedbackSession = {
  role: DemoFeedbackRole;
  entrySource: DemoFeedbackEntrySource;
  submissionId: string;
};

export function InteractiveDemoApp() {
  const router = useRouter();
  const params = useSearchParams();
  const [model, setModel] = useState<InteractiveDemoModel>(createInteractiveDemoModel);
  const [introSeen, setIntroSeen] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackSession | null>(null);
  const returnPath = params.get("from");
  const exitTo = resolveDemoExitPath(returnPath);
  const engine = model.engine;
  const role = engine?.humanRole ?? null;
  const completionCta = role ? demoCompletionCta({ returnPath, role }) : null;
  const showIntro = model.screen === "entry" && !introSeen && feedback == null;

  useDemoClock(model, setModel);

  function apply(next: InteractiveDemoModel) {
    setFeedback(null);
    setModel(next);
  }

  function leaveFeedback() {
    setFeedback(null);
    setModel(returnToRoleSelection());
  }

  function openFeedback() {
    if (role !== "parent" && role !== "sitter") return;
    setFeedback({
      role,
      entrySource: demoFeedbackEntrySource(returnPath),
      submissionId: createDemoSubmissionId()
    });
  }

  const showProfile = model.screen === "profile";
  const showBrowse =
    showProfile ||
    (role === "parent" &&
      (model.screen === "search" ||
        model.screen === "results" ||
        (model.screen === "dashboard" && !engine?.booking)));
  const showShift = Boolean(engine?.booking) && !showProfile && model.screen !== "entry" && !showBrowse;

  return (
    <div dir="rtl" data-interactive-demo="true" className="min-h-dvh overflow-x-hidden bg-[#FDFBF6] text-[#001F3F]">
      <div className="sticky top-0 z-40">
        <DemoShellChrome
          role={role}
          showNav={role != null && model.screen !== "entry" && feedback == null}
          paused={Boolean(engine?.clock.paused)}
          scenarioActive={engine != null}
          onHome={() => {
            if (engine) apply(goToDashboard(model));
          }}
          onPause={() => apply(pauseInteractiveDemo(model))}
          onResume={() => apply(resumeInteractiveDemo(model))}
          onRestart={() => apply(restartInteractiveDemo(model))}
          onRoles={() => {
            setIntroSeen(true);
            apply(returnToRoleSelection());
          }}
          onExit={() => router.push(exitTo)}
        />
      </div>
      {model.mobileNotice && model.screen !== "entry" && feedback == null ? (
        <div className="pointer-events-none fixed inset-x-0 top-[calc(5.45rem+env(safe-area-inset-top,0px))] z-30 flex justify-center px-4">
          <p
            role="status"
            data-testid="demo-mobile-notice"
                className="pointer-events-none max-w-sm rounded-2xl bg-[#001F3F] px-4 py-2 text-center text-sm font-semibold leading-snug text-white shadow-lg"
          >
            {model.mobileNotice}
          </p>
        </div>
      ) : null}
      {showIntro ? (
        <DemoIntroduction onStart={() => setIntroSeen(true)} />
      ) : feedback ? (
        <DemoFeedbackForm
          role={feedback.role}
          entrySource={feedback.entrySource}
          submissionId={feedback.submissionId}
          onDone={leaveFeedback}
          onSkip={leaveFeedback}
        />
      ) : model.screen === "entry" ? (
        <DemoRoleScreen onChooseParent={() => apply(chooseParentRole(model))} onChooseSitter={() => apply(chooseSitterRole(model))} />
      ) : (
        <div className="mx-auto grid w-full min-w-0 max-w-6xl pb-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
          <div className="block" data-testid="demo-human-column">
            {showBrowse ? (
              <DemoParentExperience
                model={model}
                onSearch={() => apply(goToSearch(model))}
                onDashboard={() => apply(goToDashboard(model))}
                onResults={() => apply({ ...model, screen: "results" })}
                onShowBooking={() => apply(goToDashboard(model))}
                onFormChange={(patch: Partial<DemoIsraelSearchFields>) => apply(updateSearchForm(model, patch))}
                onSubmitSearch={() => apply(submitParentSearch(model))}
                onOpenProfile={(sitterId) => apply(openSitterProfile(model, sitterId))}
                onSendBooking={() => apply(sendBookingRequest(model))}
              />
            ) : null}
            {showShift ? (
              <div className="mx-auto w-full min-w-0 max-w-xl px-3 py-4 sm:px-4">
                <DemoShiftStage
                  model={model}
                  completionCta={completionCta}
                  actions={{
                    onConfirmArrival: () => apply(confirmParentArrival(model)),
                    onConfirmEnd: () => apply(confirmParentShiftEnd(model)),
                    onRateParent: (stars) => apply(submitParentRating(model, stars)),
                    onReportPaid: () => apply(reportCashPayment(model)),
                    onAccept: () => apply(acceptIncomingBooking(model)),
                    onArrive: () => apply(markDemoArrival(model)),
                    onRequestEnd: () => apply(requestDemoShiftEnd(model)),
                    onConfirmPay: () => apply(confirmDemoPaymentReceipt(model)),
                    onRateSitter: (stars) => apply(submitSitterFamilyRating(model, stars)),
                    onOpenFeedback: openFeedback,
                    onRestart: () => apply(restartInteractiveDemo(model)),
                    onRoles: () => {
                      setIntroSeen(true);
                      apply(returnToRoleSelection());
                    },
                    onOtherRole: () => apply(tryOtherRole(model))
                  }}
                />
              </div>
            ) : null}
          </div>
          <div className="hidden lg:block lg:border-s lg:border-[#001F3F]/10">
            <DemoCounterpart state={engine} />
          </div>
        </div>
      )}
    </div>
  );
}

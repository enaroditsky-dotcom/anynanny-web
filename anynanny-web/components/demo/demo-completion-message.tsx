import {
  DEMO_COMPLETION_BODY,
  DEMO_COMPLETION_INVITE,
  DEMO_COMPLETION_TITLE
} from "@/lib/demo/shell/parent-flow";

const CONGRATULATIONS_NANNY_FILE = "חייכנית עם דאבל אגודל למעלה.png";

/** Shared closing message for both demo roles. */
export function DemoCompletionMessage() {
  return (
    <div className="space-y-3 text-center" data-testid="demo-completion-message">
      <img
        src={`/brand/${encodeURIComponent(CONGRATULATIONS_NANNY_FILE)}`}
        alt=""
        draggable={false}
        className="mx-auto h-auto w-[11.5rem] max-w-full sm:w-56"
      />
      <h2 className="text-[1.75rem] font-bold leading-snug text-[#001F3F] sm:text-3xl">{DEMO_COMPLETION_TITLE}</h2>
      <p className="text-xl font-semibold leading-relaxed text-[#001F3F]">{DEMO_COMPLETION_BODY}</p>
      <p className="text-xl font-semibold leading-relaxed text-[#001F3F]">{DEMO_COMPLETION_INVITE}</p>
    </div>
  );
}

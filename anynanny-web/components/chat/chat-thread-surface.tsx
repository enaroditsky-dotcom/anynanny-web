"use client";

import type { FormEvent, RefObject } from "react";
import { ChatComposerEmojiControl } from "@/components/chat/chat-emoji-picker";

export type ChatThreadSurfaceMessage = {
  id: string;
  sender_id: string;
  content: string;
};

type ChatThreadSurfaceProps = {
  messages: ChatThreadSurfaceMessage[];
  userId: string;
  closed: boolean;
  closedHeadline: string | null;
  closedSupport: string | null;
  sending: boolean;
  draft: string;
  onDraftChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onInsertEmoji: (emoji: string) => void;
  onComposerFocus: () => void;
  onComposerBlur: () => void;
  onEmojiOpenChange: (open: boolean) => void;
  messageListRef: RefObject<HTMLDivElement | null>;
  composerRef: RefObject<HTMLFormElement | null>;
  messageInputRef: RefObject<HTMLInputElement | null>;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  onMessageListScroll: () => void;
};

/** Shared message list and composer used by booking chat and inquiry chat. */
export function ChatThreadSurface({
  messages,
  userId,
  closed,
  closedHeadline,
  closedSupport,
  sending,
  draft,
  onDraftChange,
  onSubmit,
  onInsertEmoji,
  onComposerFocus,
  onComposerBlur,
  onEmojiOpenChange,
  messageListRef,
  composerRef,
  messageInputRef,
  messagesEndRef,
  onMessageListScroll
}: ChatThreadSurfaceProps) {
  return (
    <>
      <div
        ref={messageListRef}
        onScroll={onMessageListScroll}
        className="min-h-[12.5rem] space-y-4 p-4 md:min-h-0 md:flex-1 md:overflow-y-auto"
      >
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${message.sender_id === userId ? "justify-start" : "justify-end"}`}
          >
            <div
              className={`max-w-[80%] rounded-2xl p-3 text-right text-sm leading-relaxed shadow-sm ${
                message.sender_id === userId
                  ? "rounded-br-none bg-blue-600 text-white"
                  : "rounded-bl-none border border-slate-100 bg-white text-gray-800"
              }`}
            >
              {message.content}
            </div>
          </div>
        ))}
        <div
          ref={messagesEndRef}
          className="scroll-mb-[calc(8rem+var(--anynanny-now-dock,0px)+env(safe-area-inset-bottom,0px))]"
        />
      </div>

      {closed ? (
        <div className="scroll-mb-[calc(8rem+var(--anynanny-now-dock,0px)+env(safe-area-inset-bottom,0px))] border-t bg-slate-50 px-4 py-3 text-right">
          <p className="text-sm font-semibold text-slate-700">{closedHeadline}</p>
          {closedSupport ? (
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{closedSupport}</p>
          ) : null}
        </div>
      ) : (
        <form
          ref={composerRef}
          onSubmit={onSubmit}
          className="relative flex scroll-mb-[calc(8rem+var(--anynanny-now-dock,0px)+env(safe-area-inset-bottom,0px))] items-center gap-2 border-t bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] md:pb-3"
        >
          <input
            ref={messageInputRef}
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            onFocus={onComposerFocus}
            onBlur={onComposerBlur}
            disabled={sending}
            enterKeyHint="send"
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 rounded-full border border-slate-200 px-4 py-2 text-right text-[16px] leading-normal focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50"
            placeholder="הקלד הודעה..."
          />
          <ChatComposerEmojiControl
            disabled={sending}
            onInsert={onInsertEmoji}
            onOpenChange={onEmojiOpenChange}
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            className="min-h-11 shrink-0 rounded-full bg-blue-600 px-5 py-2 text-base font-bold text-white transition hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50"
          >
            {sending ? "שולח..." : "שלח"}
          </button>
        </form>
      )}
    </>
  );
}

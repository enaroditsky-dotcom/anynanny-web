"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, CalendarRange, ClipboardList, History, MessageCircle, Wallet, type LucideIcon } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { CHAT_COMPOSER_ACTIVE_EVENT } from "@/lib/chat/composer-chrome";
import { useWalletNotification } from "@/features/wallet/hooks/useWalletNotification";
import { useChatNotification } from "@/features/chat/hooks/useChatNotification";
import { useBroadcastMessagesBadge } from "@/lib/broadcast/use-broadcast-inbox";
import { PARENT_CALENDAR_BADGE_SLOT, SITTER_SHIFTS_BADGE_SLOT } from "@/components/navigation/nav-badge-slot";

type NavItem = {
  href: string;
  label: string;
  match: (path: string) => boolean;
  Icon: LucideIcon;
  badgeKey?: "messages" | "wallet";
  tour?: string;
  badgeSlot?: typeof PARENT_CALENDAR_BADGE_SLOT | typeof SITTER_SHIFTS_BADGE_SLOT;
};

const parentSideItems: NavItem[] = [
  {
    href: "/parent/wallet",
    label: "ארנק",
    match: (p) => p.startsWith("/parent/wallet"),
    Icon: Wallet,
    badgeKey: "wallet"
  },
  {
    href: "/parent/calendar",
    label: "יומן",
    match: (p) => p.startsWith("/parent/calendar"),
    Icon: Calendar,
    badgeSlot: PARENT_CALENDAR_BADGE_SLOT
  },
  {
    href: "/parent/messages",
    label: "הודעות",
    match: (p) => p.startsWith("/parent/messages") || p.startsWith("/parent/chat/"),
    Icon: MessageCircle,
    badgeKey: "messages",
    tour: "messages"
  },
  {
    href: "/parent/history",
    label: "היסטוריה",
    match: (p) => p.startsWith("/parent/history"),
    Icon: History
  }
];

const sitterItems: NavItem[] = [
  {
    href: "/sitter/wallet",
    label: "ארנק",
    match: (p) => p.startsWith("/sitter/wallet"),
    Icon: Wallet,
    badgeKey: "wallet",
    tour: "sitter-wallet"
  },
  {
    href: "/sitter/availability",
    label: "יומן עבודה",
    match: (p) => p.startsWith("/sitter/availability") || p === "/sitter/calendar" || p.startsWith("/sitter/calendar/"),
    Icon: CalendarRange,
    tour: "sitter-work-schedule"
  },
  {
    href: "/sitter/messages",
    label: "הודעות",
    match: (p) => p.startsWith("/sitter/messages") || p.startsWith("/sitter/chat/"),
    Icon: MessageCircle,
    badgeKey: "messages",
    tour: "sitter-messages"
  },
  {
    href: "/sitter/shifts",
    label: "משמרות",
    match: (p) => p.startsWith("/sitter/shifts"),
    Icon: ClipboardList,
    tour: "sitter-shifts",
    badgeSlot: SITTER_SHIFTS_BADGE_SLOT
  }
];

function NavLink({
  item,
  pathname,
  hasUnreadMessages,
  hasWalletUpdate,
  broadcastBadge,
  clearWalletNotification
}: {
  item: NavItem;
  pathname: string;
  hasUnreadMessages: boolean;
  hasWalletUpdate: boolean;
  broadcastBadge: string | null;
  clearWalletNotification: () => void;
}) {
  const { href, label, match, Icon, badgeKey, tour, badgeSlot } = item;
  const active = match(pathname);
  const showMessageBadge = badgeKey === "messages" && hasUnreadMessages;
  const showWalletBadge = badgeKey === "wallet" && hasWalletUpdate;
  const showBroadcastBadge = badgeKey === "messages" && Boolean(broadcastBadge);
  const showBadge = showMessageBadge || showWalletBadge;

  return (
    <Link
      href={href}
      {...(tour ? { "data-tour": tour } : {})}
      onClick={() => {
        if (badgeKey === "wallet") clearWalletNotification();
      }}
      className={`flex min-w-0 w-full flex-col items-center justify-center gap-1.5 rounded-xl px-1 py-1.5 text-[13px] font-semibold leading-tight transition ${
        active ? "text-emerald-700" : "text-navy-header/70 hover:bg-slate-50 hover:text-navy-header"
      }`}
      aria-label={
        showBroadcastBadge
          ? `${label} — ${broadcastBadge} הודעות מערכת`
          : showMessageBadge
            ? `${label} — הודעות חדשות`
            : showWalletBadge
              ? `${label} — עדכון בארנק`
              : badgeSlot
                ? undefined
                : label
      }
    >
      <div className="relative">
        <Icon className={`h-[26px] w-[26px] shrink-0 ${active ? "stroke-[2.25]" : "stroke-[1.85]"}`} aria-hidden />
        {showBadge ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-2 w-2 rounded-full bg-red-500 ring-2 ring-white animate-pulse" />
        ) : null}
        {badgeSlot ? (
          <span data-nav-badge-slot={badgeSlot} className="pointer-events-none absolute inset-0" />
        ) : null}
        {showBroadcastBadge ? (
          <span
            data-broadcast-messages-badge
            className="absolute -left-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white"
            dir="ltr"
          >
            {broadcastBadge}
          </span>
        ) : null}
      </div>
      <span className="max-w-[5.25rem] truncate text-center">{label}</span>
    </Link>
  );
}

/** Elevated Home action in the center slot. */
function HomeFab({ href, active }: { href: string; active: boolean }) {
  return (
    <Link
      href={href}
      aria-label="בית"
      aria-current={active ? "page" : undefined}
      className="group relative z-10 -mt-7 flex w-full flex-col items-center justify-end gap-1 outline-none"
    >
      <Image
        src="/home-button.png"
        alt=""
        width={1254}
        height={1254}
        sizes="72px"
        priority
        className="h-[72px] w-[72px] object-contain transition duration-200 group-active:scale-[0.96]"
      />
      <span
        className={`max-w-[5.5rem] text-center text-[11px] font-bold leading-tight ${
          active ? "text-emerald-700" : "text-navy-header/80"
        }`}
      >
        בית
      </span>
    </Link>
  );
}

const BOTTOM_NAV_SURFACE =
  "fixed bottom-0 left-0 right-0 z-50 w-full border-t border-slate-200/80 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_-12px_rgba(15,23,42,0.12)] backdrop-blur-sm";

/** Fixed bottom navigation for authenticated parent/sitter routes. */
export function BottomNav() {
  const pathname = usePathname();
  const { signedIn, currentRole, user } = useAuth();
  const role = currentRole === "sitter" ? "sitter" : "parent";
  const [chatComposerActive, setChatComposerActive] = useState(false);

  const { hasWalletUpdate, clearWalletNotification } = useWalletNotification(user?.id, role);
  const { hasUnreadMessages } = useChatNotification(user?.id);
  const broadcastBadge = useBroadcastMessagesBadge();

  useEffect(() => {
    const onComposer = (event: Event) => {
      const detail = (event as CustomEvent<{ active?: boolean }>).detail;
      setChatComposerActive(Boolean(detail?.active));
    };
    window.addEventListener(CHAT_COMPOSER_ACTIVE_EVENT, onComposer);
    return () => window.removeEventListener(CHAT_COMPOSER_ACTIVE_EVENT, onComposer);
  }, []);

  if (!signedIn) return null;
  if (!pathname.startsWith("/parent/") && !pathname.startsWith("/sitter/")) return null;

  const homeHref = role === "sitter" ? "/sitter/dashboard" : "/parent/dashboard";
  const homeActive = pathname === homeHref;
  const navClassName = chatComposerActive ? `${BOTTOM_NAV_SURFACE} hidden` : BOTTOM_NAV_SURFACE;

  if (role === "parent") {
    const [leftA, leftB, rightA, rightB] = parentSideItems;
    return (
      <nav
        aria-label="ניווט ראשי"
        aria-hidden={chatComposerActive}
        className={navClassName}
      >
        <div className="mx-auto grid w-full max-w-md grid-cols-5 items-end gap-0.5" dir="ltr">
          {[leftA, leftB].map((item) => (
            <NavLink
              key={item.href}
              item={item}
              pathname={pathname}
              hasUnreadMessages={hasUnreadMessages}
              hasWalletUpdate={hasWalletUpdate}
              broadcastBadge={broadcastBadge}
              clearWalletNotification={clearWalletNotification}
            />
          ))}
          <HomeFab href={homeHref} active={homeActive} />
          {[rightA, rightB].map((item) => (
            <NavLink
              key={item.href}
              item={item}
              pathname={pathname}
              hasUnreadMessages={hasUnreadMessages}
              hasWalletUpdate={hasWalletUpdate}
              broadcastBadge={broadcastBadge}
              clearWalletNotification={clearWalletNotification}
            />
          ))}
        </div>
      </nav>
    );
  }

  const [leftA, leftB, rightA, rightB] = sitterItems;
  return (
    <nav
      aria-label="ניווט ראשי"
      aria-hidden={chatComposerActive}
      className={navClassName}
    >
      <div className="mx-auto grid w-full max-w-md grid-cols-5 items-end gap-0.5" dir="ltr">
        {[leftA, leftB].map((item) => (
          <NavLink
            key={item.href}
            item={item}
            pathname={pathname}
            hasUnreadMessages={hasUnreadMessages}
            hasWalletUpdate={hasWalletUpdate}
            broadcastBadge={broadcastBadge}
            clearWalletNotification={clearWalletNotification}
          />
        ))}
        <HomeFab href={homeHref} active={homeActive} />
        {[rightA, rightB].map((item) => (
          <NavLink
            key={item.href}
            item={item}
            pathname={pathname}
            hasUnreadMessages={hasUnreadMessages}
            hasWalletUpdate={hasWalletUpdate}
            broadcastBadge={broadcastBadge}
            clearWalletNotification={clearWalletNotification}
          />
        ))}
      </div>
    </nav>
  );
}

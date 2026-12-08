"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Calendar, Home, ListTodo, Plus, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: typeof Home };

const BEFORE_CREATE: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/calendar", label: "Calendar", icon: Calendar },
];

const AFTER_CREATE: NavItem[] = [
  // sprint-25-tasks.md решение 2 — Lists took Progress' place; Progress
  // is a card on Home and a row in Profile.
  { href: "/lists", label: "Lists", icon: ListTodo },
  { href: "/settings", label: "Profile", icon: Settings },
];

// design_handoff_reminder_assistant/README.md § BottomNavigation (mobile).
// Hidden at md and up — Sidebar (sidebar.tsx) covers desktop instead.
// Bottom padding is at least the iPhone home-indicator inset, so the nav
// sits above it in Safari and inside Telegram (sprint-16-tasks.md S16-05,
// "Расхождения" п.11; needs viewportFit "cover" in the root layout).
// 2026-11-27 — on a phone it steps aside while a text field has focus
// (globals.css [data-bottom-nav]): with the keyboard up it rode above it
// and covered the field being typed in (the list's "Add item" row).
// sprint-21-tasks.md п.4 — /inbox ("Sent reminders") is reached from
// Profile, so Profile stays lit. sprint-25-tasks.md решение 2 — Progress
// is reached from Home's card, so Home does.
function isActive(href: string, pathname: string): boolean {
  return (
    pathname.startsWith(href) ||
    (href === "/settings" && pathname.startsWith("/inbox")) ||
    (href === "/dashboard" && pathname.startsWith("/progress"))
  );
}

// The five grid columns; the middle one is New task's button.
const COLUMNS = [...BEFORE_CREATE, null, ...AFTER_CREATE];

export function BottomNav() {
  const pathname = usePathname();
  // The tab tapped on this page lights up at once, not when its page has
  // loaded; any change of page (it loading, Back) drops it.
  const [tapped, setTapped] = useState<{ from: string; to: string } | null>(
    null,
  );
  const shown = tapped?.from === pathname ? tapped.to : pathname;
  // 2026-12-08 — a short accent line over the lit tab slides to the next
  // one (--dur-3, ease-in-out; a calm take on designbookmark's "Bottom
  // bar", no blob or spring). None lit (New task, a task page) → it fades.
  const column = COLUMNS.findIndex(
    (item) => item !== null && isActive(item.href, shown),
  );

  function renderItem({ href, label, icon: Icon }: NavItem) {
    const active = isActive(href, shown);
    return (
      <Link
        key={href}
        href={href}
        onClick={(event) => {
          if (!event.metaKey && !event.ctrlKey && !event.shiftKey)
            setTapped({ from: pathname, to: href });
        }}
        className={cn(
          "flex flex-col items-center gap-1.5 text-[10px] font-medium transition-colors duration-(--dur-2) ease-out",
          active ? "text-accent-text" : "text-text-secondary",
        )}
      >
        <Icon className="size-[21px]" strokeWidth={1.6} />
        {label}
      </Link>
    );
  }

  return (
    <nav
      data-bottom-nav
      className="border-border bg-surface fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 items-end px-[18px] pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:hidden"
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute top-0 left-[18px] flex h-0.5 w-[calc((100%-36px)/5)] justify-center transition-[translate,opacity] duration-(--dur-3) ease-in-out motion-reduce:transition-none",
          column === -1 && "opacity-0",
        )}
        style={{ translate: `${Math.max(column, 0) * 100}% 0` }}
      >
        <span className="bg-accent-line h-full w-5 rounded-full" />
      </span>
      {BEFORE_CREATE.map(renderItem)}
      <Link
        href="/tasks/new"
        aria-label="New task"
        className="bg-burgundy shadow-fab rounded-pill text-on-accent mx-auto flex size-[54px] items-center justify-center"
      >
        <Plus className="size-[22px]" strokeWidth={1.6} />
      </Link>
      {AFTER_CREATE.map(renderItem)}
    </nav>
  );
}

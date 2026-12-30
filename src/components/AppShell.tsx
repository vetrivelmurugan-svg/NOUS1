"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive,
  BookOpen,
  CheckSquare,
  CreditCard,
  Globe,
  GraduationCap,
  ImageIcon,
  Library,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Pin,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Sun,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { BrandMark } from "./BrandMark";
import { useAuth } from "./AuthProvider";
import { useTheme } from "./ThemeProvider";
import { useToast } from "./ToastProvider";
import { cn } from "@/lib/utils";

interface ConversationSummary {
  id: string;
  title: string;
  mode: string;
  pinned: boolean;
  archived: boolean;
  saved: boolean;
  updatedAt: string;
}

const NAV_LINKS = [
  { href: "/app", label: "Chat", icon: MessageSquare, exact: true },
  { href: "/app/tasks", label: "Today's Tasks", icon: CheckSquare },
  { href: "/app/notebooks", label: "Notebooks", icon: BookOpen },
  { href: "/app/learn", label: "Exam Prep", icon: GraduationCap },
  { href: "/app/search", label: "Web Research", icon: Globe },
  { href: "/app/studio", label: "Image Studio", icon: ImageIcon },
  { href: "/app/shopping", label: "Product Finder", icon: ShoppingBag },
  { href: "/app/library", label: "Library & Memory", icon: Library },
  { href: "/app/tools", label: "AI Tools", icon: Wrench },
  { href: "/app/billing", label: "Plans & Usage", icon: CreditCard },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [hasMoreConvs, setHasMoreConvs] = useState(false);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loadingMoreConvs, setLoadingMoreConvs] = useState(false);
  const [activeConvFilter, setActiveConvFilter] = useState<"active" | "archived">("active");

  const loadConversations = useCallback(
    async (append = false, offsetValue = 0) => {
      try {
        if (append) setLoadingMoreConvs(true);
        const qs = new URLSearchParams({
          filter: activeConvFilter,
          limit: "25",
          offset: String(offsetValue),
        });
        if (searchQuery.trim()) qs.set("q", searchQuery.trim());
        const res = await fetch(`/api/conversations?${qs.toString()}`, { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as {
            conversations: ConversationSummary[];
            hasMore?: boolean;
            nextOffset?: number | null;
          };
          setConversations((prev) =>
            append ? [...prev, ...(data.conversations ?? [])] : data.conversations ?? []
          );
          setHasMoreConvs(Boolean(data.hasMore));
          setNextOffset(data.nextOffset ?? null);
        }
      } catch {
        // ignore transient errors
      } finally {
        if (append) setLoadingMoreConvs(false);
      }
    },
    [activeConvFilter, searchQuery]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => loadConversations(false, 0), 200);
    return () => window.clearTimeout(timer);
  }, [loadConversations]);

  // Listen for custom refresh events dispatched by ChatWorkspace
  useEffect(() => {
    const handler = () => loadConversations(false, 0);
    window.addEventListener("nous:conversations-changed", handler);
    return () => window.removeEventListener("nous:conversations-changed", handler);
  }, [loadConversations]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  };

  const handleNewChat = () => {
    setMobileOpen(false);
    router.push("/app");
    window.dispatchEvent(new CustomEvent("nous:new-chat"));
  };

  const togglePin = async (conv: ConversationSummary, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const res = await fetch(`/api/conversations/${conv.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pinned: !conv.pinned }),
    });
    if (res.ok) loadConversations();
  };

  const toggleArchive = async (conv: ConversationSummary, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const res = await fetch(`/api/conversations/${conv.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived: !conv.archived }),
    });
    if (res.ok) {
      toast(conv.archived ? "Conversation restored." : "Conversation archived.", "info");
      loadConversations();
    }
  };

  const deleteConv = async (conv: ConversationSummary, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const res = await fetch(`/api/conversations/${conv.id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Conversation deleted.", "success");
      loadConversations();
      if (pathname === "/app") {
        window.dispatchEvent(new CustomEvent("nous:conversation-deleted", { detail: conv.id }));
      }
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--bg-elevated)] text-[var(--text)]">
      {/* Top header */}
      <div className="flex items-center justify-between px-4 py-4">
        <Link href="/app" onClick={() => setMobileOpen(false)}>
          <BrandMark size="sm" />
        </Link>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            title="Toggle monochrome theme"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text)]"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* New Chat Button */}
      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={handleNewChat}
          className="btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium"
        >
          <Plus className="h-4 w-4" />
          New chat
        </button>
      </div>

      {/* Primary navigation */}
      <nav className="space-y-0.5 px-2 pb-3">
        {NAV_LINKS.map((item) => {
          const Icon = item.icon;
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition",
                active
                  ? "bg-[var(--bg-hover)] font-medium text-[var(--text)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text)]"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mx-3 border-t border-[var(--border)]" />

      {/* Search & Conversations */}
      <div className="flex min-h-0 flex-1 flex-col px-3 pt-3">
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats…"
            className="input-field w-full rounded-lg py-1.5 pl-8 pr-2.5 text-xs"
          />
        </div>

        <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          <span>{activeConvFilter === "active" ? "Recent chats" : "Archived"}</span>
          <button
            type="button"
            onClick={() =>
              setActiveConvFilter((f) => (f === "active" ? "archived" : "active"))
            }
            className="text-[10px] underline-offset-2 hover:text-[var(--text)] hover:underline"
          >
            {activeConvFilter === "active" ? "Archived" : "Recent"}
          </button>
        </div>

        <div className="flex-1 space-y-0.5 overflow-y-auto pb-3">
          {conversations.length === 0 ? (
            <p className="px-2 py-3 text-xs text-[var(--text-muted)]">
              {searchQuery ? "No matching chats." : "No conversations yet."}
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => {
                  setMobileOpen(false);
                  router.push(`/app?c=${conv.id}`);
                }}
                className="group flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface)] hover:text-[var(--text)]"
              >
                {conv.pinned && <Pin className="h-3 w-3 shrink-0 text-[var(--text)]" />}
                <span className="flex-1 truncate">{conv.title}</span>
                <div className="hidden items-center gap-0.5 group-hover:flex">
                  <button
                    type="button"
                    onClick={(e) => togglePin(conv, e)}
                    title={conv.pinned ? "Unpin" : "Pin"}
                    className="rounded p-1 hover:bg-[var(--bg-hover)]"
                  >
                    <Pin className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => toggleArchive(conv, e)}
                    title={conv.archived ? "Restore" : "Archive"}
                    className="rounded p-1 hover:bg-[var(--bg-hover)]"
                  >
                    <Archive className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => deleteConv(conv, e)}
                    title="Delete"
                    className="rounded p-1 hover:bg-[var(--bg-hover)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))
          )}
          {hasMoreConvs && nextOffset !== null && (
            <button
              type="button"
              disabled={loadingMoreConvs}
              onClick={() => loadConversations(true, nextOffset)}
              className="mt-1 w-full rounded-lg border border-[var(--border)] py-1.5 text-[11px] text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface)] hover:text-[var(--text)] disabled:opacity-50"
            >
              {loadingMoreConvs ? "Loading…" : "Load more chats"}
            </button>
          )}
        </div>
      </div>

      {/* Footer User Info */}
      <div className="border-t border-[var(--border)] p-3">
        <div className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="h-8 w-8 rounded-full border border-[var(--border)] object-cover"
            />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold uppercase">
              {user.name.slice(0, 2)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-medium text-[var(--text)]">{user.name}</div>
            <div className="truncate text-[11px] text-[var(--text-muted)]">
              {user.plan} plan
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text)]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[var(--border)] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[82vw] border-r border-[var(--border)]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <BrandMark size="sm" />
          <button
            type="button"
            onClick={handleNewChat}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            aria-label="New chat"
          >
            <Plus className="h-5 w-5" />
          </button>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}


"use client";

import { Bug, House, PanelsTopLeft, Play, Settings, SquareCheckBig, Map, BookOpen } from "lucide-react";
import { providers } from "@/lib/settings";
import { ActiveTab, PortalSettings } from "@/types/qa";

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  settings: PortalSettings;
  serverKeyConfigured: boolean;
  onOpenSettings: () => void;
  testCaseCount: number;
  openBugCount: number;
}

export function Navbar({
  activeTab, onTabChange, settings, serverKeyConfigured,
  onOpenSettings, testCaseCount, openBugCount,
}: NavbarProps) {
  const hasKey = Boolean(settings.apiKey.trim()) || serverKeyConfigured;
  const items = [
    { id: "overview", label: "Home", icon: House, count: 0 },
    { id: "workspace", label: "Workspace", icon: PanelsTopLeft, count: testCaseCount },
    { id: "playwright", label: "Playwright", icon: Play, count: 0 },
    { id: "bugs", label: "Bugs", icon: Bug, count: openBugCount },
    { id: "roadmap", label: "Roadmap", icon: Map, count: 0 },
    { id: "guide", label: "Guide", icon: BookOpen, count: 0 },
  ] as const;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b0e11]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between px-4 md:px-8">
        <button onClick={() => onTabChange("overview")} className="flex h-15 items-center gap-2 text-xl font-bold tracking-tight md:h-18">
          <SquareCheckBig size={27} strokeWidth={2.6} className="text-[#ffcb36]" />
          <span>QA<span className="text-[#ffcb36]">.AI</span></span>
        </button>
        <nav className="order-last flex w-full justify-between gap-1 md:order-none md:w-auto md:gap-5 lg:gap-9">
          {items.map(({ id, label, icon: Icon, count }) => (
            <button key={id} onClick={() => onTabChange(id)}
              aria-current={activeTab === id ? "page" : undefined}
              className="flex h-11 items-center gap-2 border-b-2 border-transparent text-xs font-medium text-[#a9afb8] hover:text-white aria-[current]:border-[#ffcb36] aria-[current]:text-[#ffcb36] md:h-18 md:text-sm">
              <Icon size={16} className="hidden lg:block" />
              {label}
              {count > 0 && <span className="text-xs">{count}</span>}
            </button>
          ))}
          <a href="/commercial" className="flex h-11 items-center px-2 text-xs font-medium text-[#ffcb36] md:h-18 md:text-sm">Customers</a>
        </nav>
        <button onClick={onOpenSettings} aria-label="Portal settings"
          className="flex h-10 items-center gap-2 text-xs font-medium text-[#c4c9d0] hover:text-white">
          <span className={`size-2 rounded-full ${hasKey ? "bg-emerald-400" : "bg-[#ffcb36]"}`} />
          {hasKey ? providers[settings.provider] : "Demo mode"}
          <Settings className="ml-2 border-l border-white/15 pl-4" size={36} />
        </button>
      </div>
    </header>
  );
}

"use client";

import React from "react";
import {
  BookOpen,
  Bug,
  Cpu,
  Play,
  Settings,
  Sparkles,
  Zap,
} from "lucide-react";
import { ActiveTab, PortalSettings } from "@/types/qa";

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  settings: PortalSettings;
  serverKeyConfigured: boolean;
  onOpenSettings: () => void;
  testCaseCount: number;
  openBugCount: number;
  onQuickLaunch: () => void;
}

export function Navbar({
  activeTab,
  onTabChange,
  settings,
  serverKeyConfigured,
  onOpenSettings,
  testCaseCount,
  openBugCount,
  onQuickLaunch,
}: NavbarProps) {
  const hasLiveKey = Boolean(settings.geminiApiKey.trim()) || serverKeyConfigured;

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: "overview",
      label: "Overview & Guide",
      icon: <BookOpen className="h-4 w-4" />,
    },
    {
      id: "workspace",
      label: "Agent Workspace",
      icon: <Cpu className="h-4 w-4" />,
      badge: testCaseCount > 0 ? testCaseCount : undefined,
    },
    {
      id: "playwright",
      label: "Playwright Runner",
      icon: <Play className="h-4 w-4" />,
    },
    {
      id: "bugs",
      label: "Bug Tracker",
      icon: <Bug className="h-4 w-4" />,
      badge: openBugCount > 0 ? openBugCount : undefined,
    },
  ];

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-[#2B3139] bg-[#0B0E11]/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-6">
          <button
            onClick={() => onTabChange("overview")}
            className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-90"
          >
            <div className="relative flex h-9 w-9 items-center justify-center rounded-lg bg-[#F0B90B] text-[#0B0E11] shadow-[0_0_20px_rgba(240,185,11,0.22)]">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 fill-current"
                aria-hidden="true"
              >
                <path d="M12 2L6.8 7.2L8.9 9.3L12 6.2L15.1 9.3L17.2 7.2L12 2ZM4.7 9.3L2.6 11.4L4.7 13.5L6.8 11.4L4.7 9.3ZM19.3 9.3L17.2 11.4L19.3 13.5L21.4 11.4L19.3 9.3ZM12 9.2L9.8 11.4L12 13.6L14.2 11.4L12 9.2ZM8.9 13.5L6.8 15.6L12 20.8L17.2 15.6L15.1 13.5L12 16.6L8.9 13.5Z" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-[#EAECEF]">
                  QA<span className="text-[#F0B90B]">.AI</span>
                </span>
                <span className="rounded bg-[#F0B90B]/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#F0B90B]">
                  GEMINI
                </span>
              </div>
              <p className="hidden text-[11px] text-[#848E9C] sm:block">
                Autonomous QA Agent Portal
              </p>
            </div>
          </button>

          {/* Navigation */}
          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={`relative flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#1E2329] text-[#F0B90B]"
                      : "text-[#B7BDC6] hover:bg-[#181A20] hover:text-[#EAECEF]"
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`font-mono-num rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        item.id === "bugs"
                          ? "bg-[#F6465D]/15 text-[#F6465D]"
                          : "bg-[#0ECB81]/15 text-[#0ECB81]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute inset-x-3 -bottom-[13px] h-[2px] rounded-full bg-[#F0B90B]" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={onOpenSettings}
            className="hidden items-center gap-2 rounded-lg border border-[#2B3139] bg-[#181A20] px-3 py-1.5 text-xs font-medium transition-colors hover:border-[#474D57] sm:flex"
            title="Configure Gemini API key & integrations"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                hasLiveKey ? "bg-[#0ECB81] animate-pulse" : "bg-[#F0B90B]"
              }`}
            />
            <Sparkles className="h-3.5 w-3.5 text-[#F0B90B]" />
            <span className="text-[#EAECEF]">
              {hasLiveKey ? settings.geminiModel : "Demo Mode"}
            </span>
          </button>

          <button
            onClick={onOpenSettings}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2B3139] bg-[#181A20] text-[#B7BDC6] transition-colors hover:border-[#474D57] hover:text-[#EAECEF]"
            aria-label="Portal Settings"
            title="API & Runner Settings"
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            onClick={onQuickLaunch}
            className="bn-btn-primary flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs sm:text-sm"
          >
            <Zap className="h-4 w-4 fill-current" />
            <span>Launch Pipeline</span>
          </button>
        </div>
      </div>

      {/* Mobile Navigation Bar */}
      <div className="flex items-center justify-around border-t border-[#2B3139] bg-[#0B0E11] px-2 py-1.5 md:hidden">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium ${
                isActive ? "bg-[#1E2329] text-[#F0B90B]" : "text-[#848E9C]"
              }`}
            >
              {item.icon}
              <span>{item.label.split(" ")[0]}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
}

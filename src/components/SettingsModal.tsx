"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Play,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { GeminiModel, PortalSettings, TrackerProvider } from "@/types/qa";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: PortalSettings;
  serverKeyConfigured: boolean;
  onSave: (next: PortalSettings) => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  settings,
  serverKeyConfigured,
  onSave,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<PortalSettings>(settings);
  const [showKey, setShowKey] = useState(false);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="bn-card w-full max-w-2xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2B3139] bg-[#1E2329] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0B90B]/15 text-[#F0B90B]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#EAECEF]">
                Gemini AI & Pipeline Integrations
              </h2>
              <p className="text-xs text-[#848E9C]">
                Configure live Gemini AI keys, Jira / Azure DevOps tracker, and Playwright Runner hooks.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#848E9C] hover:bg-[#2B3139] hover:text-[#EAECEF]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="max-h-[78vh] space-y-6 overflow-y-auto p-6">
          {/* Gemini AI Section */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#EAECEF]">
                <KeyRound className="h-4 w-4 text-[#F0B90B]" />
                <span>Google Gemini AI Configuration</span>
              </div>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-[#F0B90B] hover:underline"
              >
                Get Gemini API Key ↗
              </a>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[#B7BDC6]">
                  Gemini API Key{" "}
                  <span className="text-[#848E9C]">
                    (Leave blank to run Interactive Demo Mode)
                  </span>
                </label>
                <div className="relative">
                  <input
                    type={showKey ? "text" : "password"}
                    value={draft.geminiApiKey}
                    onChange={(e) =>
                      setDraft({ ...draft, geminiApiKey: e.target.value })
                    }
                    placeholder="AIzaSy..."
                    className="bn-input font-mono-num w-full py-2.5 pl-3.5 pr-10 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#848E9C] hover:text-[#EAECEF]"
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#848E9C]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0ECB81]" />
                  Stored only in your browser localStorage and forwarded directly to your local Next.js API route.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B7BDC6]">
                  Gemini Model
                </label>
                <select
                  value={draft.geminiModel}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      geminiModel: e.target.value as GeminiModel,
                    })
                  }
                  className="bn-input w-full px-3 py-2.5 text-sm"
                >
                  <option value="gemini-3.5-flash">
                    gemini-3.5-flash (Recommended • Fast & Smart)
                  </option>
                  <option value="gemini-3.5-flash-lite">
                    gemini-3.5-flash-lite (Ultra-Low Latency)
                  </option>
                  <option value="gemini-3.1-pro-preview">
                    gemini-3.1-pro-preview (Deep QA Reasoning)
                  </option>
                </select>
              </div>

              <div className="flex items-end">
                <div className="w-full rounded-lg border border-[#2B3139] bg-[#0B0E11] px-3.5 py-2.5 text-xs">
                  <div className="text-[#848E9C]">Current Engine Mode</div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-semibold">
                    {draft.geminiApiKey.trim() || serverKeyConfigured ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#0ECB81]" />
                        <span className="text-[#0ECB81]">
                          {draft.geminiApiKey.trim()
                            ? "Live Gemini AI (Browser Key)"
                            : "Live Gemini AI (.env.local)"}
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5 text-[#F0B90B]" />
                        <span className="text-[#F0B90B]">Interactive Demo Mode</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <hr className="border-[#2B3139]" />

          {/* Issue Tracker Section */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#EAECEF]">
              <Link2 className="h-4 w-4 text-[#38BDF8]" />
              <span>Azure DevOps / Jira Tracker</span>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B7BDC6]">
                  Platform
                </label>
                <select
                  value={draft.trackerProvider}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      trackerProvider: e.target.value as TrackerProvider,
                    })
                  }
                  className="bn-input w-full px-3 py-2.5 text-sm"
                >
                  <option value="Jira">Jira Cloud / Server</option>
                  <option value="Azure DevOps">Azure DevOps Boards</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B7BDC6]">
                  Project Key
                </label>
                <input
                  type="text"
                  value={draft.trackerProjectKey}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      trackerProjectKey: e.target.value.toUpperCase(),
                    })
                  }
                  placeholder="QA"
                  className="bn-input font-mono-num w-full px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B7BDC6]">
                  Instance URL
                </label>
                <input
                  type="url"
                  value={draft.trackerBaseUrl}
                  onChange={(e) =>
                    setDraft({ ...draft, trackerBaseUrl: e.target.value })
                  }
                  placeholder="https://org.atlassian.net"
                  className="bn-input w-full px-3 py-2.5 text-sm"
                />
              </div>
            </div>
          </section>

          <hr className="border-[#2B3139]" />

          {/* Playwright Runner Section */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#EAECEF]">
                <Play className="h-4 w-4 text-[#F0B90B]" />
                <span>Playwright Agent Trigger (Phase 2 Extensible)</span>
              </div>
              <span className="rounded bg-[#F0B90B]/15 px-2 py-0.5 text-[11px] font-semibold text-[#F0B90B]">
                RUNNER READY
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B7BDC6]">
                  Target Staging URL
                </label>
                <input
                  type="url"
                  value={draft.playwrightStagingUrl}
                  onChange={(e) =>
                    setDraft({ ...draft, playwrightStagingUrl: e.target.value })
                  }
                  placeholder="https://staging.app.example.com"
                  className="bn-input w-full px-3 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B7BDC6]">
                  Trigger Execution Mode
                </label>
                <select
                  value={draft.playwrightMode}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      playwrightMode: e.target.value as "simulation" | "webhook",
                    })
                  }
                  className="bn-input w-full px-3 py-2.5 text-sm"
                >
                  <option value="simulation">
                    Staging Dry-Run Simulator (Built-in)
                  </option>
                  <option value="webhook">
                    External Playwright Runner Webhook (Phase 2)
                  </option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[#B7BDC6]">
                  Future Playwright Runner Webhook URL{" "}
                  <span className="text-[#848E9C]">(Optional CI / Local Agent Endpoint)</span>
                </label>
                <input
                  type="url"
                  value={draft.playwrightWebhookUrl}
                  onChange={(e) =>
                    setDraft({ ...draft, playwrightWebhookUrl: e.target.value })
                  }
                  placeholder="https://ci.your-org.com/api/trigger-playwright"
                  className="bn-input font-mono-num w-full px-3 py-2.5 text-sm"
                />
              </div>
            </div>
          </section>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 border-t border-[#2B3139] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="bn-btn-secondary rounded-lg px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="bn-btn-primary rounded-lg px-5 py-2 text-sm"
            >
              Save Configuration
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

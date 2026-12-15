"use client";

import React, { useState } from "react";
import {
  Eye,
  EyeOff,
  KeyRound,
  Play,
  Sparkles,
  X,
} from "lucide-react";
import { providers } from "@/lib/settings";
import { AIProvider, PortalSettings, ProviderStatus } from "@/types/qa";

interface SettingsModalProps {
  onClose: () => void;
  settings: PortalSettings;
  status: ProviderStatus;
  onSave: (next: PortalSettings) => void;
}

export function SettingsModal({
  onClose,
  settings,
  status,
  onSave,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<PortalSettings>(settings);
  const [showKey, setShowKey] = useState(false);

  const selected = status[draft.provider];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (selected?.available === false) return;
    onSave({ ...draft, model: draft.model.trim(), apiKey: draft.apiKey.trim() });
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
                AI & Playwright settings
              </h2>
              <p className="text-xs text-[#848E9C]">
                Use one AI provider across all four agents.
              </p>
            </div>
          </div>
          <button
            aria-label="Close settings"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#848E9C] hover:bg-[#2B3139] hover:text-[#EAECEF]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="max-h-[78vh] space-y-6 overflow-y-auto p-6">
          <section className="space-y-4 text-sm">
            <h3 className="flex items-center gap-2 font-semibold">
              <KeyRound size={16} className="text-[#ffcb36]" /> AI connection
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>Provider
                <select className="bn-input mt-1.5 w-full p-2.5" value={draft.provider}
                  onChange={event => {
                    const provider = event.target.value as AIProvider;
                    setShowKey(false);
                    setDraft({
                      ...draft, provider,
                      apiKey: provider === settings.provider ? settings.apiKey : "",
                      model: provider === settings.provider ? settings.model : "",
                    });
                  }}>
                  {Object.entries(providers).map(([id, name]) => (
                    <option key={id} value={id}>{name}</option>
                  ))}
                </select>
              </label>
              <label>Model
                <input className="bn-input mt-1.5 w-full p-2.5"
                  value={draft.model} placeholder={selected?.model || "Model ID"}
                  required={draft.provider === "custom" && !selected?.model}
                  onChange={event => setDraft({ ...draft, model: event.target.value })} />
              </label>
            </div>
            {selected?.available === false && (
              <p className="text-xs text-amber-300">Set AI_BASE_URL in .env.local and restart the server to enable this provider.</p>
            )}
            <div>
              <label htmlFor="ai-key">API key</label>
              <div className="relative mt-1.5">
                <input id="ai-key" type={showKey ? "text" : "password"} autoComplete="off"
                  className="bn-input w-full p-2.5 pr-12"
                  placeholder={selected?.configured ? "Using server key" : "Leave blank for demo mode"}
                  value={draft.apiKey}
                  onChange={event => setDraft({ ...draft, apiKey: event.target.value })} />
                <button type="button" aria-label={showKey ? "Hide key" : "Show key"}
                  onClick={() => setShowKey(!showKey)}
                  className="absolute inset-y-0 right-0 px-3 text-[#adb5c1]">
                  {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              <p className="mt-2 text-xs text-[#abb2bc]">
                Keys entered here are saved in this browser. Saving a different provider replaces the saved key.
              </p>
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
              type="submit" disabled={selected?.available === false}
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

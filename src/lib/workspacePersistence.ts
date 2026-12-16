import {
  BugTicket,
  PlaywrightRunResult,
  PlaywrightSpec,
  RequirementsAnalysisResult,
  TestCase,
  UserStory,
} from "@/types/qa";

export const WORKSPACE_STORAGE_KEY = "qa_ai_portal_workspace_v1";

export interface WorkspaceSnapshot {
  version: 1;
  story: UserStory;
  analysis: RequirementsAnalysisResult | null;
  testCases: TestCase[];
  testCasesMeta: { mode: string; modelUsed: string } | null;
  playwrightSpec: PlaywrightSpec | null;
  playwrightRun: PlaywrightRunResult | null;
  bugs: BugTicket[];
  savedAt: string;
}

export function readWorkspace(): WorkspaceSnapshot | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return null;
    const snapshot = JSON.parse(raw) as WorkspaceSnapshot;
    if (snapshot.version !== 1 || !snapshot.story || !Array.isArray(snapshot.testCases)) return null;
    return snapshot;
  } catch {
    return null;
  }
}

export function writeWorkspace(snapshot: Omit<WorkspaceSnapshot, "version" | "savedAt">) {
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify({
      ...snapshot,
      version: 1,
      savedAt: new Date().toISOString(),
    }));
  } catch {
    // Workspace persistence is best-effort when browser storage is unavailable.
  }
}

export const ciCases = {
  requirement: "Preserve a manually entered requirement",
  provider: "Switch AI providers without carrying the previous key",
} as const;

export type CiCase = keyof typeof ciCases | string;

export interface CiResult {
  key: CiCase;
  profile: string;
  status: "passed" | "failed" | "skipped";
  durationMs: number;
  error?: string;
  tracePath?: string;
  traceUrl?: string;
}

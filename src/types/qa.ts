export type TrackerProvider = "Jira" | "Azure DevOps";

export type GeminiModel =
  | "gemini-3.5-flash"
  | "gemini-3.5-flash-lite"
  | "gemini-3.1-pro-preview";

export interface PortalSettings {
  geminiApiKey: string;
  geminiModel: GeminiModel;
  trackerProvider: TrackerProvider;
  trackerBaseUrl: string;
  trackerProjectKey: string;
  playwrightStagingUrl: string;
  playwrightWebhookUrl: string;
  playwrightMode: "simulation" | "webhook";
  playwrightBrowser: "chromium" | "firefox" | "webkit";
}

export interface UserStory {
  id: string;
  title: string;
  tracker: TrackerProvider;
  sprint: string;
  priority: "P0" | "P1" | "P2";
  description: string;
  acceptanceCriteria: string[];
  technicalContext: string;
}

export interface RequirementFinding {
  id: string;
  category: "Gap" | "Ambiguity" | "Contradiction" | "Edge Risk";
  severity: "Critical" | "High" | "Medium";
  title: string;
  description: string;
  affectedCriteria: string;
  recommendation: string;
}

export interface ClarificationQuestion {
  id: string;
  question: string;
  category: "Gap" | "Ambiguity" | "Contradiction" | "Edge Risk";
  targetRole: string;
  suggestedAnswer?: string;
  answer: string;
  answered: boolean;
}

export interface RequirementsAnalysisResult {
  readinessScore: number;
  summary: string;
  findings: RequirementFinding[];
  questions: ClarificationQuestion[];
  questionsMarkdown: string;
  mode: "gemini" | "demo";
  modelUsed: string;
  generatedAt: string;
  productApproved: boolean;
}

export type TestCaseCategory = "Positive" | "Negative" | "Edge" | "Security";
export type TestCaseReviewStatus =
  | "Pending"
  | "Approved"
  | "Changes Requested"
  | "Rejected";

export interface TestCase {
  id: string;
  title: string;
  category: TestCaseCategory;
  priority: "P0" | "P1" | "P2";
  preconditions: string;
  steps: string[];
  testData: string;
  expectedResult: string;
  status: TestCaseReviewStatus;
  qaNotes?: string;
}

export interface PlaywrightSpec {
  filename: string;
  code: string;
  coveredTestCaseIds: string[];
  mode: "gemini" | "demo";
  modelUsed: string;
  generatedAt: string;
}

export interface PlaywrightCaseResult {
  testCaseId: string;
  title: string;
  category: TestCaseCategory;
  status: "passed" | "failed" | "skipped";
  durationMs: number;
  traceId: string;
  errorMessage?: string;
  stackTrace?: string;
  screenshotLabel?: string;
}

export interface PlaywrightRunResult {
  runId: string;
  triggeredAt: string;
  stagingUrl: string;
  browser: "chromium" | "firefox" | "webkit";
  mode: "simulation" | "webhook";
  status: "Passed" | "Failed";
  durationMs: number;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  logs: string[];
  caseResults: PlaywrightCaseResult[];
  webhookNotice?: string;
}

export type BugStatus =
  | "Filed"
  | "In Progress"
  | "Resolved by Dev"
  | "Re-Verifying"
  | "Closed"
  | "Reopened";

export interface BugComment {
  id: string;
  author: string;
  role: "Bug Agent" | "Developer" | "QA Engineer";
  text: string;
  timestamp: string;
}

export interface BugTicket {
  id: string;
  externalKey: string;
  tracker: TrackerProvider;
  title: string;
  severity: "S1 Critical" | "S2 High" | "S3 Medium" | "S4 Low";
  priority: "P0" | "P1" | "P2";
  status: BugStatus;
  sourceTestCaseId: string;
  environment: string;
  rootCauseHypothesis: string;
  reproductionSteps: string[];
  expectedResult: string;
  actualResult: string;
  errorSnippet: string;
  suggestedFixArea: string;
  devResolutionNote?: string;
  verificationSummary?: string;
  comments: BugComment[];
  createdAt: string;
  mode: "gemini" | "demo";
}

export type ActiveTab = "overview" | "workspace" | "playwright" | "bugs";
export type AgentStage = 1 | 2 | 3 | 4;

import { internalToolGuard } from "@/lib/commercial/legacy";
import { NextRequest, NextResponse } from "next/server";
import { callAIJSON, resolveAIConfig } from "@/lib/ai";
import {
  ClarificationQuestion,
  TestCase,
  TestCaseCategory,
  UserStory,
} from "@/types/qa";

interface AITestCasesPayload {
  testCases: {
    title: string;
    category: TestCaseCategory;
    priority: "P0" | "P1" | "P2";
    preconditions: string;
    steps: string[];
    testData: string;
    expectedResult: string;
  }[];
}

function buildDemoTestCases(
  story: UserStory,
  clarifications: ClarificationQuestion[]
): TestCase[] {
  const answeredCount = clarifications.filter((q) => q.answer.trim()).length;
  const noteSuffix =
    answeredCount > 0
      ? `Incorporates ${answeredCount} Product Team clarification(s).`
      : "Generated from base acceptance criteria.";

  return [
    {
      id: "TC-001",
      title: `Happy Path — Complete primary workflow for ${story.id}`,
      category: "Positive",
      priority: "P0",
      preconditions:
        "Authenticated user with verified account state and sufficient balance/permissions on staging.",
      steps: [
        "Navigate to the target feature workspace on staging.",
        "Enter valid inputs satisfying the primary acceptance criteria.",
        "Verify real-time summary / calculated total matches expected precision.",
        "Click Submit and observe confirmation feedback & table/list state.",
      ],
      testData: "Valid standard payload within normal operating threshold",
      expectedResult: `Request succeeds with HTTP 200/201, UI updates immediately, and confirmation toast appears. ${noteSuffix}`,
      status: "Pending",
    },
    {
      id: "TC-002",
      title: "Threshold Boundary — Exact inclusive limit triggers security guard",
      category: "Edge",
      priority: "P0",
      preconditions: "User session active; verification/MFA provider enabled.",
      steps: [
        "Enter values producing the exact inclusive boundary threshold (e.g. $10,000.00 or 15m idle).",
        "Click primary submission CTA.",
        "Complete the verification challenge with a valid time-based code.",
        "Confirm final transaction/action completes cleanly.",
      ],
      testData: "Boundary value = exact threshold; valid 6-digit TOTP code",
      expectedResult:
        "Verification modal is triggered deterministically at the exact boundary; valid challenge completes the flow.",
      status: "Pending",
    },
    {
      id: "TC-003",
      title: "Negative Validation — Insufficient funds / invalid input blocks submission",
      category: "Negative",
      priority: "P0",
      preconditions: "User account with constrained balance or invalid input state.",
      steps: [
        "Enter an amount exceeding available balance or malformed code.",
        "Inspect submit button disabled state and inline validation alert.",
        "Attempt forced form submission via Enter key.",
      ],
      testData: "Amount = Available Balance + 0.01 (or expired token/code)",
      expectedResult:
        "Submit button remains disabled, inline crimson error explains exact shortfall, and zero API requests are dispatched.",
      status: "Pending",
    },
    {
      id: "TC-004",
      title: "Negative Security — Expired or repeated invalid verification codes enforce lockout",
      category: "Security",
      priority: "P0",
      preconditions: "High-risk action triggered challenge modal.",
      steps: [
        "Submit 5 consecutive invalid verification codes.",
        "Attempt a 6th submission with a valid code during cooldown.",
        "Verify audit log / security alert event is emitted.",
      ],
      testData: "Invalid codes: 000001..000005; then valid code",
      expectedResult:
        "After 5 failures, challenge locks for 15 minutes with clear countdown; 6th attempt is rejected with HTTP 429.",
      status: "Pending",
    },
    {
      id: "TC-005",
      title: "Edge Precision — High-precision decimals & zero/negative value handling",
      category: "Edge",
      priority: "P1",
      preconditions: "User on input form with numeric/currency fields.",
      steps: [
        "Input values with 8 decimal places (e.g. 0.00000001) and paste negative/scientific notation (-5, 1e-9).",
        "Verify input sanitization and calculated total rounding.",
        "Submit valid minimum precision input.",
      ],
      testData: "Qty: 0.00000001, Negative: -10, Overflow: 999999999999",
      expectedResult:
        "Negative/NaN characters are blocked; precision conforms strictly to backend spec without floating-point drift.",
      status: "Pending",
    },
    {
      id: "TC-006",
      title: "Resilience — Network timeout & double-click idempotency protection",
      category: "Negative",
      priority: "P1",
      preconditions: "Staging API simulated with 5s latency / transient 503.",
      steps: [
        "Fill valid form and click Submit rapidly 3 times.",
        "Simulate transient HTTP 503 on first attempt, then restore connectivity.",
        "Click Retry from the non-destructive error banner.",
      ],
      testData: "Same X-Idempotency-Key across retry; 3 rapid clicks",
      expectedResult:
        "Only 1 backend mutation is created; form state is preserved on error and retry succeeds cleanly without duplicates.",
      status: "Pending",
    },
    {
      id: "TC-007",
      title: "State Rollback — Cancel/Revoke immediately restores locked resources",
      category: "Positive",
      priority: "P1",
      preconditions: "Active pending order or active user session exists.",
      steps: [
        "Trigger Cancel / Sign-out action from active list.",
        "Observe real-time resource balance / session revocation status.",
        "Refresh page and verify persistence.",
      ],
      testData: "Active entity created in TC-001",
      expectedResult:
        "Locked balance/session is released immediately in UI and confirmed across page reload.",
      status: "Pending",
    },
  ];
}

export async function POST(request: NextRequest) {
  const denied=internalToolGuard(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as {
      story?: UserStory;
      clarifications?: ClarificationQuestion[];
      categories?: TestCaseCategory[];
    };

    const story = body.story;
    const clarifications = body.clarifications || [];
    const categories = body.categories?.length
      ? body.categories
      : (["Positive", "Negative", "Edge", "Security"] as TestCaseCategory[]);

    if (!story || !story.title?.trim()) {
      return NextResponse.json(
        { error: "Missing user story payload." },
        { status: 400 }
      );
    }

    const { provider, apiKey, model } = resolveAIConfig(request.headers);

    if (!apiKey) {
      const demoCases = buildDemoTestCases(story, clarifications).filter((tc) =>
        categories.includes(tc.category)
      );
      return NextResponse.json({
        testCases: demoCases,
        mode: "demo",
        modelUsed: "Demo QA Engine (Add AI API Key for live AI)",
        generatedAt: new Date().toISOString(),
      });
    }

    const systemInstruction = `You are a Staff QA Test Case Writer Agent.
Generate a thorough, crisp, automation-ready test suite covering the requested categories (${categories.join(", ")}) based on the User Story AND the Product Team's clarified answers from questions.md.
Return ONLY valid JSON matching this schema:
{
  "testCases": [
    {
      "title": string,
      "category": "Positive" | "Negative" | "Edge" | "Security",
      "priority": "P0" | "P1" | "P2",
      "preconditions": string,
      "steps": string[] (3-5 concrete UI/API steps),
      "testData": string,
      "expectedResult": string
    }
  ]
}
Produce 6-8 high-signal, non-redundant test cases ready for QA Engineer review and Playwright automation.`;

    const qaContext = clarifications
      .map(
        (q, i) =>
          `Q${i + 1} (${q.category}): ${q.question}\nProduct Answer: ${
            q.answer?.trim() || q.suggestedAnswer || "Not answered yet"
          }`
      )
      .join("\n\n");

    const prompt = `Story ID: ${story.id}
Title: ${story.title}
Description: ${story.description}
Acceptance Criteria:
${story.acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join("\n")}
Technical Context: ${story.technicalContext}

Clarified Requirements (from Product Team answers to questions.md):
${qaContext || "No additional clarifications provided."}`;

    const aiData = await callAIJSON<AITestCasesPayload>({
      provider,
      apiKey,
      model,
      systemInstruction,
      prompt,
    });

    const testCases: TestCase[] = (aiData.testCases || []).map((tc, idx) => ({
      id: `TC-${String(idx + 1).padStart(3, "0")}`,
      title: tc.title,
      category: tc.category || "Positive",
      priority: tc.priority || "P1",
      preconditions: tc.preconditions || "Staging user authenticated.",
      steps: Array.isArray(tc.steps) ? tc.steps : [],
      testData: tc.testData || "Standard staging test dataset",
      expectedResult: tc.expectedResult,
      status: "Pending",
    }));

    return NextResponse.json({
      testCases,
      mode: provider,
      modelUsed: model,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Test case generation failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

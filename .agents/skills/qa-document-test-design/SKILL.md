---
name: qa-document-test-design
description: Draft and review QA test cases based only on approved requirements, acceptance criteria, or project documentation. Use for document-backed test design and identifying requirement gaps before Playwright execution.
---

# Document-backed test design

1. Read the requirement files or excerpts the user identifies as authoritative. Record the file and section, or the requirement ID. Keep company material inside the approved workspace and follow the project's data handling rules.
2. For each case, include a short verbatim quote, requirement reference, preconditions, steps, and an observable expected result. Include boundary and negative cases when the source specifies the corresponding rule. Keep draft cases unapproved.
3. List missing or conflicting values, roles, paths, test data, and outcomes as **Open questions**. If the source cannot support a meaningful assertion, leave the case pending. Record browser observations separately as observations with an environment and date.
4. Use Playwright MCP to inspect an approved test environment and resolve implementation details such as accessible names after the expected behavior is documented. Ask for review before converting cases into an executable suite. Use the workspace worker to execute approved cases and cite measured results and available evidence in the report.

For QA Workspace browser suites, keep steps compatible with `webCaseSchema` in `src/lib/commercial/definitions.ts`. In the UI, select **Skills → Document-backed test design** for per-case source evidence.

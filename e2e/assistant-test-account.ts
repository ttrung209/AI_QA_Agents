export function assistantTestCredentials() {
  if (process.env.PLAYWRIGHT_CI_STAGING) {
    return { email: "legacy-assistant@example.invalid", password: "isolated-fixture-only-assistant" };
  }
  const email = process.env.QA_E2E_ADMIN_EMAIL;
  const password = process.env.QA_E2E_ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Set QA_E2E_ADMIN_EMAIL and QA_E2E_ADMIN_PASSWORD for an existing test workspace.");
  return { email, password };
}

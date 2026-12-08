import { PortalSettings, UserStory } from "@/types/qa";

export const DEFAULT_SETTINGS: PortalSettings = {
  geminiApiKey: "",
  geminiModel: "gemini-3.5-flash",
  trackerProvider: "Jira",
  trackerBaseUrl: "https://your-org.atlassian.net",
  trackerProjectKey: "QA",
  playwrightStagingUrl: "https://staging.app.example.com",
  playwrightWebhookUrl: "",
  playwrightMode: "simulation",
  playwrightBrowser: "chromium",
};

export const SAMPLE_STORIES: UserStory[] = [
  {
    id: "JIRA-2041",
    title: "Spot Limit Order Placement with 2FA Withdrawal Risk Guard",
    tracker: "Jira",
    sprint: "Sprint 24 • Core Trading",
    priority: "P0",
    description:
      "As a verified trader, I want to place Spot Limit Buy/Sell orders with real-time available balance validation and an automatic 2FA challenge when my order value exceeds my configured risk threshold, so my account stays protected from unauthorized high-value trades.",
    acceptanceCriteria: [
      "User can select a trading pair (e.g. BTC/USDT), enter Limit Price and Quantity, and see calculated Total Order Value in real time.",
      "System validates available balance before submitting; insufficient funds must disable submission and show an inline warning.",
      "Orders exceeding $10,000 equivalent trigger a TOTP 2FA modal before order confirmation.",
      "Successful limit orders appear immediately in the Open Orders table and emit a confirmation toast.",
      "Canceled orders immediately unlock the reserved asset balance.",
    ],
    technicalContext:
      "Frontend: Next.js trading terminal with WebSocket orderbook feed. Backend: REST POST /api/v2/orders + TOTP verification header. Decimal precision up to 8 digits for BTC and 2 digits for USDT.",
  },
  {
    id: "ADO-4812",
    title: "Enterprise SSO Login, MFA Enforcement & Idle Session Timeout",
    tracker: "Azure DevOps",
    sprint: "Sprint 19 • Identity & Access",
    priority: "P0",
    description:
      "As an enterprise security admin, I want users signing in via SAML SSO to be enforced through MFA on untrusted devices and automatically signed out after an idle period, so corporate accounts comply with SOC 2 controls.",
    acceptanceCriteria: [
      "Users entering a corporate domain email are routed automatically to their organization's SAML IdP.",
      "New or untrusted browser sessions prompt for MFA challenge before issuing an access token.",
      "Sessions idle for more than 15 minutes display a 60-second countdown warning before logging out.",
      "Clicking 'Stay Signed In' refreshes the session token without losing unsaved form state.",
      "Concurrent sign-out from Security Settings invalidates all active refresh tokens immediately.",
    ],
    technicalContext:
      "Auth gateway: OAuth2 + SAML 2.0 broker, HTTP-only SameSite=Strict session cookies, Redis token revocation list.",
  },
  {
    id: "JIRA-2109",
    title: "Multi-Currency Checkout with Promo Code Stacking Rules",
    tracker: "Jira",
    sprint: "Sprint 24 • Payments",
    priority: "P1",
    description:
      "As an international shopper, I want to switch checkout currencies and apply promotional discount codes with transparent tax recalculation before completing payment.",
    acceptanceCriteria: [
      "Shopper can switch between USD, EUR, and GBP with exchange rates locked for 10 minutes during checkout.",
      "A single percentage coupon can be applied per order; expired or invalid codes display a clear inline error.",
      "Free-shipping vouchers can stack with one percentage coupon when cart subtotal exceeds $75 USD equivalent.",
      "Order total never drops below $0.00; tax is recalculated on the discounted subtotal.",
    ],
    technicalContext:
      "Stripe PaymentIntents API, FX rate caching service (TTL 600s), server-side pricing validation before capture.",
  },
];

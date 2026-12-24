import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { QaPortalApp } from "@/components/QaPortalApp";
import { internalToolsAllowed } from "@/lib/commercial/legacy";

export const metadata = { title: "QA.AI — Legacy assistant and roadmap" };

export default async function AssistantPage() {
  const incoming = await headers();
  if (!internalToolsAllowed(new Request("https://qa.internal", { headers: incoming }))) redirect("/");
  return <QaPortalApp />;
}

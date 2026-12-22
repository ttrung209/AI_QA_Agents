import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { QaPortalApp } from "@/components/QaPortalApp";
import { internalToolsAllowed } from "@/lib/commercial/legacy";

export default async function HomePage() {
  const incoming=await headers();
  if (!internalToolsAllowed(new Request("https://qa.internal", {headers:incoming}))) redirect("/commercial");
  return <QaPortalApp />;
}

import { test as base, request as playwrightRequest, type BrowserContext } from "@playwright/test";
import { assistantTestCredentials } from "./assistant-test-account";

export { expect } from "@playwright/test";

type SessionState=Awaited<ReturnType<BrowserContext["storageState"]>>;
export const test=base.extend<{}, {sessionState:SessionState}>({
  // One login per worker. Production's throttling is preserved as the suite grows.
  // Store cookies in memory only; each test still gets its own clean browser context.
  sessionState:[async ({},use,workerInfo)=>{
    const baseURL=workerInfo.project.use.baseURL;
    if(!baseURL)throw new Error("Set a Playwright base URL.");
    const origin=new URL(baseURL).origin;
    const api=await playwrightRequest.newContext();
    try{
      const response=await api.post(origin+"/api/commercial/login",{headers:{origin},data:assistantTestCredentials()});
      if(!response.ok())throw new Error(`Assistant test sign-in failed (HTTP ${response.status()}).`);
      await use(await api.storageState());
    }finally{await api.dispose();}
  },{scope:"worker"}],
  storageState:async({sessionState},use)=>{await use(sessionState);},
});

import { bootstrapAdmin } from "../src/lib/commercial/auth";
import { assistantTestCredentials } from "./assistant-test-account";

const { email, password } = assistantTestCredentials();
void bootstrapAdmin(email, password).catch(error => {
  console.error(error);
  process.exitCode = 1;
});

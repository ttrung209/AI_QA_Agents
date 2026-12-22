import { startFixture } from "../src/lib/commercial/fixture";

async function main() {
  const demo=await startFixture(!process.argv.includes("--fixed"));
  console.log("Demo Commerce storefront:",demo.origin);
  console.log("Use shopper@example.invalid for the synthetic sign-in.");
  process.on("SIGINT",()=>demo.close());
  process.on("SIGTERM",()=>demo.close());
}
void main().catch(()=>{console.error("Could not start Demo Commerce.");process.exitCode=1;});

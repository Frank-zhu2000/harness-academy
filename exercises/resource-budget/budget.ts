import { policy } from "./policy.ts";
import { run } from "./cli.ts";

process.exitCode = run(process.argv.slice(2), policy, line => process.stdout.write(line + "\n"));

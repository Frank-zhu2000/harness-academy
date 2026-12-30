import { analysis } from "./analyze.ts";
import { run } from "./cli.ts";

process.exitCode = run(process.argv.slice(2), analysis, line => process.stdout.write(line + "\n"));

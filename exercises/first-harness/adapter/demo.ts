import { readAll } from "../harness.ts";
import { bridge } from "./bridge.ts";
import { run } from "./commands.ts";
import { createTransport } from "./transport.ts";

// 只有显式选择真实模式、确认费用且通过离线检查后才读取这三个环境变量。
const result = await run(process.argv.slice(2), bridge, readAll, () => createTransport(process.env));
process.stdout.write(result.text + "\n");
process.exitCode = result.exit;

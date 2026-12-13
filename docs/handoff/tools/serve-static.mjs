import process from "node:process";
import { createStaticServer } from "../../../scripts/serve-static.ts";

const base = process.argv[2] ?? "";
const server = await createStaticServer("apps/web/out", base);
server.listen(4173, "127.0.0.1", () => process.stdout.write(`静态预览 http://127.0.0.1:4173${base}/\n`));

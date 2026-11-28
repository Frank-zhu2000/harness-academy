import { copyFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const output = path.resolve(process.cwd(), process.argv[2] ?? "out");

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(filename));
    else files.push(filename);
  }
  return files;
}

const files = await walk(output);
let copied = 0;
for (const filename of files) {
  const relative = path.relative(output, filename);
  const segments = relative.split(path.sep);
  const start = segments.findIndex(segment => segment.startsWith("__next."));
  if (start < 0 || start === segments.length - 1) continue;
  const routeDirectory = path.join(output, ...segments.slice(0, start));
  const flatName = segments.slice(start).join(".");
  const target = path.join(routeDirectory, flatName);
  if (target === filename || await stat(target).then(() => true).catch(() => false)) continue;
  await copyFile(filename, target);
  copied++;
}

const expected = files
  .map(filename => path.relative(output, filename).split(path.sep))
  .filter(segments => segments.some(segment => segment.startsWith("__next.")) && segments.length > 1)
  .map(segments => path.join(output, ...segments.slice(0, segments.findIndex(segment => segment.startsWith("__next."))), segments.slice(segments.findIndex(segment => segment.startsWith("__next."))).join(".")));
for (const filename of expected) {
  if (!await stat(filename).then(() => true).catch(() => false)) throw new Error(`静态导出缺少扁平 RSC 分段文件：${filename}`);
}
process.stdout.write(`静态导出分段校正完成：新增 ${copied} 个扁平文件。\n`);

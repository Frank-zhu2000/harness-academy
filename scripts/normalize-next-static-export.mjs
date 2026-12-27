import { constants } from "node:fs";
import { copyFile, lstat, readdir, readFile, stat } from "node:fs/promises";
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

// 只发布已经验收的七个练习包，和离线项目复用同一份 ZIP。
const source = path.resolve(import.meta.dirname, "../exercises/first-harness/challenges/downloads");
const downloads = path.join(output, "downloads");
const archives = [
  "My-Harness-Starter.zip",
  ...["01", "02", "03"].flatMap(id => ["Starter", "Reference"].map(kind => `First-Harness-Challenge-${id}-${kind}.zip`)),
];
for (const dir of [source, downloads]) {
  if (!(await lstat(dir)).isDirectory()) throw new Error("下载目录必须是普通目录：" + dir);
}
for (const name of archives) {
  const file = path.join(source, name);
  if (!(await lstat(file)).isFile()) throw new Error("挑战包必须是普通文件：" + name);
  const target = path.join(downloads, name);
  if (files.includes(target)) {
    const info = await lstat(target);
    if (!info.isFile() || info.nlink !== 1 || !(await readFile(target)).equals(await readFile(file))) {
      throw new Error("静态导出中已存在不同或无效的挑战包：" + name);
    }
    continue;
  }
  await copyFile(file, target, constants.COPYFILE_EXCL);
}

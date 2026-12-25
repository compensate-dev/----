// 只复制浏览器真正需要的前端资源与公开技术文档，避免把服务端代码和本机配置发布到公网。
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = resolve(ROOT, "dist");

// 删除目标前确认它确实位于项目根目录内，防止误删工作区外的文件。
const relation = relative(ROOT, DIST);
if (!relation || relation.startsWith("..") || relation.includes(`..${sep}`)) {
  throw new Error(`拒绝清理非项目目录：${DIST}`);
}
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

const copy = (source, target = source) => {
  const from = join(ROOT, source);
  if (!existsSync(from)) throw new Error(`缺少发布资源：${source}`);
  const to = join(DIST, target);
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
};

for (const file of ["index.html"]) copy(file);
for (const dir of ["pages", "css", "js", "assets"]) copy(dir);
for (const file of [
  "data/liyu-data.json",
  "data/facts.json",
  "data/teaching/poem-meta.json",
]) copy(file);
// 评审系统需要在线打开技术文档；只发布最终 PDF，不复制本机文档源码。
copy("docs/技术文档.pdf");

console.log(`Netlify 静态发布目录已生成：${DIST}`);

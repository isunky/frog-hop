import { build } from "esbuild";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDirectory = dirname(fileURLToPath(import.meta.url));
const projectDirectory = resolve(scriptsDirectory, "..");
const outputDirectory = resolve(projectDirectory, "docs");

await mkdir(outputDirectory, { recursive: true });

const result = await build({
  entryPoints: [resolve(scriptsDirectory, "pages-entry.tsx")],
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  write: false,
  define: {
    "process.env.NODE_ENV": '"production"',
  },
});

const javascript = result.outputFiles[0]?.text.replaceAll(
  "</script",
  "<\\/script",
);

if (!javascript) {
  throw new Error("GitHub Pages JavaScript bundle was not generated");
}

const css = (
  await readFile(resolve(projectDirectory, "app", "globals.css"), "utf8")
)
  .replace(/^@import\s+"tailwindcss";\s*/u, "")
  .replaceAll("</style", "<\\/style");

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#ddf8ef">
  <meta name="description" content="青蛙跳跳跳——有难度、有音乐、会失败的儿童点击游戏">
  <meta property="og:title" content="青蛙跳跳跳｜小呱的荷叶挑战">
  <meta property="og:description" content="选择难度，追上移动的星星荷叶，伴着轻快音乐帮小青蛙跳回家。">
  <meta property="og:image" content="https://isunky.github.io/frog-hop/og.png">
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://isunky.github.io/frog-hop/">
  <title>青蛙跳跳跳｜小呱的荷叶挑战</title>
  <style>${css}</style>
</head>
<body>
  <div id="root"></div>
  <script>${javascript}</script>
</body>
</html>
`;

await Promise.all([
  writeFile(resolve(outputDirectory, "index.html"), html, "utf8"),
  writeFile(resolve(outputDirectory, ".nojekyll"), "", "utf8"),
  copyFile(
    resolve(projectDirectory, "public", "og.png"),
    resolve(outputDirectory, "og.png"),
  ),
]);

console.log(outputDirectory);

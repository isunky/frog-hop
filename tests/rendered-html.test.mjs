import assert from "node:assert/strict";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the frog game level map", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  const renderedText = html.replace(/<!--[\s\S]*?-->/g, "");
  assert.match(html, /<title>青蛙跳跳跳｜小呱的荷叶挑战<\/title>/i);
  assert.match(renderedText, /小呱的三关冒险/);
  assert.match(renderedText, /从荷叶跳到星光/);
  assert.match(renderedText, /阳光荷塘/);
  assert.match(renderedText, /蝴蝶花湾/);
  assert.match(renderedText, /星光荷塘/);
  assert.match(renderedText, /开始第 1 关/);
  assert.match(renderedText, /完成上一关解锁/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/i);
});

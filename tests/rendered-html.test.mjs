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

test("server-renders the frog game welcome screen", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>青蛙跳跳跳｜小呱的荷叶挑战<\/title>/i);
  assert.match(html, /追上移动的荷叶/);
  assert.match(html, /开始挑战/);
  assert.match(html, /太早、太晚或超时都会落水/);
  assert.match(html, /爱心用完，本局结束/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/i);
});

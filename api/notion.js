// Passes the page's own Notion requests through. Holds no token and stores nothing.
const ALLOWED = /^\/(pages\/[0-9a-f-]+|blocks\/[0-9a-f-]+(\/children)?)(\?[\w=&-]*)?$/i;

async function relay(request) {
  const path = new URL(request.url, "http://localhost").searchParams.get("path") || "";
  const auth = request.headers.get("authorization");
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response("Forbidden", { status: 403 });
  if (!auth || !ALLOWED.test(path)) return new Response("Bad request", { status: 400 });
  const res = await fetch("https://api.notion.com/v1" + path, {
    method: request.method,
    headers: { authorization: auth, "notion-version": "2022-06-28", "content-type": "application/json" },
    body: request.method === "PATCH" ? await request.text() : undefined,
    redirect: "error",
  });
  return new Response(await res.text(), { status: res.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

export const GET = relay;
export const PATCH = relay;

// Fetches a Google Calendar secret iCal feed for the page. Only that one kind of address is allowed.
export async function GET(request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response("Forbidden", { status: 403 });
  let url;
  try { url = new URL(request.headers.get("x-ical-url")); } catch { return new Response("Bad request", { status: 400 }); }
  if (url.origin !== "https://calendar.google.com" || !url.pathname.startsWith("/calendar/ical/") || !url.pathname.endsWith(".ics")) {
    return new Response("Bad request", { status: 400 });
  }
  const res = await fetch(url, { redirect: "error" });
  return new Response(await res.text(), { status: res.status, headers: { "content-type": "text/calendar", "cache-control": "no-store" } });
}

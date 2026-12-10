// The sandboxed visualization frame, built by scripts/build-viz-frame.mjs. It is served from a route rather than
// public/ so that _middleware.ts gives it the frame's Content-Security-Policy header; static files skip middleware.
// The page loads /viz-frame/viz-frame: on Vercel, cleanUrls in vercel.json redirects any .html path to that form.
import frame from "../../generated/viz-frame.html" with { type: "text" };

export function GET(
  _request: Request,
  { params }: { params: { file: string } }
) {
  if (params.file !== "viz-frame" && params.file !== "viz-frame.html")
    return new Response("Not Found", { status: 404 });
  return new Response(frame, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

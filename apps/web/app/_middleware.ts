import { Effect } from "effect";
import { createMiddleware } from "one";

import { contentSecurityPolicy } from "../server/security-headers.ts";
import { vizLabUnavailable } from "../server/viz-lab.ts";

// Pages and API routes pass through here; static files from public/ do not (see scripts/finish-vercel-output.ts).
const withPolicy = (pathname: string, response: Response) => {
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", contentSecurityPolicy(pathname));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

export default createMiddleware(({ request, next }) => {
  const { pathname } = new URL(request.url);
  if (Effect.runSync(vizLabUnavailable(pathname)))
    return withPolicy(pathname, new Response("Not Found", { status: 404 }));
  return next().then((response) =>
    response ? withPolicy(pathname, response) : response
  );
});

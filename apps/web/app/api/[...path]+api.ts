// Unknown /api paths get the API's own JSON 404 (or 405) instead of the poster page.
export { serveWeb as GET, serveWeb as POST } from "../../server/api-handler.ts";

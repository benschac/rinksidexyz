// The history handler, never cached. Its serving file ships in the function (scripts/finish-vercel-output.ts).
export {
  serveHistory as GET,
  serveHistory as POST,
} from "../../server/api-handler.ts";

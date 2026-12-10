// The server bundle takes in apps/api/dist; its per-game box-score imports stay separate chunks, so a request loads one game.
type Handler = { fetch: (request: Request) => Promise<Response> };

const webHandler = async (): Promise<Handler> =>
  (await import("@nhl-reddit-stats/api/web-handler")).default;

const historyHandler = async (): Promise<Handler> =>
  (await import("@nhl-reddit-stats/api/history-handler")).default;

export const serveWeb = async (request: Request) =>
  await (await webHandler()).fetch(request);

export const serveHistory = async (request: Request) =>
  await (await historyHandler()).fetch(request);

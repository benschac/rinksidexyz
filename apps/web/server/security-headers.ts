// The viz frame runs posted code in a sandboxed opaque origin with no network. The frame is one inline script, so nothing under /viz-frame needs CORS.
export const frameCsp = [
  "sandbox allow-scripts",
  "default-src 'none'",
  // Safe here: the frame page's own <meta> policy still applies, and a document must satisfy every policy it is under. The effective rule is the one hashed inline script plus blob: modules; no script can be requested from any origin, ours included.
  "script-src 'unsafe-inline' blob:",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "connect-src 'none'",
  // Unenforced where unsupported (Chrome logs it as unrecognized); FS6's browser tests decide whether WebRTC is reachable from the frame.
  "webrtc 'block'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

// Every other response may be framed only by this origin and may frame only this origin.
export const siteCsp = "frame-src 'self'; frame-ancestors 'self'";

export const isVizFrame = (pathname: string) =>
  pathname === "/viz-frame" || pathname.startsWith("/viz-frame/");

/** The Content-Security-Policy for a request path. */
export const contentSecurityPolicy = (pathname: string) =>
  isVizFrame(pathname) ? frameCsp : siteCsp;

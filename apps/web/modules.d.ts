// Module types the bundler supplies: stylesheets imported for their side effect, and the viz frame page
// (written by scripts/build-viz-frame.mjs) imported as text.
declare module "*.css";

declare module "*.html" {
  const text: string;
  export default text;
}

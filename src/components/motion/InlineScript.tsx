/**
 * Runs while the browser reads the server's HTML, before the first paint. When React
 * adds it later, on a move between pages, it stays a piece of text (and React does
 * not warn about it).
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

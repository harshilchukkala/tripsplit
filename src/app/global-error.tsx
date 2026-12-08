"use client";

import "./globals.css";

/**
 * Last-resort boundary for errors in the root layout itself. It replaces the whole document, so it
 * renders its own <html> and <body> with plain markup and the design tokens from globals.css.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en-IN">
      <body className="bg-canvas text-ink">
        <main className="mx-auto max-w-xl px-6 py-16">
          <h1 className="font-serif text-headline">Something went wrong</h1>
          <p className="mt-4 text-[15px] text-muted">TripSplit could not load. Your data is safe on the server.</p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-8 min-h-11 rounded-[var(--radius-control)] bg-accent px-4 text-[15px] font-medium text-on-accent"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}

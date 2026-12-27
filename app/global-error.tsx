"use client";
import { useReportedError, type PageLoadError } from "@/hooks/useReportedError";
import "./journal.css";

/** Replaces the whole page when the layout itself fails, so it has to bring its own. */
export default function GlobalError({ error }: { error: PageLoadError }) {
  useReportedError(error);
  return (
    <html lang="en">
      <body>
        <main>
          <h1>Something went wrong</h1>
          <p role="alert">
            Wanderboard couldn't be shown. Your saved trips are safe.
          </p>
          <button onClick={() => window.location.reload()}>Reload</button>
        </main>
      </body>
    </html>
  );
}

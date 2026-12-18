import { appendFileSync } from "node:fs";

/**
 * Test-only instrumentation for scripts/test-request-budget.js.
 *
 * With TEST_COUNT_QUERIES=1 (and TEST_COUNT_QUERIES_FILE naming a writable
 * file), every request a server-side Supabase client makes is appended to that
 * file as one JSON line: method, path (no query string), start and end time.
 * The budget test sends one page request at a time and reads the lines it
 * produced, so it can count calls to /auth/v1/user and PostgREST, and work out
 * the longest chain of calls that had to wait for one another.
 *
 * TEST_COUNT_QUERIES_DELAY_MS adds that much latency before each call. On
 * localhost a call takes under a millisecond, too little to tell two calls
 * made side by side from two made one after the other; a delay the size of a
 * real round trip makes the waterfall visible, as it is in production.
 *
 * Without the flag this is undefined and the clients use the global fetch, as
 * they always have. Runtime env, not NEXT_PUBLIC_: nothing is inlined at build.
 */
const delayMs = Number(process.env.TEST_COUNT_QUERIES_DELAY_MS ?? 0);

export const countingFetch: typeof fetch | undefined =
  process.env.TEST_COUNT_QUERIES === "1" && process.env.TEST_COUNT_QUERIES_FILE
    ? async (input, init) => {
        const t0 = performance.timeOrigin + performance.now();
        const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
        const method = init?.method ?? (input instanceof Request ? input.method : "GET");
        try {
          if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
          return await fetch(input, init);
        } finally {
          const t1 = performance.timeOrigin + performance.now();
          appendFileSync(
            process.env.TEST_COUNT_QUERIES_FILE!,
            JSON.stringify({ method, path: url.pathname, t0, t1 }) + "\n",
          );
        }
      }
    : undefined;

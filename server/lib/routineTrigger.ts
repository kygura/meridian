// Starting a claude.ai routine through its API trigger. Shared by Atlas (ADR 0020) and the
// monthly visa-rule check (ADR 0029).

export interface RoutineTrigger {
  url: string;
  token: string;
}

/** The trigger from two environment variables, or null when either is missing. */
export function routineTrigger(urlVar: string, tokenVar: string, env: NodeJS.ProcessEnv = process.env): RoutineTrigger | null {
  const url = env[urlVar]?.trim();
  const token = env[tokenVar]?.trim();
  return url && token ? { url, token } : null;
}

/** Fires the routine with `text`. Returns why it failed, or null when it was accepted. */
export async function triggerRoutine(t: RoutineTrigger, text: string, fetchFn: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchFn(t.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${t.token}`,
        "anthropic-version": "2023-06-01",
        "anthropic-beta": "experimental-cc-routine-2026-04-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(15_000),
    });
    return res.ok ? null : `The routine trigger answered ${res.status}: ${(await res.text()).slice(0, 200)}`;
  } catch (err) {
    return `The routine trigger could not be reached: ${err instanceof Error ? err.message : String(err)}`.slice(0, 300);
  }
}

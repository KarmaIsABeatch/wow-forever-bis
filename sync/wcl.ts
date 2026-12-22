/**
 * All Warcraft Logs access lives in this one module, like sync/blizzard.ts for Blizzard.
 * Nothing else should call fetch() against Warcraft Logs directly.
 *
 * Facts (Dec 2026):
 *  - WoW Forever logs have their own site, https://forever.warcraftlogs.com
 *    (zones 3001 Onyxia's Lair, 3002 Hyjal Summit, 3003 The Barrow Deeps).
 *  - API v2 is GraphQL at {site}/api/v2/client. The token comes from the client-credentials
 *    flow (client id and secret as Basic auth) at {site}/oauth/token or www.warcraftlogs.com/oauth/token.
 *  - Each query costs points and the points per hour are limited (rateLimitData tells how many).
 *  - API terms: keep the key secret, credit Warcraft Logs, and don't keep copies of the data.
 *    We only keep aggregated item counts, never player names.
 *
 * The feature is optional: without WCL_CLIENT_ID / WCL_CLIENT_SECRET the sync simply skips it,
 * and an error here must never break the Blizzard sync.
 */

export interface WclResult<T = unknown> {
  ok: boolean;
  status: number;
  data: T | null;
  /** GraphQL or HTTP error messages. */
  errors: string[];
}

export interface WclRateLimit {
  limitPerHour: number;
  pointsSpentThisHour: number;
  pointsResetIn: number;
}

export interface WclOptions {
  clientId: string;
  clientSecret: string;
  /** Site that holds the game's logs. */
  site?: string;
  maxRetries?: number;
  /** Minimum gap between two requests, in ms. */
  minGapMs?: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A request that hangs counts as failed. */
const TIMEOUT_MS = 30_000;
export const WCL_SITE = "https://forever.warcraftlogs.com";

export class WclClient {
  readonly site: string;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly maxRetries: number;
  private readonly minGapMs: number;
  private token: { value: string; expiresAt: number } | null = null;
  private nextSlot = 0;
  /** Which token URL worked (for the spike report). */
  tokenUrl = "";
  requestCount = 0;

  constructor(opts: WclOptions) {
    this.clientId = opts.clientId;
    this.clientSecret = opts.clientSecret;
    this.site = (opts.site ?? WCL_SITE).replace(/\/$/, "");
    this.maxRetries = opts.maxRetries ?? 4;
    this.minGapMs = opts.minGapMs ?? 250;
  }

  /** Null when the secrets are not set: the Warcraft Logs part is then skipped. */
  static fromEnv(): WclClient | null {
    const clientId = process.env.WCL_CLIENT_ID?.trim();
    const clientSecret = process.env.WCL_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) return null;
    return new WclClient({ clientId, clientSecret, site: process.env.WCL_SITE || undefined });
  }

  private async getToken(): Promise<string> {
    if (this.token && Date.now() < this.token.expiresAt - 60_000) return this.token.value;
    const basic = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64");
    const urls = [`${this.site}/oauth/token`, "https://www.warcraftlogs.com/oauth/token"];
    const problems: string[] = [];
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
          body: "grant_type=client_credentials",
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) {
          problems.push(`${url}: HTTP ${res.status}`);
          // A wrong key fails the same way everywhere: don't try the next URL for nothing
          if (res.status === 400 || res.status === 401) break;
          continue;
        }
        const body = (await res.json()) as { access_token?: string; expires_in?: number };
        if (!body.access_token) {
          problems.push(`${url}: no access_token in the answer`);
          continue;
        }
        this.tokenUrl = url;
        this.token = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
        return this.token.value;
      } catch (err) {
        problems.push(`${url}: ${(err as Error).message}`);
      }
    }
    throw new Error(`Warcraft Logs token request failed (${problems.join("; ")}). Check WCL_CLIENT_ID / WCL_CLIENT_SECRET.`);
  }

  private async throttle() {
    const now = Date.now();
    const wait = this.nextSlot - now;
    this.nextSlot = Math.max(now, this.nextSlot) + this.minGapMs;
    if (wait > 0) await sleep(wait);
  }

  /** Runs one GraphQL query. Never throws: problems come back in `errors`. */
  async query<T = unknown>(query: string, variables: Record<string, unknown> = {}): Promise<WclResult<T>> {
    let token: string;
    try {
      token = await this.getToken();
    } catch (err) {
      return { ok: false, status: 0, data: null, errors: [(err as Error).message] };
    }
    const url = `${this.site}/api/v2/client`;
    let lastErrors: string[] = [];
    let lastStatus = 0;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      await this.throttle();
      this.requestCount++;
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ query, variables }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        lastStatus = res.status;
        if (res.status === 429 || res.status >= 500) {
          const retryAfter = Number(res.headers.get("retry-after"));
          lastErrors = [`HTTP ${res.status}`];
          if (attempt < this.maxRetries) await sleep(retryAfter > 0 ? Math.min(retryAfter, 120) * 1000 : 2000 * 2 ** attempt);
          continue;
        }
        if (res.status === 401) {
          this.token = null; // expired or revoked: one fresh token, then give up
          if (attempt === 0) {
            try { token = await this.getToken(); } catch { /* reported below */ }
            continue;
          }
        }
        const body = (await res.json().catch(() => null)) as { data?: T; errors?: { message?: string }[] } | null;
        const errors = (body?.errors ?? []).map((e) => e.message ?? "unknown GraphQL error");
        if (!res.ok && !errors.length) errors.push(`HTTP ${res.status}`);
        return { ok: res.ok && !errors.length, status: res.status, data: body?.data ?? null, errors };
      } catch (err) {
        lastErrors = [(err as Error).message];
        if (attempt < this.maxRetries) await sleep(2000 * 2 ** attempt);
      }
    }
    return { ok: false, status: lastStatus, data: null, errors: lastErrors };
  }

  async rateLimit(): Promise<WclRateLimit | null> {
    const r = await this.query<{ rateLimitData: WclRateLimit }>(
      "query { rateLimitData { limitPerHour pointsSpentThisHour pointsResetIn } }",
    );
    return r.data?.rateLimitData ?? null;
  }
}

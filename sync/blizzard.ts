/**
 * All Blizzard API access lives in this one module, because WoW Forever's
 * endpoints are undocumented and may change. Nothing else should call fetch()
 * against Blizzard directly.
 *
 * Facts (Dec 2026, community-tested):
 *  - OAuth client-credentials token from https://oauth.battle.net/token,
 *    sent as `Authorization: Bearer` (query-string tokens are rejected).
 *  - Host https://{region}.api.blizzard.com, namespaces
 *    profile-forever-{region}, dynamic-forever-{region}, static-forever-{region}.
 *  - Rate limits: 36,000 req/hour, 100 req/second.
 */

export type Region = "eu" | "us" | "kr" | "tw";
export type NamespaceKind = "profile" | "dynamic" | "static";

export interface ApiResult<T = unknown> {
  status: number;
  ok: boolean;
  data: T | null;
  url: string;
}

export interface BlizzardClientOptions {
  clientId: string;
  clientSecret: string;
  region?: Region;
  /** Max requests per second. Blizzard allows 100; stay well below. */
  maxPerSecond?: number;
  maxRetries?: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** A request that hangs counts as failed. */
const TIMEOUT_MS = 30_000;

export class BlizzardClient {
  readonly region: Region;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly minGapMs: number;
  private readonly maxRetries: number;
  private token: { value: string; expiresAt: number } | null = null;
  private nextSlot = 0;
  requestCount = 0;

  constructor(opts: BlizzardClientOptions) {
    this.clientId = opts.clientId;
    this.clientSecret = opts.clientSecret;
    this.region = opts.region ?? "eu";
    this.minGapMs = Math.ceil(1000 / (opts.maxPerSecond ?? 25));
    this.maxRetries = opts.maxRetries ?? 5;
  }

  static fromEnv(): BlizzardClient {
    const clientId = process.env.BLIZZARD_CLIENT_ID;
    const clientSecret = process.env.BLIZZARD_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new Error(
        "Missing BLIZZARD_CLIENT_ID / BLIZZARD_CLIENT_SECRET. Add them as GitHub Actions secrets or in a local .env file.",
      );
    }
    const region = (process.env.BLIZZARD_REGION as Region | undefined) ?? "eu";
    return new BlizzardClient({ clientId, clientSecret, region });
  }

  namespace(kind: NamespaceKind): string {
    return `${kind}-forever-${this.region}`;
  }

  private async getToken(): Promise<string> {
    if (this.token && Date.now() < this.token.expiresAt - 60_000) return this.token.value;
    const basic = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64");
    const res = await fetch("https://oauth.battle.net/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`OAuth token request failed: HTTP ${res.status} ${await res.text()}`);
    }
    const json = (await res.json()) as { access_token: string; expires_in: number };
    this.token = { value: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
    return this.token.value;
  }

  /** Simple spacing throttle: at most one request every minGapMs. */
  private async throttle(): Promise<void> {
    const now = Date.now();
    const wait = Math.max(0, this.nextSlot - now);
    this.nextSlot = Math.max(now, this.nextSlot) + this.minGapMs;
    if (wait > 0) await sleep(wait);
  }

  /**
   * GET an API path. `locale` undefined = Blizzard returns every locale in
   * localized fields (e.g. name: { en_GB: "...", fr_FR: "..." }), which is what
   * we want for an EN/FR site.
   * Never throws on 404/4xx or when nothing answers (status 0): returns { ok: false, data: null }.
   */
  async get<T = unknown>(
    path: string,
    ns: NamespaceKind,
    locale?: string,
  ): Promise<ApiResult<T>> {
    const url = new URL(`https://${this.region}.api.blizzard.com${path}`);
    url.searchParams.set("namespace", this.namespace(ns));
    if (locale) url.searchParams.set("locale", locale);
    return this.getUrl<T>(url.toString());
  }

  /** GET a full href as returned in API payloads (key.href). Strips any embedded namespace only if missing. */
  async getHref<T = unknown>(href: string, locale?: string): Promise<ApiResult<T>> {
    const url = new URL(href);
    if (locale) url.searchParams.set("locale", locale);
    else url.searchParams.delete("locale");
    return this.getUrl<T>(url.toString());
  }

  private async getUrl<T>(url: string): Promise<ApiResult<T>> {
    for (let attempt = 0; ; attempt++) {
      await this.throttle();
      const token = await this.getToken();
      this.requestCount++;
      let res: Response;
      try {
        res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      } catch {
        if (attempt < this.maxRetries) {
          await sleep(500 * 2 ** attempt);
          continue;
        }
        return { status: 0, ok: false, data: null, url: redact(url) };
      }
      if (res.status === 401 && attempt < this.maxRetries) {
        this.token = null; // token expired: fetch a new one
        continue;
      }
      if ((res.status === 429 || res.status >= 500) && attempt < this.maxRetries) {
        const retryAfter = Number(res.headers.get("retry-after"));
        await sleep(retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt);
        continue;
      }
      let data: T | null = null;
      if (res.ok) data = (await res.json()) as T;
      else await res.body?.cancel();
      return { status: res.status, ok: res.ok, data, url: redact(url) };
    }
  }

  // ---- Character ---------------------------------------------------------

  /** Path segment for a Forever character: "{name}-{surname}", lowercase, accents kept, URL-encoded. */
  static characterSlug(name: string, surname: string): string {
    return encodeURIComponent(`${name}-${surname}`.toLocaleLowerCase("fr-FR"));
  }

  character(slug: string, locale?: string) {
    return this.get(`/profile/wow/character/${slug}`, "profile", locale);
  }
  characterEquipment(slug: string, locale?: string) {
    return this.get(`/profile/wow/character/${slug}/equipment`, "profile", locale);
  }
  characterSpecializations(slug: string, locale?: string) {
    return this.get(`/profile/wow/character/${slug}/specializations`, "profile", locale);
  }
  characterMedia(slug: string) {
    return this.get(`/profile/wow/character/${slug}/character-media`, "profile");
  }
  characterEncounters(slug: string, locale?: string) {
    return this.get(`/profile/wow/character/${slug}/encounters`, "profile", locale);
  }

  // ---- Guild -------------------------------------------------------------

  guild(guildPath: string, locale?: string) {
    return this.get(guildPath, "profile", locale);
  }
  guildRoster(guildPath: string, locale?: string) {
    return this.get(`${guildPath}/roster`, "profile", locale);
  }

  // ---- Static game data --------------------------------------------------

  item(id: number, locale?: string) {
    return this.get(`/data/wow/item/${id}`, "static", locale);
  }
  itemMedia(id: number) {
    return this.get(`/data/wow/media/item/${id}`, "static");
  }
  journalInstanceIndex(locale?: string) {
    return this.get(`/data/wow/journal-instance/index`, "static", locale);
  }
  journalInstance(id: number, locale?: string) {
    return this.get(`/data/wow/journal-instance/${id}`, "static", locale);
  }
  journalEncounter(id: number, locale?: string) {
    return this.get(`/data/wow/journal-encounter/${id}`, "static", locale);
  }
  playableClassIndex(locale?: string) {
    return this.get(`/data/wow/playable-class/index`, "static", locale);
  }
}

/** Never leak tokens into logs or saved samples. */
function redact(url: string): string {
  const u = new URL(url);
  u.searchParams.delete("access_token");
  return u.toString();
}

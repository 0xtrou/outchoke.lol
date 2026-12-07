/**
 * Production deploy for outchoke, driven by deploy/production.json. Everything runs by hand
 * (no CI, no Git auto-deploy):
 *
 *   bun run deploy                 gateway (migrations, Worker, secret) then the Vercel app
 *   bun run deploy gateway         only the outchoke-db gateway Worker (+ D1 migrations)
 *   bun run deploy app             only the Vercel project (settings, domain, env, deploy)
 *   bun run deploy env             only the Vercel project settings + env (no deploy)
 *   bun run deploy migrate         apply pending D1 migrations to production
 *   bun run deploy config          write .deploy/outchoke-db.production.json (inspect, or `wrangler deploy --dry-run -c` it)
 *   bun run deploy rotate NAME     new value for one generated secret, set everywhere it lives
 *   bun run deploy check           read-only diff of live state against the manifest; exit 1 on any drift
 *   bun run deploy --prune         also remove Vercel env names and domains the manifest does not declare
 *
 * Needs CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID (Workers Scripts, D1, Workers Routes read on the zone)
 * and VERCEL_API_KEY. Optional: SOLO_ENGINEER_RESEND_API_KEY (-> RESEND_API_KEY) and POSTHOG_PROJECT_TOKEN
 * (-> the public NEXT_PUBLIC_POSTHOG_TOKEN); when unset the Vercel value is left as it is and a warning is printed.
 *
 * Idempotent. `generated` secrets are created once into .deploy/secrets.json (gitignored, mode 600) and set on
 * the platform only while the platform does not have them; an existing value is never overwritten (Vercel will
 * not show it back), so the file and the platform stay in step. A value is generated only while neither has it.
 * `rotate NAME` replaces the value in the file and on every platform that uses it. Secret values are never printed.
 *
 * `check` compares the D1 id, the gateway Worker (deployed, D1 binding id, secret names, workers.dev, no route,
 * domain or cron), the Vercel project (settings, region, domains, Git link, cron, env names/types, plain values),
 * that the retired Worker and route are gone, and live probes: the gateway answers 401 to no/wrong token and
 * accepts the stored one, and the public URL is served by Vercel (x-vercel-id). The rewrite in the solo.engineer
 * repo is verified through those probes and by that repo's own `bun run deploy check`.
 */
if (!process.env.OUTCHOKE_UNSUNSET) {
  console.error("outchoke was sunset on 2026-12-07; deploy/production.json records what was deleted. Nothing to deploy.");
  process.exit(1);
}

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const OUT = join(ROOT, ".deploy");
const SECRETS_FILE = join(OUT, "secrets.json");

interface EnvCfg {
  name: string;
  source: string;
  type: "plain" | "sensitive";
  value?: string;
  targets?: string[];
}
interface Cfg {
  account_id_env: string;
  token_env: string;
  d1: Record<string, string>;
  gateway: {
    name: string;
    dir: string;
    d1_binding: { binding: string; database: string };
    workers_dev: boolean;
    secrets: string[];
  };
  vercel: {
    team_id: string;
    token_env: string;
    cli: string;
    project: {
      name: string;
      settings: Record<string, string | null>;
      regions: string[];
      domains: string[];
      git_link: string;
      crons: { path: string; schedule: string }[];
      env: EnvCfg[];
    };
  };
  public: { url: string; probes: string[] };
  retired: { worker: string; routes: string[]; zone_id: string };
}

const cfg: Cfg = JSON.parse(readFileSync(join(ROOT, "deploy/production.json"), "utf8"));
for (const k of Object.keys(cfg.d1)) if (k.startsWith("$")) delete cfg.d1[k];
const TEAM = cfg.vercel.team_id;
const P = cfg.vercel.project;
const GW = cfg.gateway;
const log = (m: string) => console.log(`[deploy] ${m}`);
let problems = 0;
const bad = (m: string) => {
  problems++;
  console.log(`[deploy] DIFF ${m}`);
};

function run(cmd: string[], cwd: string, extraEnv: Record<string, string> = {}): string {
  const r = spawnSync(cmd[0], cmd.slice(1), {
    cwd,
    encoding: "utf8",
    env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1", ...extraEnv },
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (r.status !== 0) throw new Error(`${cmd.slice(0, 3).join(" ")} failed in ${cwd}:\n${r.stdout}${r.stderr}`);
  return r.stdout;
}
const wrangler = (args: string[], cwd = ROOT) => run(["npx", "wrangler", ...args], cwd);

// ── REST ────────────────────────────────────────────────────────────────────

const account = () => process.env[cfg.account_id_env] as string;

async function cfRaw(path: string, init: RequestInit = {}) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env[cfg.token_env]}`, "Content-Type": "application/json" },
  });
  return (await res.json()) as { success: boolean; errors: { message: string }[]; result: any };
}
async function cf<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const body = await cfRaw(path, init);
  if (!body.success) throw new Error(`${init.method ?? "GET"} ${path}: ${body.errors.map((e) => e.message).join("; ")}`);
  return body.result as T;
}
/** null when the call fails (resource missing). */
async function cfMaybe<T = any>(path: string): Promise<T | null> {
  const body = await cfRaw(path);
  return body.success ? (body.result as T) : null;
}

async function vc<T = any>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`https://api.vercel.com${path}${sep}teamId=${TEAM}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env[cfg.vercel.token_env]}`, "Content-Type": "application/json" },
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : {}) as T };
}

// ── generated secrets (.deploy/secrets.json) ────────────────────────────────

const GENERATED = P.env.filter((e) => e.source === "generated").map((e) => e.name);
const gen = (name: string) => (name === "INDEXNOW_KEY" ? randomBytes(16).toString("hex") : randomBytes(32).toString("base64url"));

function readSecretsFile(): Record<string, string> {
  return existsSync(SECRETS_FILE) ? JSON.parse(readFileSync(SECRETS_FILE, "utf8")) : {};
}
function writeSecretsFile(s: Record<string, string>): void {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(SECRETS_FILE, `${JSON.stringify(s, null, 2)}\n`, { mode: 0o600 });
}
/** The stored value, generated into the file first when missing. */
function secretValue(name: string): string {
  const s = readSecretsFile();
  if (!s[name]) {
    s[name] = gen(name);
    writeSecretsFile(s);
    log(`generated ${name} into .deploy/secrets.json`);
  }
  return s[name];
}

// ── Cloudflare: D1 + gateway Worker ─────────────────────────────────────────

function d1Id(name: string): string {
  const id = cfg.d1[name];
  if (!id) throw new Error(`D1 ${name} has no id in deploy/production.json`);
  return id;
}

/** The D1 database in the manifest must exist with that id (this script never creates or deletes databases). */
async function checkD1(apply: boolean): Promise<void> {
  const list = await cf<{ uuid: string; name: string }[]>(`/accounts/${account()}/d1/database?per_page=1000`);
  for (const [name, id] of Object.entries(cfg.d1)) {
    const found = list.find((d) => d.name === name);
    const problem = !found ? `D1 ${name} (${id}) does not exist in the account` : found.uuid !== id ? `D1 ${name}: manifest id ${id} but the account has ${found.uuid}` : "";
    if (problem) {
      if (apply) throw new Error(problem);
      bad(problem);
    } else if (apply) log(`D1 ${name}: ${id}`);
  }
}

/** gateway/wrangler.jsonc (dev + tests) + the manifest -> .deploy/<worker>.production.json. */
function gatewayConfig(): string {
  const dir = resolve(ROOT, GW.dir);
  const text = readFileSync(join(dir, "wrangler.jsonc"), "utf8")
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");
  const base = JSON.parse(text) as Record<string, any>;
  if (base.name !== GW.name) throw new Error(`${GW.dir}/wrangler.jsonc is "${base.name}", manifest says "${GW.name}"`);
  const conf = {
    ...base,
    $schema: undefined,
    main: join(dir, String(base.main)),
    workers_dev: GW.workers_dev,
    d1_databases: (base.d1_databases as any[]).map((b) => ({
      ...b,
      database_id: d1Id(b.database_name),
      migrations_dir: join(dir, b.migrations_dir ?? "migrations"),
    })),
  };
  mkdirSync(OUT, { recursive: true });
  const file = join(OUT, `${GW.name}.production.json`);
  writeFileSync(file, `${JSON.stringify(conf, null, 2)}\n`);
  return file;
}

function migrate(): void {
  const db = GW.d1_binding.database;
  const out = wrangler(["d1", "migrations", "apply", db, "--remote", "-c", gatewayConfig()]);
  if (/No migrations to apply/i.test(out)) log(`${db}: migrations up to date`);
  else log(`${db}: applied ${[...new Set(out.match(/\d{4}_[\w-]+\.sql/g) ?? [])].join(", ")}`);
}

async function gatewaySecretNames(): Promise<Set<string> | null> {
  const list = await cfMaybe<{ name: string }[]>(`/accounts/${account()}/workers/scripts/${GW.name}/secrets`);
  return list ? new Set(list.map((s) => s.name)) : null;
}

async function setGatewaySecret(name: string, value: string): Promise<void> {
  await cf(`/accounts/${account()}/workers/scripts/${GW.name}/secrets`, {
    method: "PUT",
    body: JSON.stringify({ name, text: value, type: "secret_text" }),
  });
}

async function gatewayUrl(): Promise<string> {
  const sub = await cf<{ subdomain: string }>(`/accounts/${account()}/workers/subdomain`);
  return `https://${GW.name}.${sub.subdomain}.workers.dev`;
}

async function deployGateway(): Promise<void> {
  await checkD1(true);
  migrate();
  const out = wrangler(["deploy", "-c", gatewayConfig()], resolve(ROOT, GW.dir));
  const version = /Current Version ID:\s*(\S+)/.exec(out)?.[1];
  log(`deployed ${GW.name}${version ? ` (version ${version})` : ""} -> ${await gatewayUrl()}`);
  // The gateway's token is the app's: set only while the Worker lacks it.
  const have = (await gatewaySecretNames()) ?? new Set<string>();
  for (const name of GW.secrets) {
    if (have.has(name)) {
      log(`${GW.name}: secret ${name} present`);
    } else {
      await setGatewaySecret(name, secretValue(name));
      log(`${GW.name}: set secret ${name}`);
    }
  }
}

// ── Vercel project ──────────────────────────────────────────────────────────

const getProject = async () => {
  const r = await vc(`/v9/projects/${P.name}`);
  return r.status === 404 ? null : r.body;
};

async function ensureProject(apply: boolean): Promise<any> {
  let live = await getProject();
  if (!live) {
    if (!apply) {
      bad(`Vercel project ${P.name} does not exist`);
      return null;
    }
    const r = await vc("/v11/projects", { method: "POST", body: JSON.stringify({ name: P.name, framework: P.settings.framework }) });
    if (r.status >= 300) throw new Error(`create ${P.name}: ${JSON.stringify(r.body)}`);
    log(`${P.name}: created project`);
    live = r.body;
  }
  const drift = Object.entries(P.settings).filter(([k, v]) => (live[k] ?? null) !== v);
  if (drift.length) {
    if (apply) {
      const r = await vc(`/v9/projects/${live.id}`, { method: "PATCH", body: JSON.stringify(Object.fromEntries(drift)) });
      if (r.status >= 300) throw new Error(`patch ${P.name}: ${JSON.stringify(r.body)}`);
      log(`${P.name}: applied settings ${drift.map(([k]) => k).join(", ")}`);
    } else for (const [k, v] of drift) bad(`${P.name}: setting ${k} is ${JSON.stringify(live[k] ?? null)}, manifest says ${JSON.stringify(v)}`);
  } else if (apply) log(`${P.name}: settings ok`);
  if (live.link) {
    if (apply) {
      await vc(`/v9/projects/${live.id}/link`, { method: "DELETE" });
      log(`${P.name}: disconnected Git link (deploys are manual)`);
    } else bad(`${P.name}: Git link is connected (${live.link.repo}); must be ${P.git_link}`);
  }
  return live;
}

async function ensureDomains(live: any, apply: boolean, prune: boolean): Promise<void> {
  const have = (await vc<{ domains: { name: string; redirect?: string | null; verified: boolean }[] }>(`/v9/projects/${live.id}/domains`)).body.domains ?? [];
  for (const d of P.domains) {
    const cur = have.find((x) => x.name === d);
    if (!cur) {
      if (!apply) bad(`${P.name}: domain ${d} is missing`);
      else {
        const r = await vc(`/v10/projects/${live.id}/domains`, { method: "POST", body: JSON.stringify({ name: d }) });
        if (r.status >= 300) throw new Error(`attach ${d}: ${JSON.stringify(r.body)}`);
        log(`${P.name}: attached domain ${d}`);
      }
    } else if (cur.redirect) {
      if (!apply) bad(`${P.name}: domain ${d} redirects to ${cur.redirect}`);
      else {
        await vc(`/v9/projects/${live.id}/domains/${d}`, { method: "PATCH", body: JSON.stringify({ redirect: null }) });
        log(`${P.name}: domain ${d} no longer redirects`);
      }
    } else if (!cur.verified) bad(`${P.name}: domain ${d} is not verified`);
    else if (apply) log(`${P.name}: domain ${d} ok`);
  }
  for (const x of have.filter((h) => !P.domains.includes(h.name))) {
    if (prune && apply) {
      await vc(`/v9/projects/${live.id}/domains/${x.name}`, { method: "DELETE" });
      log(`${P.name}: removed extra domain ${x.name}`);
    } else bad(`${P.name}: extra domain ${x.name} (not in manifest; outchoke.lol must not come back)`);
  }
}

type LiveEnv = { id: string; key: string; type: string; value?: string; target?: string[] };

async function ensureEnv(live: any, apply: boolean, prune: boolean): Promise<void> {
  const list = async () => (await vc<{ envs: LiveEnv[] }>(`/v9/projects/${live.id}/env?decrypt=true`)).body.envs ?? [];
  let have = await list();
  const gwUrl = await gatewayUrl();
  const plainValue = (e: EnvCfg): string | undefined => (e.source === "literal" ? e.value : e.source === "gateway-url" ? gwUrl : undefined);

  for (const e of P.env) {
    const targets = e.targets ?? ["production"];
    const cur = have.find((x) => x.key === e.name);
    if (!apply) {
      if (!cur) {
        bad(`${P.name}: env ${e.name} is missing (source: ${e.source})`);
        continue;
      }
      if (cur.type !== e.type) bad(`${P.name}: env ${e.name} is type ${cur.type}, manifest says ${e.type}`);
      if (!targets.every((t) => cur.target?.includes(t))) bad(`${P.name}: env ${e.name} is not set for ${targets.join(", ")}`);
      const want = plainValue(e);
      if (want !== undefined && e.type === "plain" && cur.value !== want) bad(`${P.name}: env ${e.name} has a different value than the manifest`);
      continue;
    }
    // generated: never overwrite an existing platform value (it cannot be read back; the file must match it)
    if (e.source === "generated" && cur) {
      log(`${P.name}: env ${e.name} present`);
      continue;
    }
    const value = e.source === "generated" ? secretValue(e.name) : e.source.startsWith("shell:") ? process.env[e.source.slice(6)] || undefined : plainValue(e);
    if (value === undefined) {
      log(cur ? `${P.name}: env ${e.name} kept (${e.source} is unset)` : `WARNING ${P.name}: env ${e.name} is not set and ${e.source} is unset; export it and run \`bun run deploy env\``);
      continue;
    }
    if (e.type === "plain" && cur?.value === value && targets.every((t) => cur.target?.includes(t))) {
      log(`${P.name}: env ${e.name} ok`);
      continue;
    }
    const r = await vc(`/v10/projects/${live.id}/env?upsert=true`, {
      method: "POST",
      body: JSON.stringify({ key: e.name, value, type: e.type, target: targets }),
    });
    if (r.status >= 300) throw new Error(`set env ${e.name}: HTTP ${r.status} ${JSON.stringify(r.body?.error?.code ?? "")}`);
    log(`${P.name}: set env ${e.name} (${e.source})`);
  }
  have = await list();
  for (const x of have.filter((h) => !P.env.some((e) => e.name === h.key))) {
    if (prune && apply) {
      await vc(`/v9/projects/${live.id}/env/${x.id}`, { method: "DELETE" });
      log(`${P.name}: removed extra env ${x.key}`);
    } else bad(`${P.name}: extra env ${x.key} (not in manifest)`);
  }
}

function checkRegionAndCron(live: any): void {
  const vj = JSON.parse(readFileSync(join(ROOT, "vercel.json"), "utf8")) as { regions?: string[]; crons?: { path: string; schedule: string }[] };
  if (JSON.stringify(vj.regions) !== JSON.stringify(P.regions)) bad(`vercel.json regions ${JSON.stringify(vj.regions)} differ from the manifest ${JSON.stringify(P.regions)}`);
  if (JSON.stringify(vj.crons) !== JSON.stringify(P.crons)) bad(`vercel.json crons ${JSON.stringify(vj.crons)} differ from the manifest ${JSON.stringify(P.crons)}`);
  const defs = (live.crons?.definitions ?? []) as { path: string; schedule: string }[];
  if (live.crons?.disabledAt) bad(`${P.name}: crons are disabled`);
  for (const c of P.crons) if (!defs.some((d) => d.path === c.path && d.schedule === c.schedule)) bad(`${P.name}: live cron ${c.schedule} ${c.path} is missing (deploy registers it)`);
  for (const d of defs) if (!P.crons.some((c) => c.path === d.path && c.schedule === d.schedule)) bad(`${P.name}: live cron ${d.schedule} ${d.path} is not in the manifest`);
}

function deployApp(live: any): void {
  mkdirSync(join(ROOT, ".vercel"), { recursive: true });
  writeFileSync(join(ROOT, ".vercel/project.json"), JSON.stringify({ projectId: live.id, orgId: TEAM }));
  log(`${P.name}: deploying to production (Vercel builds it)`);
  const out = run(["bunx", cfg.vercel.cli, "deploy", "--prod", "--yes", "--scope", TEAM], ROOT, {
    VERCEL_TOKEN: process.env[cfg.vercel.token_env] as string,
  });
  log(`${P.name}: deployed ${/https:\/\/\S+\.vercel\.app/.exec(out)?.[0] ?? ""}`);
}

// ── rotate ──────────────────────────────────────────────────────────────────

async function rotate(name: string): Promise<void> {
  if (!GENERATED.includes(name)) throw new Error(`cannot rotate ${name}: not a generated secret (${GENERATED.join(", ")})`);
  if (name === "AUTH_SECRET") log("rotating AUTH_SECRET signs everyone out and voids sign-in codes in flight");
  if (name === "INDEXNOW_KEY") log("rotating INDEXNOW_KEY changes the IndexNow key file URL");
  const s = readSecretsFile();
  s[name] = gen(name);
  writeSecretsFile(s);
  if (GW.secrets.includes(name)) {
    await setGatewaySecret(name, s[name]);
    log(`${GW.name}: rotated ${name}`);
  }
  const live = await getProject();
  if (!live) throw new Error(`Vercel project ${P.name} does not exist`);
  const e = P.env.find((x) => x.name === name)!;
  const r = await vc(`/v10/projects/${live.id}/env?upsert=true`, {
    method: "POST",
    body: JSON.stringify({ key: name, value: s[name], type: e.type, target: e.targets ?? ["production"] }),
  });
  if (r.status >= 300) throw new Error(`set env ${name}: HTTP ${r.status}`);
  log(`${P.name}: rotated ${name}; run \`bun run deploy app\` so the new value is live`);
}

// ── check ───────────────────────────────────────────────────────────────────

async function checkGateway(): Promise<void> {
  await checkD1(false);
  const scripts = (await cf<{ id: string }[]>(`/accounts/${account()}/workers/scripts`)).map((s) => s.id);
  if (!scripts.includes(GW.name)) {
    bad(`gateway Worker ${GW.name} is not deployed`);
    return;
  }
  const settings = await cfMaybe<{ bindings?: { type: string; name: string; id?: string }[] }>(`/accounts/${account()}/workers/scripts/${GW.name}/settings`);
  const bindings = settings?.bindings ?? [];
  const want = d1Id(GW.d1_binding.database);
  if (!bindings.some((b) => b.type === "d1" && b.name === GW.d1_binding.binding && b.id === want)) {
    bad(`gateway ${GW.name}: D1 binding ${GW.d1_binding.binding} -> ${want} is missing`);
  }
  for (const b of bindings.filter((b) => !(b.type === "d1" && b.name === GW.d1_binding.binding && b.id === want) && b.type !== "secret_text")) {
    bad(`gateway ${GW.name}: unexpected binding ${b.type} ${b.name}`);
  }
  const names = await gatewaySecretNames();
  for (const n of GW.secrets) if (!names?.has(n)) bad(`gateway ${GW.name}: secret ${n} is missing`);
  for (const n of [...(names ?? [])].filter((n) => !GW.secrets.includes(n))) bad(`gateway ${GW.name}: extra secret ${n}`);
  const sub = await cfMaybe<{ enabled: boolean }>(`/accounts/${account()}/workers/scripts/${GW.name}/subdomain`);
  if (GW.workers_dev && !sub?.enabled) bad(`gateway ${GW.name}: workers.dev is not enabled`);
  const routes = await cf<{ pattern: string; script?: string }[]>(`/zones/${cfg.retired.zone_id}/workers/routes`);
  for (const r of routes.filter((r) => r.script === GW.name)) bad(`gateway ${GW.name}: has route ${r.pattern}; it is served on workers.dev only`);
  const domains = await cf<{ hostname: string; service: string }[]>(`/accounts/${account()}/workers/domains?per_page=1000`);
  for (const d of domains.filter((d) => d.service === GW.name)) bad(`gateway ${GW.name}: has custom domain ${d.hostname}; it is served on workers.dev only`);
  const crons = await cfMaybe<{ schedules?: unknown[] }>(`/accounts/${account()}/workers/scripts/${GW.name}/schedules`);
  if (crons?.schedules?.length) bad(`gateway ${GW.name}: has cron triggers`);

  // live probes: no/wrong token -> 401, the stored token -> a real read, nothing at /
  const base = await gatewayUrl();
  const q = (token: string | null) =>
    fetch(`${base}/query`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ sql: "SELECT 1 AS ok", mode: "first" }),
    });
  if ((await q(null)).status !== 401) bad("gateway probe: no token did not answer 401");
  if ((await q("wrong-token-probe")).status !== 401) bad("gateway probe: a wrong token did not answer 401");
  const stored = readSecretsFile().OUTCHOKE_DB_TOKEN;
  if (!stored) log("gateway probe: .deploy/secrets.json has no OUTCHOKE_DB_TOKEN; the stored-token probe is skipped");
  else if ((await q(stored)).status !== 200) bad("gateway probe: the stored OUTCHOKE_DB_TOKEN is not accepted (the file and the Worker differ; rotate OUTCHOKE_DB_TOKEN)");
  const root = await fetch(`${base}/`);
  if (root.status !== 404 && root.status !== 405) bad(`gateway probe: GET / answered ${root.status}, expected nothing`);
}

async function checkRetired(): Promise<void> {
  const scripts = (await cf<{ id: string }[]>(`/accounts/${account()}/workers/scripts`)).map((s) => s.id);
  if (scripts.includes(cfg.retired.worker)) bad(`Cloudflare Worker ${cfg.retired.worker} is retired but still deployed`);
  const routes = (await cf<{ pattern: string }[]>(`/zones/${cfg.retired.zone_id}/workers/routes`)).map((r) => r.pattern);
  for (const r of cfg.retired.routes) if (routes.includes(r)) bad(`Cloudflare route ${r} is retired but still present (it would shadow the Vercel rewrite)`);
}

async function checkPublic(): Promise<void> {
  const origin = new URL(cfg.public.url).origin;
  for (const path of cfg.public.probes) {
    const res = await fetch(`${origin}${path}`, { redirect: "manual" });
    if (res.status !== 200) bad(`public ${path}: HTTP ${res.status}`);
    else if (!res.headers.get("x-vercel-id")) bad(`public ${path}: no x-vercel-id (not served by Vercel)`);
  }
  const csp = (await fetch(cfg.public.url)).headers.get("content-security-policy") ?? "";
  if (!csp.includes("https://solo.engineer")) bad("public /outchoke: the CSP does not allow the PostHog proxy on solo.engineer");
}

async function check(): Promise<void> {
  const live = await ensureProject(false);
  if (live) {
    await ensureDomains(live, false, false);
    await ensureEnv(live, false, false);
    checkRegionAndCron(live);
  }
  await checkGateway();
  await checkRetired();
  await checkPublic();
  log(problems ? `${problems} difference(s) from deploy/production.json` : "live state matches deploy/production.json");
  process.exit(problems ? 1 : 0);
}

// ── main ────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const prune = args.includes("--prune");
  const [cmd, arg] = args.filter((a) => !a.startsWith("--"));
  for (const k of [cfg.token_env, cfg.account_id_env, cfg.vercel.token_env]) {
    if (!process.env[k]) throw new Error(`${k} is not set`);
  }
  if (cmd === "check") return check();
  if (cmd === "migrate") return migrate();
  if (cmd === "rotate") return rotate(arg ?? "");
  if (cmd === "config") {
    log(`wrote ${gatewayConfig()}`);
    return;
  }
  if (cmd === "gateway") return deployGateway();
  const syncProject = async () => {
    const live = await ensureProject(true);
    await ensureDomains(live, true, prune);
    await ensureEnv(live, true, prune);
    return live;
  };
  if (cmd === "env") {
    await syncProject();
    return;
  }
  if (cmd === "app") {
    deployApp(await syncProject());
    return;
  }
  if (cmd && cmd !== "all") throw new Error(`unknown command ${cmd} (all | gateway | app | env | migrate | config | rotate NAME | check)`);
  await deployGateway();
  deployApp(await syncProject());
  log("done; run `bun run deploy check`");
}

main().catch((e) => {
  console.error(`[deploy] ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});

/**
 * Production deploy for outchoke, driven by deploy/production.json. Usage (npm run deploy -- <cmd>):
 *   bun scripts/deploy.ts              resources, migrate, build, DNS cutover, deploy, secrets
 *   bun scripts/deploy.ts resources    create missing D1 databases and record their ids in the manifest
 *   bun scripts/deploy.ts migrate      apply pending D1 migrations (migrations/) to production
 *   bun scripts/deploy.ts secrets      set missing secrets on every worker
 *   bun scripts/deploy.ts rotate NAME  new value for one platform secret, set on every worker that uses it
 *   bun scripts/deploy.ts config       only write .deploy/<worker>.production.json (inspect, or `wrangler deploy --dry-run -c` it)
 *
 * Needs CLOUDFLARE_API_TOKEN (Workers, D1, DNS edit on the zone) and CLOUDFLARE_ACCOUNT_ID.
 * Generated files go to .deploy/ (gitignored): wrangler.production.json (wrangler.jsonc + manifest
 * ids, vars and custom domains) and secrets.json.
 *
 * Secrets: a platform secret (`secrets` in the manifest) is set on a worker only when that worker
 * does not have it yet. Values are generated once into .deploy/secrets.json; keep a copy in the
 * password manager. A value is generated only while no worker has that secret, so a lost file is
 * never refilled with values that differ from production (restore it, or `rotate`). `from_env`
 * secrets are copied from the named shell variable on every run; when it is unset they are
 * skipped with a warning.
 *
 * DNS: before deploying, each custom domain's existing record is deleted only when it is a CNAME
 * to a target in dns.replace_cname_targets (the dead Vercel host). Nothing else is touched.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const MANIFEST = join(ROOT, "deploy/production.json");
const OUT = join(ROOT, ".deploy");
const SECRETS_FILE = join(OUT, "secrets.json");

interface WorkerCfg {
  name: string;
  dir: string;
  domains: string[];
  vars: Record<string, string>;
  secrets?: string[];
  from_env?: Record<string, string>;
}
interface Cfg {
  account_id_env: string;
  zone: string;
  d1: Record<string, string>;
  workers: WorkerCfg[];
  dns?: { replace_cname_targets?: string[] };
}

const cfg: Cfg = JSON.parse(readFileSync(MANIFEST, "utf8"));
const log = (m: string) => console.log(`[deploy] ${m}`);

function run(cmd: string[], cwd: string, input?: string, extraEnv: Record<string, string> = {}): string {
  const r = spawnSync(cmd[0], cmd.slice(1), {
    cwd,
    input,
    encoding: "utf8",
    env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1", ...extraEnv },
    maxBuffer: 64 * 1024 * 1024,
    stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
  });
  if (r.status !== 0) throw new Error(`${cmd.join(" ")} failed in ${cwd}:\n${r.stdout}${r.stderr}`);
  return r.stdout;
}
const wrangler = (args: string[], cwd = ROOT, input?: string) => run(["npx", "wrangler", ...args], cwd, input);

// ── Cloudflare API ──────────────────────────────────────────────────────────

const account = () => process.env[cfg.account_id_env] as string;

async function cf<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, "Content-Type": "application/json" },
  });
  const body = (await res.json()) as { success: boolean; errors: { message: string }[]; result: T };
  if (!body.success) throw new Error(`${init.method ?? "GET"} ${path}: ${body.errors.map((e) => e.message).join("; ")}`);
  return body.result;
}

// ── resources ───────────────────────────────────────────────────────────────

/** Every D1 database in the manifest exists; ids of created/found ones are written back. */
async function resources(): Promise<void> {
  const existing = await cf<{ uuid: string; name: string }[]>(`/accounts/${account()}/d1/database?per_page=1000`);
  let changed = false;
  for (const [name, id] of Object.entries(cfg.d1)) {
    const found = existing.find((d) => d.name === name);
    if (id && found && found.uuid !== id) {
      throw new Error(`D1 ${name}: manifest id ${id} but the account has ${found.uuid}; fix deploy/production.json`);
    }
    if (id && !found) throw new Error(`D1 ${name}: manifest id ${id} does not exist in the account`);
    if (found && !id) {
      cfg.d1[name] = found.uuid;
      changed = true;
      log(`D1 ${name}: found ${found.uuid}, recorded in deploy/production.json`);
    } else if (!found) {
      const made = await cf<{ uuid: string }>(`/accounts/${account()}/d1/database`, {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      cfg.d1[name] = made.uuid;
      changed = true;
      log(`D1 ${name}: created ${made.uuid}, recorded in deploy/production.json (commit it)`);
    } else {
      log(`D1 ${name}: ${id}`);
    }
  }
  if (changed) writeFileSync(MANIFEST, `${JSON.stringify(cfg, null, 2)}\n`);
}

function d1Id(name: string): string {
  const id = cfg.d1[name];
  if (!id) throw new Error(`D1 ${name} has no id in deploy/production.json: run \`npm run deploy -- resources\``);
  return id;
}

// ── generated production config ─────────────────────────────────────────────

interface D1Binding {
  binding: string;
  database_name: string;
  database_id: string;
  migrations_dir?: string;
}

/** wrangler.jsonc (dev) + the manifest → .deploy/<worker>.production.json. */
function productionConfig(w: WorkerCfg): string {
  const dir = resolve(ROOT, w.dir);
  const text = readFileSync(join(dir, "wrangler.jsonc"), "utf8")
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");
  const base = JSON.parse(text) as Record<string, unknown>;
  if (base.name !== w.name) throw new Error(`${w.dir}/wrangler.jsonc is "${base.name}", manifest says "${w.name}"`);
  const d1 = ((base.d1_databases ?? []) as D1Binding[]).map((b) => ({
    ...b,
    database_id: d1Id(b.database_name),
    migrations_dir: join(dir, b.migrations_dir ?? "migrations"),
  }));
  const conf = {
    ...base,
    $schema: undefined,
    main: join(dir, String(base.main)),
    assets: { ...(base.assets as object), directory: join(dir, ".open-next/assets") },
    d1_databases: d1,
    vars: w.vars,
    workers_dev: true,
    routes: w.domains.map((d) => ({ pattern: d, custom_domain: true })),
  };
  const file = join(OUT, `${w.name}.production.json`);
  writeFileSync(file, `${JSON.stringify(conf, null, 2)}\n`);
  return file;
}

/** What a production deploy must never carry. */
function guard(w: WorkerCfg): void {
  const problems: string[] = [];
  for (const k of [...Object.keys(w.vars), ...(w.secrets ?? []), ...Object.keys(w.from_env ?? {})]) {
    if (/^DEV_/.test(k)) problems.push(`${k} is a dev-only setting`);
  }
  if (!/^https:\/\//.test(w.vars.NEXT_PUBLIC_APP_URL ?? "")) problems.push("NEXT_PUBLIC_APP_URL must be an https origin");
  for (const k of Object.keys(w.vars)) {
    if ([...(w.secrets ?? []), ...Object.keys(w.from_env ?? {})].includes(k)) problems.push(`${k} is both a var and a secret`);
  }
  if (problems.length) throw new Error(`refusing to deploy ${w.name}:\n  ${problems.join("\n  ")}`);
}

// ── migrations ──────────────────────────────────────────────────────────────

/** Each D1 database bound by a worker gets wrangler's migrations (migrations/, tracked in d1_migrations). */
function migrate(): void {
  const done = new Set<string>();
  for (const w of cfg.workers) {
    const conf = productionConfig(w);
    const bound = (JSON.parse(readFileSync(conf, "utf8")).d1_databases ?? []) as D1Binding[];
    for (const b of bound) {
      if (done.has(b.database_name)) continue;
      done.add(b.database_name);
      const out = wrangler(["d1", "migrations", "apply", b.database_name, "--remote", "-c", conf]);
      if (/No migrations to apply/i.test(out)) log(`${b.database_name}: migrations up to date`);
      else log(`${b.database_name}: applied ${[...new Set(out.match(/\d{4}_[\w-]+\.sql/g) ?? [])].join(", ")}`);
    }
  }
}

// ── secrets ─────────────────────────────────────────────────────────────────

const PLATFORM_SECRETS = [...new Set(cfg.workers.flatMap((w) => w.secrets ?? []))];
const gen = (name: string) =>
  name === "INDEXNOW_KEY" ? randomBytes(16).toString("hex") : randomBytes(32).toString("base64url");

async function existingSecrets(name: string): Promise<Set<string>> {
  try {
    const list = await cf<{ name: string }[]>(`/accounts/${account()}/workers/scripts/${name}/secrets`);
    return new Set(list.map((s) => s.name));
  } catch {
    return new Set(); // worker not deployed yet
  }
}

/** Platform secrets that at least one worker already has. */
async function deployedSecrets(): Promise<Set<string>> {
  const out = new Set<string>();
  for (const w of cfg.workers) for (const k of await existingSecrets(w.name)) out.add(k);
  return out;
}

function readSecretsFile(): Record<string, string> {
  return existsSync(SECRETS_FILE) ? JSON.parse(readFileSync(SECRETS_FILE, "utf8")) : {};
}

function writeSecretsFile(s: Record<string, string>): void {
  writeFileSync(SECRETS_FILE, `${JSON.stringify(s, null, 2)}\n`, { mode: 0o600 });
}

function loadSecrets(deployed: Set<string>): Record<string, string> {
  const s = readSecretsFile();
  for (const k of PLATFORM_SECRETS) {
    if (!s[k] && !deployed.has(k)) {
      s[k] = gen(k);
      log(`generated ${k} into .deploy/secrets.json`);
    }
  }
  writeSecretsFile(s);
  return s;
}

async function putSecrets(w: WorkerCfg, values: Record<string, string>): Promise<void> {
  guard(w);
  const have = await existingSecrets(w.name);
  for (const k of w.secrets ?? []) {
    if (have.has(k)) continue;
    const v = values[k];
    if (!v) throw new Error(`${k} is not in .deploy/secrets.json and ${w.name} does not have it; restore the file or rotate ${k}`);
    wrangler(["secret", "put", k, "--name", w.name], ROOT, v);
    log(`${w.name}: set ${k}`);
  }
  for (const [k, envName] of Object.entries(w.from_env ?? {})) {
    const v = process.env[envName];
    if (v) {
      wrangler(["secret", "put", k, "--name", w.name], ROOT, v);
      log(`${w.name}: set ${k} from ${envName}`);
    } else if (!have.has(k)) {
      log(`WARNING ${w.name}: ${k} not set (export ${envName} and run \`npm run deploy -- secrets\`)`);
    }
  }
}

async function rotate(name: string): Promise<void> {
  if (!PLATFORM_SECRETS.includes(name)) throw new Error(`cannot rotate ${name}: not a platform secret in the manifest`);
  if (name === "AUTH_SECRET") log("rotating AUTH_SECRET signs everyone out and voids sign-in codes in flight");
  const s = readSecretsFile();
  s[name] = gen(name);
  writeSecretsFile(s);
  for (const w of cfg.workers.filter((x) => (x.secrets ?? []).includes(name))) {
    guard(w);
    wrangler(["secret", "put", name, "--name", w.name], ROOT, s[name]);
    log(`${w.name}: rotated ${name}`);
  }
}

// ── DNS cutover ─────────────────────────────────────────────────────────────

interface DnsRecord {
  id: string;
  type: string;
  name: string;
  content: string;
}

/** Remove a legacy CNAME (exact name, listed target only) so the custom domain can attach. */
async function freeDomains(w: WorkerCfg): Promise<void> {
  const targets = new Set((cfg.dns?.replace_cname_targets ?? []).map((t) => t.toLowerCase().replace(/\.$/, "")));
  const zones = await cf<{ id: string }[]>(`/zones?name=${encodeURIComponent(cfg.zone)}`);
  const zone = zones[0]?.id;
  if (!zone) throw new Error(`zone ${cfg.zone} not found`);
  for (const domain of w.domains) {
    if (domain !== cfg.zone && !domain.endsWith(`.${cfg.zone}`)) throw new Error(`${domain} is not in zone ${cfg.zone}`);
    const records = await cf<DnsRecord[]>(`/zones/${zone}/dns_records?name=${encodeURIComponent(domain)}`);
    for (const r of records) {
      const target = r.content.toLowerCase().replace(/\.$/, "");
      if (r.type === "CNAME" && r.name === domain && targets.has(target)) {
        await cf(`/zones/${zone}/dns_records/${r.id}`, { method: "DELETE" });
        log(`DNS: removed CNAME ${r.name} -> ${r.content} (record ${r.id})`);
      } else {
        log(`DNS: keeping ${r.type} ${r.name} -> ${r.content}`);
      }
    }
  }
}

// ── build + deploy ──────────────────────────────────────────────────────────

async function deployWorker(w: WorkerCfg, values: Record<string, string>): Promise<void> {
  guard(w);
  const dir = resolve(ROOT, w.dir);
  log(`building ${w.name}`);
  run(["npx", "opennextjs-cloudflare", "build"], dir, undefined, { NEXT_PUBLIC_APP_URL: w.vars.NEXT_PUBLIC_APP_URL });
  const conf = productionConfig(w);
  await freeDomains(w);
  const out = wrangler(["deploy", "-c", conf], dir);
  const version = /Current Version ID:\s*(\S+)/.exec(out)?.[1];
  log(`deployed ${w.name}${version ? ` (version ${version})` : ""}${w.domains.length ? ` → ${w.domains.join(", ")}` : ""}`);
  await putSecrets(w, values);
}

async function main(): Promise<void> {
  for (const k of ["CLOUDFLARE_API_TOKEN", cfg.account_id_env]) {
    if (!process.env[k]) throw new Error(`${k} is not set`);
  }
  mkdirSync(OUT, { recursive: true });
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === "resources") return resources();
  if (cmd === "migrate") return migrate();
  if (cmd === "rotate") return rotate(arg ?? "");
  if (cmd === "config") {
    for (const w of cfg.workers) log(`wrote ${productionConfig(w)}`);
    return;
  }
  if (cmd === "secrets") {
    const values = loadSecrets(await deployedSecrets());
    for (const w of cfg.workers) await putSecrets(w, values);
    return;
  }
  if (cmd) throw new Error(`unknown command ${cmd} (resources | migrate | secrets | rotate NAME | config)`);
  await resources();
  migrate();
  const values = loadSecrets(await deployedSecrets());
  for (const w of cfg.workers) await deployWorker(w, values);
  log("done");
}

main().catch((e) => {
  console.error(`[deploy] ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});

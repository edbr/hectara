import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const names = ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "RESEND_API_KEY"];
const missing = names.filter(name => !process.env[name]?.trim());
if (missing.length) {
  console.error("Missing Cloudflare build settings: " + missing.join(", "));
  process.exit(1);
}

// Keep secrets outside the static export and out of command-line arguments.
const dir = mkdtempSync(join(tmpdir(), "hectara-deploy-"));
try {
  const file = join(dir, "bindings.json");
  const bindings = Object.fromEntries(names.map(name => [name, process.env[name].trim()]));
  writeFileSync(file, JSON.stringify(bindings), {mode: 0o600});
  const args = ["--yes", "wrangler@4.175.0", "deploy", "--secrets-file", file];
  if (process.argv.includes("--dry-run")) args.push("--dry-run");
  const result = spawnSync("npx", args, {stdio:"inherit"});
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(dir, {recursive:true, force:true});
}

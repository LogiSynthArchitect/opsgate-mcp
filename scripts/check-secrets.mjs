import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";

const ROOT = resolve(process.cwd());
const SCAN_TARGETS = [
  "src",
  "docs",
  "supabase",
  "scripts",
  "tests",
  "README.md",
  "wrangler.jsonc",
  "package.json",
  ".env.example",
];
const SKIP_DIRS = new Set(["node_modules", ".git", ".forge", ".wrangler", "dist", "build"]);
const SKIP_FILES = new Set(["check-secrets.mjs"]);

const SECRET_RULES = [
  { name: "private_key", re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
  { name: "supabase_token", re: /\bsbp_[A-Za-z0-9]{20,}\b/ },
  { name: "openai_or_stripe_key", re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/ },
  { name: "stripe_scoped_key", re: /\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b/ },
  { name: "github_token", re: /\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/ },
  { name: "aws_access_key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "real_jwt", re: /\beyJ[A-Za-z0-9_-]{25,}\.[A-Za-z0-9_-]{25,}\.[A-Za-z0-9_-]{20,}\b/ },
  { name: "local_path_leak", re: /(?:\/home\/[A-Za-z0-9._-]+\/|\/media\/[A-Za-z0-9._-]+\/|\/Users\/[A-Za-z0-9._-]+\/|C:\\Users\\)/ },
];

const findings = [];

function walk(fullPath) {
  let st;
  try {
    st = statSync(fullPath);
  } catch {
    return;
  }
  if (st.isDirectory()) {
    for (const entry of readdirSync(fullPath)) {
      if (SKIP_DIRS.has(entry)) continue;
      walk(join(fullPath, entry));
    }
    return;
  }
  const file = basename(fullPath);
  if (SKIP_FILES.has(file)) return;
  if (file.startsWith(".env") && file !== ".env.example") {
    findings.push({ file: relative(ROOT, fullPath), rule: "dotenv_file_present", line: 0 });
    return;
  }
  const text = readFileSync(fullPath, "utf8");
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const rule of SECRET_RULES) {
      if (rule.re.test(line)) {
        findings.push({ file: relative(ROOT, fullPath), rule: rule.name, line: i + 1 });
      }
    }
  }
}

for (const target of SCAN_TARGETS) {
  walk(join(ROOT, target));
}

if (findings.length > 0) {
  console.error(JSON.stringify({ ok: false, count: findings.length, findings }, null, 2));
  process.exit(1);
}

console.log("SECRETS_CHECK=PASS (0 findings)");

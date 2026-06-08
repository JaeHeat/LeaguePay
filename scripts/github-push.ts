import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

const TOKEN = process.env.GITHUB_TOKEN!;
const OWNER = "JaeHeat";
const REPO = "LeaguePay";
const BRANCH = "main";
const WORKSPACE = "/home/runner/workspace";

if (!TOKEN) { console.error("No GITHUB_TOKEN"); process.exit(1); }

async function gh(endpoint: string, options: { method?: string; body?: object } = {}) {
  const res = await fetch(`https://api.github.com${endpoint}`, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`GitHub ${res.status} on ${endpoint}: ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}

async function main() {
  // Verify auth
  const me = await gh("/user");
  console.log(`Authenticated as: ${me.login}`);

  // Get all tracked files
  const files = execSync("git ls-files", { cwd: WORKSPACE })
    .toString().trim().split("\n").filter(Boolean);
  console.log(`${files.length} tracked files to push`);

  // Check if repo has existing branch; if empty, seed it first
  let parentSha: string | null = null;
  let baseTreeSha: string | null = null;
  try {
    const ref = await gh(`/repos/${OWNER}/${REPO}/git/refs/heads/${BRANCH}`);
    parentSha = ref.object.sha;
    const commit = await gh(`/repos/${OWNER}/${REPO}/git/commits/${parentSha}`);
    baseTreeSha = commit.tree.sha;
    console.log(`Existing branch found — parent: ${parentSha!.slice(0, 8)}`);
  } catch {
    // Repo is empty — seed with an initial commit via Contents API
    console.log("Repo is empty — seeding with initial commit...");
    const seed = await gh(`/repos/${OWNER}/${REPO}/contents/.gitkeep`, {
      method: "PUT",
      body: { message: "Initialize repository", content: "" },
    });
    parentSha = seed.commit.sha;
    const commit = await gh(`/repos/${OWNER}/${REPO}/git/commits/${parentSha}`);
    baseTreeSha = commit.tree.sha;
    console.log(`Seeded — parent: ${parentSha.slice(0, 8)}`);
  }

  // Upload blobs
  console.log("Uploading blobs...");
  const treeItems: { path: string; mode: string; type: string; sha: string }[] = [];
  let count = 0;

  for (const file of files) {
    const abs = path.join(WORKSPACE, file);
    if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) continue;
    const size = fs.statSync(abs).size;
    if (size > 50 * 1024 * 1024) { console.log(`  Skip (too large): ${file}`); continue; }

    const buf = fs.readFileSync(abs);
    const blob = await gh(`/repos/${OWNER}/${REPO}/git/blobs`, {
      method: "POST",
      body: { content: buf.toString("base64"), encoding: "base64" },
    });
    treeItems.push({ path: file, mode: "100644", type: "blob", sha: blob.sha });
    count++;
    if (count % 25 === 0) console.log(`  ${count}/${files.length}...`);
  }
  console.log(`Blobs created: ${count}`);

  // Create tree
  const treeBody: { tree: typeof treeItems; base_tree?: string } = { tree: treeItems };
  if (baseTreeSha) treeBody.base_tree = baseTreeSha;
  const tree = await gh(`/repos/${OWNER}/${REPO}/git/trees`, { method: "POST", body: treeBody });
  console.log(`Tree: ${tree.sha.slice(0, 8)}`);

  // Create commit
  const commitBody: { message: string; tree: string; parents: string[] } = {
    message: "Push LeaguePay project from Replit",
    tree: tree.sha,
    parents: parentSha ? [parentSha] : [],
  };
  const commit = await gh(`/repos/${OWNER}/${REPO}/git/commits`, { method: "POST", body: commitBody });
  console.log(`Commit: ${commit.sha.slice(0, 8)}`);

  // Update or create branch ref
  if (parentSha) {
    await gh(`/repos/${OWNER}/${REPO}/git/refs/heads/${BRANCH}`, {
      method: "PATCH",
      body: { sha: commit.sha, force: true },
    });
  } else {
    await gh(`/repos/${OWNER}/${REPO}/git/refs`, {
      method: "POST",
      body: { ref: `refs/heads/${BRANCH}`, sha: commit.sha },
    });
  }

  console.log(`\n✅ Pushed ${count} files → https://github.com/${OWNER}/${REPO}`);
}

main().catch(e => { console.error("❌", e.message); process.exit(1); });

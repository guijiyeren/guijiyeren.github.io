import fs from "node:fs";
import path from "node:path";

// Safety guard: ONLY prune locked-out directories inside EdgeOne's ephemeral /dev/shm build container.
// Never modifies local Windows/macOS working directories or Git history.
const cwd = process.cwd();
if (!cwd.startsWith("/dev/shm/")) {
  console.log(`[edgeone-slim-build] Non-EdgeOne cwd (${cwd}), skipping prune.`);
  process.exit(0);
}

// These directories are already 302-redirected to /locked.html in edgeone.json;
// pruning them in the ephemeral build container prevents /dev/shm ENOSPC when StaticAssetsBuilder copies assets.
// Note: /wiki/ is now ~15MB (media sharded externally) and actively served behind AES-256-GCM gate, so NEVER prune wiki/.
const LOCKED_DIRS = [
  "shijue",
  "intel",
  "rensheng",
  "huidong",
  "resource",
  "doubao",
];

let removed = 0;
for (const dir of LOCKED_DIRS) {
  const full = path.join(cwd, dir);
  if (fs.existsSync(full)) {
    fs.rmSync(full, { recursive: true, force: true });
    removed++;
    console.log(`[edgeone-slim-build] Pruned locked dir from ephemeral build: ${dir}`);
  }
}
console.log(`[edgeone-slim-build] Done. Pruned ${removed} locked directories before StaticAssetsBuilder.`);

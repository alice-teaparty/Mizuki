import { cpSync, mkdirSync, rmSync } from "node:fs";
import { execSync } from "node:child_process";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
cpSync("public", "dist", { recursive: true });

execSync(
  "npx esbuild src/index.ts --bundle --format=esm --platform=neutral --target=es2022 --main-fields=module,main --outfile=dist/_worker.js --minify",
  { stdio: "inherit" }
);

console.log("Built Cloudflare Pages Advanced Mode bundle -> dist/_worker.js + dist/assets/");

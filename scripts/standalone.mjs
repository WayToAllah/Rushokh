// After `next build` (output: "standalone"): copy the static assets next to the server so .next/standalone is a complete,
// self-contained release folder (`node .next/standalone/server.js`).
import { cpSync, existsSync } from "node:fs";

cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
if (existsSync("public")) cpSync("public", ".next/standalone/public", { recursive: true });
console.log("standalone bundle ready: .next/standalone");

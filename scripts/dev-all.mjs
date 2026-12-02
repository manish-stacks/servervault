import { spawn } from "node:child_process";

const procs = [
  { name: "web", cmd: "npm", args: ["run", "dev"] },
  { name: "terminal", cmd: "npm", args: ["run", "terminal"] },
  { name: "worker", cmd: "npm", args: ["run", "worker"] },
];

const children = procs.map((p) => {
  const child = spawn(p.cmd, p.args, { stdio: "inherit", shell: true });
  child.on("exit", (code) => {
    console.log(`[${p.name}] exited with code ${code ?? 0}`);
  });
  return child;
});

function shutdown() {
  for (const c of children) {
    try {
      c.kill();
    } catch {}
  }
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

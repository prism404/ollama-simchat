import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, watch, type FSWatcher } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const node = process.execPath;
const vitePath = "node_modules/vite/bin/vite.js";
const npmPath = process.env.npm_execpath;

function log(message: string) {
  console.log(`[SimChat] ${message}`);
}

function run(
  executable: string,
  args: string[],
  capture = false,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      cwd: root,
      stdio: ["ignore", capture ? "pipe" : "inherit", "inherit"],
      windowsHide: true,
    });
    let output = "";
    child.stdout?.setEncoding("utf8").on("data", (chunk: string) => {
      output += chunk;
    });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0) resolve(output.trim());
      else reject(new Error(`${executable} ${args.join(" ")} (code ${code})`));
    });
  });
}

const git = (args: string[], capture = true) => run("git", args, capture);

let api: ChildProcess | undefined;
let web: ChildProcess | undefined;
let watcher: FSWatcher | undefined;
let debounce: ReturnType<typeof setTimeout> | undefined;
let updating = false;
let quitting = false;
let needsInstall = false;
let operation = Promise.resolve();

function queue(action: () => Promise<void>) {
  operation = operation.then(async () => {
    try {
      await action();
    } catch (error) {
      log(`Erreur : ${(error as Error).message}`);
    }
  });
  return operation;
}

function launch(name: string, args: string[], ipc = false) {
  const child = spawn(node, args, {
    cwd: root,
    stdio: ipc
      ? ["ignore", "inherit", "inherit", "ipc"]
      : ["ignore", "inherit", "inherit"],
    windowsHide: true,
  });
  child.on("error", (error) => log(`${name} : ${error.message}`));
  child.on("exit", (code) => {
    if (!updating && !quitting && code !== 0 && code !== null)
      log(`${name} arrêté (code ${code}). Corrige le problème puis tape r.`);
  });
  return child;
}

async function stopChild(child: ChildProcess | undefined, graceful = false) {
  if (
    !child ||
    !child.pid ||
    child.exitCode !== null ||
    child.signalCode !== null
  )
    return;
  await new Promise<void>((resolve) => {
    child.once("close", resolve);
    if (graceful && child.connected) {
      child.send("simchat:shutdown", (error) => {
        if (error) child.kill();
      });
    } else {
      child.kill();
    }
  });
}

function stopWatcher() {
  watcher?.close();
  watcher = undefined;
  clearTimeout(debounce);
}

function watchBackend() {
  stopWatcher();
  watcher = watch(
    new URL("../", import.meta.url),
    { recursive: true },
    (_, filename) => {
      if (updating || quitting || (filename && !/\.(ts|sql)$/.test(filename)))
        return;
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        void queue(async () => {
          if (updating || quitting) return;
          log("Code API modifié : redémarrage après les requêtes en cours.");
          await stopChild(api, true);
          api = undefined;
          if (!quitting) await startApi();
        });
      }, 350);
    },
  );
  watcher.on("error", (error) => {
    log(`Surveillance indisponible : ${error.message}. Tape r pour relancer.`);
    stopWatcher();
  });
}

async function installIfNeeded() {
  if (
    !needsInstall &&
    existsSync(new URL("../../" + vitePath, import.meta.url))
  )
    return;
  if (!npmPath) throw new Error("Lance ce programme via npm run app.");
  needsInstall = true;
  log("Installation des dépendances…");
  await run(node, [npmPath, "ci"]);
  needsInstall = false;
}

async function startApi() {
  // Existing database initialization is idempotent and applies pending migrations.
  await run(node, ["src/db/init.ts"]);
  if (!quitting) api = launch("API", ["src/server.ts"], true);
}

async function startServices() {
  await installIfNeeded();
  await startApi();
  if (quitting) return;
  web = launch("Interface", [vitePath, "--config", "web/vite.config.ts"]);
  watchBackend();
  log("Interface : http://127.0.0.1:5173");
  log(
    "u + Entrée : mettre à jour · r + Entrée : relancer · q + Entrée : quitter",
  );
}

async function stopServices() {
  stopWatcher();
  if (api && api.exitCode === null && api.signalCode === null)
    log("Attente de la fin des requêtes API en cours…");
  await stopChild(api, true);
  api = undefined;
  await stopChild(web);
  web = undefined;
}

async function update() {
  if (quitting) return;
  if ((await git(["branch", "--show-current"])) !== "main")
    throw new Error("La mise à jour est réservée à la branche main.");
  if (await git(["status", "--porcelain"]))
    throw new Error(
      "Des modifications locales sont présentes. Aucun fichier n’a été modifié.",
    );
  log("Recherche d’une nouvelle version sur GitHub…");
  await git(["fetch", "origin", "main"], false);
  const current = await git(["rev-parse", "HEAD"]);
  const target = await git(["rev-parse", "FETCH_HEAD"]);
  if (current === target) {
    log("Tu es déjà à jour.");
    return;
  }
  try {
    await git(["merge-base", "--is-ancestor", current, target]);
  } catch {
    throw new Error(
      "La branche locale contient des commits différents de GitHub. Mise à jour annulée.",
    );
  }
  const changed = (await git(["diff", "--name-only", current, target])).split(
    "\n",
  );
  updating = true;
  try {
    await stopServices();
    if (quitting) return;
    // Recheck after draining: do not merge over edits made while waiting.
    if (await git(["status", "--porcelain"]))
      throw new Error(
        "Des modifications locales sont apparues. Mise à jour annulée.",
      );
    if (
      (await git(["branch", "--show-current"])) !== "main" ||
      (await git(["rev-parse", "HEAD"])) !== current
    )
      throw new Error("La branche a changé. Mise à jour annulée.");
    await git(["merge", "--ff-only", target], false);
    needsInstall ||= changed.some(
      (path) => path === "package.json" || path === "package-lock.json",
    );
    log(`Version ${target.slice(0, 7)} récupérée.`);
    if (changed.includes("src/dev/launcher.ts"))
      log(
        "Le lanceur lui-même a changé : sa nouvelle version sera utilisée au prochain npm run app.",
      );
  } finally {
    updating = false;
    if (!quitting) await startServices();
  }
}

async function restart() {
  if (quitting) return;
  updating = true;
  try {
    await stopServices();
  } finally {
    updating = false;
    if (!quitting) await startServices();
  }
}

const input = createInterface({ input: process.stdin, terminal: false });
let requested = false;
input.on("line", (line) => {
  const command = line.trim().toLowerCase();
  if (command === "q") {
    quit();
  } else if (command === "u" || command === "r") {
    if (requested || updating || quitting) return;
    requested = true;
    void queue(command === "u" ? update : restart).finally(() => {
      requested = false;
    });
  } else if (command) {
    log("Commandes disponibles : u, r, q (puis Entrée).");
  }
});

function quit() {
  if (quitting) return;
  quitting = true;
  input.close();
  process.stdin.pause();
  void queue(stopServices).then(() => process.exit(0));
}

process.on("SIGINT", quit);
process.on("SIGTERM", quit);
input.on("close", quit);

await queue(startServices);

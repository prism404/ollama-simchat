import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const source = fileURLToPath(new URL("../../", import.meta.url));

test(
  "lanceur : démarre, surveille, protège Git, attend les requêtes et applique une mise à jour sans perdre la base",
  { timeout: 45_000 },
  async () => {
    const directory = mkdtempSync(join(tmpdir(), "simchat-launcher-"));
    const local = join(directory, "local");
    const remote = join(directory, "remote");
    const database = join(directory, "test.db");
    const git = (cwd: string, ...args: string[]) =>
      execFileSync("git", args, {
        cwd,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }).trim();
    const commit = (cwd: string, message: string) => {
      git(cwd, "add", ".");
      git(
        cwd,
        "-c",
        "user.name=SimChat test",
        "-c",
        "user.email=test@example.invalid",
        "commit",
        "-m",
        message,
      );
    };
    mkdirSync(local);
    cpSync(join(source, "src"), join(local, "src"), { recursive: true });
    cpSync(join(source, "package.json"), join(local, "package.json"));
    // The actual API and Git are used. A lightweight Vite stand-in avoids
    // binding the developer's usual port or installing dependencies in a test.
    writeFileSync(join(local, ".gitignore"), "node_modules/\n");
    git(local, "init", "-b", "main");
    commit(local, "initial");
    git(directory, "clone", "--bare", local, remote);
    git(local, "remote", "add", "origin", remote);
    const author = join(directory, "author");
    git(directory, "clone", remote, author);
    const bin = join(local, "node_modules/vite/bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(
      join(bin, "vite.js"),
      'console.log("WEB_TEST_START"); setInterval(() => {}, 1000);',
    );

    const portReservation = createServer();
    await new Promise<void>((resolve) =>
      portReservation.listen(0, "127.0.0.1", resolve),
    );
    const address = portReservation.address();
    assert(address && typeof address !== "string");
    const port = address.port;
    await new Promise<void>((resolve) =>
      portReservation.close(() => resolve()),
    );
    let releaseHealth: (() => void) | undefined;
    let healthStarted = false;
    const ollama = createServer((_, response) => {
      healthStarted = true;
      releaseHealth = () => response.end(JSON.stringify({ models: [] }));
    });
    await new Promise<void>((resolve) =>
      ollama.listen(0, "127.0.0.1", resolve),
    );
    const ollamaAddress = ollama.address();
    assert(ollamaAddress && typeof ollamaAddress !== "string");
    const child = spawn(process.execPath, ["src/dev/launcher.ts"], {
      cwd: local,
      env: {
        ...process.env,
        PORT: String(port),
        CHARACTER_CHAT_DB: database,
        OLLAMA_BASE_URL: `http://127.0.0.1:${ollamaAddress.port}`,
      },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const exited = new Promise<number | null>((resolve) =>
      child.once("close", resolve),
    );
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    const count = (needle: string) => output.split(needle).length - 1;
    async function until(predicate: () => boolean, label: string) {
      const deadline = Date.now() + 10_000;
      while (!predicate() && Date.now() < deadline)
        await new Promise((resolve) => setTimeout(resolve, 25));
      assert(predicate(), `${label}\n${output}`);
    }
    const command = (value: string) => child.stdin.write(value + "\n");
    const requests = `http://127.0.0.1:${port}/api`;
    try {
      await until(
        () => count("API disponible") === 1 && count("WEB_TEST_START") === 1,
        "initial startup",
      );
      const { DatabaseSync } = await import("node:sqlite");
      const db = new DatabaseSync(database);
      try {
        db.prepare("INSERT INTO characters(name) VALUES (?)").run(
          "Donnée à conserver",
        );
      } finally {
        db.close();
      }
      command("u");
      await until(
        () => output.includes("Tu es déjà à jour"),
        "unchanged update",
      );
      assert.equal(count("API disponible"), 1);
      assert.equal(count("WEB_TEST_START"), 1);

      // A real local TS edit triggers a backend-only restart.
      const watched = join(local, "src/chat/launcher-test.ts");
      writeFileSync(watched, "// Local edit\n");
      await until(() => count("API disponible") === 2, "file watcher");
      assert.equal(count("WEB_TEST_START"), 1);
      command("u");
      await until(
        () => output.includes("Des modifications locales sont présentes"),
        "dirty worktree",
      );
      assert.equal(count("API disponible"), 2);
      rmSync(watched);
      await until(
        () => count("API disponible") === 3,
        "watcher after removing edit",
      );

      writeFileSync(join(author, "release.txt"), "new version");
      commit(author, "next version");
      git(author, "push", "origin", "main");
      const target = git(author, "rev-parse", "HEAD");
      const pending = fetch(requests + "/health");
      await until(() => healthStarted, "slow request");
      const old = git(local, "rev-parse", "HEAD");
      command("u");
      await until(
        () => output.includes("Attente de la fin des requêtes API en cours"),
        "draining API",
      );
      assert.equal(git(local, "rev-parse", "HEAD"), old);
      releaseHealth?.();
      assert.equal((await pending).status, 200);
      await until(
        () => count("API disponible") === 4 && count("WEB_TEST_START") === 2,
        "updated restart",
      );
      assert.equal(git(local, "rev-parse", "HEAD"), target);
      const saved = new DatabaseSync(database);
      try {
        assert.equal(
          saved
            .prepare("SELECT name FROM characters WHERE name=?")
            .get("Donnée à conserver")?.name,
          "Donnée à conserver",
        );
        assert.equal(
          saved.prepare("PRAGMA integrity_check").get()?.integrity_check,
          "ok",
        );
      } finally {
        saved.close();
      }
      command("r");
      await until(
        () => count("API disponible") === 5 && count("WEB_TEST_START") === 3,
        "manual restart",
      );
      command("q");
      assert.equal(await exited, 0);
      await assert.rejects(fetch(requests + "/conversations"));
    } finally {
      releaseHealth?.();
      if (child.exitCode === null && child.signalCode === null) {
        command("q");
        await exited;
      }
      ollama.closeAllConnections();
      await new Promise<void>((resolve) => ollama.close(() => resolve()));
      rmSync(directory, { recursive: true, force: true });
    }
  },
);

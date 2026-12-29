import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import type { generateStructuredReply } from "../ollama/client.ts";
const dir = mkdtempSync(join(tmpdir(), "simchat-conflicts-"));
process.env.CHARACTER_CHAT_DB = join(dir, "test.db");
for (const script of ["init", "seed-demo"])
  execFileSync(process.execPath, [`src/db/${script}.ts`], { env: process.env });
const { openDatabase } = await import("../db/connection.ts");
const { loadConversationContext } = await import("../db/chat-repository.ts");
const { getConflicts, analyzeConflicts, reviewConflict } =
  await import("./conflicts.ts");
const db = openDatabase(),
  ctx = loadConversationContext(1);
after(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});
function add(content: string, status = "approved", scope = "relationship") {
  return Number(
    db
      .prepare(
        `INSERT INTO memory_items(story_id,character_id,persona_id,relationship_id,scope,memory_type,title,content,review_status,source_conversation_id) VALUES(?,?,?,?,?,'preference','Café',?,?,1)`,
      )
      .run(
        ctx.story.id,
        ctx.character.id,
        ctx.persona.id,
        ctx.relationship.id,
        scope,
        content,
        status,
      ).lastInsertRowid,
  );
}
const mock =
  (classification = "contradiction"): typeof generateStructuredReply =>
  async ({ messages }) => {
    const pairs = JSON.parse(messages[1].content);
    return {
      model: "mock",
      content: JSON.stringify({
        findings: pairs.map((_: unknown, i: number) => ({
          pair: i + 1,
          classification,
          category: "fact",
          severity: 3,
          explanation: "À vérifier",
          suggestion: "Comparer les dates",
        })),
      }),
      done: true,
      metrics: {},
      totalDurationMs: 1,
    } as Awaited<ReturnType<typeof generateStructuredReply>>;
  };
test("comparaison bornée, scopes isolés, déduplication et résolution auditée", async () => {
  const a = add("Le persona aime le café."),
    b = add("Le persona déteste le café.", "proposed");
  add("Autre portée", "approved", "story");
  const d = await analyzeConflicts(1, 0, undefined, undefined, mock());
  assert.equal(d.reports.length, 1);
  assert.equal(d.reports[0].left.id, a);
  assert.equal(d.reports[0].right.id, b);
  assert.equal(d.hasMore, false);
  assert.equal(
    db.prepare("SELECT review_status FROM memory_items WHERE id=?").get(a)
      ?.review_status,
    "approved",
  );
  await analyzeConflicts(1, 0, undefined, undefined, async () => {
    throw Error("appel inutile");
  });
  reviewConflict(1, 0, d.reports[0].id, "confirm");
  reviewConflict(1, 0, d.reports[0].id, "keep_right");
  assert.equal(
    db.prepare("SELECT review_status FROM memory_items WHERE id=?").get(a)
      ?.review_status,
    "superseded",
  );
  assert.equal(
    db.prepare("SELECT review_status FROM memory_items WHERE id=?").get(b)
      ?.review_status,
    "proposed",
  );
  assert.equal(
    db.prepare("SELECT decision FROM memory_reviews WHERE memory_id=?").get(a)
      ?.decision,
    "superseded",
  );
  assert.equal(getConflicts(1).reports[0].decision, "keep_right");
});
test("évolution, correction obsolète et rejet de réponse incomplète", async () => {
  const a = add("Préfère le thé.");
  const result = await analyzeConflicts(
    1,
    0,
    undefined,
    undefined,
    mock("evolution"),
  );
  const report = result.reports.find((r) => r.right.id === a)!;
  assert.equal(report.classification, "evolution");
  db.prepare("UPDATE memory_items SET content=? WHERE id=?").run(
    "Préfère le chocolat.",
    a,
  );
  assert.throws(() => reviewConflict(1, 0, report.id, "keep_left"), /obsolète/);
  assert.equal(getConflicts(1).hasMore, true);
  const before = getConflicts(1).checkedCount;
  await assert.rejects(
    analyzeConflicts(
      1,
      0,
      undefined,
      undefined,
      async () =>
        ({
          model: "mock",
          content: '{"findings":[]}',
          done: true,
          metrics: {},
          totalDurationMs: 1,
        }) as Awaited<ReturnType<typeof generateStructuredReply>>,
    ),
  );
  assert.equal(getConflicts(1).checkedCount, before);
  await analyzeConflicts(1, 0, undefined, undefined, mock("compatible"));
  assert.equal(getConflicts(1).hasMore, false);
});

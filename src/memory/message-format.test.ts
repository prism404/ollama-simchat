import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMessage, visiblePersonaText } from "../chat/message-format.ts";
test("conventions : dialogue, narration, SMS, pensées et conservation du texte", () => {
  const text =
    '*Je souris.* "Bonjour" (secret (très personnel)) **Salut** **[à: Alice] secret SMS** « Au revoir »';
  const segments = parseMessage(text);
  assert.equal(segments.map((p) => p.raw).join(""), text);
  assert.deepEqual(
    segments.filter((p) => p.kind !== "plain").map((p) => p.kind),
    ["action", "speech", "thought", "phone", "phone", "speech"],
  );
  const visible = visiblePersonaText(text, "Heeju");
  assert.doesNotMatch(visible, /secret|Alice/);
  assert.match(visible, /\*\*Salut\*\*/);
  assert.equal(
    visiblePersonaText("**[à: heeju] Rendez-vous**", "Heeju"),
    "**[à: heeju] Rendez-vous**",
  );
  assert.equal(
    visiblePersonaText("Bonjour (secret non fermé", "Heeju"),
    "Bonjour",
  );
  assert.equal(visiblePersonaText("Texte ancien", "Heeju"), "Texte ancien");
  assert.equal(
    visiblePersonaText("Bonjour (secret (encore) très privé", "Heeju"),
    "Bonjour",
  );
  assert.equal(
    visiblePersonaText("Bonjour **[à: Alice] secret", "Heeju"),
    "Bonjour",
  );
});

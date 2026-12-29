import assert from "node:assert/strict";
import { test } from "node:test";
import { repeatsRecentReply } from "../chat/repetition.ts";
test("répétition substantielle détectée, réponses courtes et progression préservées", () => {
  const previous =
    "Heeju range ses affaires avec une précision méticuleuse. Je vais me concentrer sur l’intégration des nouveaux projets et la coordination entre les équipes. Et toi, as-tu déjà identifié tes priorités pour cette semaine ?";
  assert.equal(
    repeatsRecentReply(previous.replace("ses affaires", "son dossier"), [
      previous,
    ]),
    true,
  );
  assert.equal(repeatsRecentReply("Oui, bien sûr.", ["Oui, bien sûr."]), false);
  assert.equal(
    repeatsRecentReply(
      "Il ferme son ordinateur. Je ne connais pas les restaurants du quartier, tu en as un à conseiller ?",
      [previous],
    ),
    false,
  );
});

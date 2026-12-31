import { loadConversationContext } from "../db/chat-repository.ts";
import { loadRelevantMemories } from "../memory/memory-retrieval.ts";
import { parsePositiveId } from "../memory/memory-types.ts";
import { buildBudgetedMessages } from "./prompt-builder.ts";
import { projectHistory, projectTurn } from "./spatial-context.ts";

const conversationId = parsePositiveId(process.argv[2] ?? "1");
const message =
  process.argv.slice(3).join(" ") ||
  "*Je m’installe en face de toi avec un café.* Tu as passé une bonne journée ?";
const context = loadConversationContext(conversationId);
const history = projectHistory(
  context.recentMessages,
  context.character.name,
  context.persona.name,
  context.spatialSeed,
);
const memories = loadRelevantMemories(
  context,
  projectTurn(
    history.state,
    message,
    "persona",
    context.character.name,
    context.persona.name,
  ).visible,
);
const budget = buildBudgetedMessages(context, message, memories);
console.log("Budget estimé :", JSON.stringify(budget.stats));
console.log(
  "Identifiants des souvenirs sélectionnés :",
  JSON.stringify(budget.memories.map((m) => m.id)),
);
console.log(
  "Souvenirs sélectionnés :",
  JSON.stringify(budget.memories, null, 2),
);
console.log("Prompt final :");
console.log(JSON.stringify(budget.messages, null, 2));

import { StoryEditor } from "./StoryEditor";
import { ToastProvider, useToast } from "./Toast";
import { Avatar, type AvatarCrop } from "./Avatar";
import { Personas } from "./Personas";
import { Characters } from "./Characters";
import { Diagnostics } from "./Diagnostics";
import {
  MotionHeading,
  useMotionSettings,
  useSidebarIndicator,
  useWorkspaceMotion,
} from "./MotionStudio";
import { ChapterMarker } from "./ChapterMarker";
import {
  ConversationStatus,
  useConversationMotion,
} from "./ConversationMotion";
import { EmbeddingPanel } from "./EmbeddingPanel";
import { ContradictionPanel } from "./ContradictionPanel";
import type { SecondaryActor } from "./SecondaryCast";
import { api, post } from "./api";
import { Phone, PhoneIcon } from "./Phone";
import { MESSAGE_FORMATS, parseMessage } from "../../src/chat/message-format";
import {
  StrictMode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import "./tokens.css";
import "./style.css";
import "./interface.css";
import "./graphic-theme.css";
import "./creator-studio.css";
import "./motion.css";
import "./phone.css";

type Conversation = {
  id: number;
  title: string;
  storyTitle: string;
  storyTime?: string | null;
  parentConversationId?: number | null;
  characterId: number | null;
  characterName: string | null;
  personaName?: string | null;
  personaAvatarUrl?: string | null;
  personaAvatarCrop?: AvatarCrop;
  status: string;
};
type SceneContext = {
  location: string;
  atmosphere: string;
  socialContext?: string;
};
type Message = {
  id: number;
  senderType: string;
  content: string;
  sequenceNumber?: number;
  authorName?: string | null;
  avatarUrl?: string | null;
  avatarCrop?: AvatarCrop;
  phoneContactKey?: string | null;
};
type MessagePage = {
  messages: Message[];
  hasMore: boolean;
  nextBeforeSequence: number | null;
};
type Opening = {
  conversationId: number;
  motionId: number;
  text: string;
};
type Memory = {
  id: number;
  title: string;
  content: string;
  status: string;
  memoryType?: string;
  acquiredStoryTime?: string | null;
  eligibleForContext?: boolean;
  staleSources?: boolean;
  possibleConflicts?: { id: number; title: string; content: string }[];
  importance: number;
  sources: { messageId: number; content: string }[];
  reviews: {
    id: number;
    decision: string;
    previousTitle: string;
    previousContent: string;
    resultingContent: string;
    reason: string;
  }[];
};
type Health = {
  ollama: { connected: boolean; models: string[]; model?: string };
  local?: { connected: boolean; models: string[]; enabled: boolean };
  model?: string;
  connected?: boolean;
};
const statusLabel: Record<string, string> = {
  pending: "À valider",
  accepted: "Accepté",
  corrected: "Corrigé",
  rejected: "Refusé",
  superseded: "Remplacé",
};

function ArrowIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      <path d="M12 19V5m-6 6 6-6 6 6" />
    </svg>
  );
}

function NavigationIcon({
  name,
}: {
  name:
    | "characters"
    | "personas"
    | "chat"
    | "story"
    | "memory"
    | "diagnostics"
    | "profile";
}) {
  const paths = {
    characters:
      "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m7-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8m13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
    personas:
      "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm4 8a2.3 2.3 0 1 0 0-4.6A2.3 2.3 0 0 0 9 12Zm-3.5 5a3.5 3.5 0 0 1 7 0M15 9h3m-3 4h3",
    chat: "M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.5-3.5A8.5 8.5 0 1 1 21 11.5Z",
    story:
      "M12 7c-3-3-7-3-10-2v14c3-1 7-1 10 2 3-3 7-3 10-2V5c-3-1-7-1-10 2Zm0 0v14",
    memory: "M6 3h12v18l-6-4-6 4V3Z",
    diagnostics: "M3 12h4l3-7 4 14 3-7h4",
    profile: "M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4",
  };
  return (
    <svg
      className="nav-icon"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

function MessageText({ text }: { text: string }) {
  const parts = parseMessage(text);
  return (
    <>
      {parts.map((part, index) => {
        const isPrivate = (kind?: string) =>
          kind === "thought" || kind === "phone";
        if (
          part.kind === "plain" &&
          !part.text.trim() &&
          (isPrivate(parts[index - 1]?.kind) ||
            isPrivate(parts[index + 1]?.kind))
        )
          return null;
        if (part.kind === "action")
          return (
            <em key={index} title="Action ou narration">
              {part.text}
            </em>
          );
        if (part.kind === "thought")
          return (
            <span key={index} className="message-thought" title="Pensée privée">
              <small>Pensée privée · non prononcée</small>
              <span>{part.text}</span>
            </span>
          );
        if (part.kind === "phone")
          return (
            <span
              key={index}
              className="message-phone"
              title="Message téléphone"
            >
              <small>SMS privé</small>
              {part.text}
            </span>
          );
        return <span key={index}>{part.raw}</span>;
      })}
    </>
  );
}

const formatPaths = {
  speech: "m7 8-4 4 4 4m4-8-4 4 4 4m6-8 4 4-4 4m-4-8 4 4-4 4",
  action: "m13.5 6.5 4 4M4 20l4.5-1 12-12a2.8 2.8 0 0 0-4-4l-12 12L4 20Z",
  thought:
    "M8 16a5 5 0 0 1-3-9 5 5 0 0 1 9-2 5 5 0 0 1 5 8 5 5 0 0 1-6 3H8ZM6 20h.01M3 22h.01",
  phone:
    "M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 15h2",
};

function MemoryCard({
  memory,
  disabled,
  onReview,
  onTrack,
}: {
  memory: Memory;
  disabled: boolean;
  onReview: (id: number, body: unknown) => Promise<void>;
  onTrack: (id: number) => Promise<void>;
}) {
  const [mode, setMode] = useState<"correct" | "reject" | null>(null);
  const [title, setTitle] = useState(memory.title);
  const [content, setContent] = useState(memory.content);
  const [reason, setReason] = useState("");
  return (
    <article className="memory-card reviewed-memory">
      <div className="memory-top">
        <span className={`badge ${memory.status}`}>
          {statusLabel[memory.status] ?? memory.status}
        </span>
        <span className="muted">Importance {memory.importance}/5</span>
      </div>
      <h3>{memory.title}</h3>
      {typeof memory.eligibleForContext === "boolean" && (
        <p className="memory-eligibility">
          {memory.eligibleForContext
            ? "Peut être rappelé par le personnage."
            : "Non éligible au rappel."}
        </p>
      )}
      {memory.acquiredStoryTime && (
        <p className="muted">
          Connu depuis : {memory.acquiredStoryTime.replace("T", " ")}
        </p>
      )}
      <p className="preserve">{memory.content}</p>
      {memory.staleSources && (
        <p className="muted">
          Une source a été corrigée : ce souvenir n’est plus utilisé dans le
          chat.
        </p>
      )}
      {!!memory.possibleConflicts?.length && (
        <details>
          <summary>
            À vérifier : versions potentiellement contradictoires
          </summary>
          {memory.possibleConflicts.map((conflict) => (
            <blockquote key={conflict.id}>{conflict.content}</blockquote>
          ))}
        </details>
      )}
      {memory.eligibleForContext &&
        (memory.memoryType === "promise" || memory.memoryType === "event") && (
          <button
            className="secondary"
            disabled={disabled}
            title="Suivre un engagement ou événement qui reste à venir"
            onClick={() => {
              if (
                window.confirm(
                  "Cet engagement ou événement est-il toujours à venir pour le personnage ?",
                )
              )
                void onTrack(memory.id);
            }}
          >
            Suivre comme projet
          </button>
        )}
      <details>
        <summary>{memory.sources.length} message(s) source(s)</summary>
        {memory.sources.map((source) => (
          <blockquote key={source.messageId}>
            <small>Message {source.messageId}</small>
            <p className="preserve">{source.content}</p>
          </blockquote>
        ))}
      </details>
      {memory.reviews.length > 0 && (
        <details>
          <summary>Historique des décisions</summary>
          {memory.reviews.map((review) => (
            <blockquote key={review.id}>
              <strong>
                {review.decision === "accepted"
                  ? "Accepté"
                  : review.decision === "corrected"
                    ? "Corrigé"
                    : "Refusé"}
              </strong>
              <p className="preserve">
                Texte original : {review.previousContent}
              </p>
              {review.decision === "corrected" && (
                <p className="preserve">
                  Texte corrigé : {review.resultingContent}
                </p>
              )}
              {review.reason && <p>Motif : {review.reason}</p>}
            </blockquote>
          ))}
        </details>
      )}
      {memory.status === "pending" && !mode && (
        <div className="actions">
          <button
            disabled={disabled || memory.staleSources}
            onClick={() => void onReview(memory.id, { decision: "accept" })}
          >
            Accepter
          </button>
          <button
            className="secondary"
            disabled={disabled || memory.staleSources}
            onClick={() => setMode("correct")}
          >
            Corriger
          </button>
          <button
            className="text-button"
            disabled={disabled}
            onClick={() => setMode("reject")}
          >
            Refuser
          </button>
        </div>
      )}
      {mode && (
        <form
          className="review-form"
          onSubmit={async (event) => {
            event.preventDefault();
            await onReview(
              memory.id,
              mode === "correct"
                ? { decision: mode, title, content, reason }
                : { decision: mode, reason },
            );
          }}
        >
          {mode === "correct" && (
            <>
              <label>
                Titre
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={disabled}
                />
              </label>
              <label>
                Souvenir corrigé
                <textarea
                  required
                  rows={4}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  disabled={disabled}
                />
              </label>
            </>
          )}
          <label>
            Motif
            <textarea
              required
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={disabled}
            />
          </label>
          <div className="actions">
            <button
              disabled={
                disabled ||
                !reason.trim() ||
                (mode === "correct" && (!title.trim() || !content.trim()))
              }
            >
              {mode === "correct"
                ? "Valider la correction"
                : "Confirmer le refus"}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={disabled}
              onClick={() => setMode(null)}
            >
              Annuler
            </button>
          </div>
        </form>
      )}
    </article>
  );
}

function SidebarToggle({
  hidden,
  onToggle,
}: {
  hidden: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="sidebar-toggle"
      aria-label={hidden ? "Afficher le menu" : "Masquer le menu"}
      title={hidden ? "Afficher le menu" : "Masquer le menu"}
      aria-controls="main-sidebar"
      aria-expanded={!hidden}
      onClick={onToggle}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        aria-hidden="true"
      >
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M9 4v16" />
      </svg>
    </button>
  );
}
function App() {
  const motionSettings = useMotionSettings();
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    try {
      return localStorage.getItem("simchat.theme") === "light"
        ? "light"
        : "dark";
    } catch {
      return "dark";
    }
  });
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("simchat.theme", theme);
    } catch {
      /* Session only. */
    }
  }, [theme]);
  const [storyPickerOpen, setStoryPickerOpen] = useState(false);
  const storyPicker = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = storyPicker.current;
    if (storyPickerOpen && dialog && !dialog.open) dialog.showModal();
  }, [storyPickerOpen]);
  const [headerActions, setHeaderActions] = useState<HTMLDivElement | null>(
    null,
  );
  const [sidebarHidden, setSidebarHidden] = useState(() => {
    try {
      return localStorage.getItem("simchat.sidebarHidden") === "true";
    } catch {
      return false;
    }
  });
  const [characterSearch, setCharacterSearch] = useState("");
  useEffect(() => {
    try {
      localStorage.setItem("simchat.sidebarHidden", String(sidebarHidden));
    } catch {
      /* Le menu reste utilisable si le stockage est désactivé. */
    }
  }, [sidebarHidden]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [characters, setCharacters] = useState<
    {
      id: number;
      name: string;
      avatarUrl?: string | null;
      avatarCrop?: AvatarCrop;
    }[]
  >([]);
  const [selectedCharacter, setSelectedCharacter] = useState<number | null>(
    null,
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [secondaryActors, setSecondaryActors] = useState<SecondaryActor[]>([]);
  const [sceneContext, setSceneContext] = useState<{
    conversationId: number;
    form: SceneContext | null;
  } | null>(null);
  const [castContextId, setCastContextId] = useState<number | null>(null);
  const [secondaryId, setSecondaryId] = useState<number | null>(null);
  const [tab, setTab] = useState<
    "chat" | "memories" | "characters" | "personas" | "story" | "diagnostics"
  >("characters");
  const motionRoute = `${tab}:${selectedCharacter ?? ""}:${selected ?? ""}`;
  const sidebarIndicator = useSidebarIndicator(
    motionRoute,
    motionSettings.effective,
    sidebarHidden,
  );
  const workspaceMotion = useWorkspaceMotion(
    motionRoute,
    motionSettings.effective,
  );
  useEffect(() => {
    if (tab !== "chat" && tab !== "story" && tab !== "diagnostics") return;
    const narrow = window.matchMedia("(max-width: 600px)");
    const collapse = () => {
      if (narrow.matches) setSidebarHidden(true);
    };
    collapse();
    narrow.addEventListener("change", collapse);
    return () => narrow.removeEventListener("change", collapse);
  }, [tab]);
  const beforeDiagnostics =
    useRef<Exclude<typeof tab, "diagnostics">>("characters");
  const [messages, setMessages] = useState<Message[]>([]);
  const [phoneOpen, setPhoneOpen] = useState(false),
    [phoneContact, setPhoneContact] = useState<string | null>(null),
    [phoneBusy, setPhoneBusy] = useState(false),
    [phoneUnread, setPhoneUnread] = useState(0);
  const [phoneInitiative, setPhoneInitiative] = useState<{
    conversationId: number;
    exchangeId: number;
    contactKey: string;
    contactName: string;
  } | null>(null);
  function openPhone(contact: string | null = null) {
    setPhoneContact(contact);
    setPhoneOpen(true);
  }
  useEffect(() => {
    setPhoneOpen(false);
    setPhoneContact(null);
    setPhoneUnread(0);
  }, [selected]);
  const [historyReady, setHistoryReady] = useState<string | null>(null);
  const [olderCursor, setOlderCursor] = useState<number | null>(null),
    [olderLoading, setOlderLoading] = useState(false);
  const openingAttempts = useRef(new Set<number>());
  const [opening, setOpening] = useState<Opening | null>(null);
  const openingInFlight = useRef(false);
  const [historyRevisions, setHistoryRevisions] = useState<
    Record<number, number>
  >({});
  const [openingErrors, setOpeningErrors] = useState<Record<number, string>>(
    {},
  );
  const historyKey =
    selected === null ? null : `${selected}:${historyRevisions[selected] ?? 0}`;
  const olderAnchor = useRef<{ height: number; scrollTop: number } | null>(
    null,
  );
  const messageList = useRef<HTMLElement>(null);
  const followLatestMessage = useRef(true);
  function mergeRecent(history: MessagePage) {
    setMessages((previous) => {
      const min = history.messages[0]?.sequenceNumber ?? Infinity;
      return [
        ...previous.filter((m) => m.id > 0 && (m.sequenceNumber ?? 0) < min),
        ...history.messages,
      ];
    });
  }
  const [memories, setMemories] = useState<Memory[]>([]);
  const [analysis, setAnalysis] = useState<{
    analyzed: number;
    remaining: number;
  } | null>(null);
  const [filter, setFilter] = useState("pending");
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState("");
  const [resumeConversation, setResumeConversation] = useState<number | null>(
    null,
  );
  const setNotice = useToast();
  const [busy, setBusy] = useState("");
  const [dialogue, setDialogue] = useState<{
    conversationId: number;
    label: string;
    baseline: number;
    pending: Message[];
  } | null>(null);
  const dialogueInFlight = useRef(false);
  const currentSelection = useRef<number | null>(null);
  currentSelection.current = selected;
  const readyHistory = useRef<string | null>(null);
  readyHistory.current = historyReady;
  const [loading, setLoading] = useState(true);
  const [model, setModel] = useState(() => {
    try {
      return localStorage.getItem("simchat.dialogueModel") ?? "";
    } catch {
      return "";
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("simchat.dialogueModel", model);
    } catch {
      /* optional preference */
    }
  }, [model]);
  const [elapsed, setElapsed] = useState(0);
  const [immersive, setImmersive] = useState(() => {
    try {
      return localStorage.getItem("simchat.immersive") === "true";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("simchat.immersive", String(immersive));
    } catch {
      /* optional */
    }
  }, [immersive]);
  const [draft, setDraft] = useState("");
  const messageInput = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const input = messageInput.current;
    if (!input || tab !== "chat") return;
    function resize() {
      if (!input) return;
      input.style.height = "auto";
      input.style.height = `${input.scrollHeight}px`;
    }
    resize();
    if (typeof ResizeObserver === "undefined") return;
    let width = input.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width === input.clientWidth) return;
      width = input.clientWidth;
      resize();
    });
    observer.observe(input);
    return () => observer.disconnect();
  }, [draft, tab, selected, immersive]);
  function insertFormat(open: string, close: string) {
    const input = messageInput.current;
    if (!input) return;
    const start = input.selectionStart,
      end = input.selectionEnd;
    setDraft(
      draft.slice(0, start) +
        open +
        draft.slice(start, end) +
        close +
        draft.slice(end),
    );
    requestAnimationFrame(() => {
      if (messageInput.current !== input) return;
      input.focus();
      input.setSelectionRange(start + open.length, end + open.length);
    });
  }
  const visibleOpening = opening?.conversationId === selected ? opening : null;
  const working =
    busy ||
    (dialogue
      ? dialogue.conversationId === selected && tab === "chat"
        ? dialogue.label
        : "Une réponse se génère en arrière-plan. Tu peux continuer à naviguer."
      : "") ||
    (opening
      ? visibleOpening && tab === "chat"
        ? "Le personnage ouvre la scène… Tu peux continuer à naviguer."
        : "Une histoire s’ouvre en arrière-plan. Tu peux continuer à naviguer."
      : "") ||
    (phoneBusy ? "Le téléphone reçoit une réponse…" : "");
  useEffect(() => {
    if (!working) {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    const timer = setInterval(
      () => setElapsed(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [!!working]);
  const current = conversations.find((c) => c.id === selected);
  const scene =
    sceneContext?.conversationId === selected ? sceneContext.form : null;
  const presentNames =
    castContextId === selected
      ? secondaryActors.map((actor) => actor.name)
      : [];
  const presence = [
    scene?.socialContext,
    presentNames.length ? `Présents : ${presentNames.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const characterStories = conversations.filter(
    (c) => c.characterId === selectedCharacter,
  );
  const characterName =
    current?.characterName ??
    characters.find((c) => c.id === selectedCharacter)?.name;
  const activeCharacter = characters.find((c) => c.id === selectedCharacter);
  const visibleCharacters = characters.filter((character) =>
    character.name
      .toLocaleLowerCase("fr")
      .includes(characterSearch.trim().toLocaleLowerCase("fr")),
  );
  function chooseCharacter(id: number) {
    const stories = conversations.filter((c) => c.characterId === id);
    setSelectedCharacter(id);
    const next =
      stories.find((c) => c.status === "active" && !c.parentConversationId)
        ?.id ??
      stories.find((c) => c.status === "active")?.id ??
      stories[0]?.id ??
      null;
    if (next !== selected) {
      setMessages([]);
      setMemories([]);
      setDraft("");
      setLoading(next !== null);
    }
    setSelected(next);
    setTab(stories.length ? "chat" : "characters");
    setError("");
    setNotice("");
  }
  function chooseConversation(id: number) {
    if (id === selected || navigationLocked) return;
    setMessages([]);
    setMemories([]);
    setDraft("");
    setLoading(true);
    setSelected(id);
    setTab("chat");
  }
  async function refreshCharacters() {
    const data = await api<{
      characters: {
        id: number;
        name: string;
        avatarUrl?: string | null;
        avatarCrop?: AvatarCrop;
      }[];
    }>("/api/characters");
    setCharacters(data.characters);
  }
  const pending = memories.filter((m) => m.status === "pending").length;
  // An opening has its own conversation and may finish in the background.
  // Keep the navigation available; only concurrent chat writes are disabled.
  const navigationLocked = !!busy || olderLoading;
  const locked =
    navigationLocked ||
    loading ||
    !!opening ||
    !!dialogue ||
    phoneBusy ||
    historyReady !== historyKey;
  const visibleDialogue =
    dialogue?.conversationId === selected ? dialogue : null;
  const displayedMessages = visibleDialogue
    ? [
        ...messages.filter(
          (m) => (m.sequenceNumber ?? 0) <= visibleDialogue.baseline,
        ),
        ...visibleDialogue.pending.filter(
          (m) => m.senderType === "persona" || m.content.trim(),
        ),
      ]
    : messages;
  const outgoing = dialogue?.pending.find((m) => m.senderType === "persona");
  const liveReply = dialogue?.pending.find((m) => m.senderType !== "persona");
  const liveReplyKey = liveReply?.content.trim()
    ? `reply-${liveReply.id}`
    : opening?.text.trim()
      ? `opening-${opening.motionId}`
      : null;
  useConversationMotion(
    messageList,
    liveReply
      ? `turn-${liveReply.id}`
      : opening
        ? `opening-${opening.motionId}`
        : null,
    outgoing ? `outgoing-${outgoing.id}` : null,
    liveReplyKey,
    tab === "chat" && !!(visibleDialogue || visibleOpening),
    motionSettings.effective,
  );
  const conversationPhase = working
    ? (visibleDialogue || visibleOpening) && liveReplyKey
      ? "stream"
      : "wait"
    : error ||
        (selected !== null && !messages.length && openingErrors[selected])
      ? "error"
      : "idle";
  const conversationStatus = working
    ? conversationPhase === "stream"
      ? "Réponse en cours…"
      : working
    : conversationPhase === "error"
      ? "Vérifie le retour ci-dessus."
      : current?.status !== "active"
        ? "Lecture seule"
        : loading
          ? "Chargement de l’histoire…"
          : "Prête à écrire";
  async function checkHealth() {
    try {
      setHealth(await api<Health>("/api/health"));
    } catch {
      setHealth(null);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      api<{ conversations: Conversation[] }>("/api/conversations", {
        signal: controller.signal,
      }),
      api<{
        characters: {
          id: number;
          name: string;
          avatarUrl?: string | null;
          avatarCrop?: AvatarCrop;
        }[];
      }>("/api/characters", {
        signal: controller.signal,
      }),
    ])
      .then(([data, people]) => {
        if (controller.signal.aborted) return;
        setConversations(data.conversations);
        setCharacters(people.characters);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(
            `API inaccessible. Vérifie que npm start est lancé. ${e.message}`,
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    void checkHealth();
    return () => controller.abort();
  }, []);
  useEffect(() => {
    setDraft("");
    setError("");
    setResumeConversation(null);
    setNotice("");
  }, [selected]);
  useEffect(() => {
    if (selected === null) {
      setMessages([]);
      setMemories([]);
      setDraft("");
      setHistoryReady(null);
      setOlderCursor(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setMessages([]);
    setHistoryReady(null);
    setOlderCursor(null);
    olderAnchor.current = null;
    followLatestMessage.current = true;
    setMemories([]);
    void Promise.all([
      api<MessagePage>(`/api/conversations/${selected}/messages`, {
        signal: controller.signal,
      }),
      api<{
        memories: Memory[];
        analysis?: { analyzed: number; remaining: number };
      }>(`/api/conversations/${selected}/memories`, {
        signal: controller.signal,
      }),
    ])
      .then(([history, stored]) => {
        if (controller.signal.aborted) return;
        mergeRecent(history);
        setHistoryReady(historyKey);
        setOlderCursor(history.nextBeforeSequence);
        setMemories(stored.memories);
        setAnalysis(stored.analysis ?? null);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [selected, historyKey]);
  useLayoutEffect(() => {
    if (olderAnchor.current) {
      const anchor = olderAnchor.current;
      olderAnchor.current = null;
      const list = messageList.current;
      if (list)
        list.scrollTop = anchor.scrollTop + list.scrollHeight - anchor.height;
      return;
    }
    const list = messageList.current;
    if (list && followLatestMessage.current) list.scrollTop = list.scrollHeight;
  }, [
    messages,
    tab,
    immersive,
    visibleOpening?.text,
    visibleDialogue?.pending,
  ]);
  useEffect(() => {
    const list = messageList.current;
    if (tab !== "chat" || !list || typeof ResizeObserver === "undefined")
      return;
    const observer = new ResizeObserver(() => {
      if (followLatestMessage.current) list.scrollTop = list.scrollHeight;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [tab, selected]);
  async function loadOlder() {
    if (locked || selected === null || olderCursor === null) return;
    const conversationId = selected;
    setOlderLoading(true);
    setError("");
    try {
      const page = await api<MessagePage>(
        `/api/conversations/${conversationId}/messages?beforeSequence=${olderCursor}`,
      );
      olderAnchor.current = {
        height: messageList.current?.scrollHeight ?? 0,
        scrollTop: messageList.current?.scrollTop ?? 0,
      };
      setMessages((previous) => {
        const ids = new Set(previous.map((m) => m.id));
        return [...page.messages.filter((m) => !ids.has(m.id)), ...previous];
      });
      setOlderCursor(page.nextBeforeSequence);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setOlderLoading(false);
    }
  }
  async function refreshMemories() {
    const data = await api<{
      memories: Memory[];
      analysis?: { analyzed: number; remaining: number };
    }>(`/api/conversations/${selected}/memories`);
    setMemories(data.memories);
    setAnalysis(data.analysis ?? null);
  }
  useEffect(() => {
    if (selected === null || tab !== "memories" || locked) return;
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const data = await api<{
          memories: Memory[];
          analysis?: { analyzed: number; remaining: number };
        }>(`/api/conversations/${selected}/memories`, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setMemories(data.memories);
          setAnalysis(data.analysis ?? null);
        }
      } catch {
        /* background refresh is best effort */
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 15000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [selected, tab, locked]);
  useEffect(() => {
    setSecondaryActors([]);
    setSecondaryId(null);
    setCastContextId(null);
    setSceneContext(null);
    if (selected === null || tab !== "chat") return;
    const controller = new AbortController();
    void api<{ actors: SecondaryActor[] }>(
      `/api/conversations/${selected}/secondary-cast`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setSecondaryActors(
            data.actors.filter((a) => !a.archived && a.presentSince !== null),
          );
          setCastContextId(selected);
        }
      })
      .catch(() => {});
    void api<{ current: { form: SceneContext } | null }>(
      `/api/conversations/${selected}/story`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!controller.signal.aborted)
          setSceneContext({
            conversationId: selected,
            form: data.current?.form ?? null,
          });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [selected, tab]);
  async function send(initiative = false) {
    const actor = secondaryActors.find((a) => a.id === secondaryId);
    if (
      locked ||
      dialogueInFlight.current ||
      selected === null ||
      (!initiative && !draft.trim()) ||
      (initiative && (!messages.length || draft.trim())) ||
      current?.status !== "active"
    )
      return;
    const text = initiative ? "" : draft.trim();
    const conversationId = selected;
    dialogueInFlight.current = true;
    followLatestMessage.current = true;
    setDraft("");
    setError("");
    setResumeConversation(null);
    setNotice("");
    const replyId = -Date.now();
    let contextRejected = false;
    let historyRefreshed = false;
    setDialogue({
      conversationId,
      label: initiative
        ? "Le personnage prend l’initiative…"
        : "Le personnage réfléchit…",
      baseline: messages.at(-1)?.sequenceNumber ?? 0,
      pending: [
        ...(!initiative
          ? [
              {
                id: replyId - 1,
                senderType: "persona",
                content: text,
                authorName: current?.personaName,
                avatarUrl: current?.personaAvatarUrl,
                avatarCrop: current?.personaAvatarCrop,
              },
            ]
          : []),
        {
          id: replyId,
          senderType: actor ? "narrator" : "character",
          authorName: actor?.name,
          content: "",
        },
      ],
    });
    try {
      const response = await fetch(
        `/api/conversations/${selected}/${actor ? "secondary-turn" : initiative ? "initiative" : "messages"}`,
        post({
          ...(!initiative ? { message: text } : {}),
          ...(actor ? { actorId: actor.id, message: text } : {}),
          ...(model ? { model } : {}),
        }),
      );
      if (!response.ok) {
        const data = await response.json();
        contextRejected = response.status === 422;
        throw new Error(data.error || "Génération impossible.");
      }
      if (!response.body) throw new Error("Réponse vide du serveur.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let receivedText = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          receivedText += chunk;
          setDialogue((previous) =>
            previous?.conversationId === conversationId
              ? {
                  ...previous,
                  label: "Réponse en cours…",
                  pending: previous.pending.map((m) =>
                    m.id === replyId ? { ...m, content: m.content + chunk } : m,
                  ),
                }
              : previous,
          );
        }
        const tail = decoder.decode();
        receivedText += tail;
        if (tail)
          setDialogue((previous) =>
            previous?.conversationId === conversationId
              ? {
                  ...previous,
                  pending: previous.pending.map((m) =>
                    m.id === replyId ? { ...m, content: m.content + tail } : m,
                  ),
                }
              : previous,
          );
      } finally {
        reader.releaseLock();
      }
      const history = await api<MessagePage>(
        `/api/conversations/${conversationId}/messages`,
      );
      if (
        currentSelection.current === conversationId &&
        readyHistory.current === historyKey
      ) {
        mergeRecent(history);
        historyRefreshed = true;
      }
      if (
        !receivedText.trim() ||
        receivedText.includes("[La génération a été interrompue.]")
      ) {
        if (currentSelection.current === conversationId) {
          const saved =
            !actor &&
            !initiative &&
            history.messages.some(
              (m) =>
                m.senderType === "persona" &&
                m.content === text &&
                (m.sequenceNumber ?? 0) >
                  (messages.at(-1)?.sequenceNumber ?? 0),
            );
          setError(
            saved
              ? "Ton message est enregistré, mais la réponse a échoué. Utilise le bouton « Laisser le personnage poursuivre » pour relancer sans renvoyer ton message."
              : "La réponse n’a pas été enregistrée. Une répétition ou une interruption a pu être détectée. Vérifie le dernier échange avant de réessayer.",
          );
          if (saved) setResumeConversation(conversationId);
          if (!saved && !initiative) setDraft((previous) => previous || text);
        }
      }
    } catch (e) {
      if (currentSelection.current === conversationId)
        setError(
          contextRejected
            ? (e as Error).message
            : `${(e as Error).message} Vérifie le moteur IA avant de réessayer. Le message peut déjà avoir été enregistré.`,
        );
      if (currentSelection.current === conversationId)
        setDraft((previous) => previous || text);
      try {
        const history = await api<MessagePage>(
          `/api/conversations/${conversationId}/messages`,
        );
        if (
          currentSelection.current === conversationId &&
          readyHistory.current === historyKey
        ) {
          mergeRecent(history);
          historyRefreshed = true;
          if (
            !actor &&
            !initiative &&
            history.messages.some(
              (m) =>
                m.senderType === "persona" &&
                m.content === text &&
                (m.sequenceNumber ?? 0) >
                  (messages.at(-1)?.sequenceNumber ?? 0),
            )
          ) {
            setDraft((previous) => (previous.trim() === text ? "" : previous));
            setError(
              "Ton message est enregistré, mais la réponse a échoué. Utilise le bouton « Laisser le personnage poursuivre » pour relancer sans renvoyer ton message.",
            );
            setResumeConversation(conversationId);
          }
        }
      } catch {
        if (currentSelection.current === conversationId)
          setError((previous) =>
            [
              previous,
              "Historique indisponible. Actualise la page avant de renvoyer le message.",
            ]
              .filter(Boolean)
              .join(" "),
          );
      }
    } finally {
      dialogueInFlight.current = false;
      setDialogue(null);
      if (!historyRefreshed)
        setHistoryRevisions((previous) => ({
          ...previous,
          [conversationId]: (previous[conversationId] ?? 0) + 1,
        }));
    }
  }
  async function startOpening() {
    if (
      locked ||
      openingInFlight.current ||
      selected === null ||
      messages.length ||
      historyReady !== historyKey ||
      current?.status !== "active"
    )
      return;
    const conversationId = selected;
    openingInFlight.current = true;
    openingAttempts.current.add(conversationId);
    setError("");
    setNotice("");
    setOpeningErrors((previous) => ({ ...previous, [conversationId]: "" }));
    setOpening({ conversationId, motionId: Date.now(), text: "" });
    try {
      const response = await fetch(
        `/api/conversations/${conversationId}/opening`,
        post(model ? { model } : {}),
      );
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Impossible de démarrer l’histoire.");
      }
      if (!response.body) throw new Error("Réponse vide du serveur.");
      const reader = response.body.getReader(),
        decoder = new TextDecoder();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const text = decoder.decode(value, { stream: true });
          setOpening((previous) =>
            previous?.conversationId === conversationId
              ? { ...previous, text: previous.text + text }
              : previous,
          );
        }
        const tail = decoder.decode();
        if (tail)
          setOpening((previous) =>
            previous?.conversationId === conversationId
              ? { ...previous, text: previous.text + tail }
              : previous,
          );
      } finally {
        reader.releaseLock();
      }
      const history = await api<MessagePage>(
        `/api/conversations/${conversationId}/messages`,
      );
      if (!history.messages.length)
        throw new Error(
          "L’ouverture n’a pas été enregistrée. Vérifie le moteur IA puis réessaie.",
        );
    } catch (error) {
      setOpeningErrors((previous) => ({
        ...previous,
        [conversationId]: (error as Error).message,
      }));
    } finally {
      // Reload the authoritative history only if this is the selected story.
      // Changing stories while the stream runs must never replace their messages.
      setHistoryRevisions((previous) => ({
        ...previous,
        [conversationId]: (previous[conversationId] ?? 0) + 1,
      }));
      openingInFlight.current = false;
      setOpening(null);
    }
  }
  useEffect(() => {
    if (
      tab !== "chat" ||
      selected === null ||
      locked ||
      messages.length ||
      current?.status !== "active" ||
      openingAttempts.current.has(selected)
    )
      return;
    void startOpening();
  }, [tab, selected, locked, messages.length, current?.status]);
  async function propose() {
    if (locked || selected === null) return;
    setBusy("Recherche de souvenirs… Cela peut prendre plusieurs minutes.");
    setError("");
    setNotice("");
    try {
      const result = await api<{
        createdCount: number;
        duplicateCount: number;
        analysis?: { analyzed: number; remaining: number };
      }>(
        `/api/conversations/${selected}/memories/propose`,
        post(model ? { model } : {}),
      );
      await refreshMemories();
      setFilter("pending");
      setNotice(
        `${result.createdCount} proposition(s) créée(s) · ${result.duplicateCount} déjà connue(s).${result.analysis ? " " + result.analysis.remaining + " message(s) restant à analyser." : ""}`,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function review(id: number, body: unknown) {
    if (locked) return;
    setBusy("Enregistrement de la décision…");
    setError("");
    setNotice("");
    try {
      await api(`/api/memories/${id}/review`, post(body));
      await refreshMemories();
      setNotice("Décision enregistrée. L’historique est conservé.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  return (
    <div className={`app-shell${sidebarHidden ? " sidebar-collapsed" : ""}`}>
      {sidebarHidden && (
        <div className="sidebar-rail">
          <SidebarToggle hidden onToggle={() => setSidebarHidden(false)} />
        </div>
      )}
      <aside id="main-sidebar" className="sidebar" hidden={sidebarHidden}>
        <div
          ref={sidebarIndicator}
          className="sidebar-motion-indicator"
          aria-hidden="true"
        />
        <div className="sidebar-brand">
          <a
            className="brand wordmark"
            href="/"
            aria-label="Soulframe, accueil"
          >
            <svg viewBox="0 0 34 38" width="30" height="34" aria-hidden="true">
              <path fill="white" d="M1 8 20 1v29L1 37Z" />
              <path fill="var(--citrus)" d="m14 15 19-7v24l-19 6Z" />
            </svg>
            soulframe
          </a>
          <SidebarToggle
            hidden={false}
            onToggle={() => setSidebarHidden(true)}
          />
        </div>
        <nav aria-label="Navigation principale" className="primary-navigation">
          <div className="sidebar-heading">BIBLIOTHÈQUE</div>
          <button
            className={
              tab === "characters" && selectedCharacter === null
                ? "nav-item active"
                : "nav-item"
            }
            disabled={navigationLocked}
            onClick={() => {
              setSelectedCharacter(null);
              setTab("characters");
              setError("");
              setNotice("");
            }}
          >
            <NavigationIcon name="characters" /> Personnages
          </button>
          <button
            className={tab === "personas" ? "nav-item active" : "nav-item"}
            disabled={navigationLocked}
            onClick={() => {
              setTab("personas");
              setError("");
              setNotice("");
            }}
          >
            <NavigationIcon name="personas" /> Personas
          </button>
        </nav>
        <nav aria-label="Mes personnages" className="character-navigation">
          <div className="sidebar-heading">
            MES PERSONNAGES{" "}
            <span className="sidebar-count">{characters.length}</span>
          </div>
          {characters.length > 5 && (
            <input
              className="character-search"
              aria-label="Rechercher un personnage"
              placeholder="Rechercher…"
              value={characterSearch}
              onChange={(e) => setCharacterSearch(e.target.value)}
            />
          )}
          {visibleCharacters.map((character) => (
            <button
              key={character.id}
              className={
                selectedCharacter === character.id
                  ? "person-link selected"
                  : "person-link"
              }
              disabled={navigationLocked}
              aria-current={
                selectedCharacter === character.id ? "true" : undefined
              }
              onClick={() => chooseCharacter(character.id)}
            >
              <Avatar
                src={character.avatarUrl}
                name={character.name}
                crop={character.avatarCrop}
                className="person-avatar"
              />
              <span>{character.name}</span>
            </button>
          ))}
          {characters.length > 5 && !visibleCharacters.length && (
            <p className="sidebar-empty">Aucun personnage trouvé.</p>
          )}
          {!characters.length && !loading && (
            <p className="sidebar-empty">
              Crée ton premier personnage pour commencer.
            </p>
          )}
        </nav>
        {selectedCharacter !== null && characterStories.length > 0 && (
          <div className="character-tools">
            <div className="sidebar-heading">RÉCIT EN COURS</div>
            {current && (
              <button
                type="button"
                className={`sidebar-story-context ${current.parentConversationId ? "past" : ""}`}
                aria-label="Changer de récit"
                aria-haspopup="dialog"
                disabled={navigationLocked}
                onClick={() => setStoryPickerOpen(true)}
              >
                <strong>{current.storyTitle}</strong>
                <span>
                  {current.parentConversationId
                    ? "Flashback"
                    : "Histoire principale"}
                </span>
                {current.storyTime && (
                  <small>{current.storyTime.replace("T", " ")}</small>
                )}
                <svg
                  className="story-picker-chevron"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </button>
            )}
            <button
              className={tab === "chat" ? "nav-item active" : "nav-item"}
              disabled={navigationLocked}
              onClick={() => setTab("chat")}
            >
              <NavigationIcon name="chat" /> Conversation
            </button>
            <button
              className={tab === "story" ? "nav-item active" : "nav-item"}
              disabled={navigationLocked}
              onClick={() => setTab("story")}
            >
              <NavigationIcon name="story" /> Histoire et continuité
            </button>
            <button
              className={tab === "memories" ? "nav-item active" : "nav-item"}
              disabled={navigationLocked}
              onClick={() => setTab("memories")}
            >
              <NavigationIcon name="memory" /> Souvenirs{" "}
              <span className="count" title="Souvenirs à valider">
                {pending}
              </span>
            </button>
            <button
              className={tab === "characters" ? "nav-item active" : "nav-item"}
              disabled={navigationLocked}
              onClick={() => setTab("characters")}
            >
              <NavigationIcon name="profile" /> Fiche & histoires
            </button>
          </div>
        )}
        <button
          className={tab === "diagnostics" ? "nav-item active" : "nav-item"}
          onClick={() => {
            if (tab !== "diagnostics") beforeDiagnostics.current = tab;
            setTab("diagnostics");
          }}
        >
          <NavigationIcon name="diagnostics" /> Diagnostics
        </button>
        <div className="connection">
          <div>
            <span
              className={`dot ${(health?.connected ?? health?.ollama.connected) ? "online" : ""}`}
            />
            {health?.connected
              ? "Moteur IA connecté"
              : health?.ollama.connected
                ? "Ollama connecté"
                : health
                  ? "Moteurs IA déconnectés"
                  : "API à vérifier"}
          </div>
          <p>
            {(health?.connected ?? health?.ollama.connected)
              ? `${health.ollama.models.length + (health.local?.models.length ?? 0)} modèle(s) · ${[health.ollama.connected && "Ollama", health.local?.connected && "API locale"].filter(Boolean).join(" + ")}`
              : "Démarre Ollama ou ton serveur IA local."}
          </p>
          <button className="text-button" onClick={() => void checkHealth()}>
            Vérifier la connexion ↻
          </button>
        </div>
      </aside>
      <dialog
        ref={storyPicker}
        className="story-picker-dialog"
        aria-labelledby="story-picker-title"
        onClose={() => setStoryPickerOpen(false)}
        onCancel={() => setStoryPickerOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget)
            storyPicker.current?.close();
        }}
      >
        <div className="story-picker-body">
          <header className="story-picker-heading">
            <div>
              <span className="eyebrow">Récits · {characterName}</span>
              <h2 id="story-picker-title">Choisir une histoire</h2>
            </div>
            <button
              type="button"
              className="secondary story-picker-close"
              aria-label="Fermer la sélection"
              onClick={() => storyPicker.current?.close()}
            >
              ×
            </button>
          </header>
          <div className="story-picker-list">
            {([false, true] as const).map((past) => {
              const group = characterStories.filter(
                (story) => !!story.parentConversationId === past,
              );
              return (
                group.length > 0 && (
                  <section
                    key={String(past)}
                    className={
                      past ? "story-picker-group past" : "story-picker-group"
                    }
                  >
                    <h3>{past ? "Flashbacks" : "Histoires principales"}</h3>
                    {group.map((story) => (
                      <button
                        key={story.id}
                        type="button"
                        className="story-picker-card"
                        data-story-id={story.id}
                        aria-current={
                          story.id === selected ? "true" : undefined
                        }
                        disabled={navigationLocked}
                        onClick={() => {
                          storyPicker.current?.close();
                          chooseConversation(story.id);
                          if (window.matchMedia("(max-width: 600px)").matches)
                            setSidebarHidden(true);
                        }}
                      >
                        <span className="story-picker-mark" aria-hidden="true">
                          {past ? "↶" : "◆"}
                        </span>
                        <span className="story-picker-copy">
                          <strong>{story.storyTitle}</strong>
                          <small>
                            {[
                              story.storyTime?.replace("T", " · "),
                              story.status !== "active" ? "Lecture seule" : "",
                              story.id === selected ? "Récit actif" : "",
                            ]
                              .filter(Boolean)
                              .join(" · ") || "Date non définie"}
                          </small>
                        </span>
                        <span aria-hidden="true">
                          {story.id === selected ? "✓" : "›"}
                        </span>
                      </button>
                    ))}
                  </section>
                )
              );
            })}
          </div>
        </div>
      </dialog>
      <main
        ref={workspaceMotion}
        className={
          tab === "chat" && selected !== null
            ? "chat-view"
            : tab === "story" && selected !== null
              ? "workspace-view story-view"
              : "workspace-view"
        }
      >
        <header
          className={
            tab === "personas"
              ? "page-header personas-header"
              : tab === "chat" && selected !== null
                ? "page-header compact-chat-header"
                : tab === "story" && selected !== null
                  ? "page-header compact-chat-header story-page-header"
                  : "page-header"
          }
        >
          <div className="page-heading">
            {(tab === "chat" || tab === "story") && activeCharacter && (
              <Avatar
                name={activeCharacter.name}
                src={activeCharacter.avatarUrl}
                crop={activeCharacter.avatarCrop}
                className="header-avatar"
              />
            )}
            <div className="page-heading-text">
              {tab !== "personas" &&
                !((tab === "chat" || tab === "story") && selected !== null) && (
                  <span className="eyebrow">
                    {tab === "diagnostics"
                      ? "PARAMÈTRES"
                      : tab === "characters"
                        ? "PERSONNAGES"
                        : current?.storyTitle || "TON ESPACE"}
                  </span>
                )}
              <h1>
                <MotionHeading
                  mode={motionSettings.effective}
                  value={
                    tab === "chat"
                      ? characterName || "Choisis un personnage"
                      : tab === "personas"
                        ? "Mes personas"
                        : tab === "characters"
                          ? "Les personnages"
                          : tab === "story"
                            ? current?.storyTitle || "Histoire et continuité"
                            : tab === "diagnostics"
                              ? "Diagnostics"
                              : "Les souvenirs"
                  }
                />
              </h1>
              {(tab === "chat" || tab === "story") && current && (
                <p className="chat-subtitle chapter-subtitle">
                  <ChapterMarker
                    storyId={String(current.id)}
                    storyTime={current.storyTime}
                    past={!!current.parentConversationId}
                    mode={motionSettings.effective}
                  />
                  <span
                    className="chapter-subtitle-text"
                    title={
                      tab === "chat"
                        ? current.storyTitle
                        : (current.characterName ?? undefined)
                    }
                  >
                    {tab === "chat"
                      ? current.storyTitle
                      : current.characterName}
                    {current.personaName && ` · Avec ${current.personaName}`}
                    {current.status !== "active" ? " · Lecture seule" : ""}
                  </span>
                </p>
              )}
            </div>
          </div>
          <div className="header-actions">
            {selected && tab === "chat" && (
              <button
                type="button"
                className="secondary phone-trigger"
                aria-label="Ouvrir le téléphone"
                title="Téléphone"
                onClick={() => openPhone()}
              >
                <PhoneIcon />
                {phoneUnread > 0 && (
                  <span className="phone-unread">{phoneUnread}</span>
                )}
              </button>
            )}
            <button
              type="button"
              className="secondary theme-toggle"
              aria-label={
                theme === "dark"
                  ? "Activer le thème clair"
                  : "Activer le thème sombre"
              }
              title={theme === "dark" ? "Thème clair" : "Thème sombre"}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {theme === "dark" ? (
                  <>
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
                  </>
                ) : (
                  <path d="M20.5 14.5A9 9 0 0 1 9.5 3.5a9 9 0 1 0 11 11Z" />
                )}
              </svg>
            </button>
            {selected && tab === "chat" && (
              <button
                className="secondary chat-mode-toggle"
                type="button"
                aria-pressed={immersive}
                onClick={() => setImmersive((v) => !v)}
                title="Afficher ou masquer le portrait immersif"
              >
                {immersive ? "Vue classique" : "Vue immersive"}
              </button>
            )}
            {selected && (tab === "chat" || tab === "memories") && (
              <button
                className="secondary"
                disabled={navigationLocked}
                onClick={() => setTab("story")}
              >
                Histoire
              </button>
            )}
            <div ref={setHeaderActions} />
          </div>
        </header>
        <div className="feedback" aria-live="polite">
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {tab === "chat" &&
            selected !== null &&
            !messages.length &&
            openingErrors[selected] && (
              <div className="error" role="alert">
                {openingErrors[selected]}
              </div>
            )}
          {working && !(tab === "chat" && selected !== null) && (
            <div className="working">
              <span className="pulse" />
              {working}{" "}
              {elapsed > 0 && <span aria-hidden="true">· {elapsed} s</span>}
            </div>
          )}
        </div>
        {tab === "diagnostics" ? (
          <Diagnostics
            onBack={() => setTab(beforeDiagnostics.current)}
            motionSettings={motionSettings}
          />
        ) : tab === "story" && selected ? (
          <StoryEditor
            key={selected}
            headerActions={headerActions}
            conversationId={selected}
            model={model}
            onBack={() => setTab("chat")}
            onOpenConversation={async (id) => {
              const data = await api<{ conversations: Conversation[] }>(
                "/api/conversations",
              );
              setConversations(data.conversations);
              setMessages([]);
              setMemories([]);
              setDraft("");
              setLoading(true);
              setSelected(id);
              setSelectedCharacter(
                data.conversations.find((c) => c.id === id)?.characterId ??
                  null,
              );
              setTab("chat");
            }}
            onTimeskip={(markerId) => {
              setHistoryRevisions((previous) => ({
                ...previous,
                [selected]: (previous[selected] ?? 0) + 1,
              }));
              void api<{ conversations: Conversation[] }>("/api/conversations")
                .then((data) => setConversations(data.conversations))
                .catch(() => {});
              if (markerId !== undefined) {
                const id = selected;
                setPhoneBusy(true);
                void api<{
                  exchangeId: number | null;
                  contactKey: string;
                  contactName: string;
                }>(
                  `/api/conversations/${id}/phone/initiative`,
                  post({ markerId, ...(model ? { model } : {}) }),
                )
                  .then((event) => {
                    if (event.exchangeId !== null) {
                      setPhoneInitiative({
                        conversationId: id,
                        exchangeId: event.exchangeId,
                        contactKey: event.contactKey,
                        contactName: event.contactName,
                      });
                      setHistoryRevisions((previous) => ({
                        ...previous,
                        [id]: (previous[id] ?? 0) + 1,
                      }));
                    }
                  })
                  .catch(() => {
                    /* The confirmed timeskip is independent of SMS generation. */
                  })
                  .finally(() => setPhoneBusy(false));
              }
            }}
            onChanged={async () => {
              const data = await api<{ conversations: Conversation[] }>(
                "/api/conversations",
              );
              setConversations(data.conversations);
            }}
          />
        ) : tab === "personas" ? (
          <Personas
            headerActions={headerActions}
            onChanged={async () => {
              const data = await api<{ conversations: Conversation[] }>(
                "/api/conversations",
              );
              setConversations(data.conversations);
            }}
          />
        ) : tab === "characters" ? (
          <Characters
            key={selectedCharacter ?? "directory"}
            storyTitles={Object.fromEntries(
              conversations.map((c) => [c.id, c.storyTitle]),
            )}
            initialCharacterId={selectedCharacter}
            onStory={(id) => {
              setSelected(id);
              setSelectedCharacter(
                conversations.find((c) => c.id === id)?.characterId ??
                  selectedCharacter,
              );
              setTab("story");
            }}
            headerActions={headerActions}
            onChanged={refreshCharacters}
            onStarted={async (id) => {
              const data = await api<{ conversations: Conversation[] }>(
                "/api/conversations",
              );
              setConversations(data.conversations);
              setSelected(id);
              setSelectedCharacter(
                data.conversations.find((c) => c.id === id)?.characterId ??
                  null,
              );
              await refreshCharacters();
              setTab("chat");
            }}
          />
        ) : !selected ? (
          <section className="empty">
            <span className="empty-symbol">◇</span>
            <h2>
              {loading
                ? "Ouverture de ton espace…"
                : "Tout commence par une histoire"}
            </h2>
            <p>
              {error
                ? "Relance l’API puis actualise cette page."
                : "Aucune conversation pour le moment. Choisis un personnage à gauche pour retrouver ses échanges ou créer une histoire."}
            </p>
          </section>
        ) : tab === "chat" ? (
          <>
            <div className={immersive ? "chat-stage immersive" : "chat-stage"}>
              <section
                className="messages"
                ref={messageList}
                onScroll={(event) => {
                  const list = event.currentTarget;
                  followLatestMessage.current =
                    list.scrollHeight - list.scrollTop - list.clientHeight < 90;
                }}
                aria-label="Historique de conversation"
                aria-busy={
                  !!busy || !!visibleOpening || !!visibleDialogue || loading
                }
              >
                {!messages.length && !visibleOpening && (
                  <div className="empty">
                    <span className="empty-symbol">↗</span>
                    <h2>
                      {loading
                        ? "Chargement…"
                        : "Le personnage ouvre l’histoire"}
                    </h2>
                    <p>
                      Le premier message s’appuie sur tes fiches et le point de
                      départ, sans parler à ta place.
                    </p>
                    {!loading && current?.status === "active" && (
                      <button
                        type="button"
                        disabled={locked}
                        onClick={() => void startOpening()}
                      >
                        Lancer le premier message
                      </button>
                    )}
                  </div>
                )}
                {olderCursor !== null && (
                  <button
                    type="button"
                    className="secondary older-messages"
                    disabled={locked}
                    onClick={() => void loadOlder()}
                  >
                    {olderLoading
                      ? "Chargement…"
                      : "Afficher les messages précédents"}
                  </button>
                )}
                {displayedMessages.map((m) => (
                  <article
                    key={m.id}
                    className={`message ${m.senderType}${m.phoneContactKey ? " phone-trace-message" : ""}`}
                    data-live-message={
                      m.id < 0
                        ? `${m.senderType === "persona" ? "outgoing" : "reply"}-${m.id}`
                        : undefined
                    }
                  >
                    <div className="sender">
                      {m.senderType === "character" && activeCharacter && (
                        <Avatar
                          name={m.authorName || activeCharacter.name}
                          src={activeCharacter.avatarUrl}
                          crop={activeCharacter.avatarCrop}
                          className="message-avatar"
                        />
                      )}
                      {m.senderType === "persona" && (
                        <Avatar
                          src={
                            m.authorName
                              ? m.avatarUrl
                              : current?.personaAvatarUrl
                          }
                          name={m.authorName ?? current?.personaName ?? "Toi"}
                          crop={
                            m.authorName
                              ? m.avatarCrop
                              : current?.personaAvatarCrop
                          }
                          className="message-avatar"
                        />
                      )}
                      <span>
                        {m.senderType === "persona"
                          ? m.authorName || current?.personaName || "TOI"
                          : m.senderType === "character"
                            ? m.authorName || characterName || "PERSONNAGE"
                            : m.authorName || "NARRATION"}
                      </span>
                    </div>
                    <div className="bubble">
                      {m.phoneContactKey ? (
                        <button
                          type="button"
                          className="phone-trace"
                          onClick={() => openPhone(m.phoneContactKey!)}
                        >
                          <PhoneIcon /> SMS privé · Ouvrir le téléphone
                        </button>
                      ) : (
                        <MessageText text={m.content || "…"} />
                      )}
                      {m.id < 0 && m.senderType !== "persona" && (
                        <span className="stream-cursor" aria-hidden="true" />
                      )}
                    </div>
                  </article>
                ))}
                {visibleOpening?.text.trim() && !messages.length && (
                  <article
                    className="message character"
                    data-live-message={`opening-${visibleOpening.motionId}`}
                  >
                    <div className="sender">
                      {activeCharacter && (
                        <Avatar
                          name={activeCharacter.name}
                          src={activeCharacter.avatarUrl}
                          crop={activeCharacter.avatarCrop}
                          className="message-avatar"
                        />
                      )}
                      <span>{characterName || "PERSONNAGE"}</span>
                    </div>
                    <div className="bubble">
                      <MessageText text={visibleOpening.text || "…"} />
                      <span className="stream-cursor" aria-hidden="true" />
                    </div>
                  </article>
                )}
              </section>
              {immersive && activeCharacter && (
                <aside
                  className="stage-portrait"
                  aria-label="Portrait du personnage"
                >
                  <div className="stage-image-wrap">
                    <Avatar
                      name={characterName || activeCharacter.name}
                      src={activeCharacter.avatarUrl}
                      crop={activeCharacter.avatarCrop}
                      className="stage-image"
                    />
                    <span className="stage-image-tag">
                      {current?.parentConversationId
                        ? "FLASHBACK"
                        : "SCÈNE ACTIVE"}
                    </span>
                  </div>
                  <div className="stage-portrait-caption">
                    <strong>{characterName || activeCharacter.name}</strong>
                    <dl className="stage-facts">
                      <div>
                        <dt>Présence</dt>
                        <dd>{presence || "Non précisée"}</dd>
                      </div>
                      <div>
                        <dt>Environnement</dt>
                        <dd>
                          {[scene?.location, scene?.atmosphere]
                            .filter(Boolean)
                            .join(" · ") || "Non renseigné"}
                        </dd>
                      </div>
                    </dl>
                    <button
                      className="secondary stage-collapse"
                      type="button"
                      onClick={() => setImmersive(false)}
                    >
                      Réduire le portrait
                    </button>
                  </div>
                </aside>
              )}
            </div>
            <ConversationStatus
              phase={conversationPhase}
              text={conversationStatus}
              elapsed={elapsed}
              onResume={
                error &&
                resumeConversation === selected &&
                !locked &&
                !draft.trim() &&
                secondaryId === null
                  ? () => void send(true)
                  : undefined
              }
            />
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <div className="composer-settings">
                <label
                  className="model-choice"
                  title="Un modèle léger répond généralement plus vite. Le premier échange peut être plus lent pendant le chargement."
                >
                  Modèle{" "}
                  <select
                    value={model}
                    disabled={locked}
                    onChange={(e) => setModel(e.target.value)}
                  >
                    <option value="">
                      Par défaut
                      {(health?.model ?? health?.ollama.model)
                        ? ` · ${health?.model ?? health?.ollama.model}`
                        : ""}
                    </option>
                    {model &&
                      !health?.ollama.models.includes(model) &&
                      !health?.local?.models.includes(model) && (
                        <option value={model}>{model} (indisponible)</option>
                      )}
                    <optgroup
                      label="Ollama"
                      disabled={!health?.ollama.connected}
                    >
                      {health?.ollama.models
                        .filter((name) => !/^bge-m3(?::|$)/.test(name))
                        .map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                    </optgroup>
                    {health?.local?.enabled && (
                      <optgroup
                        label="API locale · LM Studio / llama.cpp"
                        disabled={!health.local.connected}
                      >
                        {health.local.models.map((name) => (
                          <option key={name} value={name}>
                            {name.slice("local/".length)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </label>
                {!!secondaryActors.length && (
                  <label
                    className="model-choice"
                    title="Choisis qui répond dans la scène partagée."
                  >
                    Interlocuteur{" "}
                    <select
                      value={secondaryId ?? ""}
                      disabled={locked}
                      onChange={(e) =>
                        setSecondaryId(
                          e.target.value ? Number(e.target.value) : null,
                        )
                      }
                    >
                      <option value="">
                        {characterName || "Personnage principal"}
                      </option>
                      {secondaryActors.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <label className="sr-only" htmlFor="message">
                Ton message
              </label>
              <textarea
                id="message"
                aria-describedby="composer-shortcuts"
                ref={messageInput}
                placeholder={
                  messages.length
                    ? "Écris ton message…"
                    : "Le personnage prépare l’ouverture de la scène…"
                }
                value={draft}
                rows={3}
                disabled={
                  loading ||
                  historyReady !== historyKey ||
                  current?.status !== "active"
                }
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    void send();
                  }
                }}
              />
              <div className="composer-bottom">
                <span id="composer-shortcuts" className="sr-only">
                  Entrée pour envoyer · Maj + Entrée pour une nouvelle ligne
                </span>
                {current?.status !== "active" ? (
                  <small className="composer-readonly">
                    Cette conversation est en lecture seule.
                  </small>
                ) : (
                  <div
                    className="composer-format-tools"
                    role="group"
                    aria-label="Types de message"
                  >
                    {MESSAGE_FORMATS.map((format) => (
                      <button
                        type="button"
                        className="format-button"
                        key={format.kind}
                        aria-label={
                          format.kind === "phone"
                            ? "Ouvrir les messages privés"
                            : format.hint
                        }
                        title={
                          format.kind === "phone"
                            ? "Ouvrir les messages privés"
                            : format.hint
                        }
                        disabled={loading || historyReady !== historyKey}
                        onClick={() =>
                          format.kind === "phone"
                            ? openPhone()
                            : insertFormat(format.open, format.close)
                        }
                      >
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d={formatPaths[format.kind]} />
                        </svg>
                        <span className="format-tooltip" aria-hidden="true">
                          {format.kind === "phone"
                            ? "Ouvrir les messages privés"
                            : format.hint}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  className="secondary initiative-button"
                  aria-label="Laisser le personnage poursuivre"
                  title="Laisser le personnage poursuivre la scène sans envoyer de message"
                  disabled={
                    locked ||
                    current?.status !== "active" ||
                    !messages.length ||
                    !!draft.trim()
                  }
                  onClick={() => void send(true)}
                >
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m5 5 10 7-10 7V5ZM19 5v14" />
                  </svg>
                </button>
                <button
                  type="submit"
                  className="composer-send"
                  title="Entrée pour envoyer · Maj + Entrée pour une nouvelle ligne"
                  disabled={
                    locked || !draft.trim() || current?.status !== "active"
                  }
                >
                  Envoyer{" "}
                  <span aria-hidden="true">
                    <ArrowIcon />
                  </span>
                </button>
              </div>
            </form>
          </>
        ) : (
          <section className="memory-panel">
            {selected !== null && (
              <ContradictionPanel
                key={`conflict-${selected}`}
                conversationId={selected}
                model={model}
                disabled={locked}
                onChanged={() => {
                  void refreshMemories().catch(() => {});
                }}
              />
            )}
            {selected !== null && (
              <EmbeddingPanel
                key={selected}
                conversationId={selected}
                disabled={locked}
                revision={memories.map((m) => m.id + ":" + m.status).join(",")}
              />
            )}
            <div className="memory-heading">
              <p>
                Relis ce que le personnage pourrait retenir.
                <br />
                Accepte, affine ou laisse de côté.
                {analysis && (
                  <>
                    <br />
                    {analysis.analyzed} message(s) analysé(s) ·{" "}
                    {analysis.remaining} restant(s).
                  </>
                )}
              </p>
              <button disabled={locked} onClick={() => void propose()}>
                + Chercher des souvenirs
              </button>
            </div>
            <p className="muted">
              L’analyse reprend automatiquement pendant les pauses. Tu peux
              aussi la lancer par lots, sans réanalyser les messages déjà
              traités.
            </p>
            <label className="filter-label">
              Afficher
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="pending">À valider ({pending})</option>
                <option value="all">Tous les souvenirs</option>
                <option value="accepted">Acceptés</option>
                <option value="corrected">Corrigés</option>
                <option value="rejected">Refusés</option>
              </select>
            </label>
            {memories
              .filter((m) => filter === "all" || m.status === filter)
              .map((m) => (
                <MemoryCard
                  key={`${m.id}-${m.status}`}
                  memory={m}
                  disabled={locked}
                  onReview={review}
                  onTrack={async (id) => {
                    if (locked || selected === null) return;
                    setBusy("Enregistrement du projet…");
                    setError("");
                    setNotice("");
                    try {
                      await api(
                        `/api/conversations/${selected}/autonomy`,
                        post({ action: "fromMemory", memoryId: id }),
                      );
                      setNotice("Projet ajouté dans Histoire et continuité.");
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy("");
                    }
                  }}
                />
              ))}
            {!loading &&
              !memories.some(
                (m) => filter === "all" || m.status === filter,
              ) && (
                <div className="empty">
                  <span className="empty-symbol">◇</span>
                  <h2>Rien à relire pour l’instant</h2>
                  <p>
                    Lance une recherche après quelques échanges. Il est aussi
                    normal qu’aucun souvenir durable ne soit proposé.
                  </p>
                </div>
              )}
          </section>
        )}
      </main>
      {selected && (
        <Phone
          key={selected}
          id={selected}
          open={phoneOpen && tab === "chat"}
          initialContact={phoneContact}
          initiative={
            phoneInitiative?.conversationId === selected
              ? phoneInitiative
              : null
          }
          onInitiativeHandled={() => setPhoneInitiative(null)}
          onClose={() => setPhoneOpen(false)}
          onOpenContact={(key) => {
            setTab("chat");
            openPhone(key);
          }}
          model={model}
          blocked={locked || dialogueInFlight.current}
          readOnly={current?.status !== "active"}
          storyTime={current?.storyTime}
          mainAvatar={
            activeCharacter
              ? {
                  key: `main:${activeCharacter.id}`,
                  src: activeCharacter.avatarUrl,
                  crop: activeCharacter.avatarCrop,
                }
              : undefined
          }
          onBusy={setPhoneBusy}
          onUnread={(count) => {
            if (currentSelection.current === selected) setPhoneUnread(count);
          }}
          onSaved={() => {
            const id = selected;
            void api<MessagePage>(`/api/conversations/${id}/messages`)
              .then((history) => {
                if (currentSelection.current === id) mergeRecent(history);
              })
              .catch(() => {
                if (currentSelection.current === id)
                  setHistoryRevisions((prev) => ({
                    ...prev,
                    [id]: (prev[id] ?? 0) + 1,
                  }));
              });
          }}
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
);

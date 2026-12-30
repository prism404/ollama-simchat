import { useLayoutEffect, useRef, type RefObject } from "react";
import type { MotionMode } from "./MotionStudio";

/** Animate only the live turn, never loaded history or each streamed token. */
export function useConversationMotion(
  list: RefObject<HTMLElement | null>,
  turn: string | null,
  outgoing: string | null,
  reply: string | null,
  visible: boolean,
  mode: MotionMode,
) {
  const seen = useRef({ turn: null as string | null, keys: new Set<string>() });
  useLayoutEffect(() => {
    if (seen.current.turn !== turn) seen.current = { turn, keys: new Set() };
    if (!visible || mode === "off") {
      list.current?.querySelectorAll("[data-message-arrival]").forEach((el) => {
        el.removeAttribute("data-message-arrival");
      });
    }
    for (const [key, kind] of [
      [outgoing, "outgoing"],
      [reply, "reply"],
    ] as const) {
      if (!key || seen.current.keys.has(key)) continue;
      seen.current.keys.add(key);
      if (!visible || mode === "off" || document.hidden) continue;
      const el = list.current?.querySelector(`[data-live-message="${key}"]`);
      if (!el) continue;
      el.setAttribute("data-message-arrival", kind);
      // Remove the marker even if CSS motion is turned off mid-animation.
      window.setTimeout(() => el.removeAttribute("data-message-arrival"), 420);
    }
  }, [list, turn, outgoing, reply, visible, mode]);
}

export function ConversationStatus({
  phase,
  text,
  elapsed,
  onResume,
}: {
  phase: "idle" | "wait" | "stream" | "error";
  text: string;
  elapsed: number;
  onResume?: () => void;
}) {
  return (
    <div className="conversation-status" data-phase={phase}>
      <span className="conversation-signal" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span role="status">{text}</span>
      {elapsed > 0 && (phase === "wait" || phase === "stream") && (
        <span aria-hidden="true" className="conversation-elapsed">
          · {elapsed} s
        </span>
      )}
      {onResume && (
        <button
          type="button"
          className="conversation-resume"
          onClick={onResume}
        >
          Poursuivre la scène
        </button>
      )}
    </div>
  );
}

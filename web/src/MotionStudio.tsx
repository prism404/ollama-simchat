import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { m, LazyMotion, domAnimation } from "motion/react";
import { ChapterMarker } from "./ChapterMarker";

export type MotionMode = "hybrid" | "cut" | "off";
const storageKey = "simchat.motion";
const overrideKey = "simchat.motion.override";
export function useMotionSettings() {
  const [mode, setMode] = useState<MotionMode>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved === "cut" || saved === "off") return saved;
    } catch {
      // Session only.
    }
    return "hybrid";
  });
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [overrideReduced, setOverrideReduced] = useState(() => {
    try {
      return localStorage.getItem(overrideKey) === "true";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(query.matches);
    query.addEventListener("change", change);
    change();
    return () => query.removeEventListener("change", change);
  }, []);
  const effective = reduced && !overrideReduced ? "off" : mode;
  useLayoutEffect(() => {
    document.documentElement.dataset.motion = effective;
    try {
      localStorage.setItem(storageKey, mode);
      localStorage.setItem(overrideKey, String(overrideReduced));
    } catch {
      // Session only.
    }
  }, [mode, effective, overrideReduced]);
  return {
    mode,
    setMode,
    effective,
    reduced,
    overrideReduced,
    setOverrideReduced,
  };
}

// Only the title changes; its parent and all interactive content stay mounted.
export function MotionHeading({
  value,
  mode,
}: {
  value: string;
  mode: MotionMode;
}) {
  return (
    <span className="motion-heading-mask">
      <LazyMotion features={domAnimation} strict>
        <m.span
          key={value}
          className="motion-heading"
          initial={
            mode === "off"
              ? false
              : {
                  opacity: 0.7,
                  y: mode === "cut" ? 5 : 20,
                  skewY: mode === "cut" ? 0 : -5,
                }
          }
          animate={{ opacity: 1, y: 0, skewY: 0 }}
          transition={{
            duration: mode === "off" ? 0 : mode === "cut" ? 0.12 : 0.34,
            ease: [0.16, 1, 0.3, 1],
          }}
        >
          {value}
        </m.span>
      </LazyMotion>
    </span>
  );
}

// One decorative indicator travels between stable hit targets.
export function useSidebarIndicator(
  route: string,
  mode: MotionMode,
  hidden: boolean,
) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const indicator = ref.current;
    const sidebar = indicator?.parentElement;
    if (!indicator || !sidebar || hidden) return;
    function sync(animate: boolean) {
      if (!indicator || !sidebar) return;
      const active = sidebar.querySelector<HTMLElement>(".nav-item.active");
      if (!active || !active.offsetWidth) {
        indicator.style.opacity = "0";
        sidebar.removeAttribute("data-motion-indicator");
        return;
      }
      const rect = active.getBoundingClientRect();
      const rail = sidebar.getBoundingClientRect();
      const old = indicator.getBoundingClientRect();
      const wasVisible = sidebar.hasAttribute("data-motion-indicator");
      const left = rect.left - rail.left + sidebar.scrollLeft;
      const top = rect.top - rail.top + sidebar.scrollTop;
      if (
        !animate &&
        wasVisible &&
        indicator.style.left === `${left}px` &&
        indicator.style.top === `${top}px` &&
        indicator.style.height === `${rect.height}px`
      )
        return;
      indicator.getAnimations().forEach((a) => a.cancel());
      Object.assign(indicator.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: "5px",
        height: `${rect.height}px`,
        opacity: "1",
      });
      sidebar.dataset.motionIndicator = "true";
      if (animate && wasVisible && mode !== "off" && !document.hidden) {
        indicator.animate(
          [
            {
              transform: `translate(${old.left - rect.left}px, ${old.top - rect.top}px) scaleY(${old.height / rect.height})`,
              opacity: 0.55,
            },
            { transform: "none", opacity: 1 },
          ],
          {
            duration: mode === "cut" ? 130 : 310,
            easing: "cubic-bezier(.16,1,.3,1)",
          },
        );
      }
    }
    sync(true);
    const observer = new ResizeObserver(() => sync(false));
    observer.observe(sidebar);
    sidebar
      .querySelectorAll(
        ".primary-navigation, .character-navigation, .character-tools",
      )
      .forEach((el) => observer.observe(el));
    const resize = () => sync(false);
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
      indicator.getAnimations().forEach((a) => a.cancel());
    };
  }, [route, mode, hidden]);
  return ref;
}

// Page changes are decorative only: no remount, no animation on each token.
export function useWorkspaceMotion(route: string, mode: MotionMode) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (mode === "off" || document.hidden) return;
    const block = ref.current?.querySelector<HTMLElement>(
      ":scope > .story-editor, :scope > .memory-panel, :scope > .diagnostics",
    );
    if (!block) return;
    const animation = block.animate(
      [
        {
          opacity: 0.82,
          transform: `translateY(${mode === "cut" ? 4 : 12}px)`,
        },
        { opacity: 1, transform: "none" },
      ],
      {
        duration: mode === "cut" ? 120 : 300,
        easing: "cubic-bezier(.16,1,.3,1)",
      },
    );
    return () => animation.cancel();
  }, [route, mode]);
  return ref;
}

// A narrow graphic accent for narrative previews, never a white sweep.
export function EditorialCut({
  sceneKey,
  past,
  mode,
  preview = false,
}: {
  sceneKey: string | null;
  past: boolean;
  mode: MotionMode;
  preview?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef(sceneKey);
  useEffect(() => {
    if (!sceneKey) return;
    const isChange = previous.current !== sceneKey;
    const hadScene = previous.current !== null;
    previous.current = sceneKey;
    if ((!hadScene && !preview) || !isChange || mode === "off" || !ref.current)
      return;
    const host = ref.current;
    let cancelled = false;
    let stop: (() => void) | undefined;
    void import("gsap")
      .then(({ gsap }) => {
        if (cancelled || document.hidden) return;
        const strips = Array.from(host.children);
        const width = host.clientWidth;
        if (!width) return;
        const duration = mode === "cut" ? 0.15 : 0.46;
        const stagger = mode === "cut" ? 0.005 : 0.035;
        const timeline = gsap.timeline({
          onComplete: () => {
            gsap.set(strips, { clearProps: "transform,opacity" });
          },
        });
        strips.forEach((strip, index) => {
          const start = index * stagger;
          timeline.fromTo(
            strip,
            { x: -width, skewX: -23, opacity: 0 },
            { x: width, skewX: -23, duration, ease: "power2.inOut" },
            start,
          );
          timeline.to(
            strip,
            { opacity: 0.7, duration: duration * 0.18 },
            start,
          );
          timeline.to(
            strip,
            { opacity: 0.7, duration: duration * 0.52 },
            start + duration * 0.18,
          );
          timeline.to(
            strip,
            { opacity: 0, duration: duration * 0.3 },
            start + duration * 0.7,
          );
        });
        stop = () => {
          timeline.kill();
          gsap.set(strips, { clearProps: "transform,opacity" });
        };
      })
      .catch(() => {
        // The title and chapter remain visible if the optional effect fails.
      });
    const onVisibility = () => {
      if (document.hidden) {
        cancelled = true;
        stop?.();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      stop?.();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [sceneKey, mode, preview]);
  return (
    <div
      ref={ref}
      className={`motion-fragments${past ? " past" : ""}${preview ? " preview" : ""}`}
      aria-hidden="true"
    >
      <i />
      <i />
      <i />
    </div>
  );
}

export function MotionStudio({
  mode,
  effective,
  reduced,
  overrideReduced,
  onChange,
  onOverrideChange,
}: {
  mode: MotionMode;
  effective: MotionMode;
  reduced: boolean;
  overrideReduced: boolean;
  onChange: (mode: MotionMode) => void;
  onOverrideChange: (enabled: boolean) => void;
}) {
  const [sequence, setSequence] = useState(0);
  const [kind, setKind] = useState<"scene" | "portrait" | "route" | "chapter">(
    "scene",
  );
  const [past, setPast] = useState(false);
  function replay(next: typeof kind) {
    setKind(next);
    setSequence((n) => n + 1);
    if (next === "scene" || next === "chapter") setPast((v) => !v);
  }
  return (
    <section className="diagnostic-card motion-studio">
      <div className="motion-studio-top">
        <div>
          <span className="eyebrow">Soulframe / Motion lab</span>
          <h2>Le mouvement, à ton rythme.</h2>
          <p className="muted">
            Essaie les effets avant de retourner dans ton histoire.
          </p>
        </div>
        <span
          className="motion-studio-status"
          role="status"
          data-active={effective !== "off"}
        >
          {effective === "off" ? "STATIQUE" : "EN DIRECT"}
        </span>
      </div>
      <fieldset className="motion-choice">
        <legend>Intensité des animations</legend>
        {(
          [
            [
              "hybrid",
              "Cinématique",
              "Navigation, titres et portraits coordonnés",
            ],
            ["cut", "Minimal", "Transitions courtes et discrètes"],
            ["off", "Désactivé", "Interface statique"],
          ] as const
        ).map(([id, title, detail]) => (
          <label key={id} className={mode === id ? "selected" : ""}>
            <input
              type="radio"
              name="motion-intensity"
              value={id}
              checked={mode === id}
              onChange={() => onChange(id)}
            />
            <strong>{title}</strong>
            <small>{detail}</small>
          </label>
        ))}
      </fieldset>
      <div className="motion-preference">
        <p className="muted" aria-live="polite">
          {mode === "off"
            ? "Animations désactivées dans Soulframe. Choisis Cinématique ou Minimal pour les réactiver."
            : reduced && !overrideReduced
              ? "Le réglage de mouvement réduit de ton système bloque les animations."
              : reduced
                ? "Mouvement réduit détecté, animations activées uniquement dans Soulframe."
                : "Ton navigateur autorise les animations."}
        </p>
        {(reduced || overrideReduced) && (
          <label className="motion-override">
            <input
              type="checkbox"
              checked={overrideReduced}
              onChange={(event) => onOverrideChange(event.target.checked)}
            />
            <span>
              <strong>Activer les animations uniquement dans Soulframe</strong>
              <small>
                Ignore le mouvement réduit du système pour cette application.
                Réversible à tout moment ; le mode Désactivé reste prioritaire.
              </small>
            </span>
          </label>
        )}
      </div>
      <div className="motion-demo" data-preview-kind={kind}>
        <div className="motion-demo-stripes" aria-hidden="true" />
        <div key={sequence} className="motion-demo-copy motion-demo-reveal">
          {kind === "chapter" ? (
            <ChapterMarker
              storyId={String(sequence)}
              storyTime={past ? "2020-05-01T10:00" : "2026-10-12T18:42"}
              past={past}
              mode={effective}
            />
          ) : (
            <span
              className={`motion-demo-tag${past && kind === "scene" ? " past" : ""}`}
            >
              {kind === "scene"
                ? past
                  ? "FLASHBACK"
                  : "HISTOIRE PRINCIPALE"
                : kind === "portrait"
                  ? "IMMERSION"
                  : "BIBLIOTHÈQUE"}
            </span>
          )}
          <h3>
            <MotionHeading
              mode={effective}
              value={
                kind === "scene" || kind === "chapter"
                  ? past
                    ? "Avant le rappel."
                    : "Le dernier rappel."
                  : kind === "portrait"
                    ? "Entrer dans la scène."
                    : sequence % 2
                      ? "Tes personas."
                      : "Le casting."
              }
            />
          </h3>
          <p>Un mouvement bref. Le récit reste au premier plan.</p>
        </div>
        {kind === "portrait" && (
          <div
            key={sequence}
            className="motion-demo-portrait"
            aria-hidden="true"
          >
            M<span>01 / CAST</span>
          </div>
        )}
        <EditorialCut
          sceneKey={
            kind === "scene" || kind === "chapter" ? String(sequence) : null
          }
          past={kind !== "route" && past}
          mode={effective}
          preview
        />
      </div>
      <div className="motion-demo-controls">
        <button
          type="button"
          className="secondary"
          onClick={() => replay("chapter")}
        >
          Chapitre / époque
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => replay("route")}
        >
          Navigation
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => replay("scene")}
        >
          Editorial Cut · Changement de récit
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => replay("portrait")}
        >
          Portrait
        </button>
      </div>
      <p className="muted">
        Préférence enregistrée sur ce navigateur. Navigation et galeries :
        révélations coordonnées, sans flash. Aucun appel IA, aucun rendu 3D ni
        animation de fond en continu.
      </p>
    </section>
  );
}

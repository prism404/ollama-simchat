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
    <LazyMotion features={domAnimation} strict>
      <m.span
        key={value}
        className="motion-heading"
        initial={mode === "off" ? false : { opacity: 0.65, x: -7 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{
          duration: mode === "off" ? 0 : mode === "cut" ? 0.12 : 0.18,
        }}
      >
        {value}
      </m.span>
    </LazyMotion>
  );
}

// Editorial Cut: a short, flat sweep confined to the header. GSAP is loaded
// only on demand; no canvas, persistent loop or interaction delay.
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
          timeline.to(strip, { opacity: 1, duration: duration * 0.18 }, start);
          timeline.to(
            strip,
            { opacity: 1, duration: duration * 0.52 },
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
            ["hybrid", "Cinématique", "Editorial Cut, titres et portraits"],
            ["cut", "Minimal", "Balayage court, transitions discrètes"],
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
        <div className="motion-demo-copy">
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
          sceneKey={kind !== "portrait" ? String(sequence) : null}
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
        Préférence enregistrée sur ce navigateur. Editorial Cut : 530 ms en
        cinématique, 160 ms en minimal, lors des changements d’écran ou de
        récit. Aucun appel IA, aucun rendu 3D ni animation de fond en continu.
      </p>
    </section>
  );
}

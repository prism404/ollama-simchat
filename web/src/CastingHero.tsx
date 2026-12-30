import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Avatar, type AvatarCrop } from "./Avatar";

export function CastingHero({
  name,
  avatarUrl,
  avatarCrop,
  description,
  label,
  context,
  actions,
}: {
  name: string;
  avatarUrl?: string | null;
  avatarCrop?: AvatarCrop;
  description: string;
  label: string;
  context?: ReactNode;
  actions: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    const mode = document.documentElement.dataset.motion;
    if (
      !root ||
      mode === "off" ||
      document.hidden ||
      (!mode && window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    )
      return;
    const short = mode === "cut";
    const art = root.querySelector(".casting-art");
    const copy = root.querySelector(".casting-copy");
    const options = {
      duration: short ? 130 : 390,
      easing: "cubic-bezier(.16,1,.3,1)",
    };
    const animations = [
      art?.animate(
        [
          {
            transform: short ? "scale(1.015)" : "scale(1.07) translateX(-8px)",
            opacity: 0.8,
          },
          { transform: "none", opacity: 1 },
        ],
        options,
      ),
      copy?.animate(
        [
          { transform: `translateX(${short ? 4 : 22}px)`, opacity: 0.72 },
          { transform: "none", opacity: 1 },
        ],
        options,
      ),
    ];
    const observer = new MutationObserver(() => {
      if (document.documentElement.dataset.motion === "off")
        animations.forEach((a) => a?.cancel());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-motion"],
    });
    return () => {
      observer.disconnect();
      animations.forEach((a) => a?.cancel());
    };
  }, [name, avatarUrl]);
  return (
    <article
      ref={ref}
      className="casting-hero"
      aria-label={`Portrait de ${name}`}
    >
      <div className="casting-portrait">
        <Avatar
          src={avatarUrl}
          crop={avatarCrop}
          name={name}
          className="casting-art"
        />
        <span className="casting-label">{label}</span>
      </div>
      <div className="casting-copy">
        <h2>{name}</h2>
        <p>{description}</p>
        {context && <div className="casting-context">{context}</div>}
        <div className="casting-actions">{actions}</div>
      </div>
    </article>
  );
}

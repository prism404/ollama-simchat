import type { ReactNode } from "react";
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
  return (
    <article className="casting-hero" aria-label={`Portrait de ${name}`}>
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

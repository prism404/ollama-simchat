export type AvatarCrop = { x: number; y: number; zoom: number };
export function Avatar({
  src,
  name,
  crop,
  className = "",
}: {
  src?: string | null;
  name: string;
  crop?: AvatarCrop;
  className?: string;
}) {
  const frame = crop ?? { x: 50, y: 50, zoom: 1 };
  return (
    <span className={`avatar-frame ${className}`}>
      {src ? (
        <img
          src={src}
          alt={`Avatar de ${name}`}
          style={{
            objectPosition: `${frame.x}% ${frame.y}%`,
            transform: `scale(${frame.zoom})`,
            transformOrigin: `${frame.x}% ${frame.y}%`,
          }}
        />
      ) : (
        <svg
          className="avatar-placeholder"
          viewBox="0 0 240 240"
          role="img"
          aria-label={`Portrait non renseigné de ${name}`}
          xmlns="http://www.w3.org/2000/svg"
        >
          <path fill="#414145" d="M22 240 143 0h46L67 240Z" />
          <path fill="#55555a" d="M147 240 240 55v71l-57 114Z" />
          <path
            fill="var(--citrus)"
            d="m55 97 25-53 93-15-16 31-63 11-12 26Z"
          />
          <path
            fill="#131315"
            stroke="#929298"
            strokeWidth="2"
            strokeLinejoin="round"
            d="M32 240v-27c0-22 12-39 34-48l29-13v-17c-15-12-24-31-24-55 0-30 20-52 49-52s49 22 49 52c0 24-9 43-24 55v17l29 13c22 9 34 26 34 48v27Z"
          />
          <path fill="#303036" d="m95 152 25 13 25-13v9l-25 23-25-23Z" />
          <path
            fill="#303036"
            d="m66 165 29-13-24 88H32v-27c0-22 12-39 34-48Z"
          />
          <path
            fill="#a0a0a5"
            d="m163 173 11-8c22 9 34 26 34 48v27h-4v-27c0-19-14-35-41-40Z"
          />
          <path fill="var(--citrus)" d="m152 240 10-19 39-4-10 23Z" />
        </svg>
      )}
    </span>
  );
}

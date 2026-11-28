import { PREMADE_SIGILS } from "@/app/lib/sigils";

interface Props {
  cells: boolean[];
  title?: string;
}

// A deterministic fallback avatar: a 5x5 sigil rendered with the existing
// t30-mini-sigil CSS. Reuses no canvas and works server-side.
export function SigilAvatar({ cells, title }: Props) {
  const safe = cells.length === 25 ? cells : PREMADE_SIGILS[0].cells;

  return (
    <div
      className="t30-mini-sigil"
      title={title}
      aria-hidden="true"
      style={{ width: 48, height: 48, borderRadius: "50%" }}
    >
      {safe.map((on, i) => (
        <i key={i} className={on ? "t30-on" : ""} />
      ))}
    </div>
  );
}

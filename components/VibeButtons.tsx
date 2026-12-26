import { VIBES, type Vibe } from "@/lib/types";

interface Props {
  selected: Vibe[];
  onChange: (vibes: Vibe[]) => void;
}

export default function VibeButtons({ selected, onChange }: Props) {
  const toggle = (vibe: Vibe) =>
    onChange(
      selected.includes(vibe)
        ? selected.filter((other) => other !== vibe)
        : [...selected, vibe],
    );
  return VIBES.map((vibe) => (
    <button
      key={vibe}
      type="button"
      aria-pressed={selected.includes(vibe)}
      onClick={() => toggle(vibe)}
    >
      {vibe}
    </button>
  ));
}

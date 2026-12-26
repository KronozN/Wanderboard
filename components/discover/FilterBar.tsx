import { ANY_PRICE, SORTS, type Filters, type Sort } from "@/lib/placeFilters";
import { VIBES, type Vibe } from "@/lib/types";

interface Props {
  filters: Filters;
  radius: number;
  onChange: (patch: Partial<Filters>) => void;
  onRadiusChange: (radius: number) => void;
}

export default function FilterBar({
  filters,
  radius,
  onChange,
  onRadiusChange,
}: Props) {
  const { vibes, wheelchair, maxPrice, sort } = filters;
  const toggleVibe = (vibe: Vibe) =>
    onChange({
      vibes: vibes.includes(vibe)
        ? vibes.filter((other) => other !== vibe)
        : [...vibes, vibe],
    });

  return (
    <section className="filters" aria-label="Filters">
      <div className="chips" role="group" aria-label="Vibe">
        {VIBES.map((vibe) => (
          <button
            key={vibe}
            aria-pressed={vibes.includes(vibe)}
            onClick={() => toggleVibe(vibe)}
          >
            {vibe}
          </button>
        ))}
        <button
          aria-pressed={wheelchair}
          onClick={() => onChange({ wheelchair: !wheelchair })}
        >
          Wheelchair entrance
        </button>
      </div>
      <label>
        Price
        <select
          value={maxPrice}
          onChange={(e) => onChange({ maxPrice: Number(e.target.value) })}
        >
          <option value={ANY_PRICE}>Any</option>
          <option value={1}>Low</option>
          <option value={2}>Up to moderate</option>
        </select>
      </label>
      <label>
        Sort by
        <select
          value={sort}
          onChange={(e) => onChange({ sort: e.target.value as Sort })}
        >
          {Object.entries(SORTS).map(([key, { label }]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Within {radius} km
        <input
          type="range"
          min={5}
          max={50}
          step={5}
          value={radius}
          onChange={(e) => onRadiusChange(Number(e.target.value))}
        />
      </label>
    </section>
  );
}

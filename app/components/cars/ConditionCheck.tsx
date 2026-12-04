"use client";

import { Field } from "../ui/Controls";

/** Items checked every time a car goes out or comes back. */
export const CHECKLIST: { key: string; label: string }[] = [
  { key: "spare_tyre", label: "Spare tyre" },
  { key: "jack_and_wrench", label: "Jack and wheel spanner" },
  { key: "warning_triangle", label: "Warning triangle" },
  { key: "fire_extinguisher", label: "Fire extinguisher" },
  { key: "documents", label: "Car documents" },
  { key: "clean", label: "Clean inside and out" },
];

export type Condition = {
  odometer: string;
  fuel: number;
  checklist: Record<string, boolean>;
  damage: string;
  notes: string;
};

export const emptyCondition = (): Condition => ({
  odometer: "",
  fuel: 100,
  checklist: Object.fromEntries(CHECKLIST.map((c) => [c.key, true])),
  damage: "",
  notes: "",
});

/** API body for a condition check. */
export const conditionPayload = (c: Condition) => ({
  odometer: c.odometer ? Number(c.odometer) : undefined,
  fuel_level: c.fuel,
  checklist: c.checklist,
  damage_notes: c.damage.trim(),
  notes: c.notes.trim(),
});

const FUEL_STEPS = [0, 25, 50, 75, 100];
const fuelLabel = (v: number) => (v === 0 ? "Empty" : v === 100 ? "Full" : `${v}%`);

/**
 * Odometer, fuel, kit checklist and damage - the facts that settle disputes later
 * (missing kit, a dent "that was already there", an empty tank).
 */
export default function ConditionCheck({
  id,
  value,
  onChange,
  lastOdometer,
  requireOdometer = true,
  damageLabel = "Damage or anything missing",
}: {
  id: string;
  value: Condition;
  onChange: (v: Condition) => void;
  lastOdometer?: number;
  requireOdometer?: boolean;
  damageLabel?: string;
}) {
  const set = (patch: Partial<Condition>) => onChange({ ...value, ...patch });
  const low = value.odometer !== "" && lastOdometer !== undefined && Number(value.odometer) < lastOdometer;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Odometer (km)"
          htmlFor={`${id}-km`}
          required={requireOdometer}
          hint={lastOdometer !== undefined ? `Last recorded: ${lastOdometer.toLocaleString()} km` : undefined}
          error={low ? "Lower than the last reading - check it again." : undefined}
        >
          <input
            id={`${id}-km`}
            type="number"
            inputMode="numeric"
            min={0}
            required={requireOdometer}
            className="input"
            value={value.odometer}
            onChange={(e) => set({ odometer: e.target.value })}
          />
        </Field>
        <fieldset>
          <legend className="label">Fuel level</legend>
          <div className="mt-1 grid grid-cols-5 gap-1" role="radiogroup" aria-label="Fuel level">
            {FUEL_STEPS.map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={value.fuel === v}
                onClick={() => set({ fuel: v })}
                className={`rounded-md border px-1 py-2 text-xs font-medium transition-colors ${
                  value.fuel === v ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-muted hover:bg-surface-muted"
                }`}
              >
                {fuelLabel(v)}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <fieldset>
        <legend className="label">Kit and condition</legend>
        <div className="mt-1 grid gap-2 sm:grid-cols-2">
          {CHECKLIST.map((item) => (
            <label key={item.key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-[var(--color-primary)]"
                checked={!!value.checklist[item.key]}
                onChange={(e) => set({ checklist: { ...value.checklist, [item.key]: e.target.checked } })}
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>

      <Field label={damageLabel} htmlFor={`${id}-damage`} hint="Note where and what, e.g. 'scratch on rear left door'. Leave empty if none.">
        <textarea id={`${id}-damage`} rows={2} className="input" value={value.damage} onChange={(e) => set({ damage: e.target.value })} />
      </Field>
    </div>
  );
}

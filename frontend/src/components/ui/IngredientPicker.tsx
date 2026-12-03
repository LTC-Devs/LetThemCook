"use client";

import { useMemo, useState } from "react";
import { Search, Check } from "lucide-react";
import type { CatalogIngredient, MeasurementSystem } from "@/lib/types";
import { getDisplayUnit } from "@/lib/formatters";

interface IngredientPickerProps {
  catalog: CatalogIngredient[];
  measurementSystem?: MeasurementSystem;
  selectedId?: number | null;
  excludeIds?: number[];
  placeholder?: string;
  listClassName?: string;
  onSelect: (ingredient: CatalogIngredient) => void;
}

export default function IngredientPicker({
  catalog,
  measurementSystem = "metric",
  selectedId = null,
  excludeIds = [],
  placeholder = "Szukaj składnika z katalogu...",
  listClassName = "max-h-44 md:max-h-56",
  onSelect,
}: IngredientPickerProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const excluded = new Set(excludeIds);
    const q = query.trim().toLowerCase();
    return catalog
      .filter((item) => !excluded.has(item.id))
      .filter((item) => (!q ? true : item.name.toLowerCase().includes(q)))
      .slice(0, 40);
  }, [catalog, excludeIds, query]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          size={16}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C837C] pointer-events-none"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="w-full bg-[#FDFBF7] border border-[#E5DFD6] rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#2D2623] focus:outline-none focus:border-[#C24B36]"
        />
      </div>

      <div
        className={`${listClassName} overflow-y-auto rounded-xl border border-[#F2ECE4] bg-[#FDFBF7] divide-y divide-[#F2ECE4]`}
      >
        {filtered.length === 0 ? (
          <p className="text-xs text-[#8C837C] text-center py-4">
            Nie znaleziono pasujących składników.
          </p>
        ) : (
          filtered.map((item) => {
            const isSelected = selectedId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect(item);
                  setQuery("");
                }}
                className={`w-full px-3.5 py-2.5 flex items-center justify-between text-left text-sm transition-colors ${
                  isSelected
                    ? "bg-[#F4CBB3]/40 text-[#2D2623] font-bold"
                    : "hover:bg-[#F3EBE1]/60 text-[#4A423D]"
                }`}
              >
                <span className="truncate">{item.name}</span>
                <span className="flex items-center gap-2 shrink-0 text-xs text-[#8C837C]">
                  {getDisplayUnit(item.unit, measurementSystem)}
                  {isSelected && <Check size={14} className="text-[#C24B36]" strokeWidth={3} />}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
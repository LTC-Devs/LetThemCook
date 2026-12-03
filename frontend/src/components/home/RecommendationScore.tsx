"use client";

import { useEffect, useState } from "react";
import { DEBUG_SCORE_EVENT, getShowDebugScore } from "@/lib/local-state";
import type { RecommendationItem } from "@/lib/types";

const formatPoints = (value: number) =>
  value.toLocaleString("pl-PL", { maximumFractionDigits: 1 });

export default function RecommendationScore({
  recipe,
  compact = false,
}: {
  recipe: RecommendationItem;
  compact?: boolean;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const sync = () => setVisible(getShowDebugScore());
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(DEBUG_SCORE_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(DEBUG_SCORE_EVENT, sync);
    };
  }, []);

  const breakdown = recipe.score_breakdown;
  if (!visible || recipe.score == null || !breakdown) return null;

  const prefSign = breakdown.preferences > 0 ? "+" : "";

  if (compact) {
    return (
      <div className="mt-2 rounded-xl bg-white/60 px-2.5 py-2 text-[10px] text-[#4A423D]">
        <div className="flex items-center justify-between gap-2 font-bold text-[#2D2623]">
          <span>Dopasowanie (dev)</span>
          <span className="shrink-0 tabular-nums">{formatPoints(recipe.score)}/100</span>
        </div>
        <div className="h-1 rounded-full bg-black/10 my-1.5 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#52733B]"
            style={{ width: `${Math.min(100, Math.max(0, recipe.score))}%` }}
          />
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 tabular-nums">
          <span>Dostępność: {formatPoints(breakdown.availability)}/60</span>
          <span>Kompletność: {formatPoints(breakdown.few_missing)}/25</span>
          <span>Termin: {formatPoints(breakdown.expiry)}/15</span>
          <span>
            Preferencje: {prefSign}
            {formatPoints(breakdown.preferences)}
          </span>
        </div>
      </div>
    );
  }

  const rows = [
    ["Dostępność składników", `${formatPoints(breakdown.availability)}/60`],
    ["Kompletność składników", `${formatPoints(breakdown.few_missing)}/25`],
    ["Krótki termin ważności", `${formatPoints(breakdown.expiry)}/15`],
    ["Preferencje", `${prefSign}${formatPoints(breakdown.preferences)}`],
  ];

  return (
    <div className="mb-5 rounded-2xl bg-white/45 p-4 text-sm text-[#4A423D]">
      <div className="flex items-center justify-between gap-2 font-bold text-[#2D2623]">
        <span>Dopasowanie (dev)</span>
        <span className="shrink-0 tabular-nums">{formatPoints(recipe.score)}/100 pkt</span>
      </div>
      <div className="h-1.5 rounded-full bg-black/10 mt-2 mb-2.5 overflow-hidden">
        <div
          className="h-full rounded-full bg-[#52733B]"
          style={{ width: `${Math.min(100, Math.max(0, recipe.score))}%` }}
        />
      </div>
      <dl className="space-y-1 text-xs sm:text-sm">
        {rows.map(([label, points]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-2">
            <dt>{label}</dt>
            <dd className="font-semibold tabular-nums">{points}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
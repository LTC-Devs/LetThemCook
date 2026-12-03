"use client";

import { motion, useAnimation, PanInfo } from "framer-motion";
import {
  ArrowUpRight,
  Shuffle,
  Check,
  AlertCircle,
  CalendarPlus,
  CalendarCheck2,
  Loader2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  formatCardDate,
  formatIngredientsPreview,
  getIngredientWord,
} from "@/lib/formatters";
import RecommendationScore from "./RecommendationScore";
import type { PlannedHomeMeal } from "@/lib/types";

interface UpcomingCardProps {
  meal: PlannedHomeMeal;
  isTogglingPlan: boolean;
  onReplace: () => Promise<void> | void;
  onTogglePlan: () => void;
}

export default function UpcomingCard({
  meal,
  isTogglingPlan,
  onReplace,
  onTogglePlan,
}: UpcomingCardProps) {
  const controls = useAnimation();
  const [isAnimating, setIsAnimating] = useState(false);
  const [enableDrag, setEnableDrag] = useState(false);
  const latestMealIdRef = useRef(meal.id);

  latestMealIdRef.current = meal.id;

  const isPlanned = meal.status === "planned";
  const isCooked = meal.status === "completed";
  const canDismiss = meal.status === "proposed" && !isAnimating;

  const dateUI = formatCardDate(meal.target_date);
  const recipeHref = `/recipes/${meal.id}?meal_id=${meal.meal_id}&date=${encodeURIComponent(
    meal.target_date
  )}`;

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    setEnableDrag(mq.matches);
    const handler = (e: MediaQueryListEvent) => setEnableDrag(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    controls.set({ opacity: 0, x: 24 });
    controls.start({
      opacity: 1,
      x: 0,
      transition: { type: "spring", stiffness: 280, damping: 24 },
    });
  }, [meal.id, controls]);

  const triggerDismiss = async (direction: 1 | -1) => {
    if (!canDismiss) return;
    setIsAnimating(true);
    const previousId = meal.id;

    await controls.start({
      x: enableDrag ? direction * 300 : direction * 40,
      opacity: 0,
      transition: { duration: 0.2 },
    });

    try {
      await onReplace();
    } finally {
      setIsAnimating(false);
      if (latestMealIdRef.current === previousId) {
        controls.start({
          x: 0,
          opacity: 1,
          transition: { type: "spring", stiffness: 300, damping: 25 },
        });
      }
    }
  };

  const handleDragEnd = async (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (!canDismiss || !enableDrag) return;
    if (info.offset.x < -60 || info.offset.x > 60) {
      await triggerDismiss(info.offset.x > 0 ? 1 : -1);
    } else {
      controls.start({
        x: 0,
        opacity: 1,
        transition: { type: "spring", stiffness: 300, damping: 25 },
      });
    }
  };

  return (
    <motion.div
      drag={canDismiss && enableDrag ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      onDragEnd={handleDragEnd}
      animate={controls}
      className={`w-full ${meal.bgColor || "bg-[#DCE6D0]"} rounded-[1.5rem] p-4 md:p-5 flex items-center gap-3.5 shadow-xs ${
        canDismiss
          ? "cursor-grab active:cursor-grabbing md:cursor-default md:active:cursor-default"
          : ""
      }`}
    >
      <div className="flex flex-col items-center justify-center min-w-[2.8rem]">
        <span className="text-[10px] font-bold tracking-widest text-[#4A4A4A]">
          {dateUI.dayName}
        </span>
        <span className="font-nunito text-3xl font-extrabold text-[#2D2623] leading-none my-0.5">
          {dateUI.dayNumber}
        </span>
        <span className="text-[10px] font-bold tracking-widest text-[#4A4A4A]">
          {dateUI.month}
        </span>
      </div>

      <div className="w-[1px] h-12 bg-black/5" />

      <Link
        href={recipeHref}
        onPointerDown={(e) => e.stopPropagation()}
        className="flex-1 min-w-0 group"
      >
        <div className="flex items-center gap-1.5">
          <h3 className="font-nunito text-[1.05rem] font-bold text-[#2D2623] group-hover:text-[#C24B36] transition-colors truncate leading-tight">
            {meal.name}
          </h3>
        </div>

        <p className="text-xs text-[#6B6661] italic mt-0.5 truncate">
          {formatIngredientsPreview(meal.ingredients)}
        </p>

        <div className="flex items-center gap-2 flex-wrap mt-1.5">
          {isCooked ? (
            <span className="inline-flex items-center gap-1 bg-white/85 text-[#52733B] text-[10px] font-bold px-2 py-0.5 rounded-full">
              <Check size={11} strokeWidth={3} />
              Ugotowane
            </span>
          ) : (
            <div className="flex items-start gap-1">
              {meal.missing_ingredients_count === 0 ? (
                <>
                  <Check size={15} className="text-[#C24B36] shrink-0 mt-[1px]" strokeWidth={3} />
                  <span className="text-xs text-[#4A4A4A] font-medium leading-tight">
                    Komplet składników
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle
                    size={15}
                    className="text-amber-600 shrink-0 mt-[1px]"
                    strokeWidth={2.5}
                  />
                  <span className="text-xs text-amber-700 font-medium leading-tight">
                    Brakuje: {meal.missing_ingredients_count}{" "}
                    {getIngredientWord(meal.missing_ingredients_count)}
                  </span>
                </>
              )}
            </div>
          )}
        </div>
        {!isCooked && <RecommendationScore recipe={meal} compact />}
      </Link>

      <div
        className="flex items-center gap-1.5 pl-1 shrink-0"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {!isCooked && (
          <button
            type="button"
            disabled={isTogglingPlan}
            onClick={onTogglePlan}
            title={
              isPlanned
                ? "Odplanuj (usuń z listy zakupów i odblokuj zmianę)"
                : "Zaplanuj (dodaj brakujące do zakupów)"
            }
            aria-label={isPlanned ? `Odplanuj ${meal.name}` : `Zaplanuj ${meal.name}`}
            className={`rounded-full flex items-center justify-center gap-1 active:scale-95 transition-transform disabled:opacity-60 ${
              isPlanned
                ? "bg-[#52733B] hover:bg-[#466332] text-white px-2.5 py-1.5 text-[10px] font-bold tracking-wide"
                : "w-8 h-8 bg-white/80 hover:bg-white text-[#52733B]"
            }`}
          >
            {isTogglingPlan ? (
              <Loader2 size={14} className="animate-spin" />
            ) : isPlanned ? (
              <>
                <CalendarCheck2 size={12} strokeWidth={2.5} />
                ODPLANUJ
              </>
            ) : (
              <CalendarPlus size={15} strokeWidth={2.4} />
            )}
          </button>
        )}

        {canDismiss && (
          <button
            type="button"
            onClick={() => triggerDismiss(-1)}
            className="bg-white/80 hover:bg-white text-[#C24B36] rounded-full pl-2 pr-2.5 py-1.5 flex items-center gap-1 text-[10px] font-bold tracking-wide active:scale-95 transition-transform"
          >
            <Shuffle size={12} strokeWidth={3} />
            ZMIEŃ
          </button>
        )}

        <Link
          href={recipeHref}
          aria-label={`Przejdź do przepisu ${meal.name}`}
          className="text-[#2D2623] hover:text-[#C24B36] active:scale-90 transition-all p-0.5"
        >
          <ArrowUpRight size={19} strokeWidth={2} />
        </Link>
      </div>
    </motion.div>
  );
}
"use client";

import { motion, useAnimation, PanInfo } from "framer-motion";
import {
  Sun,
  Check,
  ArrowUpRight,
  Shuffle,
  ArrowLeftRight,
  AlertCircle,
  CheckCircle2,
  CalendarPlus,
  CalendarCheck2,
  Loader2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  isToday,
  formatFullDate,
  formatIngredientsSummary,
  getIngredientWord,
} from "@/lib/formatters";
import RecommendationScore from "./RecommendationScore";
import type { PlannedHomeMeal } from "@/lib/types";

interface FeaturedRecipeProps {
  recipe: PlannedHomeMeal;
  isLiked: boolean | null;
  isTogglingPlan: boolean;
  onReplace: () => Promise<void> | void;
  onTogglePlan: () => void;
}

export default function FeaturedRecipe({
  recipe,
  isLiked,
  isTogglingPlan,
  onReplace,
  onTogglePlan,
}: FeaturedRecipeProps) {
  const controls = useAnimation();
  const [isAnimating, setIsAnimating] = useState(false);
  const [enableDrag, setEnableDrag] = useState(false);
  const latestRecipeIdRef = useRef(recipe.id);

  latestRecipeIdRef.current = recipe.id;

  const isCooked = recipe.status === "completed";
  const isPlanned = recipe.status === "planned";
  const canDismiss = recipe.status === "proposed" && !isAnimating;

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    setEnableDrag(mq.matches);
    const handler = (e: MediaQueryListEvent) => setEnableDrag(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    controls.set({ opacity: 0, scale: 0.96, y: 12, x: 0 });
    controls.start({
      opacity: 1,
      scale: 1,
      y: 0,
      x: 0,
      transition: { type: "spring", stiffness: 280, damping: 24 },
    });
  }, [recipe.id, controls]);

  const triggerDismiss = async (direction: 1 | -1) => {
    if (!canDismiss) return;
    setIsAnimating(true);
    const previousId = recipe.id;

    await controls.start({
      x: enableDrag ? direction * window.innerWidth : direction * 60,
      opacity: 0,
      transition: { duration: 0.22 },
    });

    try {
      await onReplace();
    } finally {
      setIsAnimating(false);
      if (latestRecipeIdRef.current === previousId) {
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
    if (info.offset.x < -100 || info.offset.x > 100) {
      await triggerDismiss(info.offset.x > 0 ? 1 : -1);
    } else {
      controls.start({
        x: 0,
        opacity: 1,
        transition: { type: "spring", stiffness: 300, damping: 25 },
      });
    }
  };

  const recipeHref = `/recipes/${recipe.id}?meal_id=${recipe.meal_id}&date=${encodeURIComponent(
    recipe.target_date
  )}`;

  return (
    <div className="flex flex-col items-center overflow-visible">
      <motion.div
        drag={canDismiss && enableDrag ? "x" : false}
        dragConstraints={{ left: 0, right: 0 }}
        onDragEnd={handleDragEnd}
        animate={controls}
        className={`w-full rounded-[2rem] p-5 sm:p-6 md:p-8 shadow-sm relative ${
          isCooked
            ? "bg-[#DCE6D0]"
            : canDismiss
              ? "bg-[#F4CBB3] cursor-grab active:cursor-grabbing md:cursor-default md:active:cursor-default"
              : "bg-[#F4CBB3]"
        }`}
      >
        <div className="flex justify-between items-center gap-2 text-sm font-semibold mb-4 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            {isCooked ? (
              <div className="flex items-center gap-1.5 text-[#52733B]">
                <CheckCircle2 size={18} strokeWidth={2.5} />
                <span className="tracking-wide">UGOTOWANE</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-[#C24B36]">
                {isToday(recipe.target_date) && <Sun size={18} strokeWidth={2.5} />}
                <span className="tracking-wide">
                  {isToday(recipe.target_date) ? "DZIŚ" : "PROPOZYCJA"}
                </span>
              </div>
            )}
          </div>
          <span className="text-[#6C5D53] font-medium text-xs tracking-wider uppercase truncate text-right">
            {formatFullDate(recipe.target_date)}
          </span>
        </div>

        <h2 className="font-nunito text-3xl md:text-4xl font-extrabold text-[#2D2623] leading-tight mb-5 break-words">
          {recipe.name}
        </h2>

        <div className="mb-6">
          <h3
            className={`text-[11px] font-bold tracking-widest uppercase mb-1.5 ${
              isCooked ? "text-[#52733B]" : "text-[#C24B36]"
            }`}
          >
            Składniki
          </h3>
          <p className="text-[#4A423D] text-sm md:text-[0.95rem] leading-relaxed mb-4 max-w-xl">
            {formatIngredientsSummary(recipe.ingredients)}
          </p>

          {isCooked ? (
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                <Check size={14} className="text-[#52733B]" strokeWidth={3} />
              </div>
              <span className="text-sm font-medium text-[#3F572E] leading-snug">
                {isLiked === true
                  ? "Ugotowane · Oceniono jako pyszne"
                  : isLiked === false
                    ? "Ugotowane · Nie Twoje smaki"
                    : "Dzisiejszy posiłek gotowy"}
              </span>
            </div>
          ) : recipe.missing_ingredients_count === 0 ? (
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                <Check size={14} className="text-[#C24B36]" strokeWidth={3} />
              </div>
              <span className="text-sm font-medium text-[#4A423D]">Komplet składników</span>
            </div>
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                <AlertCircle size={14} className="text-amber-600" strokeWidth={2.5} />
              </div>
              <span className="text-sm font-medium text-amber-800">
                Brakuje: {recipe.missing_ingredients_count}{" "}
                {getIngredientWord(recipe.missing_ingredients_count)}
              </span>
            </div>
          )}
        </div>

        {!isCooked && <RecommendationScore recipe={recipe} />}

        <div className={`h-[1px] w-full mb-5 ${isCooked ? "bg-black/10" : "bg-[#E3B8A0]"}`} />

        <div className="flex flex-wrap gap-2.5" onPointerDown={(e) => e.stopPropagation()}>
          <Link
            href={recipeHref}
            className={`flex-1 md:flex-none md:px-7 rounded-2xl py-3.5 px-3 flex items-center justify-center gap-1.5 font-semibold text-sm shadow-sm active:scale-95 transition-transform ${
              isCooked
                ? "bg-[#52733B] hover:bg-[#466332] text-white"
                : "bg-[#C24B36] hover:bg-[#AD402D] text-white"
            }`}
          >
            {isCooked ? "Zobacz przepis" : "Przejdź do przepisu"}{" "}
            <ArrowUpRight size={17} strokeWidth={2.5} />
          </Link>

          {!isCooked && (
            <>
              <button
                type="button"
                disabled={isTogglingPlan}
                onClick={onTogglePlan}
                title={
                  isPlanned
                    ? "Odplanuj (usuń z listy zakupów i odblokuj zmianę)"
                    : "Zaplanuj (dodaj brakujące do listy zakupów)"
                }
                aria-label={isPlanned ? "Odplanuj posiłek" : "Zaplanuj posiłek"}
                className={`h-[52px] rounded-2xl flex items-center justify-center gap-2 text-sm font-semibold shadow-sm active:scale-95 transition-all disabled:opacity-60 ${
                  isPlanned
                    ? "px-4 bg-[#52733B] hover:bg-[#466332] text-white"
                    : "w-[52px] md:w-auto md:px-4 bg-white hover:bg-[#FDFBF7] text-[#52733B]"
                }`}
              >
                {isTogglingPlan ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : isPlanned ? (
                  <CalendarCheck2 size={19} strokeWidth={2.4} />
                ) : (
                  <CalendarPlus size={19} strokeWidth={2.4} />
                )}
                <span className={isPlanned ? "inline" : "hidden md:inline"}>
                  {isPlanned ? "Odplanuj" : "Zaplanuj"}
                </span>
              </button>

              {!isPlanned && (
                <button
                  type="button"
                  onClick={() => triggerDismiss(-1)}
                  title="Wylosuj inny przepis"
                  aria-label="Wylosuj inny przepis"
                  className="w-[52px] md:w-auto md:px-4 h-[52px] bg-white hover:bg-[#FDFBF7] rounded-2xl flex items-center justify-center gap-2 text-[#C24B36] text-sm font-semibold shadow-sm active:scale-95 transition-all"
                >
                  <Shuffle size={18} strokeWidth={2.5} />
                  <span className="hidden md:inline">Zmień</span>
                </button>
              )}
            </>
          )}
        </div>
      </motion.div>

      {canDismiss && (
        <div className="flex md:hidden items-center gap-2 mt-4 text-[#8C837C] text-xs font-medium">
          <ArrowLeftRight size={14} />
          <span>Przesuń kartę aby odrzucić danie.</span>
        </div>
      )}
    </div>
  );
}
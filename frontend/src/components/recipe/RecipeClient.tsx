"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import AppLayout from "@/components/layout/AppLayout";
import {
  ArrowLeft,
  Shuffle,
  CheckCircle,
  ThumbsUp,
  ThumbsDown,
  Loader2,
  AlertCircle,
  Check,
  Sun,
  CalendarPlus,
  CalendarCheck2,
  Users,
  Repeat2,
} from "lucide-react";
import {
  createPlannedMeal,
  deletePlannedMeal,
  reshuffleRecipePlannedMeal,
  updatePlannedMeal,
} from "@/lib/api";
import {
  formatFullDate,
  formatQuantityRange,
  getLocalIsoDate,
  getPortionWord,
  isToday,
} from "@/lib/formatters";
import { getMealRating, saveMealRating } from "@/lib/local-state";
import type {
  PlannedMeal,
  RecipeDetailWithStock,
  RecipeItemWithStock,
  UserProfile,
  UserSession,
} from "@/lib/types";
import { motion, AnimatePresence } from "framer-motion";

const TOAST_DURATION_MS = 4000;
const TOOLTIP_DELAY_MS = 400;

// In-memory history per meal_id so consecutive ZMIEŃ clicks skip previously rejected recipes
const reshuffleHistoryByMeal = new Map<number, number[]>();

interface ToastState {
  id: number;
  message: string;
  isError?: boolean;
  expiresAt: number;
}

type IngredientEntry =
  | { type: "single"; item: RecipeItemWithStock }
  | { type: "alternatives"; groupKey: string; items: RecipeItemWithStock[] };

function groupRecipeItems(items: RecipeItemWithStock[]): IngredientEntry[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = item.alternative_group.trim().toLowerCase();
    if (key) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  const emittedGroups = new Set<string>();
  const entries: IngredientEntry[] = [];

  for (const item of items) {
    const key = item.alternative_group.trim().toLowerCase();
    if (key && (counts.get(key) ?? 0) >= 2) {
      if (emittedGroups.has(key)) continue;
      emittedGroups.add(key);
      entries.push({
        type: "alternatives",
        groupKey: key,
        items: items.filter(
          (candidate) => candidate.alternative_group.trim().toLowerCase() === key
        ),
      });
    } else {
      entries.push({ type: "single", item });
    }
  }

  return entries;
}

function StockStatusIcon({ item }: { item: RecipeItemWithStock }) {
  const [showTooltip, setShowTooltip] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isMissing = item.stock_status === "missing" && !item.is_optional;
  const isAvailable = item.stock_status === "available";

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!isMissing && !isAvailable) {
    return (
      <span className="w-4 h-4 shrink-0 flex items-center justify-center text-[#8C837C] text-xs mt-0.5">
        •
      </span>
    );
  }

  const startHoverTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setShowTooltip(true);
    }, TOOLTIP_DELAY_MS);
  };

  const cancelHoverTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setShowTooltip(false);
  };

  return (
    <span
      className="relative inline-flex items-center justify-center shrink-0 mt-0.5"
      onMouseEnter={startHoverTimer}
      onMouseLeave={cancelHoverTimer}
    >
      <button
        type="button"
        onFocus={startHoverTimer}
        onBlur={cancelHoverTimer}
        onClick={() => setShowTooltip((prev) => !prev)}
        aria-label={
          isMissing
            ? "Brakuje w spiżarni — najedź, aby zobaczyć legendę symboli"
            : "Produkt w spiżarni — najedź, aby zobaczyć legendę symboli"
        }
        className="inline-flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C24B36]/40 cursor-help"
      >
        {isMissing ? (
          <AlertCircle size={16} className="text-amber-600" strokeWidth={2.5} />
        ) : (
          <Check size={16} className="text-[#8CA86E]" strokeWidth={3} />
        )}
      </button>

      <AnimatePresence>
        {showTooltip && (
          <motion.div
            role="tooltip"
            initial={{ opacity: 0, y: 4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none absolute bottom-full left-0 mb-2.5 w-60 rounded-xl bg-[#2D2623] text-white p-3 shadow-xl z-30 text-left"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#F4CBB3] mb-2">
              {isMissing ? "Brakuje w spiżarni" : "Masz w spiżarni"}
            </p>
            <div className="space-y-1.5 text-[11px] leading-snug text-white/90">
              <div className="flex items-start gap-2">
                <Check
                  size={13}
                  className="text-[#A9C988] shrink-0 mt-0.5"
                  strokeWidth={3}
                />
                <span>Produkt jest w spiżarni w potrzebnej ilości</span>
              </div>
              <div className="flex items-start gap-2">
                <AlertCircle
                  size={13}
                  className="text-amber-400 shrink-0 mt-0.5"
                  strokeWidth={2.5}
                />
                <span>Brakuje produktu w spiżarni lub jest go za mało</span>
              </div>
            </div>
            <span className="absolute -bottom-1 left-1.5 w-2.5 h-2.5 rotate-45 bg-[#2D2623]" />
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}

interface RecipeClientProps {
  initialRecipe: RecipeDetailWithStock;
  initialPlannedMeal: PlannedMeal | null;
  targetDate: string | null;
  isScheduledSlot: boolean;
  user: UserSession;
  profile: UserProfile;
}

export default function RecipeClient({
  initialRecipe,
  initialPlannedMeal,
  targetDate,
  isScheduledSlot,
  user,
  profile,
}: RecipeClientProps) {
  const pathname = usePathname();
  const router = useRouter();
  const recipe = initialRecipe;
  const [plannedMeal, setPlannedMeal] = useState<PlannedMeal | null>(initialPlannedMeal);
  const [isShuffling, setIsShuffling] = useState(false);
  const [isTogglingPlan, setIsTogglingPlan] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // TEMPORARY: Only like/dislike rating stays in localStorage until Django adds RecipeRating API
  const [isLiked, setIsLiked] = useState<boolean | null>(null);
  const [showFeedbackScreen, setShowFeedbackScreen] = useState(false);

  const userInitial = user?.first_name ? user.first_name.charAt(0) : "U";
  const effectiveDate = plannedMeal?.planned_for || targetDate;
  const isScheduledToday = Boolean(isScheduledSlot && effectiveDate && isToday(effectiveDate));
  const isCooked = plannedMeal?.status === "completed";
  const isPlanned = plannedMeal?.status === "planned";
  const canCook = Boolean(plannedMeal && isScheduledToday && !isCooked);
  const canReshuffle = Boolean(
    isScheduledSlot && plannedMeal && plannedMeal.status === "proposed"
  );
  const hasMissingIngredients = recipe.items.some(
    (item) => item.stock_status === "missing" && !item.is_optional
  );

  const groupedIngredients = useMemo(
    () => groupRecipeItems(recipe.items),
    [recipe.items]
  );

  // Reset feedback screen & toast only on actual route navigation
  useEffect(() => {
    setShowFeedbackScreen(false);
    setToast(null);
    return () => {
      setShowFeedbackScreen(false);
      setToast(null);
    };
  }, [pathname, initialRecipe.id]);

  // Sync plannedMeal updates from server actions without flickering during an active reshuffle
  useEffect(() => {
    if (isShuffling) return;
    setPlannedMeal(initialPlannedMeal);
    setIsLiked(initialPlannedMeal ? getMealRating(initialPlannedMeal.id) : null);
  }, [initialPlannedMeal, isShuffling]);

  useEffect(() => {
    if (!toast) return;
    const remaining = toast.expiresAt - Date.now();
    if (remaining <= 0) {
      setToast(null);
      return;
    }
    const timer = setTimeout(() => setToast(null), remaining);
    return () => clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string, isError = false) => {
    setToast({
      id: Date.now(),
      message,
      isError,
      expiresAt: Date.now() + TOAST_DURATION_MS,
    });
  };

  const baseServings = recipe.base_servings || profile.household_size || 1;
  const scaleFactor = profile.household_size / baseServings;

  const handleReshuffle = async () => {
    if (!canReshuffle || !plannedMeal || !effectiveDate || isShuffling) return;
    setIsShuffling(true);

    const prevExcluded = reshuffleHistoryByMeal.get(plannedMeal.id) ?? [];
    const nextExcluded = Array.from(new Set([...prevExcluded, recipe.id]));

    const result = await reshuffleRecipePlannedMeal(
      plannedMeal.id,
      nextExcluded,
      [recipe.id],
      profile.household_size
    );

    if (!result.ok || !result.data) {
      setIsShuffling(false);
      showToast(result.error || "Nie udało się wylosować innego przepisu.", true);
      return;
    }

    const { recipeId, plannedMeal: updatedMeal } = result.data;
    reshuffleHistoryByMeal.set(
      plannedMeal.id,
      Array.from(new Set([...nextExcluded, recipeId])).slice(-30)
    );

    if (recipeId === recipe.id) {
      setPlannedMeal(updatedMeal);
      setIsShuffling(false);
      return;
    }

    router.replace(
      `/recipes/${recipeId}?meal_id=${updatedMeal.id}&date=${encodeURIComponent(
        updatedMeal.planned_for
      )}`
    );
  };

  const handleTogglePlan = async () => {
    if (isTogglingPlan || isCooked) return;
    setIsTogglingPlan(true);

    try {
      if (isPlanned && plannedMeal) {
        if (isScheduledSlot) {
          const res = await updatePlannedMeal(plannedMeal.id, { status: "proposed" });
          if (res.ok && res.data) {
            setPlannedMeal(res.data);
            showToast(
              hasMissingIngredients
                ? "Odplanowano. Usunięto z listy zakupów."
                : "Odplanowano."
            );
          } else {
            showToast(res.error || "Nie udało się odplanować posiłku.", true);
          }
        } else {
          const res = await deletePlannedMeal(plannedMeal.id);
          if (res.ok) {
            setPlannedMeal(null);
            showToast(
              hasMissingIngredients
                ? "Odplanowano. Usunięto z listy zakupów."
                : "Odplanowano."
            );
          } else {
            showToast(res.error || "Nie udało się odplanować posiłku.", true);
          }
        }
        return;
      }

      if (plannedMeal) {
        const res = await updatePlannedMeal(plannedMeal.id, {
          status: "planned",
          servings: profile.household_size,
        });
        if (res.ok && res.data) {
          setPlannedMeal(res.data);
          showToast(
            hasMissingIngredients
              ? "Zaplanowano. Brakujące dodano do listy zakupów."
              : "Zaplanowano."
          );
        } else {
          showToast(res.error || "Nie udało się zaplanować posiłku.", true);
        }
      } else {
        const res = await createPlannedMeal({
          recipe_id: recipe.id,
          servings: profile.household_size,
          planned_for: effectiveDate || getLocalIsoDate(0),
          status: "planned",
        });
        if (res.ok && res.data) {
          setPlannedMeal(res.data);
          showToast(
            hasMissingIngredients
              ? "Zaplanowano. Brakujące dodano do listy zakupów."
              : "Zaplanowano."
          );
        } else {
          showToast(res.error || "Nie udało się zaplanować posiłku.", true);
        }
      }
    } finally {
      setIsTogglingPlan(false);
    }
  };

  const handleFinishCooking = async () => {
    if (!canCook || !plannedMeal || isCompleting) return;
    setIsCompleting(true);
    try {
      const res = await updatePlannedMeal(plannedMeal.id, { status: "completed" });
      if (!res.ok || !res.data) {
        showToast(res.error || "Nie udało się zapisać ukończenia posiłku.", true);
        return;
      }
      setPlannedMeal(res.data);
      setIsLiked(getMealRating(res.data.id));
      setShowFeedbackScreen(true);
    } finally {
      setIsCompleting(false);
    }
  };

  const handleFeedback = (liked: boolean) => {
    if (!plannedMeal || !isCooked || isLiked !== null) return;
    saveMealRating(plannedMeal.id, liked);
    setIsLiked(liked);
  };

  const renderIngredientRow = (ing: RecipeItemWithStock, showAltLabel: boolean) => {
    const subParts = [
      ing.group,
      showAltLabel && ing.alternative_group && `zamiennik: ${ing.alternative_group}`,
    ].filter(Boolean);

    return (
      <div className="flex justify-between items-start gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <StockStatusIcon item={ing} />
          <div className="min-w-0">
            <span
              className={`font-bold text-sm block ${
                ing.stock_status === "missing" && !ing.is_optional
                  ? "text-amber-800"
                  : "text-[#4A423D]"
              }`}
            >
              {ing.ingredient}
              {ing.is_optional && (
                <span className="font-normal text-xs text-[#8C837C]"> (opcjonalnie)</span>
              )}
            </span>
            {subParts.length > 0 && (
              <span className="text-[11px] text-[#8C837C] block">
                {subParts.join(" · ")}
              </span>
            )}
          </div>
        </div>
        <span className="text-[#8C837C] text-sm font-medium shrink-0 text-right">
          {formatQuantityRange(
            ing.amount,
            ing.amount_max,
            ing.unit,
            profile.measurement_system,
            scaleFactor,
            ing.quantity_note
          )}
        </span>
      </div>
    );
  };

  const actionControls = (
    <div className="space-y-3">
      {!isCooked && (
        <button
          type="button"
          disabled={isTogglingPlan}
          onClick={handleTogglePlan}
          className={`w-full rounded-2xl py-3.5 px-4 flex items-center justify-center gap-2 font-semibold text-sm shadow-xs active:scale-95 transition-all disabled:opacity-60 ${
            isPlanned
              ? "bg-[#52733B] hover:bg-[#466332] text-white"
              : "bg-white hover:bg-[#FCF8F3] border border-[#F2ECE4] text-[#2D2623]"
          }`}
        >
          {isTogglingPlan ? (
            <Loader2 size={18} className="animate-spin" />
          ) : isPlanned ? (
            <CalendarCheck2 size={18} strokeWidth={2.4} />
          ) : (
            <CalendarPlus size={18} className="text-[#52733B]" strokeWidth={2.4} />
          )}
          {isPlanned
            ? hasMissingIngredients
              ? "Odplanuj (usuń z listy zakupów)"
              : "Odplanuj"
            : hasMissingIngredients
              ? "Zaplanuj (dodaj brakujące do zakupów)"
              : "Zaplanuj"}
        </button>
      )}

      {isScheduledSlot && (
        <>
          {isCooked ? (
            <div className="bg-[#DCE6D0] rounded-[1.5rem] p-5 flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0">
                  <CheckCircle size={20} className="text-[#52733B]" strokeWidth={2.5} />
                </div>
                <div>
                  <p className="font-nunito font-extrabold text-[#2D2623]">Danie ugotowane</p>
                  <p className="text-xs font-medium text-[#3F572E]">
                    {isLiked === true
                      ? "Twoja ocena: Pyszne!"
                      : isLiked === false
                        ? "Twoja ocena: Nie moje smaki"
                        : "Jak Ci smakowało? Możesz jeszcze wystawić ocenę."}
                  </p>
                </div>
              </div>

              {isLiked === null && (
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => handleFeedback(true)}
                    className="flex-1 bg-white hover:bg-[#FDFBF7] text-[#52733B] rounded-xl py-3 flex items-center justify-center gap-2 font-bold text-xs shadow-xs active:scale-95 transition-transform"
                  >
                    <ThumbsUp size={15} strokeWidth={2.5} /> Pyszne!
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFeedback(false)}
                    className="flex-1 bg-white hover:bg-[#FDFBF7] text-[#C24B36] rounded-xl py-3 flex items-center justify-center gap-2 font-bold text-xs shadow-xs active:scale-95 transition-transform"
                  >
                    <ThumbsDown size={15} strokeWidth={2.5} /> Nie moje smaki
                  </button>
                </div>
              )}
            </div>
          ) : canCook ? (
            <button
              type="button"
              disabled={isCompleting}
              onClick={handleFinishCooking}
              className="w-full bg-[#C24B36] hover:bg-[#AD402D] text-white rounded-2xl py-4 px-4 flex items-center justify-center gap-2 font-semibold shadow-sm active:scale-95 transition-all disabled:opacity-60"
            >
              {isCompleting ? (
                <Loader2 size={20} className="animate-spin" />
              ) : (
                <CheckCircle size={20} strokeWidth={2.5} />
              )}
              Zakończ gotowanie
            </button>
          ) : null}
        </>
      )}
    </div>
  );

  return (
    <>
      <AppLayout userInitial={userInitial} showBottomNav={false} showDesktopNav={true}>
        {/* Back button: only shown on mobile, or on all viewports when on feedback screen */}
        {showFeedbackScreen ? (
          <div className="flex items-center mb-6">
            <button
              type="button"
              onClick={() => setShowFeedbackScreen(false)}
              className="flex items-center gap-2 text-[#8C837C] font-bold text-sm hover:text-[#C24B36] active:scale-95 transition-all cursor-pointer"
            >
              <ArrowLeft size={18} strokeWidth={2.5} /> Wróć do przepisu
            </button>
          </div>
        ) : (
          <div className="flex md:hidden items-center mb-5">
            <Link
              href={isScheduledSlot ? "/" : "/recipes"}
              className="flex items-center gap-2 text-[#8C837C] font-bold text-sm hover:text-[#C24B36] active:scale-95 transition-all"
            >
              <ArrowLeft size={18} strokeWidth={2.5} /> Wróć
            </Link>
          </div>
        )}

        <AnimatePresence mode="wait">
          {showFeedbackScreen ? (
            <motion.div
              key="feedback"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-lg mx-auto bg-white/90 md:border md:border-[#F2ECE4] md:rounded-[2rem] md:p-10 md:shadow-sm flex flex-col items-center justify-center py-12 text-center"
            >
              <div className="w-20 h-20 bg-[#DCE6D0] rounded-full flex items-center justify-center mb-6">
                <CheckCircle size={40} className="text-[#6B8E4E]" strokeWidth={2} />
              </div>

              <h1 className="font-nunito text-3xl font-extrabold text-[#2D2623] mb-2">
                Świetna robota!
              </h1>

              {isLiked === null ? (
                <>
                  <p className="text-[#8C837C] mb-10">
                    Jak Ci smakowało danie{" "}
                    <span className="font-semibold text-[#4A423D]">{recipe.name}</span>?
                  </p>

                  <div className="flex gap-4 w-full">
                    <button
                      type="button"
                      onClick={() => handleFeedback(true)}
                      className="flex-1 bg-[#FDFBF7] border-2 border-[#E5DFD6] hover:border-[#8CA86E] rounded-2xl p-6 flex flex-col items-center gap-3 active:scale-95 transition-all"
                    >
                      <div className="w-12 h-12 rounded-full bg-[#DCE6D0] flex items-center justify-center">
                        <ThumbsUp size={24} className="text-[#6B8E4E]" />
                      </div>
                      <span className="font-bold text-[#4A423D] text-sm">Pyszne!</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleFeedback(false)}
                      className="flex-1 bg-[#FDFBF7] border-2 border-[#E5DFD6] hover:border-[#C24B36] rounded-2xl p-6 flex flex-col items-center gap-3 active:scale-95 transition-all"
                    >
                      <div className="w-12 h-12 rounded-full bg-[#FDE4D8] flex items-center justify-center">
                        <ThumbsDown size={24} className="text-[#C24B36]" />
                      </div>
                      <span className="font-bold text-[#4A423D] text-sm">Nie moje smaki</span>
                    </button>
                  </div>
                </>
              ) : (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="mt-4 flex flex-col items-center"
                >
                  <p className="text-[#6B8E4E] font-bold mb-8">
                    {isLiked
                      ? "Super! Będziemy częściej proponować podobne dania."
                      : "Zapisano! Uwzględnimy to przy kolejnych propozycjach."}
                  </p>
                  <Link
                    href="/"
                    onClick={() => setShowFeedbackScreen(false)}
                    className="bg-[#C24B36] hover:bg-[#AD402D] text-white font-bold rounded-xl px-8 py-4 shadow-sm active:scale-95 transition-all"
                  >
                    Wróć do menu
                  </Link>
                </motion.div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key={recipe.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className={`transition-opacity duration-300 ${
                isShuffling ? "opacity-40 pointer-events-none" : "opacity-100"
              }`}
            >
              {/* Title, Inline ZMIEŃ Button & Badges */}
              <div className="mb-6 md:mb-8">
                {effectiveDate && (
                  <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-[#8C837C] mb-2">
                    {isToday(effectiveDate) && (
                      <Sun size={14} className="text-[#C24B36]" strokeWidth={2.5} />
                    )}
                    <span>{formatFullDate(effectiveDate)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-4 mb-3">
                  <h1 className="font-nunito text-[2.1rem] md:text-[2.6rem] leading-tight font-extrabold text-[#2D2623] tracking-tight">
                    {recipe.name}
                  </h1>

                  {canReshuffle && (
                    <button
                      type="button"
                      onClick={handleReshuffle}
                      disabled={isShuffling}
                      className="shrink-0 bg-white hover:bg-[#FCF8F3] border border-[#F2ECE4] text-[#C24B36] rounded-full px-4 py-2 flex items-center gap-2 font-bold text-xs shadow-xs active:scale-95 transition-all disabled:opacity-60"
                    >
                      {isShuffling ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Shuffle size={14} strokeWidth={2.5} />
                      )}
                      ZMIEŃ
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {recipe.category && (
                    <span className="bg-[#F3EBE1] text-[#6C5D53] px-3 py-1 rounded-lg text-xs font-bold">
                      {recipe.category}
                    </span>
                  )}
                  <span className="bg-[#E2F0F9] text-[#4A728A] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5">
                    <Users size={13} strokeWidth={2.5} />
                    Przeliczono na {profile.household_size}{" "}
                    {getPortionWord(profile.household_size)}
                  </span>
                </div>
              </div>

              {/* 2-Column Cookbook Spread on Desktop */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                {/* Left Sticky Column: Ingredients + Desktop Action Controls */}
                <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
                  <div className="bg-white border border-[#F2ECE4] rounded-[1.5rem] p-6 shadow-xs">
                    <h3 className="text-[#C24B36] text-xs font-bold tracking-widest uppercase mb-4">
                      Składniki
                    </h3>
                    {groupedIngredients.length === 0 ? (
                      <p className="text-sm text-[#8C837C]">
                        Brak listy składników dla tego przepisu.
                      </p>
                    ) : (
                      <ul className="space-y-3">
                        {groupedIngredients.map((entry) => {
                          if (entry.type === "single") {
                            return (
                              <li
                                key={entry.item.id}
                                className="border-b border-[#F9F6F0] pb-2.5 last:border-0 last:pb-0"
                              >
                                {renderIngredientRow(entry.item, true)}
                              </li>
                            );
                          }

                          const hasAnyInStock = entry.items.some(
                            (opt) => opt.stock_status === "available"
                          );

                          return (
                            <li
                              key={`alt-${entry.groupKey}`}
                              className="border-b border-[#F9F6F0] pb-3 last:border-0 last:pb-0"
                            >
                              <div className="rounded-2xl bg-[#FDFBF7] border border-[#EFE6DC] p-3.5">
                                <div className="flex items-center justify-between gap-2 mb-2.5">
                                  <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#A65B3E]">
                                    <Repeat2 size={12} strokeWidth={2.5} />
                                    Zamienniki (wybierz jeden)
                                  </span>
                                  {hasAnyInStock && (
                                    <span className="text-[10px] font-bold text-[#3F572E] bg-[#DCE6D0] px-2 py-0.5 rounded-full">
                                      Masz zamiennik
                                    </span>
                                  )}
                                </div>

                                <div>
                                  {entry.items.map((opt, idx) => (
                                    <div key={opt.id}>
                                      {idx > 0 && (
                                        <div className="flex items-center gap-2 my-2">
                                          <div className="h-px flex-1 bg-[#EAE0D5]" />
                                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#A65B3E] bg-[#FDE4D8]/80 px-2 py-0.5 rounded-full">
                                            lub
                                          </span>
                                          <div className="h-px flex-1 bg-[#EAE0D5]" />
                                        </div>
                                      )}
                                      {renderIngredientRow(opt, false)}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Desktop Actions pinned below ingredients */}
                  <div className="hidden lg:block">{actionControls}</div>
                </div>

                {/* Right Column: Numbered Preparation Steps */}
                <div className="lg:col-span-7">
                  <div className="lg:bg-white lg:border lg:border-[#F2ECE4] lg:rounded-[1.5rem] lg:p-8 lg:shadow-xs">
                    <h3 className="text-[#C24B36] text-xs font-bold tracking-widest uppercase mb-5 ml-2 lg:ml-0">
                      Przygotowanie
                    </h3>
                    {recipe.steps.length === 0 ? (
                      <p className="text-sm text-[#8C837C] ml-2 lg:ml-0">
                        Brak instrukcji przygotowania.
                      </p>
                    ) : (
                      <div className="space-y-5">
                        {recipe.steps.map((step, index) => (
                          <div key={index} className="flex gap-4">
                            <div className="flex-none w-8 h-8 rounded-full bg-[#F4CBB3] text-[#C24B36] font-bold flex items-center justify-center text-sm shadow-xs mt-0.5">
                              {index + 1}
                            </div>
                            <p className="text-[#4A423D] leading-relaxed text-[0.96rem] pt-1 max-w-prose">
                              {step}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Mobile/Tablet Actions at the bottom */}
                  <div className="mt-8 lg:hidden">{actionControls}</div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </AppLayout>

      {/* TOAST */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            className={`fixed bottom-5 md:bottom-6 left-4 right-4 md:left-auto md:right-6 md:w-[360px] px-4 py-3.5 rounded-2xl shadow-xl z-50 ${
              toast.isError ? "bg-[#9E2A2B] text-white" : "bg-[#2D2623] text-white"
            }`}
          >
            <span className="text-sm font-medium leading-snug">{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
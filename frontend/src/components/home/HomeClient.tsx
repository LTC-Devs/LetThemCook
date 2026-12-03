"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import AppLayout from "@/components/layout/AppLayout";
import FeaturedRecipe from "@/components/home/FeaturedRecipe";
import UpcomingMenu from "@/components/home/UpcomingMenu";
import { Refrigerator, Search } from "lucide-react";
import {
  loadOrSeedHomeMealPlan,
  reshuffleHomeSlot,
  updatePlannedMeal,
} from "@/lib/api";
import { getLocalIsoDate } from "@/lib/formatters";
import { getMealRating } from "@/lib/local-state";
import type { PlannedHomeMeal, UserSession } from "@/lib/types";

const PALETTE = [
  "bg-[#DCE6D0]",
  "bg-[#EAE3F2]",
  "bg-[#F3EBE1]",
  "bg-[#FDE4D8]",
  "bg-[#E2F0F9]",
  "bg-[#F4E3D0]",
];

const TOAST_DURATION_MS = 4000;

const getUniqueRandomColor = (excludeColors: string[]) => {
  const available = PALETTE.filter((c) => !excludeColors.includes(c));
  const pool = available.length > 0 ? available : PALETTE;
  return pool[Math.floor(Math.random() * pool.length)];
};

interface ToastState {
  id: number;
  message: string;
  undoAction?: () => void;
  expiresAt: number;
}

interface HomeClientProps {
  user: UserSession;
  initialSlots: PlannedHomeMeal[] | null;
  hasPantryStock: boolean;
  householdSize: number;
}

export default function HomeClient({
  user,
  initialSlots,
  hasPantryStock,
  householdSize,
}: HomeClientProps) {
  const pathname = usePathname();
  const [slots, setSlots] = useState<PlannedHomeMeal[]>(initialSlots ?? []);
  const [isLoadingSlots, setIsLoadingSlots] = useState(initialSlots === null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [todayLiked, setTodayLiked] = useState<boolean | null>(null);
  const [rejectedIds, setRejectedIds] = useState<number[]>([]);
  const [togglingMealId, setTogglingMealId] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Always start at the top when returning to the homepage
  useEffect(() => {
    window.scrollTo(0, 0);
    const frame = requestAnimationFrame(() => window.scrollTo(0, 0));
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  // Sync SSR slots (preserving card colors on revalidation) or seed missing days in PostgreSQL
  useEffect(() => {
    if (initialSlots !== null) {
      setSlots((prev) => {
        if (prev.length === 0) return initialSlots;
        const colorByMealId = new Map(prev.map((s) => [s.meal_id, s.bgColor]));
        return initialSlots.map((slot, index) => ({
          ...slot,
          bgColor:
            index === 0
              ? undefined
              : (colorByMealId.get(slot.meal_id) ?? slot.bgColor),
        }));
      });
      setIsLoadingSlots(false);
      return;
    }

    let cancelled = false;
    const dates = [getLocalIsoDate(0), getLocalIsoDate(1), getLocalIsoDate(2)];

    setIsLoadingSlots(true);
    setLoadError(null);

    loadOrSeedHomeMealPlan(dates, householdSize)
      .then((seeded) => {
        if (!cancelled) setSlots(seeded);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("Nie udało się pobrać planu posiłków z serwera.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialSlots, householdSize]);

  // Load locally stored like/dislike rating for today's meal (until RecipeRating API exists)
  const todayMealId = slots[0]?.meal_id ?? null;
  useEffect(() => {
    if (todayMealId === null) {
      setTodayLiked(null);
      return;
    }
    setTodayLiked(getMealRating(todayMealId));
  }, [todayMealId, pathname]);

  useEffect(() => {
    return () => {
      setToast(null);
    };
  }, [pathname]);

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

  const showToast = (message: string, undoAction?: () => void) => {
    setToast({
      id: Date.now(),
      message,
      undoAction,
      expiresAt: Date.now() + TOAST_DURATION_MS,
    });
  };

  const handleReplaceSlot = async (targetDate: string) => {
    const target = slots.find((s) => s.target_date === targetDate);
    if (!target) return;

    // Lock reshuffling on planned or completed meals
    if (target.status !== "proposed") return;

    const isTodaySlot = slots[0]?.target_date === targetDate;
    const previousSlots = [...slots];
    const nextRejected = Array.from(new Set([...rejectedIds, target.id]));
    const excludeIds = Array.from(
      new Set([...slots.map((s) => s.id), ...nextRejected])
    );
    const fallbackExcludeIds = slots.map((s) => s.id);

    const res = await reshuffleHomeSlot(
      target.meal_id,
      excludeIds,
      fallbackExcludeIds,
      householdSize
    );

    if (!res.ok || !res.data) {
      showToast(res.error || "Nie udało się pobrać nowej propozycji.");
      return;
    }

    setRejectedIds(nextRejected);

    const otherColors = slots
      .filter((s) => s.target_date !== targetDate && s.bgColor)
      .map((s) => s.bgColor as string);
    const newColor = isTodaySlot ? undefined : getUniqueRandomColor(otherColors);

    const updatedSlot: PlannedHomeMeal = {
      ...res.data,
      bgColor: newColor,
    };

    setSlots((prev) =>
      prev.map((meal) => (meal.target_date === targetDate ? updatedSlot : meal))
    );

    showToast(
      isTodaySlot ? "Zmieniono dzisiejszy przepis." : "Zmieniono danie w menu.",
      () => {
        setSlots(previousSlots);
        void updatePlannedMeal(target.meal_id, {
          recipe_id: target.id,
          servings: target.servings,
        });
      }
    );
  };

  const handleTogglePlan = async (meal: PlannedHomeMeal) => {
    if (meal.status === "completed" || togglingMealId === meal.meal_id) return;

    const nextStatus = meal.status === "planned" ? "proposed" : "planned";
    const hasMissing = meal.missing_ingredients_count > 0;
    setTogglingMealId(meal.meal_id);

    try {
      const result = await updatePlannedMeal(meal.meal_id, {
        status: nextStatus,
        servings: householdSize,
      });

      if (!result.ok || !result.data) {
        showToast(result.error || "Nie udało się zaktualizować planu.");
        return;
      }

      setSlots((prev) =>
        prev.map((s) =>
          s.meal_id === meal.meal_id
            ? {
                ...s,
                status: result.data!.status,
                servings: result.data!.servings,
              }
            : s
        )
      );

      if (nextStatus === "planned") {
        showToast(
          hasMissing
            ? "Zaplanowano. Brakujące dodano do listy zakupów."
            : "Zaplanowano."
        );
      } else {
        showToast(
          hasMissing
            ? "Odplanowano. Usunięto z listy zakupów."
            : "Odplanowano."
        );
      }
    } finally {
      setTogglingMealId(null);
    }
  };

  const userInitial = user?.first_name ? user.first_name.charAt(0) : "U";
  const todayRecipe = slots[0];
  const upcomingMeals = slots.slice(1);

  return (
    <>
      <AppLayout userInitial={userInitial}>
        {/* Top Row: Greeting + Desktop Cookbook CTA */}
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-6 md:mb-8">
          <div className="min-w-0">
            <h1 className="font-nunito text-[2.1rem] md:text-[2.5rem] leading-tight font-extrabold text-[#2D2623] tracking-tight break-words">
              Hej {user?.first_name || "Gościu"}, co gotujemy?
            </h1>
            <p className="hidden md:block text-sm text-[#8C837C] mt-1">
              Dzisiejsza propozycja i plan na najbliższe dni dopasowane do Twojej spiżarni.
            </p>
          </div>

          <Link
            href="/recipes"
            className="hidden md:inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-[#FCF8F3] text-[#C24B36] font-semibold text-sm border border-[#F2ECE4] shadow-xs active:scale-95 transition-all shrink-0"
          >
            <Search size={17} strokeWidth={2.5} />
            Szukaj przepisów w książce
          </Link>
        </div>

        {/* Desktop 2-column Bento Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left: Featured Today Recipe */}
          <div className="lg:col-span-7 space-y-5 min-w-0">
            {!hasPantryStock && (
              <Link
                href="/pantry"
                className="flex lg:hidden items-center gap-3 rounded-2xl bg-[#FCF8F3] border border-[#F2ECE4] p-4 shadow-sm active:scale-[0.99] transition-transform"
              >
                <div className="w-10 h-10 rounded-xl bg-[#F4CBB3]/50 text-[#C24B36] flex items-center justify-center shrink-0">
                  <Refrigerator size={20} strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <p className="font-nunito font-bold text-sm text-[#2D2623]">
                    Twoja spiżarnia jest pusta
                  </p>
                  <p className="text-xs text-[#8C837C]">
                    Dodaj posiadane produkty, aby dopasować przepisy do zapasów.
                  </p>
                </div>
              </Link>
            )}

            {isLoadingSlots ? (
              <div className="w-full bg-white/80 border border-[#F2ECE4] rounded-[2rem] p-6 md:p-8 space-y-5 animate-pulse">
                <div className="flex justify-between">
                  <div className="h-4 w-20 rounded-md bg-[#EFE8DF]" />
                  <div className="h-4 w-36 rounded-md bg-[#F5EFE8]" />
                </div>
                <div className="h-9 w-3/4 rounded-xl bg-[#EFE8DF]" />
                <div className="space-y-2.5 pt-2">
                  <div className="h-3.5 w-full rounded-md bg-[#F5EFE8]" />
                  <div className="h-3.5 w-5/6 rounded-md bg-[#F5EFE8]" />
                </div>
                <div className="h-12 w-full md:w-64 rounded-2xl bg-[#EFE8DF] mt-6" />
              </div>
            ) : loadError ? (
              <div className="bg-white border border-red-100 rounded-[2rem] p-8 text-center shadow-sm">
                <p className="font-nunito font-bold text-red-700 mb-1">
                  {loadError}
                </p>
                <p className="text-xs text-[#8C837C]">
                  Spróbuj odświeżyć stronę za chwilę.
                </p>
              </div>
            ) : todayRecipe ? (
              <FeaturedRecipe
                recipe={todayRecipe}
                isLiked={todayLiked}
                isTogglingPlan={togglingMealId === todayRecipe.meal_id}
                onReplace={() => handleReplaceSlot(todayRecipe.target_date)}
                onTogglePlan={() => handleTogglePlan(todayRecipe)}
              />
            ) : (
              <div className="bg-white border border-[#F2ECE4] rounded-[2rem] p-8 text-center shadow-sm">
                <p className="font-nunito font-bold text-[#2D2623] mb-1">
                  Brak dostępnych rekomendacji
                </p>
                <p className="text-xs text-[#8C837C]">
                  Sprawdź blokowane składniki w profilu lub zajrzyj do książki przepisów.
                </p>
              </div>
            )}
          </div>

          {/* Right: Upcoming Menu + Desktop Empty Pantry Card */}
          <div className="lg:col-span-5 space-y-5 min-w-0">
            {isLoadingSlots ? (
              <div className="mt-8 lg:mt-0 space-y-4 animate-pulse">
                <div className="h-7 w-44 rounded-lg bg-[#EFE8DF]" />
                {[1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-28 rounded-[1.5rem] bg-white/80 border border-[#F2ECE4] p-4 flex items-center gap-4"
                  >
                    <div className="w-12 h-14 rounded-xl bg-[#EFE8DF] shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-3/4 rounded-md bg-[#EFE8DF]" />
                      <div className="h-3 w-1/2 rounded-md bg-[#F5EFE8]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <UpcomingMenu
                meals={upcomingMeals}
                togglingMealId={togglingMealId}
                onReplace={handleReplaceSlot}
                onTogglePlan={handleTogglePlan}
              />
            )}

            {!hasPantryStock && (
              <Link
                href="/pantry"
                className="hidden lg:flex items-center gap-3.5 rounded-2xl bg-white hover:bg-[#FCF8F3] border border-[#F2ECE4] p-5 shadow-xs transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-[#F4CBB3]/50 text-[#C24B36] flex items-center justify-center shrink-0">
                  <Refrigerator size={21} strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <p className="font-nunito font-bold text-sm text-[#2D2623]">
                    Twoja spiżarnia jest pusta
                  </p>
                  <p className="text-xs text-[#8C837C] mt-0.5 leading-relaxed">
                    Dodaj posiadane produkty, aby rekomendacje uwzględniały Twoje zapasy.
                  </p>
                </div>
              </Link>
            )}
          </div>
        </div>

        {/* Mobile-only bottom search CTA */}
        <Link
          href="/recipes"
          className="md:hidden w-full mt-5 flex items-center justify-center gap-2 py-4 rounded-2xl bg-[#FCF8F3] text-[#C24B36] font-semibold text-sm border border-[#F4EBE1] active:scale-95 transition-transform"
        >
          <Search size={18} strokeWidth={2.5} />
          Szukaj przepisów w książce
        </Link>
      </AppLayout>

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            className="fixed bottom-[84px] md:bottom-6 left-4 right-4 md:left-auto md:right-6 md:w-[360px] bg-[#2D2623] text-white px-4 py-3.5 rounded-2xl shadow-xl flex justify-between items-center gap-3 z-50"
          >
            <span className="text-sm font-medium leading-snug">
              {toast.message}
            </span>
            {toast.undoAction && (
              <button
                type="button"
                onClick={() => {
                  toast.undoAction?.();
                  setToast(null);
                }}
                className="text-[#F4CBB3] font-bold text-sm uppercase tracking-wide px-2 py-1 active:scale-95 shrink-0"
              >
                Cofnij
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
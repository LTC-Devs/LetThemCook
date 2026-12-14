"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AppLayout from "@/components/layout/AppLayout";
import {
  ArrowUpRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import type { RecipeListResponse, UserSession } from "@/lib/types";

const MEAL_TYPE_OPTIONS = [
  { value: "", label: "Wszystkie" },
  { value: "breakfast", label: "Śniadanie" },
  { value: "dinner", label: "Obiad" },
  { value: "dessert", label: "Deser" },
  { value: "other", label: "Inne" },
] as const;

const ALPHABET_LETTERS = [
  "A", "B", "C", "Ć", "D", "E", "F", "G", "H", "I", "J", "K", "L", "Ł",
  "M", "N", "O", "Ó", "P", "R", "S", "Ś", "T", "U", "W", "Z", "Ź", "Ż",
] as const;

const BLOCKED_PAGE_KEYS = new Set(["e", "E", "+", "-", ".", ","]);

interface RecipesClientProps {
  user: UserSession;
  initialQuery: string;
  selectedMealType: string;
  selectedLetter: string;
  data: RecipeListResponse;
}

export default function RecipesClient({
  user,
  initialQuery,
  selectedMealType,
  selectedLetter,
  data,
}: RecipesClientProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [pageInput, setPageInput] = useState(String(data.page));
  const userInitial = user?.first_name ? user.first_name.charAt(0) : "U";

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setPageInput(String(data.page));
  }, [data.page]);

  const navigate = (
    nextQuery: string,
    nextMealType: string,
    nextLetter: string,
    nextPage: number
  ) => {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    if (nextMealType.trim()) params.set("meal_type", nextMealType.trim());
    if (nextLetter.trim()) params.set("letter", nextLetter.trim());
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    router.push(qs ? `/recipes?${qs}` : "/recipes");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(query, selectedMealType, selectedLetter, 1);
  };

  const handleSelectMealType = (value: string) => {
    const next = value && selectedMealType === value ? "" : value;
    navigate(query, next, selectedLetter, 1);
  };

  const handleSelectLetter = (letter: string) => {
    const next = letter && selectedLetter === letter ? "" : letter;
    navigate(query, selectedMealType, next, 1);
  };

  const handlePageJump = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput.trim(), 10);
    if (!Number.isFinite(parsed)) {
      setPageInput(String(data.page));
      return;
    }
    const clamped = Math.max(1, Math.min(data.pages, parsed));
    setPageInput(String(clamped));
    if (clamped !== data.page) {
      navigate(initialQuery, selectedMealType, selectedLetter, clamped);
    }
  };

  const activeMealTypeLabel =
    MEAL_TYPE_OPTIONS.find((opt) => opt.value === selectedMealType)?.label ?? "";
  const hasActiveFilters = Boolean(
    initialQuery.trim() || selectedMealType || selectedLetter
  );
  const parsedPageInput = parseInt(pageInput.trim(), 10);
  const canJumpToTypedPage =
    Number.isFinite(parsedPageInput) &&
    parsedPageInput >= 1 &&
    parsedPageInput <= data.pages &&
    parsedPageInput !== data.page;

  return (
    <AppLayout userInitial={userInitial}>
      {/* Header + Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 mb-5">
        <div>
          <h1 className="font-nunito text-[2.1rem] md:text-[2.4rem] leading-tight font-extrabold text-[#2D2623] tracking-tight">
            Książka przepisów
          </h1>
          <p className="text-xs md:text-sm font-medium text-[#8C837C] mt-1">
            Znaleziono przepisów: {data.count}
            {selectedMealType ? ` · ${activeMealTypeLabel}` : ""}
            {selectedLetter ? ` · Litera: ${selectedLetter}` : ""}
            {data.pages > 1 ? ` · Strona ${data.page} z ${data.pages}` : ""}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2 w-full lg:max-w-md">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C837C] pointer-events-none"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Szukaj po nazwie lub składniku..."
              className="w-full bg-white border border-[#F2ECE4] rounded-2xl pl-10 pr-9 py-3 text-sm text-[#2D2623] shadow-xs focus:outline-none focus:border-[#C24B36]"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  navigate("", selectedMealType, selectedLetter, 1);
                }}
                aria-label="Wyczyść wyszukiwanie"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8C837C] hover:text-[#2D2623]"
              >
                <X size={16} />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="bg-[#C24B36] hover:bg-[#AD402D] text-white px-5 rounded-2xl font-semibold text-sm shadow-xs active:scale-95 transition-all"
          >
            Szukaj
          </button>
        </form>
      </div>

      {/* Server-side meal_type filter tags */}
      <div className="flex flex-wrap gap-2 mb-3.5">
        {MEAL_TYPE_OPTIONS.map((option) => {
          const isSelected = selectedMealType === option.value;
          return (
            <button
              key={option.value || "all"}
              type="button"
              onClick={() => handleSelectMealType(option.value)}
              className={`px-4 py-1.5 rounded-full text-xs md:text-sm font-bold transition-colors whitespace-nowrap active:scale-95 ${
                isSelected
                  ? "bg-[#C24B36] text-white shadow-xs"
                  : "bg-white border border-[#F2ECE4] text-[#6C5D53] hover:border-[#C24B36]/40"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* First-letter filter bar */}
      <div className="mb-6 bg-white/80 border border-[#F2ECE4] rounded-2xl p-2 shadow-xs">
        <div
          role="group"
          aria-label="Filtruj po pierwszej literze przepisu"
          className="flex items-center gap-1 overflow-x-auto md:flex-wrap pb-0.5 md:pb-0"
        >
          <button
            type="button"
            aria-pressed={!selectedLetter}
            onClick={() => handleSelectLetter("")}
            className={`px-2.5 h-8 rounded-xl text-xs font-extrabold transition-colors shrink-0 active:scale-95 ${
              !selectedLetter
                ? "bg-[#2D2623] text-white shadow-xs"
                : "text-[#6C5D53] hover:bg-[#F3EBE1]/70 hover:text-[#2D2623]"
            }`}
          >
            A–Ż
          </button>

          {ALPHABET_LETTERS.map((letter) => {
            const isSelected = selectedLetter === letter;
            return (
              <button
                key={letter}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelectLetter(letter)}
                className={`w-8 h-8 rounded-xl text-xs font-bold transition-colors shrink-0 flex items-center justify-center active:scale-95 ${
                  isSelected
                    ? "bg-[#C24B36] text-white shadow-xs"
                    : "text-[#6C5D53] hover:bg-[#FDE4D8]/60 hover:text-[#C24B36]"
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>
      </div>

      {data.results.length === 0 ? (
        <div className="max-w-lg mx-auto bg-white border border-[#F2ECE4] rounded-[1.5rem] p-10 text-center shadow-xs my-6">
          <BookOpen size={34} className="mx-auto text-[#C24B36]/60 mb-3" />
          <p className="font-nunito font-bold text-[#2D2623] mb-1">Brak wyników</p>
          <p className="text-xs text-[#8C837C]">
            Spróbuj wpisać inne słowo kluczowe, wybrać inną literę lub zmienić kategorię.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                navigate("", "", "", 1);
              }}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FCF8F3] hover:bg-[#F4CBB3]/40 border border-[#F2ECE4] text-xs font-bold text-[#C24B36] active:scale-95 transition-all"
            >
              <RotateCcw size={13} strokeWidth={2.4} />
              Wyczyść filtry
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 md:gap-4">
          {data.results.map((recipe) => (
            <Link
              key={recipe.id}
              href={`/recipes/${recipe.id}`}
              className="group w-full bg-white border border-[#F2ECE4] hover:border-[#E3B8A0] hover:shadow-md rounded-[1.25rem] p-4 md:p-5 flex items-center justify-between gap-3 shadow-xs active:scale-[0.99] transition-all"
            >
              <div className="min-w-0">
                <h2 className="font-nunito text-[1.05rem] font-bold text-[#2D2623] group-hover:text-[#C24B36] transition-colors truncate">
                  {recipe.name}
                </h2>
                <div className="flex items-center gap-2 mt-1.5 text-xs text-[#8C837C]">
                  {recipe.category && <span className="truncate">{recipe.category}</span>}
                  {recipe.category && recipe.base_servings && <span>·</span>}
                  {recipe.base_servings && (
                    <span className="shrink-0">Porcje: {recipe.base_servings}</span>
                  )}
                </div>
              </div>
              <ArrowUpRight
                size={19}
                className="text-[#C24B36] shrink-0 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
              />
            </Link>
          ))}
        </div>
      )}

      {data.pages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 mt-8 max-w-lg mx-auto">
          <button
            type="button"
            disabled={data.page <= 1}
            onClick={() =>
              navigate(initialQuery, selectedMealType, selectedLetter, data.page - 1)
            }
            className="bg-white border border-[#F2ECE4] hover:border-[#E3B8A0] text-[#2D2623] rounded-xl py-2.5 px-3.5 sm:px-4 flex items-center justify-center gap-1.5 text-sm font-semibold shadow-xs disabled:opacity-40 active:scale-95 transition-all"
          >
            <ChevronLeft size={16} />
            <span className="hidden sm:inline">Poprzednia</span>
          </button>

          <form
            onSubmit={handlePageJump}
            className="flex items-center gap-1.5 bg-white border border-[#F2ECE4] rounded-xl px-2.5 py-1.5 shadow-xs"
          >
            <label htmlFor="recipes-page-input" className="text-xs font-semibold text-[#8C837C]">
              Strona
            </label>
            <input
              id="recipes-page-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={data.pages}
              value={pageInput}
              onKeyDown={(e) => {
                if (BLOCKED_PAGE_KEYS.has(e.key)) {
                  e.preventDefault();
                }
              }}
              onChange={(e) => {
                const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 5);
                setPageInput(digitsOnly);
              }}
              onBlur={() => {
                if (!pageInput.trim()) {
                  setPageInput(String(data.page));
                }
              }}
              aria-label="Numer strony"
              className="w-14 bg-[#FDFBF7] border border-[#E5DFD6] rounded-lg px-2 py-1 text-center text-sm font-bold text-[#2D2623] tabular-nums focus:outline-none focus:border-[#C24B36]"
            />
            <span className="text-xs font-bold text-[#8C837C] tabular-nums whitespace-nowrap">
              z {data.pages}
            </span>
            {canJumpToTypedPage && (
              <button
                type="submit"
                className="ml-0.5 bg-[#C24B36] hover:bg-[#AD402D] text-white text-xs font-bold px-2.5 py-1 rounded-lg active:scale-95 transition-all"
              >
                Idź
              </button>
            )}
          </form>

          <button
            type="button"
            disabled={data.page >= data.pages}
            onClick={() =>
              navigate(initialQuery, selectedMealType, selectedLetter, data.page + 1)
            }
            className="bg-white border border-[#F2ECE4] hover:border-[#E3B8A0] text-[#2D2623] rounded-xl py-2.5 px-3.5 sm:px-4 flex items-center justify-center gap-1.5 text-sm font-semibold shadow-xs disabled:opacity-40 active:scale-95 transition-all"
          >
            <span className="hidden sm:inline">Następna</span>
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </AppLayout>
  );
}
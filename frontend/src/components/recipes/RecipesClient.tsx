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

interface RecipesClientProps {
  user: UserSession;
  initialQuery: string;
  selectedMealType: string;
  data: RecipeListResponse;
}

export default function RecipesClient({
  user,
  initialQuery,
  selectedMealType,
  data,
}: RecipesClientProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const userInitial = user?.first_name ? user.first_name.charAt(0) : "U";

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const navigate = (nextQuery: string, nextMealType: string, nextPage: number) => {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    if (nextMealType.trim()) params.set("meal_type", nextMealType.trim());
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    router.push(qs ? `/recipes?${qs}` : "/recipes");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(query, selectedMealType, 1);
  };

  const handleSelectMealType = (value: string) => {
    const next = value && selectedMealType === value ? "" : value;
    navigate(query, next, 1);
  };

  const activeMealTypeLabel =
    MEAL_TYPE_OPTIONS.find((opt) => opt.value === selectedMealType)?.label ?? "";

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
                  navigate("", selectedMealType, 1);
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
      <div className="flex flex-wrap gap-2 mb-6">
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

      {data.results.length === 0 ? (
        <div className="max-w-lg mx-auto bg-white border border-[#F2ECE4] rounded-[1.5rem] p-10 text-center shadow-xs my-6">
          <BookOpen size={34} className="mx-auto text-[#C24B36]/60 mb-3" />
          <p className="font-nunito font-bold text-[#2D2623] mb-1">Brak wyników</p>
          <p className="text-xs text-[#8C837C]">
            Spróbuj wpisać inne słowo kluczowe lub zmienić wybraną kategorię.
          </p>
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
        <div className="flex items-center justify-center gap-3 mt-8 max-w-sm mx-auto">
          <button
            type="button"
            disabled={data.page <= 1}
            onClick={() => navigate(initialQuery, selectedMealType, data.page - 1)}
            className="flex-1 bg-white border border-[#F2ECE4] hover:border-[#E3B8A0] text-[#2D2623] rounded-xl py-3 px-4 flex items-center justify-center gap-1.5 text-sm font-semibold shadow-xs disabled:opacity-40 active:scale-95 transition-all"
          >
            <ChevronLeft size={16} /> Poprzednia
          </button>
          <span className="text-xs font-bold text-[#8C837C] whitespace-nowrap px-1">
            {data.page} / {data.pages}
          </span>
          <button
            type="button"
            disabled={data.page >= data.pages}
            onClick={() => navigate(initialQuery, selectedMealType, data.page + 1)}
            className="flex-1 bg-white border border-[#F2ECE4] hover:border-[#E3B8A0] text-[#2D2623] rounded-xl py-3 px-4 flex items-center justify-center gap-1.5 text-sm font-semibold shadow-xs disabled:opacity-40 active:scale-95 transition-all"
          >
            Następna <ChevronRight size={16} />
          </button>
        </div>
      )}
    </AppLayout>
  );
}
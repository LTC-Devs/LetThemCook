"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import AppLayout from "@/components/layout/AppLayout";
import IngredientPicker from "@/components/ui/IngredientPicker";
import CopyShoppingListButton from "@/components/shopping/CopyShoppingListButton";
import {
  Plus,
  ArrowRightToLine,
  X,
  Loader2,
  Trash2,
  ShoppingBag,
  Home,
  BookOpen,
} from "lucide-react";
import {
  createPantryItem,
  fetchShoppingList,
  purchaseShoppingItems,
} from "@/lib/api";
import {
  convertToBaseUnit,
  formatNumber,
  formatQuantity,
  getDisplayUnit,
  getMaxManualAmount,
} from "@/lib/formatters";
import {
  loadManualShoppingItems,
  saveManualShoppingItems,
} from "@/lib/local-state";
import type {
  CatalogIngredient,
  ManualShoppingItem,
  MeasurementSystem,
  ShoppingLine,
  UserSession,
} from "@/lib/types";

const TOAST_DURATION_MS = 4000;
const BLOCKED_NUMBER_KEYS = new Set(["e", "E", "+", "-"]);

interface ToastState {
  id: number;
  message: string;
  isError?: boolean;
  expiresAt: number;
}

interface ShoppingClientProps {
  initialLines: ShoppingLine[];
  catalog: CatalogIngredient[];
  measurementSystem: MeasurementSystem;
  user: UserSession;
}

export default function ShoppingClient({
  initialLines,
  catalog,
  measurementSystem,
  user,
}: ShoppingClientProps) {
  const pathname = usePathname();
  const [backendLines, setBackendLines] = useState<ShoppingLine[]>(initialLines);
  const [manualItems, setManualItems] = useState<ManualShoppingItem[]>([]);

  const [checkedBackendIds, setCheckedBackendIds] = useState<number[]>([]);
  const [checkedManualIds, setCheckedManualIds] = useState<string[]>([]);

  const [isMigrating, setIsMigrating] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedIngredient, setSelectedIngredient] = useState<CatalogIngredient | null>(null);
  const [amountInput, setAmountInput] = useState("");
  const [modalError, setModalError] = useState("");

  const userInitial = user?.first_name ? user.first_name.charAt(0) : "U";

  const maxManualAmount = selectedIngredient
    ? getMaxManualAmount(selectedIngredient.unit, measurementSystem)
    : 100000;

  useEffect(() => {
    setManualItems(loadManualShoppingItems());
  }, []);

  useEffect(() => {
    setBackendLines(initialLines);
    let cancelled = false;
    fetchShoppingList()
      .then((fresh) => {
        if (!cancelled) setBackendLines(fresh);
      })
      .catch(() => {
        // Keep SSR initialLines if live refresh fails
      });
    return () => {
      cancelled = true;
    };
  }, [initialLines]);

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

  const showToast = (message: string, isError = false) => {
    setToast({
      id: Date.now(),
      message,
      isError,
      expiresAt: Date.now() + TOAST_DURATION_MS,
    });
  };

  const toggleBackend = (ingredientId: number) => {
    setCheckedBackendIds((prev) =>
      prev.includes(ingredientId)
        ? prev.filter((id) => id !== ingredientId)
        : [...prev, ingredientId]
    );
  };

  const toggleManual = (localId: string) => {
    setCheckedManualIds((prev) =>
      prev.includes(localId) ? prev.filter((id) => id !== localId) : [...prev, localId]
    );
  };

  const handleAmountChange = (raw: string) => {
    if (/[eE+-]/.test(raw)) return;
    if (raw.length > 10) return;
    setAmountInput(raw);
    if (modalError) setModalError("");
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIngredient) {
      setModalError("Wybierz składnik z katalogu.");
      return;
    }

    const normalized = amountInput.trim().replace(",", ".");
    const parsedDisplay = Number(normalized);
    if (!normalized || !Number.isFinite(parsedDisplay) || parsedDisplay <= 0) {
      setModalError("Podaj poprawną ilość większą od zera.");
      return;
    }

    const limit = getMaxManualAmount(selectedIngredient.unit, measurementSystem);
    if (parsedDisplay > limit) {
      const unitLabel = getDisplayUnit(selectedIngredient.unit, measurementSystem);
      setModalError(
        `Maksymalna ilość dla tego składnika to ${formatNumber(limit)} ${unitLabel}.`
      );
      return;
    }

    const amountBase = convertToBaseUnit(
      parsedDisplay,
      selectedIngredient.unit,
      measurementSystem
    );

    const newItem: ManualShoppingItem = {
      local_id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ingredient_id: selectedIngredient.id,
      ingredient_name: selectedIngredient.name,
      amount_base: amountBase,
      unit: selectedIngredient.unit,
    };

    const next = [newItem, ...manualItems];
    setManualItems(next);
    saveManualShoppingItems(next);

    setSelectedIngredient(null);
    setAmountInput("");
    setModalError("");
    setIsAddOpen(false);
  };

  const handleRemoveManual = (localId: string) => {
    const next = manualItems.filter((item) => item.local_id !== localId);
    setManualItems(next);
    saveManualShoppingItems(next);
    setCheckedManualIds((prev) => prev.filter((id) => id !== localId));
  };

  const copyableItems = useMemo(
    () => [
      ...backendLines.map((line) => ({
        name: line.ingredient_name,
        amount: formatQuantity(line.to_buy, line.unit, measurementSystem),
      })),
      ...manualItems.map((item) => ({
        name: item.ingredient_name,
        amount: formatQuantity(item.amount_base, item.unit, measurementSystem),
      })),
    ],
    [backendLines, manualItems, measurementSystem]
  );

  const totalItems = backendLines.length + manualItems.length;
  const totalChecked = checkedBackendIds.length + checkedManualIds.length;
  const isEmpty = totalItems === 0;

  const handleMigrateToPantry = async () => {
    if (totalChecked === 0 || isMigrating) return;
    setIsMigrating(true);

    try {
      const errors: string[] = [];
      let migratedCount = 0;

      if (checkedBackendIds.length > 0) {
        const res = await purchaseShoppingItems(checkedBackendIds);
        if (res.ok) {
          migratedCount += res.data?.added ?? checkedBackendIds.length;
          setCheckedBackendIds([]);
        } else {
          errors.push(res.error || "Błąd podczas przenoszenia produktów z planu.");
        }
      }

      if (checkedManualIds.length > 0) {
        const selectedManual = manualItems.filter((m) =>
          checkedManualIds.includes(m.local_id)
        );
        const succeededLocalIds = new Set<string>();

        for (const item of selectedManual) {
          const res = await createPantryItem({
            ingredient_id: item.ingredient_id,
            amount: item.amount_base,
            expires_on: null,
          });
          if (res.ok) {
            succeededLocalIds.add(item.local_id);
            migratedCount += 1;
          } else {
            errors.push(`${item.ingredient_name}: ${res.error || "błąd zapisu"}`);
          }
        }

        if (succeededLocalIds.size > 0) {
          const remaining = manualItems.filter((m) => !succeededLocalIds.has(m.local_id));
          setManualItems(remaining);
          saveManualShoppingItems(remaining);
          setCheckedManualIds((prev) => prev.filter((id) => !succeededLocalIds.has(id)));
        }
      }

      const refreshed = await fetchShoppingList();
      setBackendLines(refreshed);

      if (errors.length > 0) {
        showToast(errors.join(" "), true);
      } else {
        showToast(`Przeniesiono do spiżarni: ${migratedCount} poz.`);
      }
    } finally {
      setIsMigrating(false);
    }
  };

  return (
    <>
      <AppLayout userInitial={userInitial}>
        <div className="mb-6 md:mb-8">
          <h1 className="font-nunito text-[2.1rem] md:text-[2.4rem] leading-tight font-extrabold text-[#2D2623] tracking-tight">
            Lista zakupów
          </h1>
          <p className="hidden md:block text-sm text-[#8C837C] mt-1">
            Zaznacz kupione produkty, aby jednym kliknięciem uzupełnić spiżarnię.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Action & Summary Panel: top on mobile, sticky right column on desktop */}
          <div className="order-1 lg:order-2 lg:col-span-4 lg:sticky lg:top-24">
            <div className="lg:bg-white lg:border lg:border-[#F2ECE4] lg:rounded-[1.5rem] lg:p-6 lg:shadow-xs space-y-3">
              <div className="hidden lg:flex items-center justify-between pb-3 border-b border-[#F2ECE4]">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#8C837C]">
                    Podsumowanie
                  </p>
                  <p className="font-nunito text-2xl font-extrabold text-[#2D2623] mt-0.5">
                    {totalItems} {totalItems === 1 ? "pozycja" : "pozycji"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-medium text-[#8C837C]">Zaznaczono</p>
                  <p className="font-nunito text-xl font-extrabold text-[#C24B36]">
                    {totalChecked}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setModalError("");
                  setIsAddOpen(true);
                }}
                className="w-full bg-white hover:bg-[#FCF8F3] border border-[#F2ECE4] text-[#2D2623] rounded-xl py-3 flex items-center justify-center gap-2 font-semibold text-sm shadow-xs active:scale-95 transition-all"
              >
                <Plus size={16} strokeWidth={2.5} /> Dodaj element ręcznie
              </button>

              <CopyShoppingListButton
                items={copyableItems}
                onCopied={(count) =>
                  showToast(`Skopiowano listę zakupów (${count} poz.).`)
                }
                onError={() =>
                  showToast("Nie udało się skopiować listy zakupów.", true)
                }
                className="w-full py-3"
              />

              <button
                type="button"
                disabled={totalChecked === 0 || isMigrating}
                onClick={handleMigrateToPantry}
                className="w-full bg-[#C24B36] hover:bg-[#AD402D] text-white rounded-xl py-3.5 flex items-center justify-center gap-2 font-semibold text-sm shadow-xs active:scale-95 transition-all disabled:opacity-50"
              >
                {isMigrating ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <ArrowRightToLine size={16} strokeWidth={2.5} />
                )}
                Przenieś zaznaczone do spiżarni
                {totalChecked > 0 ? ` (${totalChecked})` : ""}
              </button>
            </div>
          </div>

          {/* Checklist Column: below buttons on mobile, left main column on desktop */}
          <div className="order-2 lg:order-1 lg:col-span-8">
            {isEmpty ? (
              <div className="bg-white border border-[#F2ECE4] rounded-[1.5rem] p-8 md:p-10 text-center shadow-xs">
                <ShoppingBag size={34} className="mx-auto text-[#C24B36]/60 mb-3" />
                <p className="font-nunito font-bold text-lg text-[#2D2623] mb-1">
                  Lista zakupów jest pusta
                </p>
                <p className="text-xs md:text-sm text-[#8C837C] mb-6 max-w-md mx-auto">
                  Zaplanuj posiłek ze strony głównej lub książki przepisów, albo dodaj produkt
                  ręcznie.
                </p>
                <div className="flex gap-2.5 justify-center">
                  <Link
                    href="/"
                    className="bg-[#F4CBB3] hover:bg-[#EEBE9F] text-[#2D2623] text-xs md:text-sm font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 active:scale-95 transition-all"
                  >
                    <Home size={15} strokeWidth={2.4} />
                    Rekomendacje
                  </Link>
                  <Link
                    href="/recipes"
                    className="bg-[#FCF8F3] hover:bg-[#F3EBE1]/60 border border-[#F2ECE4] text-[#C24B36] text-xs md:text-sm font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 active:scale-95 transition-all"
                  >
                    <BookOpen size={15} strokeWidth={2.4} />
                    Przepisy
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-3">
                {backendLines.map((line) => {
                  const isChecked = checkedBackendIds.includes(line.ingredient_id);
                  return (
                    <label
                      key={`backend-${line.ingredient_id}`}
                      className={`w-full rounded-[1.2rem] p-4 flex items-center gap-4 cursor-pointer transition-colors ${
                        isChecked
                          ? "bg-[#F2ECE4]/50"
                          : "bg-white border border-[#F2ECE4] hover:border-[#E5DFD6] shadow-xs"
                      }`}
                    >
                      <div className="relative flex items-center justify-center shrink-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleBackend(line.ingredient_id)}
                          className="peer appearance-none w-6 h-6 border-2 border-[#DCE6D0] rounded-md checked:bg-[#8CA86E] checked:border-[#8CA86E] transition-colors"
                        />
                        <svg
                          className="absolute w-4 h-4 text-white pointer-events-none opacity-0 peer-checked:opacity-100"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={3}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      </div>

                      <div className="flex-1 min-w-0">
                        <p
                          className={`font-nunito text-[1.05rem] font-bold truncate ${
                            isChecked ? "text-[#8C837C] line-through" : "text-[#2D2623]"
                          }`}
                        >
                          {line.ingredient_name} (
                          {formatQuantity(line.to_buy, line.unit, measurementSystem)})
                        </p>
                        <p className="text-xs text-[#8C837C] mt-0.5">
                          Potrzeba: {formatQuantity(line.needed, line.unit, measurementSystem)} · W
                          spiżarni: {formatQuantity(line.in_stock, line.unit, measurementSystem)}
                        </p>
                      </div>
                    </label>
                  );
                })}

                {manualItems.map((item) => {
                  const isChecked = checkedManualIds.includes(item.local_id);
                  return (
                    <div
                      key={item.local_id}
                      className={`w-full rounded-[1.2rem] p-4 flex items-center gap-3 transition-colors ${
                        isChecked
                          ? "bg-[#F2ECE4]/50"
                          : "bg-white border border-[#F2ECE4] hover:border-[#E5DFD6] shadow-xs"
                      }`}
                    >
                      <label className="flex items-center gap-4 flex-1 min-w-0 cursor-pointer">
                        <div className="relative flex items-center justify-center shrink-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleManual(item.local_id)}
                            className="peer appearance-none w-6 h-6 border-2 border-[#DCE6D0] rounded-md checked:bg-[#8CA86E] checked:border-[#8CA86E] transition-colors"
                          />
                          <svg
                            className="absolute w-4 h-4 text-white pointer-events-none opacity-0 peer-checked:opacity-100"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={3}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                        </div>

                        <div className="flex-1 min-w-0">
                          <p
                            className={`font-nunito text-[1.05rem] font-bold truncate ${
                              isChecked ? "text-[#8C837C] line-through" : "text-[#2D2623]"
                            }`}
                          >
                            {item.ingredient_name} (
                            {formatQuantity(item.amount_base, item.unit, measurementSystem)})
                          </p>
                          <p className="text-xs italic text-[#C24B36] mt-0.5">Dodane ręcznie</p>
                        </div>
                      </label>

                      <button
                        type="button"
                        onClick={() => handleRemoveManual(item.local_id)}
                        aria-label={`Usuń ${item.ingredient_name}`}
                        className="p-2 text-[#8C837C] hover:text-[#C24B36] rounded-full shrink-0"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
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
            className={`fixed bottom-[84px] md:bottom-6 left-4 right-4 md:left-auto md:right-6 md:w-[360px] px-4 py-3.5 rounded-2xl shadow-xl z-50 ${
              toast.isError ? "bg-[#9E2A2B] text-white" : "bg-[#2D2623] text-white"
            }`}
          >
            <span className="text-sm font-medium leading-snug">{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ADD MANUAL SHOPPING ITEM MODAL */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end md:items-center justify-center p-3 md:p-6">
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-white rounded-[1.8rem] p-5 md:p-6 shadow-xl border border-[#F2ECE4]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-nunito text-xl font-extrabold text-[#2D2623]">
                Dodaj do listy zakupów
              </h2>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                aria-label="Zamknij"
                className="p-1.5 rounded-full bg-[#FDFBF7] text-[#8C837C] hover:text-[#2D2623]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddManual} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4A423D] mb-1.5">
                  Składnik z katalogu
                </label>
                {selectedIngredient && (
                  <div className="mb-2 px-3 py-2 rounded-xl bg-[#DCE6D0]/50 flex items-center justify-between text-sm">
                    <span className="font-bold text-[#2D2623]">{selectedIngredient.name}</span>
                    <span className="text-xs font-semibold text-[#52733B]">
                      {getDisplayUnit(selectedIngredient.unit, measurementSystem)}
                    </span>
                  </div>
                )}
                <IngredientPicker
                  catalog={catalog}
                  measurementSystem={measurementSystem}
                  selectedId={selectedIngredient?.id ?? null}
                  onSelect={(ing) => {
                    setSelectedIngredient(ing);
                    if (modalError) setModalError("");
                  }}
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#4A423D]">
                    Ilość (
                    {selectedIngredient
                      ? getDisplayUnit(selectedIngredient.unit, measurementSystem)
                      : "jedn."}
                    )
                  </label>
                  {selectedIngredient && (
                    <span className="text-[11px] font-medium text-[#8C837C]">
                      Maks. {formatNumber(maxManualAmount)}{" "}
                      {getDisplayUnit(selectedIngredient.unit, measurementSystem)}
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.01"
                  max={maxManualAmount}
                  value={amountInput}
                  onKeyDown={(e) => {
                    if (BLOCKED_NUMBER_KEYS.has(e.key)) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  placeholder="np. 500"
                  className="w-full bg-[#FDFBF7] border border-[#E5DFD6] rounded-xl px-3.5 py-2.5 text-sm text-[#2D2623] focus:outline-none focus:border-[#C24B36]"
                />
              </div>

              {modalError && (
                <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-100 px-3 py-2 rounded-xl">
                  {modalError}
                </p>
              )}

              <button
                type="submit"
                className="w-full bg-[#C24B36] hover:bg-[#AD402D] text-white rounded-xl py-3.5 font-semibold text-sm shadow-xs active:scale-95 transition-all"
              >
                Dodaj do listy
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
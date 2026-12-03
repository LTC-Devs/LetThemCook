"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AppLayout from "@/components/layout/AppLayout";
import IngredientPicker from "@/components/ui/IngredientPicker";
import {
  Plus,
  ScanLine,
  Pencil,
  Trash2,
  X,
  Loader2,
  AlertCircle,
  Search,
  RotateCcw,
} from "lucide-react";
import {
  createPantryItem,
  deletePantryItem,
  lookupProductByEan,
  updatePantryItem,
} from "@/lib/api";
import {
  convertFromBaseUnit,
  convertToBaseUnit,
  formatQuantity,
  formatShortDate,
  getDisplayUnit,
} from "@/lib/formatters";
import type {
  CatalogIngredient,
  ExpiryStatus,
  MeasurementSystem,
  PantryItem,
  UserSession,
} from "@/lib/types";

interface ScannerControlsLike {
  stop: () => void;
}

interface PantryClientProps {
  initialItems: PantryItem[];
  catalog: CatalogIngredient[];
  measurementSystem: MeasurementSystem;
  user: UserSession;
}

const EXPIRY_BADGE: Record<ExpiryStatus, { label: string; className: string } | null> = {
  none: null,
  fresh: { label: "Świeże", className: "bg-[#DCE6D0] text-[#3F572E]" },
  soon: { label: "Kończy się termin", className: "bg-amber-100 text-amber-800" },
  expired: { label: "Przeterminowane", className: "bg-red-100 text-red-700" },
};

function findBestCatalogMatch(
  catalog: CatalogIngredient[],
  candidates: (string | null | undefined)[]
): CatalogIngredient | null {
  const texts = candidates
    .filter((c): c is string => Boolean(c && c.trim()))
    .map((c) => c.toLowerCase());
  if (texts.length === 0) return null;

  for (const text of texts) {
    const exact = catalog.find((ing) => ing.name.toLowerCase() === text);
    if (exact) return exact;
  }
  for (const text of texts) {
    const contained = catalog.find((ing) => text.includes(ing.name.toLowerCase()));
    if (contained) return contained;
  }
  return null;
}

export default function PantryClient({
  initialItems,
  catalog,
  measurementSystem,
  user,
}: PantryClientProps) {
  const [items, setItems] = useState<PantryItem[]>(initialItems);
  const [modalMode, setModalMode] = useState<"add" | "edit" | "scan" | null>(null);
  const [editingItem, setEditingItem] = useState<PantryItem | null>(null);

  const [selectedIngredient, setSelectedIngredient] = useState<CatalogIngredient | null>(null);
  const [amountInput, setAmountInput] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [formError, setFormError] = useState("");
  const [manualHint, setManualHint] = useState<string | null>(null);

  const [eanInput, setEanInput] = useState("");
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [scanInfo, setScanInfo] = useState<string | null>(null);
  const [scanWarning, setScanWarning] = useState<string | null>(null);
  const [cameraStatus, setCameraStatus] = useState<"idle" | "starting" | "active" | "error">("idle");
  const [scanAttempt, setScanAttempt] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<ScannerControlsLike | null>(null);

  const userInitial = user?.first_name ? user.first_name.charAt(0) : "U";

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  const stopCamera = useCallback(() => {
    if (controlsRef.current) {
      controlsRef.current.stop();
      controlsRef.current = null;
    }
    const video = videoRef.current;
    if (video?.srcObject) {
      const stream = video.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    }
    setCameraStatus("idle");
  }, []);

  const resetModal = useCallback(() => {
    stopCamera();
    setModalMode(null);
    setEditingItem(null);
    setSelectedIngredient(null);
    setAmountInput("");
    setExpiresOn("");
    setFormError("");
    setManualHint(null);
    setEanInput("");
    setScanInfo(null);
    setScanWarning(null);
  }, [stopCamera]);

  const handleLookupEan = useCallback(
    async (rawEan: string) => {
      setIsLookingUp(true);
      setScanInfo(null);
      setScanWarning(null);
      setFormError("");
      try {
        const result = await lookupProductByEan(rawEan);
        if (result.ok) {
          const productName =
            result.upstream_data?.product_name_pl ||
            result.upstream_data?.generic_name_pl ||
            result.upstream_data?.product_name ||
            result.upstream_data?.generic_name ||
            null;

          const matchNames = (result.matches || []).map((m) => m.data);
          const matched = findBestCatalogMatch(catalog, [
            ...matchNames,
            result.upstream_data?.generic_name_pl,
            result.upstream_data?.product_name_pl,
            result.upstream_data?.product_name,
          ]);

          if (matched) {
            setSelectedIngredient(matched);
            setScanInfo(
              `Rozpoznano: ${productName || result.ean} → „${matched.name}”. Podaj ilość i zapisz.`
            );
          } else {
            setScanWarning(
              `Znaleziono „${productName || result.ean}”, ale nie udało się automatycznie dopasować składnika. Dodaj ręcznie.`
            );
          }
        } else {
          setScanWarning(
            result.error ||
              "Nie udało się rozpoznać produktu. Możesz dodać składnik ręcznie."
          );
        }
      } finally {
        setIsLookingUp(false);
      }
    },
    [catalog]
  );

  useEffect(() => {
    if (modalMode !== "scan" || selectedIngredient) {
      stopCamera();
      return;
    }

    let cancelled = false;

    const startScanner = async () => {
      setCameraStatus("starting");
      setScanWarning(null);

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setCameraStatus("error");
          setScanWarning(
            "Dostęp do kamery wymaga bezpiecznego połączenia (HTTPS lub localhost). Wpisz kod EAN poniżej."
          );
        }
        return;
      }

      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (cancelled || !videoRef.current) return;

        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromConstraints(
          {
            video: {
              facingMode: { ideal: "environment" },
            },
          },
          videoRef.current,
          (result, _error, activeControls) => {
            if (!result || cancelled) return;
            const raw = result.getText().trim();
            if (/^\d{8,14}$/.test(raw)) {
              activeControls.stop();
              controlsRef.current = null;
              setCameraStatus("idle");
              setEanInput(raw);
              void handleLookupEan(raw);
            }
          }
        );

        if (cancelled) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
        setCameraStatus("active");
      } catch (err) {
        if (cancelled) return;
        setCameraStatus("error");
        const errorName = err instanceof DOMException ? err.name : "";
        if (errorName === "NotAllowedError" || errorName === "PermissionDeniedError") {
          setScanWarning(
            "Odmówiono dostępu do kamery. Zezwól w ustawieniach przeglądarki lub wpisz kod EAN ręcznie."
          );
        } else if (errorName === "NotFoundError" || errorName === "DevicesNotFoundError") {
          setScanWarning("Nie wykryto kamery w urządzeniu. Wpisz kod EAN poniżej.");
        } else {
          setScanWarning(
            "Nie udało się uruchomić kamery. Wpisz kod kreskowy (8–14 cyfr) poniżej."
          );
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [modalMode, selectedIngredient, scanAttempt, handleLookupEan, stopCamera]);

  const openAddModal = (hint: string | null = null) => {
    resetModal();
    setManualHint(hint);
    setModalMode("add");
  };

  const openScanModal = () => {
    resetModal();
    setModalMode("scan");
  };

  const openEditModal = (item: PantryItem) => {
    resetModal();
    const ing = catalog.find((c) => c.id === item.ingredient_id) || {
      id: item.ingredient_id,
      name: item.ingredient_name,
      unit: item.unit,
    };
    const displayVal = convertFromBaseUnit(Number(item.amount), item.unit, measurementSystem);
    setEditingItem(item);
    setSelectedIngredient(ing);
    setAmountInput(String(Math.round(displayVal * 100) / 100));
    setExpiresOn(item.expires_on || "");
    setModalMode("edit");
  };

  const handleRescan = () => {
    setSelectedIngredient(null);
    setEanInput("");
    setScanInfo(null);
    setScanWarning(null);
    setAmountInput("");
    setExpiresOn("");
    setFormError("");
    setScanAttempt((n) => n + 1);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIngredient) {
      setFormError("Wybierz składnik z katalogu.");
      return;
    }
    const parsedDisplay = Number(amountInput.replace(",", "."));
    if (!parsedDisplay || parsedDisplay <= 0) {
      setFormError("Podaj poprawną ilość większą od zera.");
      return;
    }

    const baseAmount = convertToBaseUnit(parsedDisplay, selectedIngredient.unit, measurementSystem);
    if (baseAmount < 0.0001) {
      setFormError("Ilość jest zbyt mała.");
      return;
    }

    setIsSaving(true);
    setFormError("");

    try {
      if (modalMode === "edit" && editingItem) {
        const res = await updatePantryItem(editingItem.id, {
          ingredient_id: selectedIngredient.id,
          amount: baseAmount,
          expires_on: expiresOn || null,
        });
        if (!res.ok || !res.data) {
          setFormError(res.error || "Nie udało się zapisać zmian.");
          return;
        }
        setItems((prev) => prev.map((it) => (it.id === editingItem.id ? res.data! : it)));
        resetModal();
      } else {
        const res = await createPantryItem({
          ingredient_id: selectedIngredient.id,
          amount: baseAmount,
          expires_on: expiresOn || null,
        });
        if (!res.ok || !res.data) {
          setFormError(res.error || "Nie udało się dodać składnika.");
          return;
        }
        setItems((prev) => [res.data!, ...prev]);
        resetModal();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (itemId: number) => {
    setDeletingId(itemId);
    try {
      const res = await deletePantryItem(itemId);
      if (res.ok) {
        setItems((prev) => prev.filter((it) => it.id !== itemId));
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      <AppLayout userInitial={userInitial}>
        {/* Header Bar: Title left, Action Buttons right on desktop */}
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-7">
          <div>
            <h1 className="font-nunito text-[2.1rem] md:text-[2.4rem] leading-tight font-extrabold text-[#2D2623] tracking-tight">
              Spiżarnia
            </h1>
            <p className="hidden md:block text-sm text-[#8C837C] mt-1">
              Pozycji w zapasach: {items.length}
            </p>
          </div>

          <div className="flex gap-3 md:w-auto">
            <button
              type="button"
              onClick={openScanModal}
              className="flex-1 md:flex-none md:px-5 bg-[#C24B36] hover:bg-[#AD402D] text-white rounded-xl py-3 flex items-center justify-center gap-2 font-semibold text-sm shadow-xs active:scale-95 transition-all"
            >
              <ScanLine size={16} strokeWidth={2.5} /> Skanuj
            </button>
            <button
              type="button"
              onClick={() => openAddModal()}
              className="flex-1 md:flex-none md:px-5 bg-[#F4CBB3] hover:bg-[#EEBE9F] text-[#2D2623] rounded-xl py-3 flex items-center justify-center gap-2 font-semibold text-sm shadow-xs active:scale-95 transition-all"
            >
              <Plus size={16} strokeWidth={2.5} /> Dodaj ręcznie
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="max-w-lg mx-auto bg-white border border-[#F2ECE4] rounded-[1.5rem] p-10 text-center shadow-xs my-6">
            <p className="font-nunito font-bold text-lg text-[#2D2623] mb-1">
              Spiżarnia jest pusta
            </p>
            <p className="text-xs md:text-sm text-[#8C837C]">
              Zeskanuj kod kreskowy lub dodaj produkty ręcznie, aby ulepszyć rekomendacje przepisów.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 md:gap-4">
            {items.map((item) => {
              const badge = EXPIRY_BADGE[item.expiry_status];
              return (
                <div
                  key={item.id}
                  className="w-full bg-white border border-[#F2ECE4] hover:border-[#E5DFD6] rounded-[1.25rem] p-4 md:p-5 flex items-center justify-between gap-3 shadow-xs transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-nunito text-[1.08rem] font-bold text-[#2D2623] truncate">
                        {item.ingredient_name}
                      </h3>
                      {badge && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#8C837C] font-medium mt-1">
                      Ilość: {formatQuantity(item.amount, item.unit, measurementSystem)}
                      {item.expires_on ? ` · Do: ${formatShortDate(item.expires_on)}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      aria-label={`Edytuj ${item.ingredient_name}`}
                      className="p-2 text-[#8C837C] hover:text-[#2D2623] hover:bg-[#F3EBE1]/60 bg-[#FDFBF7] rounded-full active:scale-90 transition-all"
                    >
                      <Pencil size={17} />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Usuń ${item.ingredient_name}`}
                      className="p-2 text-[#C24B36] hover:bg-red-50 bg-[#FDFBF7] rounded-full active:scale-90 transition-all disabled:opacity-50"
                    >
                      {deletingId === item.id ? (
                        <Loader2 size={17} className="animate-spin" />
                      ) : (
                        <Trash2 size={17} />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </AppLayout>

      {/* FAST BARCODE SCANNER MODAL */}
      {modalMode === "scan" && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end md:items-center justify-center p-3 md:p-6">
          <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto bg-white rounded-[1.8rem] p-5 md:p-6 shadow-xl border border-[#F2ECE4]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-nunito text-xl font-extrabold text-[#2D2623]">
                Skanuj kod kreskowy
              </h2>
              <button
                type="button"
                onClick={resetModal}
                aria-label="Zamknij"
                className="p-1.5 rounded-full bg-[#FDFBF7] text-[#8C837C] hover:text-[#2D2623]"
              >
                <X size={18} />
              </button>
            </div>

            {!selectedIngredient ? (
              <div className="space-y-4">
                <div className="relative rounded-2xl overflow-hidden bg-[#1D1A18] aspect-[4/3] flex items-center justify-center">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className={`w-full h-full object-cover ${
                      cameraStatus === "active" ? "opacity-100" : "opacity-0"
                    }`}
                  />

                  {cameraStatus === "active" && (
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="w-[78%] h-24 rounded-xl border-2 border-[#F4CBB3] shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                    </div>
                  )}

                  {cameraStatus === "starting" && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/90 text-xs font-semibold">
                      <Loader2 size={24} className="animate-spin text-[#F4CBB3]" />
                      <span>Uruchamianie kamery...</span>
                    </div>
                  )}

                  {cameraStatus === "error" && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-white/80 text-xs">
                      <ScanLine size={28} className="text-[#F4CBB3]" />
                      <span>Kamera niedostępna</span>
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={eanInput}
                    onChange={(e) => setEanInput(e.target.value)}
                    placeholder="Wpisz kod EAN (8–14 cyfr)"
                    className="flex-1 bg-[#FDFBF7] border border-[#E5DFD6] rounded-xl px-3.5 py-2.5 text-sm text-[#2D2623] focus:outline-none focus:border-[#C24B36]"
                  />
                  <button
                    type="button"
                    disabled={isLookingUp || !eanInput.trim()}
                    onClick={() => {
                      stopCamera();
                      void handleLookupEan(eanInput);
                    }}
                    className="bg-[#C24B36] hover:bg-[#AD402D] text-white px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 active:scale-95 transition-all"
                  >
                    {isLookingUp ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Search size={14} />
                    )}
                    Sprawdź
                  </button>
                </div>

                {scanWarning && (
                  <div className="space-y-3">
                    <div className="flex items-start gap-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-100 px-3 py-2.5 rounded-xl">
                      <AlertCircle size={15} className="shrink-0 mt-0.5 text-amber-600" />
                      <span>{scanWarning}</span>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleRescan}
                        className="flex-1 bg-[#FDFBF7] border border-[#E5DFD6] text-[#2D2623] rounded-xl py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                      >
                        <RotateCcw size={14} /> Skanuj ponownie
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddModal(scanWarning)}
                        className="flex-1 bg-[#F4CBB3] text-[#2D2623] rounded-xl py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                      >
                        <Plus size={14} /> Dodaj ręcznie
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleSave} className="space-y-4">
                {scanInfo && (
                  <p className="text-xs font-semibold text-[#3F572E] bg-[#DCE6D0]/60 px-3 py-2.5 rounded-xl">
                    {scanInfo}
                  </p>
                )}

                <div className="px-3.5 py-3 rounded-xl bg-[#FDFBF7] border border-[#F2ECE4] flex items-center justify-between">
                  <span className="font-nunito font-bold text-[#2D2623]">
                    {selectedIngredient.name}
                  </span>
                  <span className="text-xs font-semibold text-[#52733B]">
                    {getDisplayUnit(selectedIngredient.unit, measurementSystem)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#4A423D] mb-1.5">
                      Ilość ({getDisplayUnit(selectedIngredient.unit, measurementSystem)})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      autoFocus
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="np. 250"
                      className="w-full bg-[#FDFBF7] border border-[#E5DFD6] rounded-xl px-3.5 py-2.5 text-sm text-[#2D2623] focus:outline-none focus:border-[#C24B36]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#4A423D] mb-1.5">
                      Data ważności
                    </label>
                    <input
                      type="date"
                      value={expiresOn}
                      onChange={(e) => setExpiresOn(e.target.value)}
                      className="w-full bg-[#FDFBF7] border border-[#E5DFD6] rounded-xl px-3.5 py-2.5 text-sm text-[#2D2623] focus:outline-none focus:border-[#C24B36]"
                    />
                  </div>
                </div>

                {formError && (
                  <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-100 px-3 py-2 rounded-xl">
                    {formError}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleRescan}
                    className="px-4 bg-[#FDFBF7] border border-[#E5DFD6] text-[#2D2623] rounded-xl py-3.5 text-xs font-bold active:scale-95 transition-transform"
                  >
                    <RotateCcw size={16} />
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="flex-1 bg-[#C24B36] hover:bg-[#AD402D] text-white rounded-xl py-3.5 flex items-center justify-center gap-2 font-semibold text-sm shadow-xs active:scale-95 transition-all disabled:opacity-60"
                  >
                    {isSaving && <Loader2 size={16} className="animate-spin" />}
                    Dodaj do spiżarni
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MANUAL ADD / EDIT MODAL */}
      {(modalMode === "add" || modalMode === "edit") && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end md:items-center justify-center p-3 md:p-6">
          <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto bg-white rounded-[1.8rem] p-5 md:p-6 shadow-xl border border-[#F2ECE4]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-nunito text-xl font-extrabold text-[#2D2623]">
                {modalMode === "edit" ? "Edytuj produkt" : "Dodaj do spiżarni"}
              </h2>
              <button
                type="button"
                onClick={resetModal}
                aria-label="Zamknij"
                className="p-1.5 rounded-full bg-[#FDFBF7] text-[#8C837C] hover:text-[#2D2623]"
              >
                <X size={18} />
              </button>
            </div>

            {manualHint && (
              <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-100 px-3 py-2 rounded-xl mb-4">
                {manualHint}
              </p>
            )}

            <form onSubmit={handleSave} className="space-y-4">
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
                  onSelect={(ing) => setSelectedIngredient(ing)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#4A423D] mb-1.5">
                    Ilość (
                    {selectedIngredient
                      ? getDisplayUnit(selectedIngredient.unit, measurementSystem)
                      : "jedn."}
                    )
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="np. 250"
                    className="w-full bg-[#FDFBF7] border border-[#E5DFD6] rounded-xl px-3.5 py-2.5 text-sm text-[#2D2623] focus:outline-none focus:border-[#C24B36]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#4A423D] mb-1.5">
                    Data ważności
                  </label>
                  <input
                    type="date"
                    value={expiresOn}
                    onChange={(e) => setExpiresOn(e.target.value)}
                    className="w-full bg-[#FDFBF7] border border-[#E5DFD6] rounded-xl px-3.5 py-2.5 text-sm text-[#2D2623] focus:outline-none focus:border-[#C24B36]"
                  />
                </div>
              </div>

              {formError && (
                <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-100 px-3 py-2 rounded-xl">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSaving}
                className="w-full bg-[#C24B36] hover:bg-[#AD402D] text-white rounded-xl py-3.5 flex items-center justify-center gap-2 font-semibold text-sm shadow-xs active:scale-95 transition-all disabled:opacity-60"
              >
                {isSaving && <Loader2 size={16} className="animate-spin" />}
                {modalMode === "edit" ? "Zapisz zmiany" : "Dodaj do spiżarni"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
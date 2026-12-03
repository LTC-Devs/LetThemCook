"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import AppLayout from "@/components/layout/AppLayout";
import IngredientPicker from "@/components/ui/IngredientPicker";
import LogoutButton from "@/components/auth/LogoutButton";
import CreditsAndDevModal from "@/components/profile/CreditsAndDevModal";
import {
  Save,
  X,
  Loader2,
  ShieldAlert,
  RotateCcw,
  Wheat,
  Milk,
  MilkOff,
  Egg,
  Fish,
  Beef,
  Bean,
  Droplet,
  Utensils,
  Ban,
  ThumbsDown,
  Heart,
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  SlidersHorizontal,
  Code2,
  type LucideIcon,
} from "lucide-react";
import { saveUserFeaturePrefs, updateUserProfile } from "@/lib/api";
import type {
  BlockedIngredient,
  CatalogIngredient,
  FeaturePrefLevel,
  IngredientFeature,
  MeasurementSystem,
  UserFeaturePref,
  UserProfile,
  UserSession,
} from "@/lib/types";

type ProfileStep = "general" | "specific";

const TOAST_DURATION_MS = 4000;

interface FeatureVisual {
  label: string;
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
}

const FEATURE_VISUALS: Record<string, FeatureVisual> = {
  gluten: {
    label: "Gluten",
    icon: Wheat,
    iconBg: "bg-amber-100/80",
    iconColor: "text-amber-700",
  },
  lactose: {
    label: "Laktoza",
    icon: MilkOff,
    iconBg: "bg-sky-100/80",
    iconColor: "text-sky-700",
  },
  milk: {
    label: "Mleko",
    icon: Milk,
    iconBg: "bg-blue-100/70",
    iconColor: "text-blue-700",
  },
  egg: {
    label: "Jaja",
    icon: Egg,
    iconBg: "bg-yellow-100/80",
    iconColor: "text-amber-600",
  },
  eggs: {
    label: "Jaja",
    icon: Egg,
    iconBg: "bg-yellow-100/80",
    iconColor: "text-amber-600",
  },
  fish: {
    label: "Ryby",
    icon: Fish,
    iconBg: "bg-cyan-100/80",
    iconColor: "text-cyan-700",
  },
  meat: {
    label: "Mięso",
    icon: Beef,
    iconBg: "bg-rose-100/80",
    iconColor: "text-rose-700",
  },
  nuts: {
    label: "Orzechy",
    icon: Bean,
    iconBg: "bg-orange-100/80",
    iconColor: "text-orange-800",
  },
  honey: {
    label: "Miód",
    icon: Droplet,
    iconBg: "bg-amber-100/90",
    iconColor: "text-amber-600",
  },
};

const LEVEL_OPTIONS: {
  value: FeaturePrefLevel;
  label: string;
  icon: LucideIcon;
  activeClass: string;
  badgeClass: string;
  cardTintClass: string;
  showForAllergen: boolean;
}[] = [
  {
    value: "allergy",
    label: "Alergia",
    icon: ShieldAlert,
    activeClass: "bg-[#B91C1C] text-white border-[#B91C1C]",
    badgeClass: "bg-red-100 text-[#991B1B]",
    cardTintClass: "border-red-200 bg-red-50/40",
    showForAllergen: true,
  },
  {
    value: "avoid",
    label: "Unikam",
    icon: Ban,
    activeClass: "bg-amber-600 text-white border-amber-600",
    badgeClass: "bg-amber-100 text-amber-800",
    cardTintClass: "border-amber-200 bg-amber-50/40",
    showForAllergen: true,
  },
  {
    value: "dislike",
    label: "Nie lubię",
    icon: ThumbsDown,
    activeClass: "bg-[#8C5A44] text-white border-[#8C5A44]",
    badgeClass: "bg-[#F4DFD3] text-[#7A4B37]",
    cardTintClass: "border-[#E3C7B8] bg-[#FCF4EE]",
    showForAllergen: true,
  },
  {
    value: "prefer",
    label: "Lubię",
    icon: Heart,
    activeClass: "bg-[#52733B] text-white border-[#52733B]",
    badgeClass: "bg-[#DCE6D0] text-[#3F572E]",
    cardTintClass: "border-[#C5D8B2] bg-[#F4F8EF]",
    showForAllergen: false,
  },
];

function getFeatureVisual(rawName: string): FeatureVisual {
  const key = rawName.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (FEATURE_VISUALS[key]) return FEATURE_VISUALS[key];
  const spaced = rawName.replace(/[_-]+/g, " ").trim();
  const label = spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : rawName;
  return {
    label,
    icon: Utensils,
    iconBg: "bg-[#F3EBE1]",
    iconColor: "text-[#6C5D53]",
  };
}

function buildPrefMap(prefs: UserFeaturePref[]): Record<number, FeaturePrefLevel> {
  const map: Record<number, FeaturePrefLevel> = {};
  for (const pref of prefs) {
    map[pref.feature_id] = pref.level;
  }
  return map;
}

interface ToastState {
  id: number;
  message: string;
  isError?: boolean;
  expiresAt: number;
}

interface ProfileClientProps {
  initialProfile: UserProfile;
  catalog: CatalogIngredient[];
  features: IngredientFeature[];
  initialFeaturePrefs: UserFeaturePref[];
  user: UserSession;
}

export default function ProfileClient({
  initialProfile,
  catalog,
  features,
  initialFeaturePrefs,
  user,
}: ProfileClientProps) {
  const pathname = usePathname();
  const [step, setStep] = useState<ProfileStep>(
    features.length > 0 ? "general" : "specific"
  );
  const [expandedFeatureId, setExpandedFeatureId] = useState<number | null>(null);

  const [householdSize, setHouseholdSize] = useState<string>(
    String(initialProfile.household_size)
  );
  const [measurementSystem, setMeasurementSystem] = useState<MeasurementSystem>(
    initialProfile.measurement_system
  );
  const [blocked, setBlocked] = useState<BlockedIngredient[]>(
    initialProfile.blocked_ingredients
  );

  const [savedFeaturePrefs, setSavedFeaturePrefs] = useState<
    Record<number, FeaturePrefLevel>
  >(() => buildPrefMap(initialFeaturePrefs));
  const [featurePrefs, setFeaturePrefs] = useState<Record<number, FeaturePrefLevel>>(() =>
    buildPrefMap(initialFeaturePrefs)
  );

  const [isSaving, setIsSaving] = useState(false);
  const [showCreditsModal, setShowCreditsModal] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const userInitial = user?.first_name ? user.first_name.charAt(0) : "U";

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

  const orderedFeatures = useMemo(() => {
    const rank = (kind: string) => (kind === "allergen" ? 0 : kind === "diet" ? 1 : 2);
    return [...features].sort(
      (a, b) =>
        rank(a.kind) - rank(b.kind) ||
        getFeatureVisual(a.name).label.localeCompare(getFeatureVisual(b.name).label, "pl")
    );
  }, [features]);

  const activeFeatureCount = Object.keys(featurePrefs).length;

  const featureDiff = useMemo(() => {
    const upsert: { feature_id: number; level: FeaturePrefLevel }[] = [];
    const remove: number[] = [];
    const allIds = new Set<number>([
      ...Object.keys(savedFeaturePrefs).map(Number),
      ...Object.keys(featurePrefs).map(Number),
    ]);

    for (const id of allIds) {
      const prev = savedFeaturePrefs[id];
      const next = featurePrefs[id];
      if (prev === next) continue;
      if (next) {
        upsert.push({ feature_id: id, level: next });
      } else {
        remove.push(id);
      }
    }
    return { upsert, remove };
  }, [savedFeaturePrefs, featurePrefs]);

  const hasUnsavedFeatureChanges =
    featureDiff.upsert.length > 0 || featureDiff.remove.length > 0;

  const handleSelectFeatureLevel = (featureId: number, level: FeaturePrefLevel) => {
    setFeaturePrefs((prev) => {
      const next = { ...prev };
      if (next[featureId] === level) {
        delete next[featureId];
      } else {
        next[featureId] = level;
      }
      return next;
    });
    setExpandedFeatureId(null);
  };

  const handleClearSingleFeature = (featureId: number) => {
    setFeaturePrefs((prev) => {
      const next = { ...prev };
      delete next[featureId];
      return next;
    });
    setExpandedFeatureId((current) => (current === featureId ? null : current));
  };

  const handleClearAllFeatures = () => {
    setFeaturePrefs({});
    setExpandedFeatureId(null);
  };

  const handleAddBlocked = (ing: CatalogIngredient) => {
    if (blocked.some((b) => b.id === ing.id)) return;
    setBlocked((prev) => [...prev, { id: ing.id, name: ing.name }]);
  };

  const handleRemoveBlocked = (id: number) => {
    setBlocked((prev) => prev.filter((b) => b.id !== id));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericSize = Number(householdSize);
    if (!Number.isInteger(numericSize) || numericSize < 1 || numericSize > 99) {
      showToast("Wielkość porcji musi być liczbą całkowitą od 1 do 99.", true);
      return;
    }

    setIsSaving(true);

    try {
      const [profileRes, featureRes] = await Promise.all([
        updateUserProfile({
          household_size: numericSize,
          measurement_system: measurementSystem,
          blocked_ingredient_ids: blocked.map((b) => b.id),
        }),
        hasUnsavedFeatureChanges
          ? saveUserFeaturePrefs(featureDiff)
          : Promise.resolve(null),
      ]);

      const errors: string[] = [];

      if (profileRes.ok && profileRes.data) {
        setHouseholdSize(String(profileRes.data.household_size));
        setMeasurementSystem(profileRes.data.measurement_system);
        setBlocked(profileRes.data.blocked_ingredients);
      } else {
        errors.push(profileRes.error || "Nie udało się zapisać ustawień profilu.");
      }

      if (featureRes) {
        if (featureRes.ok && featureRes.data) {
          const freshMap = buildPrefMap(featureRes.data);
          setSavedFeaturePrefs(freshMap);
          setFeaturePrefs(freshMap);
        } else {
          errors.push(featureRes.error || "Nie udało się zapisać alergii i preferencji.");
        }
      }

      if (errors.length > 0) {
        showToast(errors.join(" "), true);
      } else {
        setExpandedFeatureId(null);
        showToast("Zapisano preferencje. Rekomendacje i jednostki zostały zaktualizowane.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <AppLayout userInitial={userInitial}>
        <div className="mb-6 md:mb-8">
          <h1 className="font-nunito text-[2.1rem] md:text-[2.4rem] leading-tight font-extrabold text-[#2D2623] tracking-tight">
            Profil użytkownika
          </h1>
          <p className="hidden md:block text-sm text-[#8C837C] mt-1">
            Dostosuj liczbę porcji, jednostki miar, alergie oraz wykluczone składniki.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"
        >
          {/* Left Column: Account + Portions + Units + Desktop Actions */}
          <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-5">
            <div className="bg-white p-5 rounded-[1.25rem] border border-[#F2ECE4] shadow-xs flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#8C837C] mb-1">
                  Zalogowano jako
                </p>
                <p className="font-nunito text-lg font-extrabold text-[#2D2623] truncate">
                  {user?.first_name} {user?.last_name}
                </p>
                <p className="text-[#8C837C] text-sm truncate">{user?.email}</p>
              </div>
              <div className="w-12 h-12 rounded-full bg-[#F4CBB3] text-[#C24B36] font-nunito font-extrabold text-xl flex items-center justify-center shrink-0">
                {userInitial}
              </div>
            </div>

            <div className="bg-white p-5 rounded-[1.25rem] border border-[#F2ECE4] shadow-xs space-y-4">
              <div>
                <label className="block text-sm font-bold text-[#4A423D] mb-2">
                  Wielkość porcji (osoby):
                </label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={householdSize}
                  onChange={(e) => setHouseholdSize(e.target.value)}
                  className="w-full bg-[#FDFBF7] border border-[#E5DFD6] rounded-xl px-4 py-3 text-[#2D2623] focus:outline-none focus:border-[#C24B36]"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-[#4A423D] mb-2">
                  System miar:
                </label>
                <select
                  value={measurementSystem}
                  onChange={(e) => setMeasurementSystem(e.target.value as MeasurementSystem)}
                  className="w-full bg-[#FDFBF7] border border-[#E5DFD6] rounded-xl px-4 py-3 text-[#2D2623] focus:outline-none focus:border-[#C24B36]"
                >
                  <option value="metric">Metryczny (g, ml)</option>
                  <option value="imperial">Imperialny (oz, fl oz)</option>
                </select>
              </div>
            </div>

            {/* Desktop Action Buttons */}
            <div className="hidden lg:flex flex-col gap-3">
              <button
                type="submit"
                disabled={isSaving}
                className="w-full bg-[#C24B36] hover:bg-[#AD402D] text-white rounded-xl py-4 flex items-center justify-center gap-2 font-semibold shadow-xs active:scale-95 transition-all disabled:opacity-70"
              >
                {isSaving ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Save size={18} strokeWidth={2.5} />
                )}
                Zapisz preferencje
              </button>

              <LogoutButton className="w-full bg-white hover:bg-[#FCF8F3] border border-[#F2ECE4] text-[#C24B36] rounded-xl py-3.5 flex items-center justify-center gap-2 font-semibold shadow-xs active:scale-95 transition-all disabled:opacity-70" />

              <button
                type="button"
                onClick={() => setShowCreditsModal(true)}
                className="w-full bg-[#FDFBF7] hover:bg-[#F3EBE1]/70 border border-[#F2ECE4] text-[#6C5D53] rounded-xl py-3 flex items-center justify-center gap-2 font-semibold text-sm active:scale-95 transition-all"
              >
                <Code2 size={16} strokeWidth={2.3} /> Autorzy i opcje dev
              </button>
            </div>
          </div>

          {/* Right Column: 2-Step Dietary Preferences Card (Generic -> Specific) */}
          <div className="lg:col-span-8 bg-white p-5 md:p-6 rounded-[1.5rem] border border-[#F2ECE4] shadow-xs">
            {/* Step Switcher */}
            {features.length > 0 && (
              <div className="grid grid-cols-2 gap-2 p-1.5 bg-[#FDFBF7] border border-[#F2ECE4] rounded-2xl mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setStep("general");
                    setExpandedFeatureId(null);
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    step === "general"
                      ? "bg-white text-[#2D2623] shadow-xs border border-[#F2ECE4]"
                      : "text-[#8C837C] hover:text-[#2D2623]"
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-extrabold flex items-center justify-center shrink-0 ${
                      step === "general"
                        ? "bg-[#C24B36] text-white"
                        : "bg-[#EFE8DF] text-[#6C5D53]"
                    }`}
                  >
                    1
                  </span>
                  <span className="truncate">Alergie i dieta</span>
                  {activeFeatureCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FDECE4] text-[#C24B36]">
                      {activeFeatureCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStep("specific");
                    setExpandedFeatureId(null);
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    step === "specific"
                      ? "bg-white text-[#2D2623] shadow-xs border border-[#F2ECE4]"
                      : "text-[#8C837C] hover:text-[#2D2623]"
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-extrabold flex items-center justify-center shrink-0 ${
                      step === "specific"
                        ? "bg-[#C24B36] text-white"
                        : "bg-[#EFE8DF] text-[#6C5D53]"
                    }`}
                  >
                    2
                  </span>
                  <span className="truncate">Konkretne składniki</span>
                  {blocked.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FDECE4] text-[#C24B36]">
                      {blocked.length}
                    </span>
                  )}
                </button>
              </div>
            )}

            <AnimatePresence mode="wait">
              {step === "general" && features.length > 0 ? (
                <motion.div
                  key="step-general"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.16 }}
                >
                  <div className="flex items-start justify-between gap-3 mb-1">
                    <div>
                      <h2 className="font-nunito text-lg font-extrabold text-[#2D2623]">
                        Krok 1: Ogólne alergie i dieta
                      </h2>
                      <p className="text-xs md:text-sm text-[#8C837C] mt-0.5">
                        Kliknij kategorię, aby określić alergię, unikanie lub preferencję.
                      </p>
                    </div>

                    {activeFeatureCount > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAllFeatures}
                        className="text-xs font-bold text-[#8C837C] hover:text-[#C24B36] inline-flex items-center gap-1 shrink-0 pt-1 transition-colors"
                      >
                        <RotateCcw size={12} strokeWidth={2.5} />
                        Wyczyść
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start mt-5">
                    {orderedFeatures.map((feature) => {
                      const visual = getFeatureVisual(feature.name);
                      const FeatureIcon = visual.icon;
                      const currentLevel = featurePrefs[feature.id];
                      const activeMeta = LEVEL_OPTIONS.find(
                        (opt) => opt.value === currentLevel
                      );
                      const isExpanded = expandedFeatureId === feature.id;
                      const isAllergen = feature.kind === "allergen";
                      const visibleOptions = LEVEL_OPTIONS.filter(
                        (opt) =>
                          !isAllergen || opt.showForAllergen || opt.value === currentLevel
                      );

                      return (
                        <div
                          key={feature.id}
                          className={`rounded-2xl border transition-all ${
                            activeMeta
                              ? activeMeta.cardTintClass
                              : isExpanded
                                ? "bg-white border-[#C24B36]/40 shadow-xs"
                                : "bg-[#FDFBF7] border-[#F2ECE4] hover:border-[#E3B8A0]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 p-3.5">
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() =>
                                setExpandedFeatureId((cur) =>
                                  cur === feature.id ? null : feature.id
                                )
                              }
                              className="flex items-center gap-3 flex-1 min-w-0 text-left"
                            >
                              <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${visual.iconBg} ${visual.iconColor}`}
                              >
                                <FeatureIcon size={20} strokeWidth={2.1} />
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="font-nunito font-extrabold text-[0.98rem] text-[#2D2623] truncate leading-tight">
                                  {visual.label}
                                </p>
                                <p className="text-[11px] font-medium text-[#8C837C] mt-0.5">
                                  {isAllergen ? "Alergen" : "Grupa składników"}
                                </p>
                              </div>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {activeMeta ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedFeatureId((cur) =>
                                        cur === feature.id ? null : feature.id
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${activeMeta.badgeClass}`}
                                  >
                                    <activeMeta.icon size={12} strokeWidth={2.5} />
                                    {activeMeta.label}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleClearSingleFeature(feature.id)}
                                    aria-label={`Usuń ustawienie dla ${visual.label}`}
                                    className="p-1 rounded-full text-[#8C837C] hover:text-[#2D2623] hover:bg-black/5 transition-colors"
                                  >
                                    <X size={14} strokeWidth={2.5} />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  aria-label={`Ustaw dla ${visual.label}`}
                                  onClick={() =>
                                    setExpandedFeatureId((cur) =>
                                      cur === feature.id ? null : feature.id
                                    )
                                  }
                                  className="p-1.5 rounded-full text-[#8C837C] hover:text-[#2D2623] transition-colors"
                                >
                                  <ChevronDown
                                    size={17}
                                    className={`transition-transform duration-200 ${
                                      isExpanded ? "rotate-180 text-[#C24B36]" : ""
                                    }`}
                                  />
                                </button>
                              )}
                            </div>
                          </div>

                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.16 }}
                                className="overflow-hidden"
                              >
                                <div className="px-3.5 pb-3.5 pt-1 border-t border-black/5 flex flex-wrap gap-1.5">
                                  {visibleOptions.map((option) => {
                                    const LevelIcon = option.icon;
                                    const isSelected = currentLevel === option.value;
                                    return (
                                      <button
                                        key={option.value}
                                        type="button"
                                        aria-pressed={isSelected}
                                        onClick={() =>
                                          handleSelectFeatureLevel(feature.id, option.value)
                                        }
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all active:scale-95 ${
                                          isSelected
                                            ? `${option.activeClass} shadow-xs`
                                            : "bg-white border-[#E5DFD6] text-[#6C5D53] hover:border-[#C24B36]/40 hover:text-[#2D2623]"
                                        }`}
                                      >
                                        <LevelIcon size={13} strokeWidth={2.4} />
                                        {option.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>

                  {/* Step 1 Footer */}
                  <div className="mt-6 pt-4 border-t border-[#F2ECE4] flex items-center justify-between gap-3">
                    <span className="text-xs text-[#8C837C]">
                      Chcesz wykluczyć pojedyncze produkty?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setStep("specific");
                        setExpandedFeatureId(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FCF8F3] hover:bg-[#F4CBB3]/40 border border-[#F2ECE4] text-xs font-bold text-[#C24B36] active:scale-95 transition-all shrink-0"
                    >
                      Konkretne składniki
                      <ArrowRight size={14} strokeWidth={2.5} />
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="step-specific"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.16 }}
                >
                  <div className="flex items-start gap-2.5 mb-4">
                    <div className="w-9 h-9 rounded-xl bg-[#FDE4D8] text-[#C24B36] flex items-center justify-center shrink-0 mt-0.5">
                      <SlidersHorizontal size={18} strokeWidth={2.2} />
                    </div>
                    <div>
                      <h2 className="font-nunito text-lg font-extrabold text-[#2D2623]">
                        {features.length > 0
                          ? "Krok 2: Konkretne blokowane składniki"
                          : "Blokowane składniki"}
                      </h2>
                      <p className="text-xs md:text-sm text-[#8C837C] mt-0.5">
                        Wyklucz pojedyncze produkty z katalogu (np. kminek, wątróbka), niezależnie
                        od ogólnych ustawień.
                      </p>
                    </div>
                  </div>

                  {blocked.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-4">
                      {blocked.map((item) => (
                        <span
                          key={item.id}
                          className="inline-flex items-center gap-1.5 bg-[#FDE4D8] text-[#A65B3E] text-xs font-bold px-3 py-1.5 rounded-full"
                        >
                          {item.name}
                          <button
                            type="button"
                            onClick={() => handleRemoveBlocked(item.id)}
                            aria-label={`Odblokuj ${item.name}`}
                            className="hover:text-[#2D2623]"
                          >
                            <X size={13} strokeWidth={2.5} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <IngredientPicker
                    catalog={catalog}
                    measurementSystem={measurementSystem}
                    excludeIds={blocked.map((b) => b.id)}
                    listClassName="max-h-60 lg:max-h-80"
                    placeholder="Szukaj konkretnego składnika do zablokowania..."
                    onSelect={handleAddBlocked}
                  />

                  {features.length > 0 && (
                    <div className="mt-6 pt-4 border-t border-[#F2ECE4] flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setStep("general")}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FDFBF7] hover:bg-[#F3EBE1]/60 border border-[#F2ECE4] text-xs font-bold text-[#6C5D53] active:scale-95 transition-all"
                      >
                        <ArrowLeft size={14} strokeWidth={2.5} />
                        Wróć do ogólnych
                      </button>
                      <span className="text-xs text-[#8C837C]">
                        Zablokowane: {blocked.length}
                      </span>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Mobile Action Buttons at Bottom */}
          <div className="lg:hidden flex flex-col gap-3">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full bg-[#C24B36] text-white rounded-xl py-4 flex items-center justify-center gap-2 font-semibold shadow-sm active:scale-95 transition-transform disabled:opacity-70"
            >
              {isSaving ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Save size={18} strokeWidth={2.5} />
              )}
              Zapisz preferencje
            </button>

            <LogoutButton className="w-full bg-white border border-[#F2ECE4] text-[#C24B36] rounded-xl py-4 flex items-center justify-center gap-2 font-semibold shadow-sm active:scale-95 transition-transform disabled:opacity-70" />

            <button
              type="button"
              onClick={() => setShowCreditsModal(true)}
              className="w-full bg-[#FDFBF7] border border-[#F2ECE4] text-[#6C5D53] rounded-xl py-3.5 flex items-center justify-center gap-2 font-semibold text-sm active:scale-95 transition-transform"
            >
              <Code2 size={16} strokeWidth={2.3} /> Autorzy i opcje dev
            </button>
          </div>
        </form>
      </AppLayout>

      <CreditsAndDevModal
        open={showCreditsModal}
        onClose={() => setShowCreditsModal(false)}
      />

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
    </>
  );
}
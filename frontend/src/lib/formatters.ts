import type { BaseUnit, MeasurementSystem } from "./types";

const MONTHS = [
  "STYCZNIA", "LUTEGO", "MARCA", "KWIETNIA", "MAJA", "CZERWCA",
  "LIPCA", "SIERPNIA", "WRZEŚNIA", "PAŹDZIERNIKA", "LISTOPADA", "GRUDNIA",
];
const SHORT_MONTHS = ["STY", "LUT", "MAR", "KWI", "MAJ", "CZE", "LIP", "SIE", "WRZ", "PAŹ", "LIS", "GRU"];
const DAYS = ["NIEDZ", "PON", "WT", "ŚR", "CZW", "PT", "SOB"];
const SHORT_DAYS = ["ND", "PN", "WT", "ŚR", "CZ", "PT", "SB"];

const GRAMS_PER_OZ = 28.349523125;
const ML_PER_FL_OZ = 29.5735295625;

export function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseLocalDate(dateString?: string): Date | null {
  if (!dateString) return null;
  const isoDateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString.trim());
  if (isoDateOnly) {
    const [, year, month, day] = isoDateOnly;
    return new Date(Number(year), Number(month) - 1, Number(day));
  }
  const parsed = new Date(dateString);
  return isNaN(parsed.getTime()) ? null : parsed;
}

export function isToday(dateString?: string): boolean {
  const date = parseLocalDate(dateString);
  if (!date) return false;
  const today = new Date();
  return (
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear()
  );
}

export function formatFullDate(dateString?: string): string {
  const date = parseLocalDate(dateString);
  if (!date) return "BRAK DATY";
  return `${DAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export function formatCardDate(dateString?: string) {
  const date = parseLocalDate(dateString);
  if (!date) {
    return { dayName: "--", dayNumber: "--", month: "---" };
  }
  return {
    dayName: SHORT_DAYS[date.getDay()],
    dayNumber: String(date.getDate()).padStart(2, "0"),
    month: SHORT_MONTHS[date.getMonth()],
  };
}

export function formatShortDate(dateString?: string | null): string {
  const date = parseLocalDate(dateString || undefined);
  if (!date) return "";
  return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`;
}

export function formatIngredientsSummary(ingredients?: string[]): string {
  if (!ingredients || ingredients.length === 0) return "Brak składników.";
  const shown = ingredients.slice(0, 6).join(", ");
  const suffix = ingredients.length > 6 ? ` i ${ingredients.length - 6} więcej.` : ".";
  return `Danie zawiera: ${shown}${suffix}`;
}

export function formatIngredientsPreview(ingredients?: string[]): string {
  if (!ingredients || ingredients.length === 0) return "Brak informacji o składnikach...";
  const preview = ingredients.slice(0, 2).join(", ");
  return preview.charAt(0).toUpperCase() + preview.slice(1) + (ingredients.length > 2 ? "..." : "");
}

export function getIngredientWord(count?: number): string {
  if (count === undefined || isNaN(count)) return "składników";
  if (count === 1) return "składnika";
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) {
    return "składniki";
  }
  return "składników";
}

function roundClean(value: number): number {
  const abs = Math.abs(value);
  if (abs >= 100) return Math.round(value);
  if (abs >= 10) return Math.round(value * 10) / 10;
  return Math.round(value * 100) / 100;
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = roundClean(value);
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  return normalized.toLocaleString("pl-PL", {
    useGrouping: false,
    maximumFractionDigits: 2,
  });
}

export function getDisplayUnit(unit: BaseUnit, system: MeasurementSystem): string {
  if (unit === "pcs") return "szt.";
  if (system === "imperial") {
    return unit === "g" ? "oz" : "fl oz";
  }
  return unit;
}

export function getMaxManualAmount(unit: BaseUnit, system: MeasurementSystem): number {
  if (unit === "pcs") return 1000;
  if (system === "imperial") return 3500;
  return 100000;
}

export function convertFromBaseUnit(
  amount: number,
  unit: BaseUnit,
  system: MeasurementSystem
): number {
  if (!Number.isFinite(amount)) return 0;
  if (system === "metric" || unit === "pcs") return amount;
  if (unit === "g") return amount / GRAMS_PER_OZ;
  if (unit === "ml") return amount / ML_PER_FL_OZ;
  return amount;
}

export function convertToBaseUnit(
  displayAmount: number,
  unit: BaseUnit,
  system: MeasurementSystem
): number {
  if (!Number.isFinite(displayAmount)) return 0;
  let base = displayAmount;
  if (system === "imperial" && unit !== "pcs") {
    base = unit === "g" ? displayAmount * GRAMS_PER_OZ : displayAmount * ML_PER_FL_OZ;
  }
  // Django DecimalField(max_digits=12, decimal_places=4)
  return Math.round(base * 10000) / 10000;
}

export function formatQuantity(
  rawAmount: string | number | null | undefined,
  unit: BaseUnit,
  system: MeasurementSystem,
  scaleFactor = 1
): string {
  if (rawAmount === null || rawAmount === undefined || rawAmount === "") return "";
  const numeric = Number(rawAmount);
  if (!Number.isFinite(numeric)) return "";
  const scaled = numeric * scaleFactor;
  const converted = convertFromBaseUnit(scaled, unit, system);
  return `${formatNumber(converted)} ${getDisplayUnit(unit, system)}`;
}

export function formatQuantityRange(
  amount: string | null,
  amountMax: string | null,
  unit: BaseUnit,
  system: MeasurementSystem,
  scaleFactor = 1,
  quantityNote = ""
): string {
  if (amount !== null && amountMax !== null) {
    const minVal = convertFromBaseUnit(Number(amount) * scaleFactor, unit, system);
    const maxVal = convertFromBaseUnit(Number(amountMax) * scaleFactor, unit, system);
    return `${formatNumber(minVal)}–${formatNumber(maxVal)} ${getDisplayUnit(unit, system)}`;
  }
  if (amount !== null) {
    return formatQuantity(amount, unit, system, scaleFactor);
  }
  if (amountMax !== null) {
    return formatQuantity(amountMax, unit, system, scaleFactor);
  }
  return quantityNote || "do smaku";
}

export function getPortionWord(count?: number): string {
  if (count === undefined || isNaN(count)) return "porcji";
  if (count === 1) return "porcję";
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) {
    return "porcje";
  }
  return "porcji";
}
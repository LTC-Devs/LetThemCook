import UpcomingCard from "./UpcomingCard";
import type { PlannedHomeMeal } from "@/lib/types";

interface UpcomingMenuProps {
  meals: PlannedHomeMeal[];
  togglingMealId: number | null;
  onReplace: (targetDate: string) => Promise<void> | void;
  onTogglePlan: (meal: PlannedHomeMeal) => void;
}

export default function UpcomingMenu({
  meals,
  togglingMealId,
  onReplace,
  onTogglePlan,
}: UpcomingMenuProps) {
  if (meals.length === 0) return null;

  return (
    <div className="mt-8 lg:mt-0 space-y-4">
      <div className="flex items-end justify-between px-1">
        <h2 className="font-nunito text-2xl font-extrabold text-[#2D2623]">Co dalej w menu</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-3.5">
        {meals.map((meal) => (
          <UpcomingCard
            key={meal.meal_id}
            meal={meal}
            isTogglingPlan={togglingMealId === meal.meal_id}
            onReplace={() => onReplace(meal.target_date)}
            onTogglePlan={() => onTogglePlan(meal)}
          />
        ))}
      </div>
    </div>
  );
}
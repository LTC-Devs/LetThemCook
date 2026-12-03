"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ShoppingBag, Refrigerator, BookOpen } from "lucide-react";

const MOBILE_NAV_ITEMS = [
  { href: "/", label: "Start", icon: Home },
  { href: "/shopping", label: "Lista zakupów", icon: ShoppingBag },
  { href: "/pantry", label: "Spiżarnia", icon: Refrigerator },
];

const DESKTOP_NAV_ITEMS = [
  { href: "/", label: "Start", icon: Home },
  { href: "/recipes", label: "Przepisy", icon: BookOpen },
  { href: "/shopping", label: "Lista zakupów", icon: ShoppingBag },
  { href: "/pantry", label: "Spiżarnia", icon: Refrigerator },
];

export function DesktopNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Nawigacja główna"
      className="hidden md:flex items-center gap-1 bg-white/80 border border-[#F2ECE4] p-1 rounded-2xl shadow-xs"
    >
      {DESKTOP_NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const isActive =
          href === "/" ? pathname === "/" : pathname.startsWith(href);

        return (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm transition-colors whitespace-nowrap ${
              isActive
                ? "bg-[#FDECE4] text-[#C24B36] font-bold"
                : "text-[#6C5D53] hover:text-[#2D2623] hover:bg-[#FDFBF7] font-medium"
            }`}
          >
            <Icon size={17} strokeWidth={isActive ? 2.4 : 2} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 md:hidden bg-[#FDFBF7]/95 backdrop-blur-md border-t border-[#F2ECE4] px-3 py-2 flex items-center justify-around">
      {MOBILE_NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const isActive =
          href === "/" ? pathname === "/" : pathname.startsWith(href);

        return (
          <Link
            key={href}
            href={href}
            className={`flex flex-col items-center justify-center gap-1 px-4 py-2 min-w-[78px] rounded-2xl transition-colors whitespace-nowrap active:scale-95 ${
              isActive
                ? "bg-[#FDECE4] text-[#C24B36]"
                : "text-[#8C837C] hover:text-[#2D2623]"
            }`}
          >
            <Icon size={21} strokeWidth={isActive ? 2.4 : 2} />
            <span
              className={`text-[11px] leading-none ${
                isActive ? "font-bold" : "font-medium"
              }`}
            >
              {label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
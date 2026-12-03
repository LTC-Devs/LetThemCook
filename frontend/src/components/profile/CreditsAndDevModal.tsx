"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  X,
  Code2,
  Users,
  BookOpen,
  Database,
  Scale,
  ExternalLink,
} from "lucide-react";
import { getShowDebugScore, setShowDebugScore } from "@/lib/local-state";

const TEAM_MEMBERS = [
  "Tomasz Ciepliński",
  "Bartosz Miziała",
  "Zofia Mosiek",
  "Nicola Secci",
  "Zuzanna Słapek",
];

const LIBRARIES: { name: string; role: string; license: string }[] = [
  { name: "Next.js & React", role: "Frontend framework", license: "MIT" },
  { name: "Tailwind CSS", role: "Style i układ", license: "MIT" },
  { name: "Framer Motion", role: "Animacje interfejsu", license: "MIT" },
  { name: "Lucide React", role: "Ikony", license: "ISC" },
  { name: "Django & Django REST Framework", role: "Backend i API", license: "BSD-3-Clause" },
  { name: "drf-spectacular", role: "Schemat OpenAPI", license: "BSD-3-Clause" },
  { name: "django-pghistory / pgtrigger", role: "Historia zmian bazy", license: "BSD-3-Clause" },
  { name: "PostgreSQL", role: "Baza danych", license: "PostgreSQL License" },
  { name: "psycopg2", role: "Sterownik PostgreSQL", license: "LGPL-3.0" },
  { name: "Requests", role: "Klient HTTP", license: "Apache-2.0" },
  { name: "PaddleOCR & Qwen3-VL", role: "Digitalizacja książki", license: "Apache-2.0" },
];

interface CreditsAndDevModalProps {
  open: boolean;
  onClose: () => void;
}

export default function CreditsAndDevModal({
  open,
  onClose,
}: CreditsAndDevModalProps) {
  const [showDebugScore, setShowDebugScoreState] = useState(false);

  useEffect(() => {
    if (!open) return;
    setShowDebugScoreState(getShowDebugScore());

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const handleToggleDebugScore = () => {
    const next = !showDebugScore;
    setShowDebugScoreState(next);
    setShowDebugScore(next);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="credits-dev-title"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[88vh] bg-[#FDFBF7] border border-[#F2ECE4] rounded-t-[1.75rem] sm:rounded-[1.75rem] shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-6 py-4 bg-white border-b border-[#F2ECE4] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#F4CBB3]/60 text-[#C24B36] flex items-center justify-center shrink-0">
                  <Code2 size={18} strokeWidth={2.3} />
                </div>
                <div className="min-w-0">
                  <h2
                    id="credits-dev-title"
                    className="font-nunito text-lg font-extrabold text-[#2D2623] truncate"
                  >
                    Autorzy i opcje dev
                  </h2>
                  <p className="text-[11px] font-medium text-[#8C837C]">
                    Let Them Cook · W4ZPI 2026
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Zamknij okno"
                className="p-2 rounded-full text-[#8C837C] hover:text-[#2D2623] hover:bg-[#F3EBE1]/70 transition-colors"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="overflow-y-auto p-5 sm:p-6 space-y-5">
              {/* Developer Options */}
              <section className="bg-white rounded-2xl border border-[#F2ECE4] p-4 shadow-xs">
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-[#C24B36] mb-3">
                  Opcje deweloperskie
                </h3>

                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-nunito font-bold text-sm text-[#2D2623]">
                      Pokaż punktację rekomendacji (debug)
                    </p>
                    <p className="text-xs text-[#8C837C] mt-0.5 leading-relaxed">
                      Wyświetla szczegółowy wynik 0–100 pkt (dostępność, kompletność, termin,
                      preferencje) na kartach przepisów na stronie głównej.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={showDebugScore}
                    aria-label="Pokaż punktację rekomendacji"
                    onClick={handleToggleDebugScore}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${
                      showDebugScore ? "bg-[#52733B]" : "bg-[#DFD7CE]"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-sm transition duration-200 ${
                        showDebugScore ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </section>

              {/* Authors */}
              <section className="bg-white rounded-2xl border border-[#F2ECE4] p-4 shadow-xs space-y-3">
                <div className="flex items-center gap-2 text-[#2D2623]">
                  <Users size={16} className="text-[#C24B36]" strokeWidth={2.3} />
                  <h3 className="font-nunito font-extrabold text-sm">Zespół projektowy</h3>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {TEAM_MEMBERS.map((member) => (
                    <span
                      key={member}
                      className="px-2.5 py-1 rounded-lg bg-[#FDFBF7] border border-[#F2ECE4] text-xs font-semibold text-[#4A423D]"
                    >
                      {member}
                    </span>
                  ))}
                </div>

                <p className="text-xs text-[#8C837C] leading-relaxed">
                  Opiekun projektu:{" "}
                  <span className="font-semibold text-[#4A423D]">mgr inż. Artur Zawisza</span> ·
                  Politechnika Wrocławska (W4ZPI 2026).
                </p>
              </section>

              {/* Cookbook & Open Food Facts */}
              <section className="bg-white rounded-2xl border border-[#F2ECE4] p-4 shadow-xs space-y-3.5">
                <div className="flex items-start gap-2.5">
                  <BookOpen
                    size={16}
                    className="text-[#C24B36] shrink-0 mt-0.5"
                    strokeWidth={2.3}
                  />
                  <div>
                    <h3 className="font-nunito font-extrabold text-sm text-[#2D2623]">
                      Źródło przepisów
                    </h3>
                    <p className="text-xs text-[#6C5D53] mt-0.5 leading-relaxed">
                      Przepisy zdigitalizowane z książki{" "}
                      <span className="font-semibold text-[#2D2623]">Kuchnia Polska (1985)</span>,
                      wykorzystanej za pisemną zgodą na potrzeby projektu.
                    </p>
                  </div>
                </div>

                <div className="h-[1px] bg-[#F2ECE4]" />

                <div className="flex items-start gap-2.5">
                  <Database
                    size={16}
                    className="text-[#52733B] shrink-0 mt-0.5"
                    strokeWidth={2.3}
                  />
                  <div>
                    <h3 className="font-nunito font-extrabold text-sm text-[#2D2623]">
                      Open Food Facts
                    </h3>
                    <p className="text-xs text-[#6C5D53] mt-0.5 leading-relaxed">
                      Dane produktów i rozpoznawanie kodów kreskowych EAN pochodzą z bazy{" "}
                      <a
                        href="https://world.openfoodfacts.org/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[#C24B36] hover:underline inline-flex items-center gap-0.5"
                      >
                        Open Food Facts
                        <ExternalLink size={11} />
                      </a>{" "}
                      udostępnianej na licencji{" "}
                      <a
                        href="https://opendatacommons.org/licenses/odbl/1-0/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[#4A423D] hover:underline"
                      >
                        Open Database License (ODbL 1.0)
                      </a>
                      .
                    </p>
                  </div>
                </div>
              </section>

              {/* Open Source Libraries */}
              <section className="bg-white rounded-2xl border border-[#F2ECE4] p-4 shadow-xs">
                <div className="flex items-center gap-2 text-[#2D2623] mb-2">
                  <Scale size={16} className="text-[#C24B36]" strokeWidth={2.3} />
                  <h3 className="font-nunito font-extrabold text-sm">
                    Biblioteki open-source i licencje
                  </h3>
                </div>
                <p className="text-xs text-[#8C837C] mb-3 leading-relaxed">
                  Aplikacja korzysta z poniższego oprogramowania otwartoźródłowego zgodnie z jego
                  warunkami licencyjnymi:
                </p>

                <ul className="divide-y divide-[#F6F1EA] text-xs">
                  {LIBRARIES.map((lib) => (
                    <li
                      key={lib.name}
                      className="py-2 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-[#2D2623] block truncate">
                          {lib.name}
                        </span>
                        <span className="text-[11px] text-[#8C837C]">{lib.role}</span>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-md bg-[#FDFBF7] border border-[#EFE8DF] font-semibold text-[11px] text-[#6C5D53]">
                        {lib.license}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
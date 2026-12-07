"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

export interface CopyableShoppingItem {
  name: string;
  amount?: string;
}

interface CopyShoppingListButtonProps {
  items: CopyableShoppingItem[];
  onCopied?: (count: number) => void;
  onError?: () => void;
  className?: string;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy fallback
    }
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export default function CopyShoppingListButton({
  items,
  onCopied,
  onError,
  className = "",
}: CopyShoppingListButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    if (items.length === 0) return;

    const formattedLines = items.map((item) => {
      const cleanAmount = item.amount?.trim();
      return cleanAmount ? `- ${item.name} – ${cleanAmount}` : `- ${item.name}`;
    });
    const text = `Lista zakupów:\n${formattedLines.join("\n")}`;

    const ok = await copyTextToClipboard(text);
    if (!ok) {
      onError?.();
      return;
    }

    setCopied(true);
    onCopied?.(items.length);

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={items.length === 0}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold border shadow-xs active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none ${
        copied
          ? "bg-[#DCE6D0] border-[#C5D8B2] text-[#3F572E]"
          : "bg-white hover:bg-[#FCF8F3] border-[#F2ECE4] text-[#2D2623]"
      } ${className}`}
    >
      {copied ? (
        <>
          <Check size={16} strokeWidth={2.6} />
          Skopiowano!
        </>
      ) : (
        <>
          <Copy size={16} className="text-[#C24B36]" strokeWidth={2.3} />
          Kopiuj listę
        </>
      )}
    </button>
  );
}
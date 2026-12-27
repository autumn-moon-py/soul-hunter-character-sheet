"use client";

import { ZONE_LABELS, ZONE_ORDER } from "@/src/content/soul-items";
import type { SoulItemZone } from "@/src/types";
import { cn } from "@/lib/utils";

/** DH 页统一的区域切换控件：绿区 / 黄区 / 红区 */
export function DhZoneTabs({
  value,
  onChange,
}: {
  value: SoulItemZone;
  onChange: (zone: SoulItemZone) => void;
}) {
  return (
    <div className="inline-flex overflow-hidden rounded-md border border-paper-line">
      {ZONE_ORDER.map((zone) => (
        <button
          key={zone}
          type="button"
          aria-pressed={value === zone}
          className={cn(
            "px-2.5 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink",
            value === zone
              ? "bg-ink text-white"
              : "bg-white text-ink-soft hover:bg-paper-hover",
          )}
          onClick={() => onChange(zone)}
        >
          {ZONE_LABELS[zone]}
        </button>
      ))}
    </div>
  );
}

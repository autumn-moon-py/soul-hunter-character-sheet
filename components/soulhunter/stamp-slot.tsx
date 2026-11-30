"use client";

import { X } from "lucide-react";
import type { StampSlot } from "@/src/types";

type StampField = keyof Pick<StampSlot, "dh" | "moduleName" | "date">;

export function StampSlotCard({
  slot,
  stampSrc,
  onChange,
  onRemove,
}: {
  slot: StampSlot;
  stampSrc: string;
  onChange: (field: StampField, value: string) => void;
  onRemove: () => void;
}) {
  return (
    <div className="stamp-slot">
      <img className="stamp-slot-art" src={stampSrc} alt="" draggable={false} />
      {/* 三个透明输入域直接压在章面留白上，不额外盖白底 */}
      <input
        className="stamp-slot-input stamp-slot-input-dh"
        aria-label="大文豪"
        value={slot.dh}
        onChange={(event) => onChange("dh", event.target.value)}
      />
      <input
        className="stamp-slot-input stamp-slot-input-module"
        aria-label="模组名"
        value={slot.moduleName}
        onChange={(event) => onChange("moduleName", event.target.value)}
      />
      <input
        className="stamp-slot-input stamp-slot-input-date"
        aria-label="日期"
        value={slot.date}
        onChange={(event) => onChange("date", event.target.value)}
      />
      <button
        type="button"
        className="stamp-slot-remove no-print"
        aria-label="删除章格"
        onClick={onRemove}
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}

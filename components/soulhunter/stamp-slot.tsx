"use client";

import { useState, type MouseEvent } from "react";
import { X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { StampSlot } from "@/src/types";

type StampField = keyof Pick<StampSlot, "dh" | "moduleName" | "date" | "note">;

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
  const [noteOpen, setNoteOpen] = useState(false);

  // 双击章面空白处打开该格备注；双击三个输入域或删除按钮时不触发
  const handleDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("input, textarea, button")) return;
    setNoteOpen(true);
  };

  return (
    <div className="stamp-slot" onDoubleClick={handleDoubleClick}>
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

      <Dialog open={noteOpen} onOpenChange={setNoteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>章格备注</DialogTitle>
          </DialogHeader>
          <Textarea
            value={slot.note ?? ""}
            rows={6}
            aria-label="章格备注"
            autoFocus
            className="resize-none"
            onChange={(event) => onChange("note", event.target.value)}
          />
          <DialogFooter>
            <DialogClose asChild>
              <button
                type="button"
                className="rounded-full bg-[#232323] px-4 py-1.5 text-xs text-white transition-opacity hover:opacity-85"
              >
                完成
              </button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useCharacterStore } from "@/lib/soulhunter/store";
import { Block, Paper } from "./paper-kit";
import { StampSlotCard } from "./stamp-slot";

const STAMP_SRC = "/stamps/da-wenhao-date-v2.png";

/** 把章面图转成 data URL，导出的 HTML 离线打开时仍能显示；按 URL 缓存，换图后强制重新读取 */
let stampCache: { src: string; promise: Promise<string> } | null = null;

function loadStampDataUrl(src: string): Promise<string> {
  if (!stampCache || stampCache.src !== src) {
    const promise = fetch(src)
      .then((response) => {
        if (!response.ok) throw new Error("无法读取章面图");
        return response.blob();
      })
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          }),
      )
      .catch(() => src);
    stampCache = { src, promise };
  }
  return stampCache.promise;
}

export function PageThree() {
  const character = useCharacterStore((state) => state.character);
  const setStampSlotField = useCharacterStore((state) => state.setStampSlotField);
  const addStampSlot = useCharacterStore((state) => state.addStampSlot);
  const removeStampSlot = useCharacterStore((state) => state.removeStampSlot);
  const [stampSrc, setStampSrc] = useState(STAMP_SRC);

  useEffect(() => {
    let active = true;
    loadStampDataUrl(STAMP_SRC).then((url) => {
      if (active) setStampSrc(url);
    });
    return () => {
      active = false;
    };
  }, []);

  const slots = character.stampbook?.slots ?? [];

  return (
    <Paper>
      <Block title="集章册">
        <div className="space-y-2">
          <div className="stamp-grid grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {slots.map((slot) => (
              <StampSlotCard
                key={slot.id}
                slot={slot}
                stampSrc={stampSrc}
                onChange={(field, value) => setStampSlotField(slot.id, field, value)}
                onRemove={() => removeStampSlot(slot.id)}
              />
            ))}
          </div>

          <button
            type="button"
            data-export-hide
            className="no-print flex w-full items-center justify-center gap-1 rounded border border-dashed border-[#c9c1b0] py-1.5 text-[11px] text-[#6b6455] transition-colors hover:border-[#232323] hover:text-[#232323]"
            onClick={addStampSlot}
          >
            <Plus className="h-3.5 w-3.5" />
            添加章格
          </button>
        </div>
      </Block>
    </Paper>
  );
}

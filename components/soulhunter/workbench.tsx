"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useCharacterStore } from "@/lib/soulhunter/store";
import { loadCharacter, saveCharacter } from "@/lib/soulhunter/storage";
import { importCharacterFile } from "@/lib/soulhunter/import-html";
import { Sheet } from "./sheet";
import { WebviewNotice } from "./webview-notice";

interface DropNotice {
  ok: boolean;
  text: string;
}

/** 页面内是否有打开的 Radix 弹窗，有弹窗时不接管拖拽 */
function hasOpenDialog(): boolean {
  return Boolean(document.querySelector('[role="dialog"][data-state="open"]'));
}

function isHtmlFile(file: File): boolean {
  return /\.html?$/i.test(file.name);
}

export default function Workbench() {
  const character = useCharacterStore((state) => state.character);
  const hydrated = useCharacterStore((state) => state.hydrated);
  const setHydrated = useCharacterStore((state) => state.setHydrated);
  const setCharacter = useCharacterStore((state) => state.setCharacter);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<DropNotice | null>(null);
  const dragDepth = useRef(0);

  useEffect(() => {
    const saved = loadCharacter();
    if (saved) {
      setCharacter(saved);
    }
    setHydrated(true);
  }, [setCharacter, setHydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const timeout = window.setTimeout(() => {
      saveCharacter(character);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [character, hydrated]);

  useEffect(() => {
    const hasFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files");

    const handleDragEnter = (event: DragEvent) => {
      if (!hasFiles(event) || hasOpenDialog()) return;
      event.preventDefault();
      dragDepth.current += 1;
      setDragging(true);
    };

    const handleDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = hasOpenDialog() ? "none" : "copy";
      }
    };

    const handleDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    };

    const handleDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      if (hasOpenDialog()) return;

      const file = Array.from(event.dataTransfer?.files ?? []).find(isHtmlFile);
      if (!file) {
        setNotice({ ok: false, text: "请拖入导出的角色卡 HTML 文件。" });
        return;
      }

      void (async () => {
        const result = await importCharacterFile(file);
        if (!result.ok) {
          setNotice({ ok: false, text: result.error });
          return;
        }
        const name =
          result.character.saveName?.trim() ||
          result.character.identity.name.trim() ||
          "无名";
        const imported = { ...result.character, saveName: name };
        saveCharacter(imported);
        setCharacter(imported);
        setNotice({ ok: true, text: `已导入存档「${name}」` });
      })();
    };

    window.addEventListener("dragenter", handleDragEnter);
    window.addEventListener("dragover", handleDragOver);
    window.addEventListener("dragleave", handleDragLeave);
    window.addEventListener("drop", handleDrop);
    return () => {
      window.removeEventListener("dragenter", handleDragEnter);
      window.removeEventListener("dragover", handleDragOver);
      window.removeEventListener("dragleave", handleDragLeave);
      window.removeEventListener("drop", handleDrop);
    };
  }, [setCharacter]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        正在读取本地存档……
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-28 sm:pb-24">
      <WebviewNotice />
      <main id="workbench-main" className="mx-auto max-w-[1320px] px-4 py-5 lg:px-6">
        <Sheet />
      </main>
      <span className="no-print pointer-events-none fixed bottom-1 right-2 z-20 text-[10px] leading-none text-zinc-400">
        {process.env.NEXT_PUBLIC_APP_VERSION}
      </span>

      {dragging ? (
        <div className="no-print pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-zinc-900/40">
          <div className="rounded-xl border border-dashed border-zinc-400 bg-white px-6 py-4 text-sm font-medium text-zinc-700 shadow-lg">
            松开以导入角色卡 HTML
          </div>
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className={
            notice.ok
              ? "no-print fixed left-1/2 top-4 z-[70] -translate-x-1/2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-700 shadow-lg"
              : "no-print fixed left-1/2 top-4 z-[70] -translate-x-1/2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 shadow-lg"
          }
        >
          {notice.text}
        </div>
      ) : null}
    </div>
  );
}

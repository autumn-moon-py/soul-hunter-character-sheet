"use client";

import { useEffect, useState } from "react";
import { Copy, X } from "lucide-react";
import { isWebViewUserAgent } from "@/lib/soulhunter/webview";

const DISMISS_KEY = "soul-hunter.webview-notice-dismissed";

export function WebviewNotice() {
  const [visible, setVisible] = useState(false);
  const [link, setLink] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      // 隐私模式下 sessionStorage 可能不可用，仍然展示提示
    }

    const nav = window.navigator;
    const standalone =
      (nav as Navigator & { standalone?: boolean }).standalone === true;
    if (!isWebViewUserAgent(nav.userAgent, standalone)) return;

    setLink(window.location.href);
    setVisible(true);
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // 忽略存储失败
    }
  };

  const copyLink = async () => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok) {
      const area = document.createElement("textarea");
      area.value = link;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      area.remove();
    }

    if (ok) {
      setCopyState("copied");
    } else {
      setCopyState("failed");
    }
    window.setTimeout(() => setCopyState("idle"), 1800);
  };

  const copyLabel =
    copyState === "copied" ? "已复制" : copyState === "failed" ? "复制失败" : "复制链接";

  return (
    <div
      role="alert"
      className="no-print sticky top-0 z-[60] border-b border-black/20 bg-[#232323] px-3 py-2 text-white shadow-lg"
    >
      <div className="mx-auto flex max-w-[1320px] items-start gap-2 sm:items-center">
        <div className="min-w-0 flex-1 text-[12px] leading-snug">
          <p className="font-medium">当前在应用内置浏览器中打开</p>
          <p className="text-white/70">
            部分功能可能无法使用，建议复制链接后到系统浏览器访问。
          </p>
          <p className="mt-0.5 truncate text-[11px] text-white/45">{link}</p>
        </div>
        <button
          type="button"
          className="shrink-0 rounded-full border border-white/30 px-3 py-1 text-[11px] transition-colors hover:bg-white/10"
          onClick={copyLink}
        >
          <Copy className="mr-1 inline h-3 w-3" />
          {copyLabel}
        </button>
        <button
          type="button"
          aria-label="关闭提示"
          className="shrink-0 rounded-full p-1 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          onClick={dismiss}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

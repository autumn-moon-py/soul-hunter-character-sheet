"use client";

import { useLayoutEffect, useRef } from "react";
import { ChevronDown, X } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EDGE_EXPANSION_ID, catalog } from "@/src/content";
import { useCharacterStore } from "@/lib/soulhunter/store";
import { Block } from "./paper-kit";

function TagRow({
  tag,
  onChange,
  onRemove,
  ariaLabel,
  placeholder,
}: {
  tag: string;
  onChange: (value: string) => void;
  onRemove: () => void;
  ariaLabel: string;
  placeholder: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // 按内容撑高，长标签自动换行，避免在单行输入框里被截断
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [tag]);

  return (
    <div className="group flex items-start gap-1 rounded border border-paper-line-faint bg-white/60 px-1.5 py-1 focus-within:border-paper-line-hover">
      <Textarea
        ref={ref}
        rows={1}
        value={tag}
        aria-label={ariaLabel}
        placeholder={placeholder}
        className="tag-input min-h-0 flex-1 resize-none overflow-hidden border-0 bg-transparent p-0 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
        style={{ minHeight: 0, fontSize: 11, lineHeight: 1.45, padding: "1px 0" }}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // 标签保持单段文本，回车直接结束编辑而不是插入换行
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
      <button
        type="button"
        aria-label={`移除${ariaLabel}`}
        className="mt-[1px] shrink-0 text-ink-hint opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
        onClick={onRemove}
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}

function KarmaTagOptions({
  options,
  onChoose,
}: {
  options: typeof catalog.karmaTags;
  onChoose: (name: string) => void;
}) {
  return (
    <DropdownMenuContent align="start" className="w-80 max-w-[calc(100vw-2rem)]">
      {options.map((option) => (
        <DropdownMenuItem key={option.id} onSelect={() => onChoose(option.name)}>
          <div className="flex flex-col gap-0.5 py-0.5">
            <span className="text-sm font-medium">{option.name}</span>
            <span className="text-xs leading-snug text-muted-foreground">
              {option.description}
            </span>
          </div>
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  );
}

export function ExperienceBlock() {
  const character = useCharacterStore((state) => state.character);
  const setExperienceTags = useCharacterStore((state) => state.setExperienceTags);
  const setStartingKarmaTag = useCharacterStore((state) => state.setStartingKarmaTag);
  const addEmptyKarmaTag = useCharacterStore((state) => state.addEmptyKarmaTag);
  const renameKarmaTag = useCharacterStore((state) => state.renameKarmaTag);
  const removeKarmaTag = useCharacterStore((state) => state.removeKarmaTag);

  const edgeEnabled = character.expansions.includes(EDGE_EXPANSION_ID);
  if (!edgeEnabled) {
    const tags = character.experienceTags;

    return (
      <Block title="经历标签" meta={`${tags.length} / 3`}>
        <div className="space-y-1">
          {tags.map((tag, index) => (
            <TagRow
              key={index}
              tag={tag}
              ariaLabel={`经历标签 ${index + 1}`}
              placeholder="5～15 个字"
              onChange={(value) => {
                const next = [...tags];
                next[index] = value;
                setExperienceTags(next);
              }}
              onRemove={() => setExperienceTags(tags.filter((_, itemIndex) => itemIndex !== index))}
            />
          ))}

          {tags.length < 3 ? (
            <button
              type="button"
              className="flex w-full items-center justify-center rounded border border-dashed border-paper-line py-1 text-pc-xs text-ink-hint transition-colors hover:border-paper-line-hover hover:text-ink"
              onClick={() => setExperienceTags([...tags, ""])}
            >
              + 添加经历标签
            </button>
          ) : null}
        </div>
      </Block>
    );
  }

  const tags = character.karmaTags ?? [];
  const hasStarting = tags.some((tag) => tag.starting);
  const category = character.bond?.category;
  const options = catalog.karmaTags.filter((tag) => tag.category === category);

  return (
    <Block title="业力标签">
      <div className="space-y-1">
        {category && options.length > 0 && !hasStarting ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center justify-between rounded border border-dashed border-paper-line px-1.5 py-1 text-pc-xs text-ink-hint transition-colors hover:border-paper-line-hover hover:text-ink-soft"
              >
                选择初始业力标签
                <ChevronDown className="h-3 w-3" />
              </button>
            </DropdownMenuTrigger>
            <KarmaTagOptions options={options} onChoose={setStartingKarmaTag} />
          </DropdownMenu>
        ) : null}

        {tags.map((tag, index) => (
          <TagRow
            key={index}
            tag={tag.name}
            ariaLabel={`业力标签 ${index + 1}`}
            placeholder=""
            onChange={(value) => renameKarmaTag(index, value)}
            onRemove={() => removeKarmaTag(index)}
          />
        ))}

        <button
          type="button"
          className="flex w-full items-center justify-center rounded border border-dashed border-paper-line py-1 text-pc-xs text-ink-hint transition-colors hover:border-paper-line-hover hover:text-ink"
          onClick={addEmptyKarmaTag}
        >
          + 添加业力标签
        </button>
      </div>
    </Block>
  );
}

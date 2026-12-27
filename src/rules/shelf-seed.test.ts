import { afterEach, describe, expect, it, vi } from "vitest";
import { createLegalCharacter } from "./fixtures";
import {
  SHELF_SCOPES,
  SHELF_SEED_STORAGE_KEY,
  buildShelves,
  createSeededRandom,
  dailyShelfSeed,
  loadShelfSeedState,
  localDateKey,
  nextShelfSeed,
  saveShelfSeedState,
  seededShuffle,
  shelfScopeSeed,
} from "./shelf-seed";
import { SHELF_LIMITS, allKnowledgeCandidates, knowledgeCandidates } from "./soul-items";

describe("每日种子", () => {
  it("derives the same daily seed for the same local date and changes across days", () => {
    const morning = new Date(2026, 11, 27, 1, 0, 0);
    const evening = new Date(2026, 11, 27, 23, 59, 59);
    const nextDay = new Date(2026, 11, 28, 0, 1, 0);

    expect(localDateKey(morning)).toBe("2026-12-27");
    expect(localDateKey(evening)).toBe("2026-12-27");
    expect(dailyShelfSeed(morning)).toBe(dailyShelfSeed(evening));
    expect(dailyShelfSeed(morning)).not.toBe(dailyShelfSeed(nextDay));
    expect(dailyShelfSeed(morning)).toBeGreaterThanOrEqual(0);
  });

  it("advances to a new reproducible seed on reroll", () => {
    const date = new Date(2026, 11, 27);
    const base = dailyShelfSeed(date);
    const next = nextShelfSeed(base, date);
    expect(next).not.toBe(base);
    expect(nextShelfSeed(base, date)).toBe(next);
    expect(nextShelfSeed(next, date)).not.toBe(next);
  });

  it("derives a distinct sub seed for every shelf scope", () => {
    const base = dailyShelfSeed(new Date(2026, 11, 27));
    const seeds = new Set(
      [
        SHELF_SCOPES.green,
        SHELF_SCOPES.yellowItems,
        SHELF_SCOPES.yellowKnowledge,
        SHELF_SCOPES.red,
      ].map((scope) => shelfScopeSeed(base, scope)),
    );
    expect(seeds.size).toBe(4);
  });
});

describe("seededShuffle", () => {
  it("is deterministic and independent of input order", () => {
    const pool = [
      { id: "c" },
      { id: "a" },
      { id: "d" },
      { id: "b" },
      { id: "e" },
    ];
    const seed = 123456;
    const first = seededShuffle(pool, seed).map((item) => item.id);
    const second = seededShuffle([...pool].reverse(), seed).map((item) => item.id);
    expect(first).toEqual(second);
    expect([...first].sort()).toEqual(["a", "b", "c", "d", "e"]);
    expect(seededShuffle(pool, seed + 1).map((item) => item.id)).not.toEqual(first);
  });

  it("produces values in [0, 1)", () => {
    const random = createSeededRandom(42);
    for (let index = 0; index < 20; index += 1) {
      const value = random();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("buildShelves", () => {
  const date = new Date(2026, 11, 27);
  const seed = dailyShelfSeed(date);

  it("keeps every zone identical for the same seed", () => {
    const character = createLegalCharacter();
    const first = buildShelves(seed, character);
    const second = buildShelves(seed, createLegalCharacter());
    expect(second.green.map((item) => item.id)).toEqual(first.green.map((item) => item.id));
    expect(second.yellowItems.map((item) => item.id)).toEqual(
      first.yellowItems.map((item) => item.id),
    );
    expect(second.red.map((item) => item.id)).toEqual(first.red.map((item) => item.id));
    expect(second.yellowKnowledge.map((item) => item.id)).toEqual(
      first.yellowKnowledge.map((item) => item.id),
    );
  });

  it("changes every zone when the shared seed is rerolled", () => {
    const character = createLegalCharacter();
    const before = buildShelves(seed, character);
    const after = buildShelves(nextShelfSeed(seed, date), character);
    expect(after.green.map((item) => item.id)).not.toEqual(before.green.map((item) => item.id));
    expect(after.yellowItems.map((item) => item.id)).not.toEqual(
      before.yellowItems.map((item) => item.id),
    );
    expect(after.red.map((item) => item.id)).not.toEqual(before.red.map((item) => item.id));
    expect(after.yellowKnowledge.map((item) => item.id)).not.toEqual(
      before.yellowKnowledge.map((item) => item.id),
    );
  });

  it("only removes mastered knowledge and refills without reshuffling the rest", () => {
    const character = createLegalCharacter();
    const allCandidates = allKnowledgeCandidates().length;
    const baseline = buildShelves(seed, character);
    const target = baseline.yellowKnowledge[0];
    expect(target).toBeDefined();

    const learned = structuredClone(character);
    if (target.kind === "martial") {
      learned.selections.martialArtIds.push(target.id);
    } else if (target.kind === "spell") {
      learned.selections.spellIds.push(target.id);
    } else {
      learned.style.actionIds.push(target.id);
    }

    expect(allKnowledgeCandidates()).toHaveLength(allCandidates);
    expect(knowledgeCandidates(learned)).toHaveLength(
      knowledgeCandidates(character).length - 1,
    );

    const after = buildShelves(seed, learned);
    const baselineIds = baseline.yellowKnowledge.map((item) => item.id);
    const afterIds = after.yellowKnowledge.map((item) => item.id);
    expect(afterIds).toHaveLength(SHELF_LIMITS.yellowKnowledge);
    expect(afterIds).not.toContain(target.id);
    expect(afterIds.slice(0, SHELF_LIMITS.yellowKnowledge - 1)).toEqual(
      baselineIds.filter((id) => id !== target.id).slice(0, SHELF_LIMITS.yellowKnowledge - 1),
    );
    expect(after.green.map((item) => item.id)).toEqual(baseline.green.map((item) => item.id));
    expect(after.yellowItems.map((item) => item.id)).toEqual(
      baseline.yellowItems.map((item) => item.id),
    );
    expect(after.red.map((item) => item.id)).toEqual(baseline.red.map((item) => item.id));
  });
});

describe("localStorage 种子持久化", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubStorage() {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
      },
    });
    return store;
  }

  it("restores the stored seed only for the same day", () => {
    const store = stubStorage();
    expect(loadShelfSeedState("2026-12-27")).toBeNull();

    saveShelfSeedState({ date: "2026-12-27", seed: 987654 });
    expect(JSON.parse(store.get(SHELF_SEED_STORAGE_KEY) ?? "{}")).toEqual({
      date: "2026-12-27",
      seed: 987654,
    });
    expect(loadShelfSeedState("2026-12-27")).toEqual({ date: "2026-12-27", seed: 987654 });
    expect(loadShelfSeedState("2026-12-28")).toBeNull();
  });

  it("ignores corrupted storage", () => {
    const store = stubStorage();
    store.set(SHELF_SEED_STORAGE_KEY, "{bad json");
    expect(loadShelfSeedState("2026-12-27")).toBeNull();
    store.set(SHELF_SEED_STORAGE_KEY, JSON.stringify({ date: "2026-12-27", seed: "x" }));
    expect(loadShelfSeedState("2026-12-27")).toBeNull();
  });
});

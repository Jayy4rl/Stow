import { describe, expect, it } from "vitest";
import {
  claimNewSavingsMilestones,
  isSavingsMilestoneEarned,
  reachedSavingsMilestones,
} from "./savingsMilestones";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k: string) => data.get(k) ?? null,
    key: (i: number) => Array.from(data.keys())[i] ?? null,
    removeItem: (k: string) => void data.delete(k),
    setItem: (k: string, v: string) => void data.set(k, v),
  } as Storage;
}

describe("savingsMilestones", () => {
  it("detects first deposit and 1000 USDC thresholds in stroops", () => {
    expect(reachedSavingsMilestones("0").map((m) => m.id)).toEqual([]);
    expect(reachedSavingsMilestones("1").map((m) => m.id)).toEqual([
      "first-deposit",
    ]);
    expect(reachedSavingsMilestones("9999999999").map((m) => m.id)).toEqual([
      "first-deposit",
    ]);
    expect(reachedSavingsMilestones("10000000000").map((m) => m.id)).toEqual([
      "first-deposit",
      "saved-1000-usdc",
    ]);
  });

  it("treats missing or malformed totals as zero", () => {
    expect(reachedSavingsMilestones("")).toEqual([]);
    expect(reachedSavingsMilestones("not-a-number")).toEqual([]);
  });

  it("celebrates each milestone once and persists the achievement", () => {
    const storage = memoryStorage();
    const first = claimNewSavingsMilestones("5", storage);
    expect(first.map((m) => m.id)).toEqual(["first-deposit"]);
    expect(isSavingsMilestoneEarned("first-deposit", storage)).toBe(true);

    expect(claimNewSavingsMilestones("5", storage)).toEqual([]);
    expect(
      claimNewSavingsMilestones("10000000000", storage).map((m) => m.id),
    ).toEqual(["saved-1000-usdc"]);
  });

  it("keeps earned badges after the balance drops", () => {
    const storage = memoryStorage();
    claimNewSavingsMilestones("10000000000", storage);
    expect(claimNewSavingsMilestones("0", storage)).toEqual([]);
    expect(isSavingsMilestoneEarned("saved-1000-usdc", storage)).toBe(true);
  });

  it("still reports new milestones when storage is unavailable", () => {
    expect(claimNewSavingsMilestones("1", null).map((m) => m.id)).toEqual([
      "first-deposit",
    ]);
  });
});

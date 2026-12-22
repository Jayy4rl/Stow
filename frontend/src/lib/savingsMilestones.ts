/**
 * Account-wide savings milestones. Amounts are stroops (7 decimals), the
 * unit used by the savings summary API.
 */
export const SAVINGS_MILESTONES = [
  { id: "first-deposit", title: "First deposit", minStroops: "1" },
  {
    id: "saved-1000-usdc",
    title: "1,000 USDC saved",
    minStroops: "10000000000",
  },
] as const;

export type SavingsMilestone = (typeof SAVINGS_MILESTONES)[number];

const STORAGE_PREFIX = "stow-savings-milestone:";

function parseStroops(value: string): bigint {
  try {
    return BigInt(value || "0");
  } catch {
    return BigInt(0);
  }
}

function getStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Milestones the given total has reached, whether or not they were seen before. */
export function reachedSavingsMilestones(
  totalStroops: string,
): SavingsMilestone[] {
  const total = parseStroops(totalStroops);
  return SAVINGS_MILESTONES.filter((m) => total >= BigInt(m.minStroops));
}

/** Whether a milestone has been achieved and recorded on this device. */
export function isSavingsMilestoneEarned(
  id: string,
  storage = getStorage(),
): boolean {
  try {
    return storage?.getItem(STORAGE_PREFIX + id) != null;
  } catch {
    return false;
  }
}

/**
 * Records every milestone the total has reached and returns only the ones
 * that were newly recorded, so each is celebrated exactly once.
 */
export function claimNewSavingsMilestones(
  totalStroops: string,
  storage = getStorage(),
): SavingsMilestone[] {
  return reachedSavingsMilestones(totalStroops).filter((m) => {
    if (isSavingsMilestoneEarned(m.id, storage)) return false;
    try {
      storage?.setItem(STORAGE_PREFIX + m.id, new Date().toISOString());
    } catch {
      // Storage unavailable: still celebrate this session.
    }
    return true;
  });
}

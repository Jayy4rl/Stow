"use client";

import { useEffect, useState } from "react";
import { Award, X } from "lucide-react";
import {
  SAVINGS_MILESTONES,
  claimNewSavingsMilestones,
  isSavingsMilestoneEarned,
  type SavingsMilestone,
} from "@/lib/savingsMilestones";

interface SavingsMilestonesProps {
  /** Grand total in stroops, or null while the summary is loading. */
  totalStroops: string | null;
}

const CONFETTI_PIECES = 18;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Shows earned savings badges and a dismissible celebration for milestones
 * reached since the last visit. Confetti is skipped under reduced motion.
 */
export default function SavingsMilestones({
  totalStroops,
}: SavingsMilestonesProps) {
  const [pending, setPending] = useState<SavingsMilestone[]>([]);
  const [earnedIds, setEarnedIds] = useState<string[]>([]);

  useEffect(() => {
    if (totalStroops === null) return;
    const newlyReached = claimNewSavingsMilestones(totalStroops);
    setPending(newlyReached);
    setEarnedIds(
      SAVINGS_MILESTONES.filter((m) => isSavingsMilestoneEarned(m.id)).map(
        (m) => m.id,
      ),
    );
  }, [totalStroops]);

  const current = pending[0];
  const reduceMotion = prefersReducedMotion();

  return (
    <section aria-label="Savings milestones" className="mt-8">
      <ul className="flex flex-wrap gap-2">
        {SAVINGS_MILESTONES.map((m) => {
          const earned = earnedIds.includes(m.id);
          return (
            <li
              key={m.id}
              data-testid={`milestone-badge-${m.id}`}
              className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
                earned
                  ? "border-brand/40 text-brand"
                  : "border-border text-muted opacity-60"
              }`}
            >
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
              {m.title}
            </li>
          );
        })}
      </ul>

      {current && (
        <div
          role="status"
          className="relative mt-4 overflow-hidden rounded-xl border border-brand/30 bg-background p-4 pr-12"
        >
          {!reduceMotion &&
            Array.from({ length: CONFETTI_PIECES }, (_, i) => (
              <span
                key={i}
                aria-hidden="true"
                className="animate-confetti pointer-events-none absolute top-0 h-2 w-1.5 rounded-sm bg-amber-300"
                style={{
                  left: `${(i * 37) % 100}%`,
                  animationDelay: `${(i % 6) * 0.08}s`,
                  backgroundColor: i % 2 ? "#2dd4bf" : "#fcd34d",
                }}
              />
            ))}
          <p className="text-sm font-semibold text-foreground">
            Milestone unlocked: {current.title}
          </p>
          <button
            type="button"
            aria-label="Dismiss milestone notification"
            onClick={() => setPending((list) => list.slice(1))}
            className="absolute right-3 top-3 rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-brand/50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}

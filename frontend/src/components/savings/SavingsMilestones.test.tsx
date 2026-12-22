import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import SavingsMilestones from "./SavingsMilestones";

describe("SavingsMilestones", () => {
  beforeEach(() => window.localStorage.clear());

  it("shows a dismissible celebration for newly reached milestones", () => {
    render(<SavingsMilestones totalStroops="10000000000" />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Milestone unlocked: First deposit",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss milestone notification" }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Milestone unlocked: 1,000 USDC saved",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss milestone notification" }),
    );
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("does not celebrate again on the next visit but keeps the badges", () => {
    const { unmount } = render(<SavingsMilestones totalStroops="5" />);
    unmount();
    render(<SavingsMilestones totalStroops="5" />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByTestId("milestone-badge-first-deposit")).toHaveClass(
      "text-brand",
    );
    expect(screen.getByTestId("milestone-badge-saved-1000-usdc")).toHaveClass(
      "opacity-60",
    );
  });

  it("renders nothing celebratory while the total is unknown", () => {
    render(<SavingsMilestones totalStroops={null} />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});

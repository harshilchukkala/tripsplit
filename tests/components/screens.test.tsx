import { act, renderHook, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BalancesTab } from "@/components/trip/balances/BalancesTab";
import { ExpenseSheet } from "@/components/trip/expenses/ExpenseSheet";
import { ExpensesTab } from "@/components/trip/expenses/ExpensesTab";
import { Overview } from "@/components/trip/overview/Overview";
import { MemberDetailSheet } from "@/components/trip/people/MemberDetailSheet";
import { PeopleTab } from "@/components/trip/people/PeopleTab";
import { BottomTabs, TopTabs } from "@/components/trip/shell/TabNav";
import { useActiveTab } from "@/components/trip/shell/tabs";
import { expectNoAxeViolations } from "./axe";
import { renderWithTrip, sampleState } from "./trip-fixture";

const noop = () => {};

describe("Overview", () => {
  it("shows the total spent and my balance in words", () => {
    renderWithTrip(<Overview onInvite={noop} />);
    expect(screen.getAllByText("₹12,600").length).toBeGreaterThan(0);
    expect(screen.getByText(/you are owed/i)).toBeInTheDocument();
    expect(screen.getAllByText("₹4,900").length).toBeGreaterThan(0);
  });

  it("has no detectable accessibility violations", async () => {
    renderWithTrip(<Overview onInvite={noop} />);
    await expectNoAxeViolations();
  });
});

describe("Expenses tab", () => {
  it("lists every expense and filters by search", async () => {
    renderWithTrip(<ExpensesTab />);
    expect(screen.getByText("Scooter rental")).toBeInTheDocument();
    expect(screen.getByText("Dinner at Tapri")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox"), "scooter");
    expect(screen.getByText("Scooter rental")).toBeInTheDocument();
    expect(screen.queryByText("Dinner at Tapri")).not.toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    renderWithTrip(<ExpensesTab />);
    await expectNoAxeViolations();
  });
});

describe("Balances tab", () => {
  it("suggests the fewest payments, all towards the person who is owed", () => {
    renderWithTrip(<BalancesTab />);
    expect(screen.getByText(/3 payments settle everything/i)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Mark as settled" })).toHaveLength(3);
  });

  it("records a payment when a transfer is marked as settled", async () => {
    const { actions } = renderWithTrip(<BalancesTab />);
    await userEvent.click(screen.getAllByRole("button", { name: "Mark as settled" })[0]);
    expect(actions.mutate).toHaveBeenCalledWith(
      "/payments",
      "POST",
      expect.objectContaining({ toId: "m_aman0000001", amount: expect.any(Number), note: "Settle up" }),
    );
  });

  it("only lets members record transfers they are part of", () => {
    // Neha owes Aman ₹300; she cannot mark Riya's or Karan's debts as settled.
    renderWithTrip(<BalancesTab />, sampleState({ meId: "m_neha0000001" }));
    expect(screen.getAllByRole("button", { name: "Mark as settled" })).toHaveLength(1);
  });

  it("has no detectable accessibility violations", async () => {
    renderWithTrip(<BalancesTab />);
    await expectNoAxeViolations();
  });
});

describe("People tab and member detail", () => {
  it("lists members with the late joiner's join date", () => {
    renderWithTrip(<PeopleTab onInvite={noop} />);
    for (const name of ["Riya", "Karan", "Neha"]) expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/joined/i)).toHaveLength(4);
  });

  it("shows what a member paid, consumed and their share per category", async () => {
    renderWithTrip(<MemberDetailSheet memberId="m_neha0000001" onClose={noop} />);
    const dialog = screen.getByRole("dialog", { name: "Neha" });
    expect(within(dialog).getByText(/share by category/i)).toBeInTheDocument();
    // Neha only shares the ₹1,200 scooter (₹300), never the hotel or the dinner from before she joined.
    expect(within(dialog).getAllByText(/₹300/).length).toBeGreaterThan(0);
    expect(within(dialog).queryByText("Dinner at Tapri")).not.toBeInTheDocument();
    await expectNoAxeViolations();
  });
});

describe("Add expense sheet", () => {
  it("previews each person's share live and saves exact integer paise", async () => {
    const { actions } = renderWithTrip(<ExpenseSheet open expenseId={null} onClose={noop} />);
    const dialog = screen.getByRole("dialog", { name: "Add expense" });
    await userEvent.type(within(dialog).getByLabelText("Amount"), "1000");
    await userEvent.type(within(dialog).getByLabelText("Description"), "Lunch near the Dargah");
    // Everyone on the trip right now, including Neha who joined two days ago.
    expect(within(dialog).getAllByText("₹250")).toHaveLength(4);
    expect(within(dialog).getByText("Split between 4 people.")).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: "Add expense" }));
    expect(actions.mutate).toHaveBeenCalledWith(
      "/expenses",
      "POST",
      expect.objectContaining({ title: "Lunch near the Dargah", amount: 100_000, category: "food", splitType: "equal" }),
    );
  });

  it("guesses the category from the description", async () => {
    renderWithTrip(<ExpenseSheet open expenseId={null} onClose={noop} />);
    await userEvent.type(screen.getByLabelText("Description"), "Cab to Amer Fort");
    expect(screen.getByRole("button", { name: /transport/i })).toHaveAttribute("aria-pressed", "true");
  });

  it("tracks what is left to assign in an exact split", async () => {
    renderWithTrip(<ExpenseSheet open expenseId={null} onClose={noop} />);
    await userEvent.type(screen.getByLabelText("Amount"), "1000");
    await userEvent.click(screen.getByRole("radio", { name: "Exact" }));
    expect(screen.getByText("₹1,000 left to assign")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Aman's amount"), "400");
    await userEvent.type(screen.getByLabelText("Riya's amount"), "600");
    expect(screen.getByText("Adds up.")).toBeInTheDocument();
  });

  it("does not save and explains why when required fields are missing", async () => {
    const { actions } = renderWithTrip(<ExpenseSheet open expenseId={null} onClose={noop} />);
    await userEvent.click(screen.getByRole("button", { name: "Add expense" }));
    expect(actions.mutate).not.toHaveBeenCalled();
    expect(screen.getByText(/enter an amount above zero/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Amount")).toHaveAttribute("aria-invalid", "true");
  });

  it("is read-only once the trip is closed", () => {
    renderWithTrip(<ExpenseSheet open expenseId="e_dinner00001" onClose={noop} />, sampleState({ status: "closed" }));
    expect(screen.getByText(/this trip is closed/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Amount")).toBeDisabled();
  });

  it("keeps the rest of the page out of reach while open", async () => {
    renderWithTrip(
      <>
        <button type="button">Behind the sheet</button>
        <ExpenseSheet open expenseId={null} onClose={noop} />
      </>,
    );
    const behind = screen.getByText("Behind the sheet");
    expect(behind.closest("[inert]")).not.toBeNull();
    expect(screen.getByLabelText("Amount")).toHaveFocus();
    await expectNoAxeViolations(screen.getByRole("dialog"));
  });
});

describe("Tab navigation", () => {
  it("marks the open section and switches on click", async () => {
    let selected = "";
    renderWithTrip(<TopTabs tab="balances" onSelect={(t) => (selected = t)} />);
    expect(screen.getByRole("button", { name: "Balances" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Summary" })).not.toHaveAttribute("aria-current");
    await userEvent.click(screen.getByRole("button", { name: "Summary" }));
    expect(selected).toBe("summary");
  });

  it("bottom tabs have accessible names", async () => {
    renderWithTrip(<BottomTabs tab="overview" onSelect={noop} />);
    await act(async () => {});
    await expectNoAxeViolations();
  });
});

describe("Editing an expense", () => {
  it("saves changes with the version it was loaded at", async () => {
    const { actions } = renderWithTrip(<ExpenseSheet open expenseId="e_scooter0001" onClose={noop} />);
    const amount = screen.getByLabelText("Amount");
    await userEvent.clear(amount);
    await userEvent.type(amount, "1600");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(actions.mutate).toHaveBeenCalledWith("/expenses/e_scooter0001", "PUT", expect.objectContaining({ amount: 160_000, version: 1 }));
  });

  it("asks once inline before deleting", async () => {
    const { actions } = renderWithTrip(<ExpenseSheet open expenseId="e_scooter0001" onClose={noop} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(actions.mutate).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Keep it" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await userEvent.click(screen.getAllByRole("button", { name: "Delete" }).at(-1)!);
    expect(actions.mutate).toHaveBeenCalledWith("/expenses/e_scooter0001", "DELETE");
  });

  it("fetches today's rate for a foreign currency and previews shares in rupees", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ rate: 85 }))),
    );
    renderWithTrip(<ExpenseSheet open expenseId={null} onClose={noop} />);
    await userEvent.type(screen.getByLabelText("Amount"), "40");
    await userEvent.selectOptions(screen.getByLabelText("Currency"), "USD");
    expect(await screen.findByDisplayValue("85")).toBeInTheDocument();
    expect(screen.getByText("= ₹3,400")).toBeInTheDocument();
    expect(screen.getAllByText("₹850")).toHaveLength(4);
    vi.unstubAllGlobals();
  });

  it("explains when a member tries to charge someone who had not joined yet", async () => {
    renderWithTrip(<ExpenseSheet open expenseId={null} onClose={noop} />, sampleState({ meId: "m_riya0000001" }));
    await userEvent.type(screen.getByLabelText("Amount"), "900");
    await userEvent.type(screen.getByLabelText("Description"), "Old dinner");
    const date = screen.getByLabelText("Date") as HTMLInputElement;
    const weekAgo = new Date(Date.now() - 4 * 86_400_000).toISOString().slice(0, 10);
    await userEvent.clear(date);
    await userEvent.type(date, weekAgo);
    // Neha joined two days ago: she is greyed out, and a member cannot tick her.
    expect(screen.getByRole("checkbox", { name: /neha/i })).toBeDisabled();
    expect(screen.getByText("Split between 3 people.")).toBeInTheDocument();
  });
});

describe("useActiveTab", () => {
  it("follows the URL hash and writes it back when switching", async () => {
    window.history.replaceState(null, "", "/trip/t#balances");
    const { result } = renderHook(() => useActiveTab());
    expect(result.current.tab).toBe("balances");
    act(() => result.current.goTab("summary"));
    expect(result.current.tab).toBe("summary");
    expect(window.location.hash).toBe("#summary");
    act(() => {
      window.location.hash = "route";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(result.current.tab).toBe("route");
  });
});

import { screen, waitFor, within } from "@testing-library/react";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { ToastProvider } from "@/components/ui";
import { MemberDetailSheet } from "@/components/trip/people/MemberDetailSheet";
import { SummaryTab } from "@/components/trip/summary/SummaryTab";
import { saveIdentity } from "@/lib/client/session";
import { expectNoAxeViolations } from "./axe";
import { renderWithTrip, sampleState } from "./trip-fixture";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeAll(() => {
  // Recharts measures its container; jsdom has no layout, so give it a fixed size.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});

describe("Summary tab", () => {
  it("shows totals, per-person figures and the minimal settlement plan", () => {
    renderWithTrip(<SummaryTab />);
    expect(screen.getAllByText("₹12,600").length).toBeGreaterThan(0);
    expect(screen.getByText(/spending by category/i)).toBeInTheDocument();
    expect(screen.getByText(/day-wise spending/i)).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /consumed/i })).toBeInTheDocument();
    expect(screen.getByText(/3 payments/i)).toBeInTheDocument();
  });

  it("lets only the admin close the trip", () => {
    renderWithTrip(<SummaryTab />);
    expect(screen.getByRole("button", { name: /close trip/i })).toBeInTheDocument();
  });

  it("hides closing from members", () => {
    renderWithTrip(<SummaryTab />, sampleState({ meId: "m_riya0000001" }));
    expect(screen.queryByRole("button", { name: /close trip/i })).not.toBeInTheDocument();
  });

  it("shares the summary as plain text", async () => {
    const share = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, share });
    renderWithTrip(<SummaryTab />);
    await userEvent.click(screen.getByRole("button", { name: /^share/i }));
    expect(share).toHaveBeenCalledWith({ text: expect.stringContaining("Karan pays Aman ₹2,900") });
  });

  it("has no detectable accessibility violations", async () => {
    renderWithTrip(<SummaryTab />);
    await expectNoAxeViolations();
  });
});

describe("Marking someone as left", () => {
  it("asks in an in-app dialog first, then records the leave time", async () => {
    const { actions } = renderWithTrip(<MemberDetailSheet memberId="m_karan000001" onClose={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Mark as left" }));
    const dialog = screen.getByRole("alertdialog", { name: "Mark Karan as left?" });
    expect(dialog).toHaveAccessibleDescription(/not be included in expenses dated after now/i);
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await userEvent.click(within(dialog).getAllByRole("button", { name: "Mark as left" })[0]);
    expect(actions.mutate).toHaveBeenCalledWith("/members/m_karan000001", "PATCH", { leftAt: expect.any(String) });
  });

  it("does nothing when the confirmation is cancelled, and Escape only closes the confirmation", async () => {
    const { actions } = renderWithTrip(<MemberDetailSheet memberId="m_karan000001" onClose={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Mark as left" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Karan" })).toBeInTheDocument();
    expect(actions.mutate).not.toHaveBeenCalled();
  });
});

describe("Home", () => {
  const renderHome = () =>
    render(
      <ToastProvider>
        <Home />
      </ToastProvider>,
    );

  it("introduces the app on a first visit", async () => {
    renderHome();
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /open the sample trip/i })).toBeInTheDocument();
    await expectNoAxeViolations();
  });

  it("lists saved trips with my balance", async () => {
    saveIdentity({
      tripId: "t_sample00001",
      tripName: "Rajasthan Trip",
      memberId: "m_aman0000001",
      token: "tok",
      name: "Aman",
      role: "admin",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              trips: [
                {
                  tripId: "t_sample00001",
                  name: "Rajasthan Trip",
                  startDate: "2099-01-01",
                  endDate: "2099-01-06",
                  currency: "INR",
                  status: "active",
                  members: [{ name: "Aman" }, { name: "Riya" }],
                  myNet: 490_000,
                },
              ],
            }),
          ),
      ),
    );
    renderHome();
    expect(await screen.findByText("you are owed ₹4,900")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /rajasthan trip/i })).toHaveAttribute("href", "/trip/t_sample00001");
  });

  it("forgets a trip on this device", async () => {
    saveIdentity({
      tripId: "t_sample00001",
      tripName: "Rajasthan Trip",
      memberId: "m_aman0000001",
      token: "tok",
      name: "Aman",
      role: "admin",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ trips: [] }))),
    );
    renderHome();
    await userEvent.click(await screen.findByRole("button", { name: /remove rajasthan trip from this device/i }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /remove rajasthan trip/i })).not.toBeInTheDocument());
    expect(localStorage.getItem("tripsplit:sessions")).not.toContain("t_sample00001");
  });

  it("joins with a pasted invite link", async () => {
    renderHome();
    await userEvent.type(await screen.findByLabelText(/join with a code/i), "https://tripsplit.app/join/k7q2xm");
    await userEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(push).toHaveBeenCalledWith("/join/K7Q2XM");
  });

  it("opens a fresh sample trip as its admin", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              tripId: "t_demo0000001",
              members: [
                { memberId: "m_a", name: "Aman", token: "ta", role: "admin" },
                { memberId: "m_r", name: "Riya", token: "tr", role: "member" },
              ],
            }),
          ),
      ),
    );
    renderHome();
    await userEvent.click(await screen.findByRole("button", { name: /open the sample trip/i }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/trip/t_demo0000001"));
    expect(JSON.parse(localStorage.getItem("tripsplit:sessions")!).t_demo0000001.active).toBe("m_a");
  });
});

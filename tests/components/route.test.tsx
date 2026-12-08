import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RouteTab } from "@/components/trip/route/RouteTab";
import { expectNoAxeViolations } from "./axe";
import { renderWithTrip, sampleState } from "./trip-fixture";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(handler: (url: string) => unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => new Response(JSON.stringify(handler(url)), { status: 200 })),
  );
}

describe("Route tab", () => {
  it("shows the stops in order with a distance and time estimate", () => {
    renderWithTrip(<RouteTab />);
    const names = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(names).toEqual(["Stop 1: Delhi", "Stop 2: Jaipur", "Stop 3: Pushkar"]);
    expect(screen.getByText(/3 stops/)).toBeInTheDocument();
    expect(screen.getByText(/about .* km/)).toBeInTheDocument();
  });

  it("changes the travel mode of a leg for everyone", async () => {
    const { actions } = renderWithTrip(<RouteTab />);
    await userEvent.selectOptions(screen.getByLabelText("Travel mode from Jaipur to Pushkar"), "bus");
    expect(actions.mutate).toHaveBeenCalledWith("/legs", "PUT", { fromStopId: "s_jaipur00001", toStopId: "s_pushkar0001", mode: "bus" });
  });

  it("moves a stop later through its action menu", async () => {
    const { actions } = renderWithTrip(<RouteTab />);
    await userEvent.click(screen.getByRole("button", { name: "Actions for Jaipur" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /later/i }));
    expect(actions.mutate).toHaveBeenCalledWith("/stops/s_jaipur00001", "PATCH", { moveAfter: "s_pushkar0001" });
  });

  it("inserts a stop between two others with place search", async () => {
    stubFetch((url) => (url.startsWith("/api/geocode") ? { results: [{ label: "Ajmer, Rajasthan, India", lat: 26.45, lng: 74.64 }] } : {}));
    const { actions } = renderWithTrip(<RouteTab />);
    await userEvent.click(screen.getByRole("button", { name: /insert a stop between jaipur and pushkar/i }));
    const dialog = screen.getByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText(/place/i), "Ajmer");
    await userEvent.click(await within(dialog).findByRole("button", { name: /ajmer, rajasthan/i }, { timeout: 3000 }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Add to route" }));
    await waitFor(() =>
      expect(actions.mutate).toHaveBeenCalledWith(
        "/stops",
        "POST",
        expect.objectContaining({ name: "Ajmer", lat: 26.45, lng: 74.64, afterStopId: "s_jaipur00001" }),
      ),
    );
  });

  it("loads place and food ideas for a stop on demand", async () => {
    stubFetch(() => ({ source: "guide", summary: "The Pink City.", places: ["Amber Fort"], food: ["Dal baati churma"], tips: [] }));
    renderWithTrip(<RouteTab />);
    await userEvent.click(screen.getAllByRole("button", { name: /places & food ideas/i })[1]);
    expect(await screen.findByText("Amber Fort")).toBeInTheDocument();
    expect(screen.getByText("Dal baati churma")).toBeInTheDocument();
  });

  it("is read-only once the trip is closed", () => {
    renderWithTrip(<RouteTab />, sampleState({ status: "closed" }));
    expect(screen.queryByRole("button", { name: /add a stop/i })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Travel mode from Jaipur to Pushkar")).toBeDisabled();
    expect(screen.queryByRole("button", { name: /insert a stop/i })).not.toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    renderWithTrip(<RouteTab />);
    await expectNoAxeViolations();
  });
});

describe("Removing a stop", () => {
  it("confirms in the app before deleting the stop for everyone", async () => {
    const { actions } = renderWithTrip(<RouteTab />);
    await userEvent.click(screen.getByRole("button", { name: "Actions for Jaipur" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /remove/i }));
    const dialog = screen.getByRole("alertdialog", { name: "Remove Jaipur?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove stop" }));
    expect(actions.mutate).toHaveBeenCalledWith("/stops/s_jaipur00001", "DELETE");
  });
});

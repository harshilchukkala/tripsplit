import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ErrorPage from "@/app/error";
import NotFound from "@/app/not-found";
import { expectNoAxeViolations } from "./axe";

describe("not-found page", () => {
  it("explains the problem and links home", async () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to your trips" })).toHaveAttribute("href", "/");
    await expectNoAxeViolations();
  });
});

describe("error page", () => {
  it("never shows the raw error, logs it, and retries on request", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const retry = vi.fn();
    render(<ErrorPage error={new Error('relation "trips" does not exist')} retry={retry} />);
    expect(screen.queryByText(/relation/)).not.toBeInTheDocument();
    expect(log).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});

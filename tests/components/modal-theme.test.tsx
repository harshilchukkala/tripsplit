import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Button, Field, Input, Section, Segmented, Sheet, ToastProvider, useToast } from "@/components/ui";
import { setTheme, useTheme, useTokens } from "@/lib/client/theme";
import { expectNoAxeViolations } from "./axe";

function SheetWithToast() {
  const [open, setOpen] = useState(true);
  const toast = useToast();
  return (
    <>
      <button type="button">Page behind</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Edit expense">
        <Button onClick={() => toast("error", "Could not save")}>Save</Button>
      </Sheet>
    </>
  );
}

describe("Sheet as a modal", () => {
  it("makes the page behind inert and restores it on close", async () => {
    render(
      <ToastProvider>
        <SheetWithToast />
      </ToastProvider>,
    );
    const behind = screen.getByText("Page behind");
    expect(behind.closest("[inert]")).not.toBeNull();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(behind.closest("[inert]")).toBeNull();
  });

  it("still announces toasts raised from inside the sheet", async () => {
    render(
      <ToastProvider>
        <SheetWithToast />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Could not save");
    expect(alert.closest("[inert]")).toBeNull();
  });
});

describe("theme", () => {
  it("follows setTheme and exposes a toggle", () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe("light");
    act(() => setTheme("dark"));
    expect(result.current.theme).toBe("dark");
    expect(document.documentElement).toHaveClass("dark");
    expect(localStorage.getItem("tripsplit:theme")).toBe("dark");
    act(() => result.current.toggle());
    expect(result.current.theme).toBe("light");
  });

  it("re-reads design tokens when the theme changes", () => {
    const style = document.createElement("style");
    style.textContent = ":root { --ink: #1a1a1a; } :root.dark { --ink: #ece9e2; }";
    document.head.append(style);
    const { result } = renderHook(() => useTokens(["ink"]));
    expect(result.current.ink).toBe("#1a1a1a");
    act(() => setTheme("dark"));
    expect(result.current.ink).toBe("#ece9e2");
    style.remove();
  });
});

describe("primitives pass an automated accessibility check", () => {
  it("form controls, sections and segmented controls", async () => {
    render(
      <main>
        <Section title="Trip details">
          <Field label="Trip name" hint="Shown to everyone who joins">
            {(p) => <Input {...p} defaultValue="Rajasthan Trip" />}
          </Field>
          <Field label="Budget" error="Enter an amount above zero.">
            {(p) => <Input {...p} defaultValue="" />}
          </Field>
          <Segmented
            label="Split method"
            value="equal"
            onChange={() => {}}
            options={[
              { value: "equal", label: "Equally" },
              { value: "exact", label: "Exact" },
            ]}
          />
        </Section>
      </main>,
    );
    await expectNoAxeViolations();
  });
});

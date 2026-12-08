import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  Amount,
  Avatar,
  Button,
  Checkbox,
  Field,
  IconButton,
  initials,
  Input,
  Section,
  Segmented,
  Sheet,
  ThemeToggle,
  ToastProvider,
  useToast,
} from "@/components/ui";
import { mockReducedMotion } from "./match-media";

describe("Button", () => {
  it("is a non-submitting button by default and fires onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    const btn = screen.getByRole("button", { name: "Save" });
    expect(btn).toHaveAttribute("type", "button");
    await userEvent.click(btn);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("is disabled and aria-busy while loading, and ignores clicks", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );
    const btn = screen.getByRole("button", { name: "Save" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("is disabled without aria-busy when only disabled", () => {
    render(<Button disabled>Save</Button>);
    const btn = screen.getByRole("button", { name: "Save" });
    expect(btn).toBeDisabled();
    expect(btn).not.toHaveAttribute("aria-busy");
  });

  it("can be a submit button", () => {
    render(<Button type="submit">Go</Button>);
    expect(screen.getByRole("button", { name: "Go" })).toHaveAttribute("type", "submit");
  });
});

describe("IconButton", () => {
  it("uses its label as the accessible name and tooltip", () => {
    render(
      <IconButton label="Delete stop">
        <svg aria-hidden />
      </IconButton>,
    );
    const btn = screen.getByRole("button", { name: "Delete stop" });
    expect(btn).toHaveAttribute("title", "Delete stop");
    expect(btn).toHaveAttribute("type", "button");
  });
});

describe("Field", () => {
  it("wires the label to the control", () => {
    render(<Field label="Trip name">{(p) => <Input {...p} defaultValue="" />}</Field>);
    const input = screen.getByLabelText("Trip name");
    expect(input.tagName).toBe("INPUT");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).not.toHaveAttribute("aria-describedby");
  });

  it("describes the control with its hint", () => {
    render(
      <Field label="Budget" hint="Optional, in rupees">
        {(p) => <Input {...p} />}
      </Field>,
    );
    expect(screen.getByLabelText("Budget")).toHaveAccessibleDescription("Optional, in rupees");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("marks the control invalid and announces the error instead of the hint", () => {
    render(
      <Field label="Amount" hint="In INR" error="Amount must be greater than zero">
        {(p) => <Input {...p} />}
      </Field>,
    );
    const input = screen.getByLabelText("Amount");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Amount must be greater than zero");
    expect(screen.getByRole("alert")).toHaveTextContent("Amount must be greater than zero");
    expect(screen.queryByText("In INR")).not.toBeInTheDocument();
  });

  it("gives every field a unique id", () => {
    render(
      <>
        <Field label="From">{(p) => <Input {...p} />}</Field>
        <Field label="To">{(p) => <Input {...p} />}</Field>
      </>,
    );
    expect(screen.getByLabelText("From").id).not.toBe(screen.getByLabelText("To").id);
  });
});

describe("Checkbox", () => {
  function Controlled({ onChange }: { onChange: (v: boolean) => void }) {
    const [checked, setChecked] = useState(false);
    return (
      <Checkbox
        checked={checked}
        onChange={(v) => {
          setChecked(v);
          onChange(v);
        }}
        label="Fixed cost"
        description="Booked in advance"
      />
    );
  }

  it("toggles when its label is clicked", async () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    const box = screen.getByRole("checkbox", { name: /Fixed cost/ });
    expect(box).not.toBeChecked();
    await userEvent.click(screen.getByText("Fixed cost"));
    expect(box).toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith(true);
  });

  it("cannot be toggled when disabled", async () => {
    const onChange = vi.fn();
    render(<Checkbox checked={false} onChange={onChange} label="Neha" disabled />);
    const box = screen.getByRole("checkbox", { name: "Neha" });
    expect(box).toBeDisabled();
    await userEvent.click(box);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("Segmented", () => {
  const options = [
    { value: "equal", label: "Equal" },
    { value: "exact", label: "Exact" },
    { value: "shares", label: "Shares" },
  ] as const;

  it("exposes a labelled radio group with one checked option", () => {
    render(<Segmented label="Split type" value="exact" onChange={() => {}} options={[...options]} />);
    expect(screen.getByRole("radiogroup", { name: "Split type" })).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    expect(screen.getByRole("radio", { name: "Exact" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Equal" })).toHaveAttribute("aria-checked", "false");
  });

  it("reports the chosen value", async () => {
    const onChange = vi.fn();
    render(<Segmented label="Split type" value="equal" onChange={onChange} options={[...options]} />);
    await userEvent.click(screen.getByRole("radio", { name: "Shares" }));
    expect(onChange).toHaveBeenCalledWith("shares");
  });
});

describe("Sheet", () => {
  function Harness({ onClose = () => {} }: { onClose?: () => void }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>Open sheet</button>
        <Sheet
          open={open}
          onClose={() => {
            setOpen(false);
            onClose();
          }}
          title="Add expense"
          footer={<button>Save</button>}
        >
          <label htmlFor="t">Title</label>
          <input id="t" />
        </Sheet>
      </>
    );
  }

  it("renders nothing when closed", () => {
    render(
      <Sheet open={false} onClose={() => {}} title="Hidden">
        body
      </Sheet>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders a modal dialog labelled by its title and moves focus inside", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Open sheet" }));
    const dialog = screen.getByRole("dialog", { name: "Add expense" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("closes on Escape and returns focus to the opener", async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const opener = screen.getByRole("button", { name: "Open sheet" });
    await userEvent.click(opener);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(document.body.style.overflow).toBe("");
  });

  it("closes from its Close button", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Open sheet" }));
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("traps Tab and Shift+Tab inside the dialog", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Open sheet" }));
    const close = screen.getByRole("button", { name: "Close" });
    const save = screen.getByRole("button", { name: "Save" });
    expect(close).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByLabelText("Title")).toHaveFocus();
    await userEvent.tab();
    expect(save).toHaveFocus();
    await userEvent.tab();
    expect(close).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(save).toHaveFocus();
  });
});

describe("Amount", () => {
  const fmt = (minor: number) => `Rs ${(minor / 100).toFixed(2)}`;

  it("always exposes the final value to screen readers", () => {
    const { rerender } = render(<Amount value={1000} format={fmt} />);
    expect(screen.getByText("Rs 10.00", { selector: ".sr-only" })).toBeInTheDocument();
    rerender(<Amount value={2500} format={fmt} />);
    // The visible figure animates, but the accessible text jumps straight to the new value.
    expect(screen.getByText("Rs 25.00", { selector: ".sr-only" })).toBeInTheDocument();
  });

  it("hides the animating figure from assistive tech and lands on the final value", async () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
    try {
      const { container, rerender } = render(<Amount value={0} format={fmt} />);
      rerender(<Amount value={9000} format={fmt} />);
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      const visible = container.querySelector('[aria-hidden="true"]');
      expect(visible).toHaveTextContent("Rs 90.00");
    } finally {
      vi.useRealTimers();
    }
  });

  it("jumps straight to the value when the user prefers reduced motion", () => {
    mockReducedMotion(true);
    try {
      const { container, rerender } = render(<Amount value={0} format={fmt} />);
      rerender(<Amount value={4200} format={fmt} />);
      expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent("Rs 42.00");
    } finally {
      mockReducedMotion(false);
    }
  });
});

describe("Section, Avatar and initials", () => {
  it("labels a section region with its heading", () => {
    render(<Section title="Balances">content</Section>);
    expect(screen.getByRole("region", { name: "Balances" })).toHaveTextContent("content");
  });

  it("derives up to two initials", () => {
    expect(initials("Aman")).toBe("A");
    expect(initials("  riya  sharma ")).toBe("RS");
    expect(initials("Karan Vir Singh")).toBe("KV");
  });

  it("hides the decorative avatar from assistive tech", () => {
    const { container } = render(<Avatar name="Neha Gupta" index={11} />);
    const avatar = container.firstElementChild;
    expect(avatar).toHaveAttribute("aria-hidden", "true");
    expect(avatar).toHaveTextContent("NG");
  });
});

describe("ThemeToggle", () => {
  it("switches between light and dark and updates its accessible name", async () => {
    render(<ThemeToggle />);
    await userEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(localStorage.getItem("tripsplit:theme")).toBe("dark");
    await userEvent.click(await screen.findByRole("button", { name: "Switch to light mode" }));
    expect(document.documentElement).not.toHaveClass("dark");
  });
});

describe("Toasts", () => {
  function Trigger() {
    const toast = useToast();
    return (
      <>
        <button onClick={() => toast("success", "Expense saved")}>ok</button>
        <button onClick={() => toast("error", "Could not save")}>fail</button>
      </>
    );
  }

  it("announces success as status and errors as alerts", async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "ok" }));
    expect(screen.getByRole("status")).toHaveTextContent("Expense saved");
    await userEvent.click(screen.getByRole("button", { name: "fail" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save");
  });
});

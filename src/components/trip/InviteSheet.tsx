"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, MessageCircle, Share2 } from "lucide-react";
import { Button, Label, Sheet, Skeleton, useToast } from "@/components/ui";
import { useTheme, useTokens } from "@/lib/client/theme";
import { useTripCtx } from "./ctx";

/** The qrcode library only accepts hex colours; token values may also arrive as rgb(). */
function toHex(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (/^#[0-9a-f]{3,8}$/i.test(value)) return value;
  const rgb = value.match(/^rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/i);
  return rgb ? `#${rgb.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, "0")).join("")}` : undefined;
}

/** Invite by QR code, join code, link, WhatsApp or the native share sheet. */
export function InviteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state } = useTripCtx();
  const toast = useToast();
  const { theme } = useTheme();
  const tokens = useTokens(["ink", "canvas"]);
  const [qr, setQr] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const { joinCode, name } = state.trip;
  const link = origin ? `${origin}/join/${joinCode}` : "";

  // Keep dark modules on a light ground in both themes so every scanner can read the code.
  const dark = toHex(theme === "dark" ? tokens.canvas : tokens.ink);
  const light = toHex(theme === "dark" ? tokens.ink : tokens.canvas);

  useEffect(() => {
    if (!open) return;
    const url = `${window.location.origin}/join/${joinCode}`;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the origin is only known in the browser
    setOrigin(window.location.origin);
    let cancelled = false;
    QRCode.toDataURL(url, { margin: 2, width: 360, color: dark && light ? { dark, light } : undefined })
      .then((data) => !cancelled && setQr(data))
      .catch(() => !cancelled && setQr(null));
    return () => {
      cancelled = true;
    };
  }, [open, joinCode, dark, light]);

  const message = `Join "${name}" on TripSplit to plan the route and split costs: ${link}`;

  async function copy(value: string, what: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast("success", `${what} copied`);
    } catch {
      toast("error", "Could not copy. Long-press to copy instead.");
    }
  }

  function share() {
    if (navigator.share) navigator.share({ title: name, text: message, url: link }).catch(() => undefined);
    else void copy(message, "Invite");
  }

  return (
    <Sheet open={open} onClose={onClose} title="Invite people">
      <p className="text-sm text-muted">Anyone with this link or code can join, even mid-trip. Their join time is recorded, so they only share costs from then on.</p>
      <div className="mt-6 flex flex-wrap items-end gap-6">
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element -- data URL generated on the client
          <img src={qr} alt={`QR code that opens the invite link to ${name}`} className="size-40 rounded-[var(--radius-control)] border border-hairline" />
        ) : (
          <Skeleton className="size-40" />
        )}
        <div>
          <Label>Join code</Label>
          <p className="mt-1 font-serif text-display tracking-[0.12em] text-ink tabular">{joinCode}</p>
          <Button variant="ghost" size="sm" className="-ml-3 mt-1" onClick={() => copy(joinCode, "Code")}>
            <Copy className="size-4" strokeWidth={1.5} aria-hidden /> Copy code
          </Button>
        </div>
      </div>
      <p className="mt-6 truncate text-sm text-muted">{link}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => copy(link, "Link")} disabled={!link}>
          <Copy className="size-4" strokeWidth={1.5} aria-hidden /> Copy link
        </Button>
        <Button variant="outline" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener")} disabled={!link}>
          <MessageCircle className="size-4" strokeWidth={1.5} aria-hidden /> WhatsApp
        </Button>
        <Button variant="outline" onClick={share} disabled={!link}>
          <Share2 className="size-4" strokeWidth={1.5} aria-hidden /> Share
        </Button>
      </div>
    </Sheet>
  );
}

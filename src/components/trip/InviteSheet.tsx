"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, MessageCircle, Share2 } from "lucide-react";
import { Button, Sheet, useToast } from "@/components/ui";
import { useTripCtx } from "./ctx";

export function InviteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state } = useTripCtx();
  const toast = useToast();
  const [qr, setQr] = useState<string | null>(null);
  const [link, setLink] = useState("");

  useEffect(() => {
    if (!open) return;
    const l = `${window.location.origin}/join/${state.trip.joinCode}`;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLink(l);
    QRCode.toDataURL(l, { margin: 1, width: 360, color: { dark: "#10524c" } }).then(setQr).catch(() => setQr(null));
  }, [open, state.trip.joinCode]);

  const text = `Join "${state.trip.name}" on TripSplit to plan the route and split costs: ${link}`;
  async function copy(v: string, what: string) {
    try {
      await navigator.clipboard.writeText(v);
      toast("success", `${what} copied`);
    } catch {
      toast("error", "Could not copy, long-press to copy instead");
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Invite people">
      <div className="space-y-4 text-center">
        <p className="text-sm text-slate-500">Anyone with this link or code can join, even mid-trip. Their join time is recorded so they only share costs from then on.</p>
        <div className="mx-auto w-fit rounded-2xl border border-slate-100 bg-white p-3 shadow-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr ? <img src={qr} alt="QR code for the invite link" className="size-44" /> : <div className="skeleton size-44" />}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Join code</p>
          <button onClick={() => copy(state.trip.joinCode, "Code")} className="mt-1 font-mono text-3xl font-bold tracking-[0.3em] text-brand-700">
            {state.trip.joinCode}
          </button>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2 pl-3 text-left">
          <span className="flex-1 truncate text-sm text-slate-600">{link}</span>
          <Button size="sm" variant="secondary" onClick={() => copy(link, "Link")}>
            <Copy className="size-4" /> Copy
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank")}>
            <MessageCircle className="size-4" /> WhatsApp
          </Button>
          <Button
            variant="secondary"
            onClick={() => (navigator.share ? navigator.share({ title: state.trip.name, text, url: link }).catch(() => {}) : copy(text, "Invite"))}
          >
            <Share2 className="size-4" /> Share
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

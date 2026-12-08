"use client";

import { useParams, useRouter } from "next/navigation";
import { Button, Empty } from "@/components/ui";
import { BackHeader } from "@/components/shell/BackHeader";
import { ClaimList, InviteLoading, InviteSummary, JoinForm } from "@/components/join/InviteParts";
import { useInvite } from "@/components/join/useInvite";

/** Invite landing page: join as a new person, or claim a name the admin already added. */
export default function JoinPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const { preview, loadError, busy, join } = useInvite(code);

  function body() {
    if (loadError)
      return (
        <>
          <h1 className="font-serif text-headline text-ink">Invite not found</h1>
          <Empty action={<Button onClick={() => router.push("/")}>Go to your trips</Button>}>{loadError}</Empty>
        </>
      );
    if (!preview) return <InviteLoading />;
    return (
      <>
        <InviteSummary preview={preview} />
        {preview.trip.status === "closed" ? (
          <p className="mt-8 border-t border-hairline pt-6 text-[15px] text-muted">
            This trip has been closed by its admin, so nobody new can join.
          </p>
        ) : (
          <>
            <JoinForm busy={busy === "new"} onJoin={join} />
            <ClaimList preview={preview} busy={busy} onJoin={join} />
          </>
        )}
      </>
    );
  }

  return (
    <div className="min-h-dvh">
      <BackHeader />
      <main id="main" className="mx-auto max-w-5xl px-6 pb-16 pt-6">
        <div className="max-w-xl">{body()}</div>
      </main>
    </div>
  );
}

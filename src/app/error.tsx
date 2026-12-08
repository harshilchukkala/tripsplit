"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui";
import { StatusPage } from "@/components/shell/StatusPage";

/**
 * Error boundary for every page. Nothing about the error is shown to the user (server errors only
 * carry a digest anyway); it is logged to the console for debugging and the user can retry.
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusPage
      title="Something went wrong"
      actions={
        <Button size="md" onClick={() => retry()}>
          Try again
        </Button>
      }
    >
      The page could not be shown. Your trips and expenses are safe on the server; trying again usually fixes it.
    </StatusPage>
  );
}

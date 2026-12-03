import type { Metadata } from "next";
import Link from "next/link";
import { CloudOff } from "lucide-react";

export const metadata: Metadata = { title: "Offline" };

/** Served by the service worker when a screen hasn't been saved for offline use yet. */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6">
      <div className="max-w-sm text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-warning-soft text-warning-text">
          <CloudOff className="size-6" aria-hidden />
        </span>
        <h1 className="mt-5 text-lg font-semibold text-foreground">This screen isn&apos;t available offline yet</h1>
        <p className="mt-2 text-sm text-muted">
          Screens you&apos;ve opened while connected stay available offline. Go back to the dashboard, or try again
          when you have a connection.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/dashboard" className="btn btn-primary">
            Open dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}

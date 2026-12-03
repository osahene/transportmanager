"use client";

import { useState } from "react";
import { CloudOff, Database, LogOut, Monitor, Moon, RefreshCw, Sun, Trash2 } from "lucide-react";
import PageHeader from "@/app/components/ui/PageHeader";
import Panel from "@/app/components/ui/Panel";
import { Avatar, DetailRow } from "@/app/components/ui/Controls";
import { ConfirmDialog } from "@/app/components/ui/Modal";
import { useTheme, type ThemePreference } from "@/app/lib/theme";
import { clearOfflineData, isOffline, syncOutbox, useNetworkState } from "@/app/lib/offline";
import { idb } from "@/app/lib/offline/db";
import { timeAgo } from "@/app/lib/format";
import { useSession, useSignOut } from "@/app/lib/session";

const themeOptions: { value: ThemePreference; label: string; description: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", description: "Bright and clear for daytime", icon: Sun },
  { value: "dark", label: "Dark", description: "Easier on the eyes at night", icon: Moon },
  { value: "system", label: "System", description: "Match this device's setting", icon: Monitor },
];

export default function SettingsPage() {
  const { preference, setPreference } = useTheme();
  const net = useNetworkState();
  const { user } = useSession();
  const signOut = useSignOut();
  const [confirmClear, setConfirmClear] = useState(false);
  const [storage, setStorage] = useState<string | null>(null);
  const name = user?.full_name || "Account";

  const measureStorage = async () => {
    try {
      const est = await navigator.storage?.estimate?.();
      const saved = await idb.getAll("responses");
      const mb = est?.usage ? (est.usage / 1024 / 1024).toFixed(1) : "?";
      setStorage(`${saved.length} screens of data saved · ${mb} MB used on this device`);
    } catch {
      setStorage("Storage information unavailable");
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Settings" description="Appearance, offline data and your account." />

      <Panel title="Appearance" description="Choose how the app looks on this device.">
        <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Theme">
          {themeOptions.map(({ value, label, description, icon: Icon }) => {
            const active = preference === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setPreference(value)}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  active ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-muted"
                }`}
              >
                <Icon className={`size-5 ${active ? "text-primary-text" : "text-muted"}`} aria-hidden />
                <p className="mt-3 text-sm font-semibold text-foreground">{label}</p>
                <p className="mt-0.5 text-xs text-muted">{description}</p>
              </button>
            );
          })}
        </div>
      </Panel>

      <Panel
        title="Offline & sync"
        description="The app keeps working without internet and syncs your changes automatically when the connection returns."
      >
        <dl className="divide-y divide-border">
          <DetailRow label="Connection">
            <span className={isOffline(net) ? "text-warning-text" : "text-success-text"}>
              {isOffline(net) ? "Offline" : "Online"}
            </span>
          </DetailRow>
          <DetailRow label="Changes waiting to sync">{net.outbox.length}</DetailRow>
          <DetailRow label="Last sync">{net.lastSyncAt ? timeAgo(net.lastSyncAt) : "—"}</DetailRow>
          <DetailRow label="Saved on this device">
            {storage ?? (
              <button type="button" className="text-primary-text hover:underline" onClick={measureStorage}>
                Check
              </button>
            )}
          </DetailRow>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => syncOutbox()}
            disabled={isOffline(net) || net.syncing || net.outbox.length === 0}
          >
            <RefreshCw className={`size-4 ${net.syncing ? "animate-spin" : ""}`} />
            Sync now
          </button>
          <button type="button" className="btn btn-ghost text-danger-text" onClick={() => setConfirmClear(true)}>
            <Trash2 className="size-4" />
            Clear offline data
          </button>
        </div>
        <p className="mt-4 flex items-start gap-2 text-xs text-muted">
          <CloudOff className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Tip: install the app (browser menu → &ldquo;Install app&rdquo; or &ldquo;Add to Home screen&rdquo;) so it opens
          instantly, even with no signal.
        </p>
      </Panel>

      <Panel title="Account">
        <div className="flex items-center gap-4">
          <Avatar name={name} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-foreground">{name}</p>
            <p className="truncate text-sm text-muted">{user?.email}{user?.staff ? ` · ${user.staff.role_display}` : ""}</p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => void signOut()}>
            <LogOut className="size-4" />
            Sign out
          </button>
        </div>
      </Panel>

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={async () => {
          await clearOfflineData();
          setStorage(null);
          setConfirmClear(false);
        }}
        title="Clear offline data?"
        confirmLabel="Clear data"
        message={
          net.outbox.length
            ? `This removes saved screens and ${net.outbox.length} change(s) that haven't synced yet. Unsynced changes will be lost.`
            : "This removes business data saved on this device. It will download again next time you're online."
        }
      >
        <p className="mt-3 flex items-center gap-2 text-xs text-muted">
          <Database className="size-3.5" aria-hidden /> Your account and settings are not affected.
        </p>
      </ConfirmDialog>
    </div>
  );
}

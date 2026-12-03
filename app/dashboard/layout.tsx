"use client";

import { useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "../components/shell/Sidebar";
import Topbar from "../components/shell/Topbar";
import OfflineBanner from "../components/shell/OfflineBanner";
import { useSession } from "../lib/session";

const COLLAPSE_KEY = "yos-tm-sidebar-collapsed";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  useSession(); // refreshes the signed-in profile (a 401 sends the user to /login)
  const collapsed = useSyncExternalStore(subscribe, () => localStorage.getItem(COLLAPSE_KEY) === "1", () => false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    if (mobileNavOpen) setMobileNavOpen(false);
  }

  const toggleCollapsed = () => {
    localStorage.setItem(COLLAPSE_KEY, collapsed ? "0" : "1");
    window.dispatchEvent(new StorageEvent("storage"));
  };

  return (
    <div className="min-h-dvh" style={{ "--sidebar-w": collapsed ? "72px" : "256px" } as React.CSSProperties}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div className="print:hidden">
        <Sidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      </div>
      <div className={`flex min-h-dvh flex-col transition-[padding] duration-200 print:pl-0 ${collapsed ? "lg:pl-[72px]" : "lg:pl-64"}`}>
        <Topbar onOpenMobileNav={() => setMobileNavOpen(true)} />
        <div className="print:hidden">
          <OfflineBanner />
        </div>
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

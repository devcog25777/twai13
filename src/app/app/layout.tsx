import type { Metadata } from "next";
import { LegalFooter } from "@/components/shell/LegalFooter";
import { MobileNav } from "@/components/shell/MobileNav";
import { Sidebar } from "@/components/shell/Sidebar";
import { Topbar } from "@/components/shell/Topbar";

export const metadata: Metadata = { title: { default: "Command Centre", template: "%s · TradingWave AI" } };

/** The signed-in-style app shell: sidebar, topbar with mode badge, bottom nav on phones. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div id="app-root" className="relative flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main id="main" tabIndex={-1} className="flex-1 px-3 pb-6 pt-4 outline-none sm:px-5 lg:px-6">
          {children}
        </main>
        <div className="pb-bottomnav md:pb-0">
          <LegalFooter />
        </div>
      </div>
      <MobileNav />
    </div>
  );
}

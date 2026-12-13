import { CommandHeader } from "@/components/command/CommandHeader";
import { ConnectivityPanel } from "@/components/command/ConnectivityPanel";
import { MonitorList } from "@/components/command/MonitorList";
import { SessionsPanel } from "@/components/command/SessionsPanel";
import { StagesPanel } from "@/components/command/StagesPanel";
import { IndiaWatchPanel, WatchlistPanel } from "@/components/command/WatchlistPanel";
import { TheWave } from "@/components/wave/TheWave";

export default function CommandCentre() {
  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-5">
      <CommandHeader />
      <section className="panel px-4 py-4 sm:px-5" aria-label="Pipeline">
        <TheWave compact title="The Wave" />
      </section>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <StagesPanel />
          <MonitorList />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <SessionsPanel />
          <WatchlistPanel />
          <ConnectivityPanel />
          <IndiaWatchPanel />
        </div>
      </div>
    </div>
  );
}

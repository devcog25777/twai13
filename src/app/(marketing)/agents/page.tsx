import type { Metadata } from "next";
import { Container, PageHeader, RuledList, Section } from "@/components/marketing/blocks";
import { MONITORS } from "@/components/marketing/content";
import { MONITOR_NOTE } from "@/components/marketing/site";
import { TheWave } from "@/components/wave/TheWave";

export const metadata: Metadata = { title: "Monitors" };

export default function MonitorsPage() {
  return (
    <>
      <PageHeader eyebrow="Monitors" title="Eight monitors, each watching one system." intro={MONITOR_NOTE} />
      <Section id="list" eyebrow="The monitors" title="What each one watches." intro="Their status comes from real checks: feed messages, configured credentials, running jobs and your paper book. When there's nothing to do, a monitor says what the next step is.">
        <RuledList items={MONITORS.map((m) => ({ name: m.name, body: m.body }))} />
      </Section>
      <section aria-label="The Wave, right now" className="border-t border-line py-12 sm:py-16">
        <Container>
          <TheWave title="The Wave, right now" />
        </Container>
      </section>
    </>
  );
}

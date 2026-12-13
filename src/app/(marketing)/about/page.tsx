import type { Metadata } from "next";
import { PageHeader, RuledList, Section } from "@/components/marketing/blocks";

export const metadata: Metadata = { title: "About" };

const PRINCIPLES = [
  { name: "Real data or nothing", body: "Every price, status and metric comes from a real source. When something is missing, the screen says so and says what to do next." },
  { name: "Calm by design", body: "Ink neutrals, one accent for actions, gains and losses always with a + or − sign. No alarms unless something needs you." },
  { name: "Limits before speed", body: "Risk checks run before any order can fill, and the kill switch is always one click away." },
  { name: "Your account, your keys", body: "TradingWave connects to your own broker. Secrets stay on the server." },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader eyebrow="About" title="Built for traders who prefer quiet tools." intro="TradingWave AI is a research, backtesting and paper-trading workspace for Indian and crypto markets, built by DevCognix in Bengaluru." />
      <Section id="principles" eyebrow="Principles" title="How it's made.">
        <RuledList items={PRINCIPLES} />
      </Section>
    </>
  );
}

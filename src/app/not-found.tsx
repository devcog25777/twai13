import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6 py-16">
      <p className="eyebrow">404</p>
      <h1 className="mt-2 font-serif text-4xl font-normal">Nothing here.</h1>
      <p className="mt-3 text-fg-secondary">That route or symbol doesn&apos;t exist. Older links to the app now live under /app.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/app" className={buttonClass("primary")}>Open Command Centre</Link>
        <Link href="/" className={buttonClass("outline")}>Home</Link>
      </div>
    </main>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { buttonClass } from "@/components/ui/Button";

export function Container({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6", className)}>{children}</div>;
}

/** A public section: mono eyebrow, serif heading, optional intro, then content. Separated by a rule, not a card. */
export function Section({ id, eyebrow, title, intro, children, className }: {
  id?: string;
  eyebrow?: string;
  title: ReactNode;
  intro?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const hid = id ? `${id}-title` : undefined;
  return (
    <section id={id} aria-labelledby={hid} className={cn("border-t border-line py-12 sm:py-16", className)}>
      <Container>
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-10">
          <div>
            {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
            <h2 id={hid} className="mt-2 font-serif text-[28px] font-normal leading-tight tracking-normal sm:text-[34px]">
              {title}
            </h2>
            {intro ? <p className="mt-3 max-w-md text-[15px] leading-relaxed text-fg-secondary">{intro}</p> : null}
          </div>
          <div className="min-w-0">{children}</div>
        </div>
      </Container>
    </section>
  );
}

/** Ruled list with a term column: the default public layout instead of card grids. */
export function RuledList({ items, numbered = false }: { items: readonly { name: string; body: ReactNode; href?: string }[]; numbered?: boolean }) {
  return (
    <ul className="ruled border-y border-line">
      {items.map((it, i) => (
        <li key={it.name} className="grid gap-1 py-4 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:gap-6">
          <p className="flex items-baseline gap-3 text-[15px] font-medium text-fg">
            {numbered ? <span className="num text-[12px] text-fg-muted">{String(i + 1).padStart(2, "0")}</span> : null}
            {it.href ? (
              <Link href={it.href} className="hover:underline">
                {it.name}
              </Link>
            ) : (
              it.name
            )}
          </p>
          <p className="text-[14.5px] leading-relaxed text-fg-secondary">{it.body}</p>
        </li>
      ))}
    </ul>
  );
}

/** Header for the stub public pages. */
export function PageHeader({ eyebrow, title, intro }: { eyebrow: string; title: string; intro?: ReactNode }) {
  return (
    <Container className="py-12 sm:py-16">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="mt-3 max-w-3xl font-serif text-[36px] font-normal leading-[1.1] tracking-normal sm:text-[48px]">{title}</h1>
      {intro ? <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-fg-secondary">{intro}</p> : null}
    </Container>
  );
}

export function CtaRow({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row", className)}>
      <Link href="/app/paper" className={buttonClass("primary", "lg")}>
        Start paper trading
      </Link>
      <Link href="/app" className={buttonClass("outline", "lg")}>
        Open Command Centre
      </Link>
    </div>
  );
}

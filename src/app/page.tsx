import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { APPS } from "@/lib/apps";
import { BlobBackground } from "@/components/fx/blob-background";
import { PressLink } from "@/components/ui/press-ripple";

export const metadata: Metadata = {
  title: "Home",
  description: "Pick an app to get started",
};

export default function HomePage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[var(--surface-page)]">
      <BlobBackground />

      <main className="relative z-10 mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-6 py-16">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-[var(--text-muted)]">
          Welcome back, Charlie Jeff
        </p>
        <h1 className="mt-3 text-center text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl">
          What would you like to do today?
        </h1>

        <div className="mt-12 grid w-full grid-cols-1 gap-5 motion-stagger sm:grid-cols-2">
          {APPS.map((app) => {
            const Icon = app.icon;
            return (
              <PressLink
                key={app.href}
                href={app.href}
                style={{ background: app.gradient }}
                className="group relative flex min-h-[196px] flex-col justify-between overflow-hidden rounded-2xl p-6 text-white shadow-[0_16px_32px_-12px_rgba(11,26,74,0.45)] motion-spring-lift [--glow-size:260px] hover:shadow-[0_26px_46px_-14px_rgba(11,26,74,0.55)]"
              >
                <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10" />
                <div aria-hidden className="pointer-events-none absolute -right-28 top-8 h-56 w-56 rounded-full bg-white/[0.06]" />

                <div className="relative flex items-start justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15 text-white backdrop-blur-sm transition-[scale] duration-200 ease-out motion-safe:group-hover:scale-105">
                    <Icon size={22} strokeWidth={2} />
                  </div>
                  <ArrowRight size={20} className="text-white/70 transition-[translate] duration-200 ease-out motion-safe:group-hover:translate-x-1" />
                </div>

                <div className="relative mt-4">
                  <h2 className="text-xl font-semibold tracking-tight">{app.title}</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-white/70">{app.description}</p>
                </div>
              </PressLink>
            );
          })}
        </div>

        <p className="mt-12 text-xs text-[var(--text-muted)]">More apps coming soon.</p>
      </main>
    </div>
  );
}

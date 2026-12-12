import Link from "next/link";
import {
  ArrowRight,
  ClockCountdown,
  Coins,
  Lightning,
  ShieldCheck,
  UploadSimple,
} from "@phosphor-icons/react/dist/ssr";
import { getStore } from "@/lib/store";
import { getFiberService } from "@/lib/fiber/service";
import { StorefrontClient } from "@/components/storefront/StorefrontClient";
import { FadeIn, RevealInView } from "@/components/shared/MotionPrimitives";
import { truncateHex } from "@/components/format";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const store = getStore();
  const fiber = getFiberService();

  const [drops, topology] = await Promise.all([
    Promise.resolve(store.listDrops()),
    fiber.getTopologySnapshot(),
  ]);

  const heroDrop = drops.find((d) => d.id === "jakarta-after-rain") ?? drops[0];
  const heroHash = heroDrop?.vault?.paymentHash ?? "0x00000000000000000000000000000000";

  return (
    <div className="bg-canvas">
      {/* Hero: Asymmetric 2-Column Split Fitting Cleanly in Initial Viewport */}
      <section className="border-b border-border-subtle bg-obsidian-grid">
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 items-center gap-10 px-4 pt-10 pb-12 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:pt-14 lg:pb-16">
          {/* Left Column: Focused Copy & Actions (max 3 elements: Headline, Subtext, CTAs) */}
          <FadeIn className="lg:col-span-6">
            <h1 className="text-4xl font-semibold tracking-tight text-text-primary sm:text-5xl lg:text-[3.4rem] lg:leading-[1.06]">
              Your Fiber receipt is the decryption key.
            </h1>

            <p className="mt-5 max-w-[46ch] text-base leading-relaxed text-text-secondary sm:text-lg">
              Download encrypted digital goods before paying. Settle a Nervos CKB Fiber invoice to receive the AES-256-GCM key atomically.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <a
                href="#drops"
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-500 px-5 py-3 text-sm font-semibold text-zinc-950 transition-all hover:bg-emerald-400 active:scale-[0.98]"
              >
                <span>Explore Drops</span>
                <ArrowRight size={16} weight="bold" />
              </a>

              <Link
                href="/studio"
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-border-strong bg-surface px-5 py-3 text-sm font-medium text-text-primary transition-all hover:bg-elevated active:scale-[0.98]"
              >
                <UploadSimple size={16} />
                <span>Drop a File</span>
              </Link>
            </div>
          </FadeIn>

          {/* Right Column: Clean Studio Photograph + Docked Cryptographic Commitment Strip */}
          <FadeIn delay={0.08} className="lg:col-span-6">
            <div className="overflow-hidden rounded-xl border border-white/10 bg-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_24px_60px_-24px_rgba(0,0,0,0.85)]">
              <div className="aspect-[16/10] w-full overflow-hidden bg-canvas">
                <img
                  src="/images/hero-vault.jpg"
                  alt="Keydrop obsidian cryptographic vault prism"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-border-subtle bg-surface px-4 py-3.5 sm:grid-cols-3 sm:items-center">
                <div>
                  <p className="font-mono text-[11px] text-text-muted">Cipher Envelope</p>
                  <p className="mt-0.5 font-mono text-xs font-medium text-text-primary">
                    KDRP v1 / AES-256-GCM
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[11px] text-text-muted">Live HTLC Commitment</p>
                  <p className="mt-0.5 font-mono text-xs font-medium text-emerald-300 tabular-nums">
                    {truncateHex(heroHash, 10, 6)}
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="font-mono text-[11px] text-text-muted">Settlement Rail</p>
                  <p className="mt-0.5 font-mono text-xs font-medium text-text-primary">
                    {topology.mode === "live-fnn"
                      ? "Live 4-Node Fiber Mesh"
                      : "Fiber Protocol Sandbox"}
                  </p>
                </div>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* Curated Interactive Storefront */}
      <StorefrontClient initialDrops={drops} />

      {/* Unit Economics Comparison Strip */}
      <section className="border-t border-border-subtle bg-surface/50">
        <div className="mx-auto max-w-[1400px] px-4 py-16 sm:px-6 lg:px-8">
          <RevealInView>
            <div className="max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-emerald-400">
                Unit Economics
              </p>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">
                Why Fiber Changes Digital Commerce
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-text-secondary">
                Legacy card rails make sub-dollar digital publishing mathematically impossible. Compare net creator payout on a $0.05 serialized chapter and a $0.45 fine-art pack.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Column 1: Card Rails (Stripe) */}
              <div className="flex flex-col justify-between rounded-xl border border-border-subtle bg-canvas p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-text-primary">
                      Card Rails (Stripe)
                    </h3>
                    <Coins size={18} className="text-text-muted" />
                  </div>
                  <p className="mt-1 font-mono text-xs text-text-secondary">
                    $0.30 fixed floor + 2.9% + FX spread
                  </p>

                  <div className="mt-6 grid grid-cols-2 gap-4 border-t border-border-subtle pt-5">
                    <div>
                      <p className="font-mono text-xs text-text-muted">$0.05 Chapter</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-rose-400 tabular-nums">
                        -$0.25
                      </p>
                      <p className="mt-0.5 text-xs text-text-secondary">Negative margin</p>
                    </div>
                    <div>
                      <p className="font-mono text-xs text-text-muted">$0.45 Photo Pack</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-text-primary tabular-nums">
                        $0.14
                      </p>
                      <p className="mt-0.5 text-xs text-text-secondary">69% lost to fees</p>
                    </div>
                  </div>
                </div>

                <p className="mt-6 border-t border-border-subtle pt-4 text-xs leading-relaxed text-text-secondary">
                  Not natively available for resident creators in Indonesia, Vietnam, or the Philippines without offshore LLC overhead.
                </p>
              </div>

              {/* Column 2: Creator Marketplaces (Gumroad) */}
              <div className="flex flex-col justify-between rounded-xl border border-border-subtle bg-canvas p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-text-primary">
                      Custodial Platforms (Gumroad)
                    </h3>
                    <ClockCountdown size={18} className="text-text-muted" />
                  </div>
                  <p className="mt-1 font-mono text-xs text-text-secondary">
                    10% platform fee + $0.50 + 14-day payout hold
                  </p>

                  <div className="mt-6 grid grid-cols-2 gap-4 border-t border-border-subtle pt-5">
                    <div>
                      <p className="font-mono text-xs text-text-muted">$0.05 Chapter</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-rose-400 tabular-nums">
                        -$0.46
                      </p>
                      <p className="mt-0.5 text-xs text-text-secondary">Blocked by floor</p>
                    </div>
                    <div>
                      <p className="font-mono text-xs text-text-muted">$0.45 Photo Pack</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-rose-400 tabular-nums">
                        -$0.11
                      </p>
                      <p className="mt-0.5 text-xs text-text-secondary">Unviable micro-tier</p>
                    </div>
                  </div>
                </div>

                <p className="mt-6 border-t border-border-subtle pt-4 text-xs leading-relaxed text-text-secondary">
                  Holds funds in platform custody, enforces withdrawal minimums, and requires manual spreadsheet splits for collaborators.
                </p>
              </div>

              {/* Column 3: Keydrop on Fiber Network */}
              <div className="flex flex-col justify-between rounded-xl border border-emerald-500/35 bg-surface p-6 shadow-[0_0_32px_-12px_rgba(16,185,129,0.28)]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-emerald-300">
                      Keydrop on Fiber Network
                    </h3>
                    <Lightning size={18} weight="fill" className="text-emerald-400" />
                  </div>
                  <p className="mt-1 font-mono text-xs text-emerald-200/80">
                    ~$0.00005 routing fee / &lt;350 ms / 0% custody
                  </p>

                  <div className="mt-6 grid grid-cols-2 gap-4 border-t border-emerald-500/20 pt-5">
                    <div>
                      <p className="font-mono text-xs text-text-muted">$0.05 Chapter</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
                        $0.0499
                      </p>
                      <p className="mt-0.5 text-xs text-text-secondary">99.9% creator net</p>
                    </div>
                    <div>
                      <p className="font-mono text-xs text-text-muted">$0.45 Photo Pack</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
                        $0.4495
                      </p>
                      <p className="mt-0.5 text-xs text-text-secondary">Instant 3-way split</p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between gap-3 border-t border-emerald-500/20 pt-4">
                  <span className="inline-flex items-center gap-1.5 text-xs text-text-secondary">
                    <ShieldCheck size={15} className="text-emerald-400" />
                    <span>Atomic HTLC preimage decryption</span>
                  </span>
                  <Link
                    href="/network"
                    className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-xs font-medium text-emerald-400 hover:text-emerald-300"
                  >
                    <span>Inspect Channels</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            </div>
          </RevealInView>
        </div>
      </section>
    </div>
  );
}
export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-6 text-center">
      <div className="rounded-xl border border-border-subtle bg-surface px-8 py-6">
        <p className="font-mono text-xs uppercase tracking-widest text-accent">
          Keydrop Backend Online
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-text-primary">
          Zero-Trust Pay-to-Decrypt Commerce on Fiber Network
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          UI storefront placeholder — owned by frontend.
        </p>
      </div>
    </main>
  );
}


import { cn } from "@/lib/utils";
import { SITE } from "@/lib/branding";

export function LogoMark({ className }: { className?: string }) {
  if (SITE.isFreechat) {
    // No face: live 3D hyper logo — layered neural orb, CSS 3D rings/nodes,
    // specular glass core. Animated, reduced-motion safe (globals.css).
    return (
      <span role="img" aria-label="FreeChat live 3D hyper logo" className={cn("fc-hyper-logo shrink-0", className)}>
        <span className="fc-hyper-ring fc-hyper-ring-a" aria-hidden="true" />
        <span className="fc-hyper-ring fc-hyper-ring-b" aria-hidden="true" />
        <span className="fc-hyper-core" aria-hidden="true">
          <svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="fc-neural" x1="6" y1="6" x2="58" y2="58"><stop stopColor="#d9ff7a"/><stop offset=".55" stopColor="#bfff00"/><stop offset="1" stopColor="#5d7a1e"/></linearGradient></defs><path d="M32 5c7 0 10 5 16 7 7 2 11 7 11 14 0 8-6 11-8 18-2 8-8 15-19 15S13 52 10 43C7 35 5 31 5 24 5 14 12 12 18 9c5-3 8-4 14-4Z" fill="url(#fc-neural)"/><path d="M43 23a13 13 0 1 0 0 18" fill="none" stroke="#050705" strokeWidth="7" strokeLinecap="round"/><circle cx="17" cy="18" r="3" fill="#050705"/><circle cx="50" cy="42" r="3.4" fill="#d9ff7a"/><circle cx="43" cy="15" r="2.4" fill="#050705"/></svg>
        </span>
        <span className="fc-hyper-node fc-hyper-node-a" aria-hidden="true" />
        <span className="fc-hyper-node fc-hyper-node-b" aria-hidden="true" />
        <span className="fc-hyper-shine" aria-hidden="true" />
      </span>
    );
  }
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient
          id="brand-chrome"
          x1="32"
          y1="4"
          x2="32"
          y2="60"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#ffffff" />
          <stop offset="0.4" stopColor="#cfdcec" />
          <stop offset="0.52" stopColor="#7f93ab" />
          <stop offset="0.6" stopColor="#eaf4ff" />
          <stop offset="1" stopColor="#8194ad" />
        </linearGradient>
        <linearGradient
          id="brand-arc"
          x1="8"
          y1="52"
          x2="56"
          y2="16"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#1f6fd6" />
          <stop offset="0.5" stopColor="#7dd3ff" />
          <stop offset="1" stopColor="#1f6fd6" />
        </linearGradient>
      </defs>
      <path
        d="M32 4 60 60h-13L32 28 17 60H4L32 4Z"
        fill="url(#brand-chrome)"
      />
      <path
        d="M17 45h30"
        stroke="url(#brand-chrome)"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M6 56c14-4 28-14 38-28 6-8 10-14 14-20"
        stroke="url(#brand-arc)"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Wordmark({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  if (SITE.isFreechat) {
    return (
      <span className={cn("flex flex-col items-start leading-tight", className)}>
        <span className="text-[1.05em] font-semibold tracking-tight text-foreground">FreeChat<br/><span className="text-[#bfff00]">Uncensored</span></span>
        {!compact ? <span className="text-[0.62em] text-muted-foreground">TEAM WORKSTATION</span> : null}
      </span>
    );
  }
  return (
    <span className={cn("flex flex-col items-start leading-none", className)}>
      <span className="font-display text-[1.55em] font-black tracking-[0.14em] text-chrome">
        {SITE.shortName.toUpperCase()}
      </span>
      <span className="font-script -mt-[0.32em] pl-[0.9em] text-[2.05em] leading-none text-script">
        Uncensored
      </span>
      {!compact ? (
        <span className="mt-[0.35em] pl-[0.15em] font-display text-[0.5em] font-medium tracking-[0.35em] text-brand-soft/70">
          CHAT · ASK · EXPLORE · CREATE
        </span>
      ) : null}
    </span>
  );
}

export function BrandLockup({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className={compact ? "size-8" : "size-11"} />
      <Wordmark compact={compact} className={compact ? "text-sm" : "text-base"} />
    </span>
  );
}

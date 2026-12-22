import { cn } from "@/lib/utils";
import { SITE } from "@/lib/branding";

export function LogoMark({ className }: { className?: string }) {
  if (SITE.isFreechat) {
    return (
      <svg viewBox="0 0 64 64" role="img" aria-label="FreeChat logo" className={cn("shrink-0", className)} xmlns="http://www.w3.org/2000/svg">
        <rect width="64" height="64" rx="16" fill="#a3e635" />
        <path d="M18 22.5A6.5 6.5 0 0 1 24.5 16h15A6.5 6.5 0 0 1 46 22.5v11A6.5 6.5 0 0 1 39.5 40H30l-8.2 6.1A1.6 1.6 0 0 1 19 44.8V39.4A6.5 6.5 0 0 1 18 35.2Z" fill="#0a0a0a" />
        <path d="M32 21.5l2.2 5.9 5.9 2.2-5.9 2.2-2.2 5.9-2.2-5.9-5.9-2.2 5.9-2.2Z" fill="#a3e635" />
      </svg>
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
        <span className="text-[1.05em] font-semibold tracking-tight text-foreground">FreeChat <span className="text-lime-400">Uncensored</span></span>
        {!compact ? <span className="text-[0.62em] text-muted-foreground">self-hosted · uncensored</span> : null}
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

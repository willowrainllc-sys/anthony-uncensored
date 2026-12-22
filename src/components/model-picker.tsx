"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Cpu, ImageIcon, Loader2, Sparkles, Video } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  AUTO_ID,
  MODALITY_LABEL,
  type ModelModality,
  type ModelOption,
} from "@/lib/model-catalog";

interface ModelsResponse {
  ok: boolean;
  auto?: ModelOption;
  models: ModelOption[];
}

const STATUS_TEXT: Record<ModelOption["status"], string> = {
  ready: "Ready",
  "needs-key": "Add key in Connectors",
  local: "Needs GPU",
};

function ModalityIcon({ modality }: { modality: ModelModality }) {
  if (modality === "image") return <ImageIcon className="size-3.5" />;
  if (modality === "video") return <Video className="size-3.5" />;
  return <Cpu className="size-3.5" />;
}

export function ModelPicker({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [models, setModels] = useState<ModelOption[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/models", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ModelsResponse | null) => {
        if (cancelled) return;
        if (data?.models) setModels(data.models);
      })
      .catch(() => {
        /* picker stays on Auto */
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const autoOption: ModelOption = useMemo(
    () => ({
      id: AUTO_ID,
      label: "Auto",
      modality: "chat",
      provider: "local",
      blurb: "Picks the best model for each message — chat, images or video.",
      status: "ready",
      auto: true,
    }),
    [],
  );

  const grouped = useMemo(() => {
    const list = models ?? [];
    const order: ModelModality[] = ["chat", "image", "video"];
    return order
      .map((modality) => ({
        modality,
        items: list.filter((m) => m.modality === modality),
      }))
      .filter((group) => group.items.length > 0);
  }, [models]);

  const current =
    value === AUTO_ID
      ? autoOption
      : models?.find((m) => m.id === value) ?? autoOption;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={`Model: ${current.label}`}
          className={cn(
            "inline-flex min-h-9 max-w-[12rem] items-center gap-1.5 rounded-lg border border-border bg-muted/60 px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-brand/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
          )}
        >
          {current.auto ? (
            <Sparkles className="size-3.5 shrink-0 text-brand" />
          ) : (
            <ModalityIcon modality={current.modality} />
          )}
          <span className="truncate">{current.label}</span>
          <ChevronDown className="size-3.5 shrink-0 opacity-70" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-80 p-1.5">
        {loading ? (
          <div className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading models…
          </div>
        ) : (
          <div className="max-h-[60vh] overflow-y-auto">
            <ModelRow
              option={autoOption}
              selected={value === AUTO_ID}
              onSelect={() => {
                onChange(AUTO_ID);
                setOpen(false);
              }}
            />
            {grouped.map((group) => (
              <div key={group.modality} className="mt-1.5">
                <p className="px-3 pb-1 pt-2 font-display text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
                  {MODALITY_LABEL[group.modality]}
                </p>
                {group.items.map((option) => (
                  <ModelRow
                    key={option.id}
                    option={option}
                    selected={value === option.id}
                    onSelect={() => {
                      onChange(option.id);
                      setOpen(false);
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      <a href="/connectors" className="block border-t border-border px-3 py-2.5 text-xs font-medium text-brand hover:underline">Connectors — add API keys (Hugging Face, GitHub, Vercel…)</a>
      </PopoverContent>
    </Popover>
  );
}

function ModelRow({
  option,
  selected,
  onSelect,
}: {
  option: ModelOption;
  selected: boolean;
  onSelect: () => void;
}) {
  const disabled = option.status !== "ready" && !option.auto;
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      className={cn(
        "flex w-full items-start gap-2.5 rounded-md px-3 py-2 text-left transition-colors",
        selected ? "bg-brand/10" : "hover:bg-muted/70",
        disabled && "cursor-not-allowed opacity-55 hover:bg-transparent",
      )}
    >
      <span className="mt-0.5 shrink-0 text-brand">
        {option.auto ? <Sparkles className="size-3.5" /> : <ModalityIcon modality={option.modality} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-medium text-foreground">{option.label}</span>
          {option.tag ? (
            <span className="shrink-0 rounded border border-border px-1 py-0.5 text-[9px] uppercase tracking-wide text-muted-foreground">
              {option.tag}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
          {option.blurb}
        </span>
      </span>
      <span className="mt-0.5 flex shrink-0 items-center gap-1">
        {selected ? <Check className="size-4 text-brand" /> : null}
        {option.status !== "ready" ? (
          <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
            {STATUS_TEXT[option.status]}
          </span>
        ) : null}
      </span>
    </button>
  );
}

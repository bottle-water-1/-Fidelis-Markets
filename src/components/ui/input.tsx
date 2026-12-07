import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";
import type { ComponentProps, ReactNode } from "react";

type InputProps = ComponentProps<"input"> & {
  label?: string;
  hint?: string;
  error?: string;
  icon?: ReactNode;
  trailing?: ReactNode;
};

export function Field({
  label,
  hint,
  error,
  icon,
  trailing,
  className,
  id,
  name,
  children: _children,
  ...props
}: InputProps & { children?: ReactNode }) {
  const inputId = id ?? name ?? undefined;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-[0.78rem] font-medium text-soft">
          {label}
        </label>
      )}
      <div
        className={cn(
          "group flex items-center gap-2.5 rounded-xl border border-line bg-ink-2/80 px-3.5 transition-all",
          "focus-within:border-brand/60 focus-within:ring-4 focus-within:ring-brand/10",
          error && "border-rose/50 focus-within:border-rose/70 focus-within:ring-rose/10",
          className,
        )}
      >
        {icon && (
          <span className="shrink-0 text-muted group-focus-within:text-brand-soft">{icon}</span>
        )}
        <input
          id={inputId}
          name={name}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={cn(
            "h-11 w-full bg-transparent text-sm text-fg placeholder:text-muted/70 focus:outline-none",
            "[color-scheme:inherit]",
          )}
          {...props}
        />
        {trailing}
      </div>
      {error ? (
        <p id={`${inputId}-error`} className="mt-1.5 text-[0.72rem] text-rose" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="mt-1.5 text-[0.72rem] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Select({
  label,
  className,
  error,
  children,
  id,
  name,
  hint,
  ...props
}: ComponentProps<"select"> & { label?: string; error?: string; hint?: string }) {
  const selectId = id ?? name ?? undefined;
  const describedBy = error ? `${selectId}-error` : hint ? `${selectId}-hint` : undefined;
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={selectId} className="mb-1.5 block text-[0.78rem] font-medium text-soft">
          {label}
        </label>
      )}
      <div
        className={cn(
          "relative rounded-xl border border-line bg-ink-2/80 px-3 transition-all",
          "focus-within:border-brand/60 focus-within:ring-4 focus-within:ring-brand/10",
          error && "border-rose/50",
          className,
        )}
      >
        <select
          id={selectId}
          name={name}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className="fm-select h-11 w-full appearance-none bg-transparent pr-10 text-sm text-fg focus:outline-none [color-scheme:inherit]"
          {...props}
        >
          {children}
        </select>
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden>
          <Icon name="ChevronDown" size={15} />
        </span>
      </div>
      {error ? (
        <p id={`${selectId}-error`} className="mt-1.5 text-[0.72rem] text-rose" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${selectId}-hint`} className="mt-1.5 text-[0.72rem] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Textarea({
  label,
  hint,
  error,
  className,
  id,
  name,
  maxLength,
  value,
  ...props
}: ComponentProps<"textarea"> & { label?: string; hint?: string; error?: string }) {
  const areaId = id ?? name ?? undefined;
  const describedBy = error ? `${areaId}-error` : hint ? `${areaId}-hint` : undefined;
  return (
    <div className="w-full">
      {label && (
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <label htmlFor={areaId} className="text-[0.78rem] font-medium text-soft">
            {label}
          </label>
          {typeof maxLength === "number" && typeof value === "string" ? (
            <span className="tabular text-[0.68rem] text-muted">
              {value.length}/{maxLength}
            </span>
          ) : null}
        </div>
      )}
      <textarea
        id={areaId}
        name={name}
        maxLength={maxLength}
        value={value}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={cn(
          "min-h-[110px] w-full rounded-xl border border-line bg-ink-2/80 px-3.5 py-3 text-sm text-fg placeholder:text-muted/70 focus:border-brand/60 focus:outline-none focus:ring-4 focus:ring-brand/10",
          error && "border-rose/50",
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={`${areaId}-error`} className="mt-1.5 text-[0.72rem] text-rose" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${areaId}-hint`} className="mt-1.5 text-[0.72rem] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Checkbox({
  label,
  className,
  ...props
}: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2.5 text-[0.8rem] text-soft", className)}>
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-line-2 bg-ink-2 accent-[#4f8cff] focus-visible:ring-2 focus-visible:ring-brand/60"
        {...props}
      />
      <span>{label}</span>
    </label>
  );
}

import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export function TableScroll({
  className,
  children,
  label = "Data table",
}: {
  className?: string;
  children: ReactNode;
  label?: string;
}) {
  return (
    <div
      className={cn(
        "w-full min-w-0 max-w-full overflow-x-auto rounded-2xl border border-line bg-panel/70",
        className,
      )}
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      {children}
    </div>
  );
}

export function Table({ className, children, ...props }: ComponentProps<"table">) {
  return (
    <table
      className={cn("w-full min-w-[640px] border-collapse text-left text-[0.8rem]", className)}
      {...props}
    >
      {children}
    </table>
  );
}

export function Th({ className, children, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "whitespace-nowrap border-b border-line px-4 py-3 text-[0.67rem] font-semibold uppercase tracking-[0.1em] text-muted",
        className,
      )}
      {...props}
    >
      {children}
    </th>
  );
}

export function Td({ className, children, ...props }: ComponentProps<"td">) {
  return (
    <td
      className={cn("border-b border-line/70 px-4 py-3.5 align-middle text-soft last:border-b-0", className)}
      {...props}
    >
      {children}
    </td>
  );
}

export function TableEmpty({
  colSpan,
  children,
}: {
  colSpan: number;
  children: ReactNode;
}) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-[0.8rem] text-muted">
        {children}
      </td>
    </tr>
  );
}

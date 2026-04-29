"use client";

import * as React from "react";
import { createPortal } from "react-dom";

type DropdownContextType = {
  open: boolean;
  setOpen: (open: boolean) => void;
  anchorRect: DOMRect | null;
  setAnchorRect: (rect: DOMRect | null) => void;
  contentId: string;
  setContentNode: (node: HTMLDivElement | null) => void;
};

const DropdownContext = React.createContext<DropdownContextType | null>(null);

type DropdownMenuProps = { children: React.ReactNode };

export function DropdownMenu({ children }: DropdownMenuProps) {
  const [open, setOpen] = React.useState(false);
  const [anchorRect, setAnchorRect] = React.useState<DOMRect | null>(null);
  const [contentNode, setContentNode] = React.useState<HTMLDivElement | null>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const contentId = React.useId();

  React.useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || contentNode?.contains(target)) {
        return;
      }
      if (menuRef.current || contentNode) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [contentNode]);

  return (
    <DropdownContext.Provider value={{ open, setOpen, anchorRect, setAnchorRect, contentId, setContentNode }}>
      <div ref={menuRef} className="inline-block text-left">
        {children}
      </div>
    </DropdownContext.Provider>
  );
}

export function DropdownMenuTrigger({
  children,
  className = "",
  asChild,
}: {
  children: React.ReactNode;
  className?: string;
  asChild?: boolean;
}) {
  void asChild;

  const ctx = React.useContext(DropdownContext);
  if (!ctx) throw new Error("DropdownMenuTrigger must be used within DropdownMenu");
  const { open, setOpen, setAnchorRect, contentId } = ctx;

  const toggleMenu = (element: HTMLDivElement) => {
    setAnchorRect(element.getBoundingClientRect());
    setOpen(!open);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      className={className}
      onClick={(e) => toggleMenu(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleMenu(e.currentTarget);
        }
      }}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={open ? contentId : undefined}
    >
      {children}
    </div>
  );
}

export function DropdownMenuContent({
  children,
  align = "end",
}: {
  children: React.ReactNode;
  align?: "start" | "end";
}) {
  const ctx = React.useContext(DropdownContext);
  const [mounted, setMounted] = React.useState(false);
  const [position, setPosition] = React.useState<{ top: number; left: number }>({ top: 0, left: 0 });

  if (!ctx) throw new Error("DropdownMenuContent must be used within DropdownMenu");
  const { open, anchorRect, contentId, setContentNode } = ctx;

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useLayoutEffect(() => {
    if (!open || !anchorRect) return;

    const rect = anchorRect;
    const minWidth = 160;
    const top = rect.bottom + 8;
    const left = align === "end" ? Math.max(8, rect.right - minWidth) : rect.left;

    setPosition({ top, left });
  }, [align, anchorRect, open]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      ref={setContentNode}
      id={contentId}
      role="menu"
      className="fixed z-[100] min-w-[160px] overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg ring-1 ring-black/5"
      style={{ top: position.top, left: position.left }}
    >
      {children}
    </div>,
    document.body,
  );
}

export function DropdownMenuItem({
  children,
  onClick,
  onSelect,
  className = "",
  disabled = false,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  onSelect?: () => void;
  className?: string;
  disabled?: boolean;
}) {
  const ctx = React.useContext(DropdownContext);
  if (!ctx) throw new Error("DropdownMenuItem must be used within DropdownMenu");
  const { setOpen } = ctx;

  return (
    <button
      role="menuitem"
      disabled={disabled}
      onClick={(e) => {
        e.preventDefault();
        if (disabled) return;
        onClick?.();
        onSelect?.();
        setOpen(false);
      }}
      className={`block w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

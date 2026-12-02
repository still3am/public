import { useEffect, useRef, useState } from "react";
import { Check, Moon, Sun } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { THEME_PALETTES } from "@/lib/themePalettes";
import { useTheme } from "@/lib/useTheme";

/** @param {any} props */
export default function ThemeToggle({ className = "", withLabel = true, labelClassName = "" }) {
  const { theme, toggle, palette, setPalette } = useTheme();
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const title = useRef(null);
  const press = useRef(null);
  const held = useRef(false);
  const dark = theme === "dark";

  function cancelHold() {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  }

  useEffect(() => () => cancelHold(), []);

  function beginHold(event) {
    if (!event.isPrimary || event.button !== 0) return;
    cancelHold();
    held.current = false;
    press.current = {
      x: event.clientX,
      y: event.clientY,
      timer: setTimeout(() => {
        held.current = true;
        setOpen(true);
      }, 450),
    };
  }

  function checkMovement(event) {
    const start = press.current;
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancelHold();
  }

  function openPicker(event) {
    event.preventDefault();
    cancelHold();
    setOpen(true);
  }

  return <>
    <button
      ref={trigger}
      type="button"
      onClick={event => {
        if (!held.current || event.detail === 0) toggle();
        held.current = false;
      }}
      onPointerDown={beginHold}
      onPointerMove={checkMovement}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onContextMenu={openPicker}
      onKeyDown={event => {
        if (event.key === "ArrowDown" || (event.shiftKey && event.key === "F10")) openPicker(event);
      }}
      className={`flex w-full select-none items-center gap-2 overflow-hidden whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition [-webkit-touch-callout:none] ${
        dark
          ? "bg-foreground/[0.06] text-foreground"
          : "text-foreground/60 hover:bg-foreground/[0.03] hover:text-foreground"
      } ${className}`}
      aria-label="Toggle theme"
      aria-keyshortcuts="ArrowDown Shift+F10"
      title="Toggle theme · Hold for palettes"
    >
      {dark ? <Sun size={18} className="shrink-0" /> : <Moon size={18} className="shrink-0" />}
      {withLabel && <span className={labelClassName}>{dark ? "Light mode" : "Dark mode"}</span>}
    </button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent data-public-dialog className="max-w-[440px]"
        onOpenAutoFocus={event => {
          event.preventDefault();
          title.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          trigger.current?.focus({ preventScroll: true });
        }}>
        <header className="pr-10">
          <DialogTitle ref={title} tabIndex={-1}>Hidden palettes</DialogTitle>
          <DialogDescription className="mt-1">Choose the colors for {dark ? "dark" : "light"} mode.</DialogDescription>
        </header>
        <div className="grid grid-cols-2 gap-2.5" aria-label={dark ? "Dark mode palettes" : "Light mode palettes"} role="group">
          {THEME_PALETTES[theme].map(name => (
            <button key={name} type="button" aria-pressed={palette === name} onClick={() => setPalette(name)}
              className="relative grid gap-2 rounded-2xl border border-border p-2 text-left text-xs font-semibold hover:border-foreground/50 aria-pressed:border-foreground">
              <span aria-hidden="true" data-public-palette={name === "Original" ? undefined : name}
                className={`theme-palette-preview grid h-12 grid-cols-[1fr_2fr] gap-1 overflow-hidden rounded-xl bg-background p-1.5 ${name === "Original" ? "theme-palette-original" : ""}`}>
                <span className="rounded-md bg-card" />
                <span className="grid grid-rows-2 gap-1"><span className="rounded-md bg-card" /><span className="rounded-md bg-accent" /></span>
              </span>
              <span className="flex items-center justify-between gap-1 px-1 pb-1">{name}{palette === name && <Check size={14} aria-hidden="true" />}</span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  </>;
}

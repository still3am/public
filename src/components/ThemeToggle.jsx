import { Switch } from "@/components/ui/switch";
import { readGlass, saveGlass } from "@/lib/useTheme";
import { useEffect, useRef, useState } from "react";
import { Check, Moon, Sun } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { claimPaletteDiscovery, THEME_PALETTES } from "@/lib/themePalettes";
import { useTheme } from "@/lib/useTheme";

/** @param {any} props */
export default function ThemeToggle({ className = "", withLabel = true, labelClassName = "", renderTrigger, accountId }) {
  const { theme, toggle, setTheme, palette, setPalette } = useTheme();
  const [open, setOpen] = useState(false);
  const [discovered, setDiscovered] = useState(false);
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const matches = THEME_PALETTES[theme].filter(name => name.toLowerCase().includes(search));
  const trigger = useRef(null);
  const title = useRef(null);
  const press = useRef(null);
  const held = useRef(false);
  const dark = theme === "dark";
  const fanColors = dark
    ? ["Bubblegum Pink", "Gold Leaf", "Aquamarine", "Cerulean", "Violet"]
    : ["Cherry Red", "Papaya", "Spearmint", "Electric Blue", "Periwinkle"];

  function cancelHold() {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  }

  useEffect(() => () => cancelHold(), []);

  function reveal() {
    if (open) return;
    setDiscovered(claimPaletteDiscovery(accountId));
    setOpen(true);
  }

  useEffect(() => {
    if (open) title.current?.focus({ preventScroll: true });
  }, [open, discovered]);

  function beginHold(event) {
    if (!event.isPrimary || event.button !== 0) return;
    cancelHold();
    held.current = false;
    press.current = {
      x: event.clientX,
      y: event.clientY,
      timer: setTimeout(() => {
        held.current = true;
        reveal();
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
    reveal();
  }

  const triggerProps = {
    ref: trigger,
    type: /** @type {const} */ ("button"),
    onClick(event) {
      if (!held.current || event.detail === 0) toggle();
      held.current = false;
    },
    onPointerDown: beginHold,
    onPointerMove: checkMovement,
    onPointerUp: cancelHold,
    onPointerLeave: cancelHold,
    onPointerCancel: cancelHold,
    onContextMenu: openPicker,
    onKeyDown(event) {
      if (event.key === "ArrowDown" || (event.shiftKey && event.key === "F10")) openPicker(event);
    },
    "aria-keyshortcuts": "ArrowDown Shift+F10",
  };

  return <>
    {renderTrigger ? renderTrigger(triggerProps, dark) : <button {...triggerProps}
      className={`flex w-full select-none items-center gap-2 overflow-hidden whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition [-webkit-touch-callout:none] ${
        dark
          ? "bg-foreground/[0.06] text-foreground"
          : "text-foreground/60 hover:bg-foreground/[0.03] hover:text-foreground"
      } ${className}`}
      aria-label="Toggle theme"
      title="Toggle theme · Hold for palettes"
    >
      {dark ? <Sun size={18} className="shrink-0" /> : <Moon size={18} className="shrink-0" />}
      {withLabel && <span className={labelClassName}>{dark ? "Light mode" : "Dark mode"}</span>}
    </button>}
    <Dialog open={open} onOpenChange={next => {
      if (!next && discovered) {
        setDiscovered(false);
        return;
      }
      setOpen(next);
      if (!next) setQuery("");
    }}>
      <DialogContent data-public-dialog className={discovered ? "max-w-sm gap-3 overflow-y-auto px-7 py-8 text-center" : "flex max-h-[min(44rem,calc(100dvh-2rem))] max-w-[540px] flex-col overflow-hidden p-0"}
        onOpenAutoFocus={event => {
          event.preventDefault();
          title.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          trigger.current?.focus({ preventScroll: true });
        }}>
        {discovered ? <>
          <div role="group" aria-label="Try a palette" className="palette-discovery-fan">
            {fanColors.map((name, i) => (
              <button type="button" key={name} data-public-palette={name} aria-label={name} title={name}
                aria-pressed={palette === name} onClick={() => setPalette(name)}
                style={{ "--tilt": ((i - 2) * 15) + "deg" }}>
                <span aria-hidden="true" />
              </button>
            ))}
          </div>
          <DialogTitle ref={title} tabIndex={-1} className="mt-3 text-3xl font-bold">YOU FOUND ME</DialogTitle>
          <DialogDescription aria-live="polite">{fanColors.includes(palette) ? palette + " selected." : "Tap a swatch to try a palette."}</DialogDescription>
          <button type="button" onClick={() => setDiscovered(false)} className="mt-2 min-h-11 rounded-full bg-foreground px-5 text-sm font-semibold text-background">Explore palettes</button>
        </> : <>
        <header className="palette-picker-header shrink-0 space-y-4 px-5 pt-5 sm:px-6">
          <div className="pr-12">
            <DialogTitle ref={title} tabIndex={-1}>Hidden palettes</DialogTitle>
            <DialogDescription className="mt-1" aria-live="polite">Active palette · {palette}</DialogDescription>
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="group" aria-label="Appearance mode">
            {["light", "dark"].map(mode => (
              <button key={mode} type="button" aria-pressed={theme === mode} onClick={() => setTheme(mode)}
                className="flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold capitalize text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground">
                {mode === "light" ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}{mode}
              </button>
            ))}
          </div>
          <input type="search" aria-label="Find a palette" placeholder="Find a palette" value={query}
            onChange={event => setQuery(event.target.value)}
            className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground" />
        </header>
        <div key={theme} className="grid min-h-0 auto-rows-max content-start grid-cols-2 gap-2.5 overflow-y-auto overscroll-contain px-5 py-1 min-[500px]:grid-cols-3 sm:px-6" aria-label={dark ? "Dark mode palettes" : "Light mode palettes"} role="group">
          <GlassControls />
          {matches.length === 0 && <p role="status" className="col-span-full py-4 text-center text-sm text-muted-foreground">No matching palettes in {theme} mode.</p>}
          {matches.map(name => (
            <button key={name} type="button" aria-pressed={palette === name} onClick={() => setPalette(name)}
              className="theme-palette-option relative flex min-w-0 flex-col items-stretch gap-2 rounded-2xl border border-border p-2 text-left text-xs font-semibold hover:border-foreground/50 aria-pressed:border-foreground">
              <span aria-hidden="true" data-public-palette={name === "Original" ? undefined : name}
                className={`theme-palette-preview grid h-10 shrink-0 grid-cols-[1fr_2fr] gap-1 overflow-hidden rounded-xl bg-background p-1.5 ${name === "Original" ? "theme-palette-original" : ""}`}>
                <span className="theme-palette-swatch rounded-md" />
                <span className="grid grid-rows-2 gap-1"><span className="rounded-md bg-card" /><span className="rounded-md bg-accent" /></span>
              </span>
              <span className="flex min-h-5 items-center justify-between gap-1 whitespace-normal px-1 leading-snug">{name}{palette === name && <Check size={14} aria-hidden="true" />}</span>
            </button>
          ))}
        </div>
        <footer className="flex shrink-0 justify-end border-t border-border px-5 pb-4 pt-3 sm:px-6">
          <DialogClose className="min-h-11 rounded-full bg-foreground px-5 text-sm font-semibold text-background">Done</DialogClose>
        </footer>
        </>}
      </DialogContent>
    </Dialog>
  </>;
}

function GlassControls() {
  const [glass, setGlass] = useState(readGlass);
  useEffect(() => {
    const sync = () => setGlass(readGlass());
    const events = ["storage", "public-theme-change", "public-glass-change"];
    events.forEach(name => window.addEventListener(name, sync));
    return () => events.forEach(name => window.removeEventListener(name, sync));
  }, []);
  return <section className="col-span-full rounded-2xl border border-border px-4 py-1">
    <label className="flex min-h-11 cursor-pointer items-center justify-between text-sm font-semibold">
      Liquid Glass
      <Switch aria-label="Liquid Glass" checked={glass.enabled}
        onCheckedChange={enabled => saveGlass({...glass, enabled})} />
    </label>
    {glass.enabled && <p className="glass-reduced pb-2 text-xs">Reduce Transparency is on in your device settings.</p>}
    {glass.enabled && <label className="glass-adjust block pb-1 text-xs font-medium">
      <span aria-hidden="true" className="glass-sample mb-3 block rounded-xl px-7 py-2">
        <span className="block h-10 rounded-full" />
      </span>
      <span className="flex justify-between"><span>Clarity</span><span className="tabular-nums">{glass.clarity}%</span></span>
      <input type="range" min="0" max="100" value={glass.clarity} aria-label="Glass clarity"
        aria-valuetext={glass.clarity + "% clear"} className="block h-11 w-full touch-pan-y cursor-pointer accent-foreground"
        onChange={event => saveGlass({...glass, clarity:event.target.valueAsNumber})} />
      <span className="flex justify-between"><span>Frosted</span><span>Clear</span></span>
    </label>}
  </section>;
}

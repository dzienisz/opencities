"use client";
import { type CSSProperties, type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { CityView } from "opencities/engine";
import type { Key } from "@/lib/language";
import { useText } from "./text";

/** What a first visit is shown, one small bubble at a time: the way in, how to jump, and that buildings open. */
export type Step = "roam" | "jump" | "building";
/** How far this browser got. Each bubble shows until someone does what it asks, and never after that or after Skip. */
const KEY = "opencities-guide", GOT = ["seen", "jumped", "done"] as const;
type Got = (typeof GOT)[number];
/** Without storage nothing can be shown only once, so nothing is shown. The scripts that take pictures and measure speed come as a first visit every time, and they get the page as it is. */
const read = (): Got | null | undefined => { try { if (navigator.webdriver) return undefined; const v = localStorage.getItem(KEY); return GOT.find((g) => g === v) ?? null; } catch { return undefined; } };

/** Decides which bubble shows. `home` is the first page with nothing over it, `roaming` is avatar mode, and `led` is a tour that flies people by itself. */
export function useGuide({ home, roaming, led }: { home: boolean; roaming: boolean; led: boolean }) {
  const [step, setStep] = useState<Step | null>(null), got = useRef<Got | null | undefined>(undefined), now = useRef({ step, roaming });
  now.current = { step, roaming };
  const keep = (to: Got) => { got.current = to; try { localStorage.setItem(KEY, to); } catch { /* storage is blocked */ } };
  useEffect(() => { got.current = read(); }, []);
  // The way in is pointed out a moment after the page is there, so it is seen arriving.
  useEffect(() => {
    if (!home) return setStep((s) => (s === "roam" ? null : s));
    if (got.current !== null) return;
    const wait = setTimeout(() => setStep("roam"), 900);
    return () => clearTimeout(wait);
  }, [home]);
  useEffect(() => {
    if (!roaming || led) return;
    if (got.current === undefined || got.current === "done") return;
    if (got.current === null) keep("seen");
    setStep(got.current === "jumped" ? "building" : "jump");
    return () => setStep(null);
  }, [roaming, led]);
  return {
    step,
    /** The way in was on the screen. */
    shown: useCallback(() => { if (got.current === null) keep("seen"); }, []),
    /** Someone went on by themselves, so the page is theirs again. The bubbles in avatar mode still come. */
    leave: useCallback(() => setStep((s) => (s === "roam" ? null : s)), []),
    /** They left the ground, so the buildings are next. */
    jumped: useCallback(() => { if (now.current.step !== "jump") return; keep("jumped"); setStep("building"); }, []),
    /** They opened a building while roaming. */
    opened: useCallback(() => { if (!now.current.roaming || got.current !== "jumped") return; keep("done"); setStep(null); }, []),
    skip: useCallback(() => { keep("done"); setStep(null); }, []),
  };
}

/** Keeps something on the page while it fades out. */
function useFading(on: boolean) {
  const [there, setThere] = useState(on);
  useEffect(() => { if (on) return setThere(true); const gone = setTimeout(() => setThere(false), 300); return () => clearTimeout(gone); }, [on]);
  return on || there;
}
const FADE = "transition-opacity duration-300 starting:opacity-0 motion-reduce:transition-none";

/** A sentence with a key or a button drawn where `{key}` is. */
const Keyed = ({ k, children }: { k: Key; children: ReactNode }) => {
  const { t } = useText(), [before, after] = t(k, { key: "\u0001" }).split("\u0001");
  return <>{before}<kbd className="mx-0.5 inline-block rounded-md border border-black/50 bg-black/6 px-1.5 font-sans text-[0.85em] leading-[1.5] font-semibold whitespace-nowrap">{children}</kbd>{after}</>;
};

/** A small speech bubble with a tail that points at something, and Skip in its corner. Only Skip can be pressed, so the map under it still can. */
function Bubble({ tail, onSkip, className = "", style, children, ref }: { /** The side the tail is on. `--tail` moves it along that side, in pixels from the middle. */ tail?: "up" | "down" | "left"; onSkip: () => void; className?: string; style?: CSSProperties; children: ReactNode; ref?: RefObject<HTMLDivElement | null> }) {
  const { t } = useText();
  return (
    <div ref={ref} role="note" data-guide="bubble" className={`pointer-events-none absolute z-40 w-max max-w-[min(18rem,calc(100vw-1.5rem))] items-start gap-1 rounded-xl bg-white py-2.5 ps-3.5 pe-1.5 text-start text-[15px] leading-snug text-black shadow-2xl ${className}`} style={style}>
      {tail && <span aria-hidden className={`absolute size-3 rotate-45 bg-white ${tail === "left" ? "top-1/2 -left-1.5 -mt-1.5" : `left-[calc(50%+var(--tail,0px))] -ml-1.5 ${tail === "up" ? "-top-1.5" : "-bottom-1.5"}`}`} />}
      <div className="min-w-0 flex-1">{children}</div>
      <button onClick={onSkip} onMouseDown={(e) => e.preventDefault()} className="pointer-events-auto -my-2 min-h-11 shrink-0 rounded-lg px-2 text-[13px] font-medium text-black/65 underline hover:text-black">{t("guide.skip")}</button>
    </div>
  );
}
const Title = ({ children }: { children: ReactNode }) => <b className="block text-[17px] leading-tight font-semibold tracking-tight">{children}</b>;

/** The first thing a new visitor sees: the page dims a little, and a bubble points at the button that starts roaming. It marks whatever has `data-guide="roam"`. */
export function Spotlight({ on, onShown, onLeave, onSkip }: { on: boolean; onShown: () => void; onLeave: () => void; onSkip: () => void }) {
  const { t } = useText(), there = useFading(on), [box, setBox] = useState<DOMRect | null>(null), told = useRef(false);
  useEffect(() => {
    if (!there) return;
    // The button moves when the words above it arrive in another language, which nothing announces.
    const find = () => { const r = document.querySelector("[data-guide=roam]")?.getBoundingClientRect(), fits = r && r.width > 0 && r.top >= 0 && r.bottom <= innerHeight ? r : null; setBox((was) => (was && fits && was.x === fits.x && was.y === fits.y && was.width === fits.width && was.height === fits.height ? was : fits)); };
    find();
    const look = setInterval(find, 200);
    addEventListener("resize", find); addEventListener("scroll", find, true);
    return () => { clearInterval(look); removeEventListener("resize", find); removeEventListener("scroll", find, true); };
  }, [there]);
  // Anything else someone does with the page ends it.
  useEffect(() => {
    if (!on) return;
    const away = (e: Event) => { if (!(e.target instanceof Element && e.target.closest("[data-guide]"))) onLeave(); };
    addEventListener("pointerdown", away, true); addEventListener("wheel", away, true);
    return () => { removeEventListener("pointerdown", away, true); removeEventListener("wheel", away, true); };
  }, [on, onLeave]);
  const seen = on && Boolean(box);
  useEffect(() => { if (seen && !told.current) { told.current = true; onShown(); } }, [seen, onShown]);
  if (!there || !box) return null;
  // Beside the button where the map is, and over it on a phone, where the button is as wide as the screen.
  const beside = innerWidth - box.right > 320, over = box.top > 130, middle = box.left + box.width / 2;
  return (
    <div className={`pointer-events-none fixed inset-0 z-40 overflow-hidden ${FADE} ${on ? "" : "opacity-0"}`}>
      <div className="absolute rounded-lg shadow-[0_0_0_200vmax_rgb(0_0_0/.45)] outline-3 outline-offset-2 outline-[#f3c56b]" style={{ left: box.left, top: box.top, width: box.width, height: box.height }} />
      <Bubble tail={beside ? "left" : over ? "down" : "up"} onSkip={onSkip} className="flex" style={beside ? { left: box.right + 18, top: box.top + box.height / 2, transform: "translateY(-50%)" } : { left: Math.max(12, Math.min(innerWidth - 12, middle)), transform: "translateX(-50%)", ...(over ? { bottom: innerHeight - box.top + 18 } : { top: box.bottom + 18 }) }}>
        <Title>{t("guide.roam")}</Title>
        <span className="mt-0.5 block">{t("guide.roam.more")}</span>
      </Bubble>
    </div>
  );
}

/** Asks for a jump, with the key to press. It stands under the avatar, and only where there are keys. */
export function JumpKey({ on, onSkip }: { on: boolean; onSkip: () => void }) {
  const { t } = useText();
  if (!useFading(on)) return null;
  return (
    <Bubble tail="up" onSkip={onSkip} className={`inset-x-0 bottom-28 mx-auto flex lg:bottom-52 pointer-coarse:hidden ${FADE} ${on ? "" : "opacity-0"}`}>
      <Title><Keyed k="guide.jump">{t("walk.space")}</Keyed></Title>
      <span className="mt-1 block">{t("guide.move")}</span>
    </Bubble>
  );
}
/** The same on a phone, where it stands on the buttons that move and points at them. */
export function JumpTap({ on, onSkip }: { on: boolean; onSkip: () => void }) {
  const { t } = useText();
  if (!useFading(on)) return null;
  return (
    <Bubble tail="down" onSkip={onSkip} className={`right-0 bottom-full mb-4 hidden pointer-coarse:flex ${FADE} ${on ? "" : "opacity-0"}`} style={{ "--tail": "calc(50% - 5rem)" } as CSSProperties}>
      <Title><Keyed k="guide.jump.touch">{t("walk.jump")}</Keyed></Title>
      <span className="mt-1 block">{t("guide.move.touch")}</span>
    </Bubble>
  );
}

/** Points at a building in front of the avatar and asks for a click. It follows the building as the view turns, and waits in the middle when none is in sight. It comes a moment after the jump, which is there to enjoy first. */
export function Pointer({ on: asked, city, onSkip }: { on: boolean; city: RefObject<CityView | null>; onSkip: () => void }) {
  const [late, setLate] = useState(false), on = asked && late;
  useEffect(() => { if (!asked) return setLate(false); const wait = setTimeout(() => setLate(true), 2600); return () => clearTimeout(wait); }, [asked]);
  const { t } = useText(), there = useFading(on), bubble = useRef<HTMLDivElement>(null), [at, setAt] = useState<{ left: number; tail: number; top?: number; bottom?: number } | null>(null);
  useEffect(() => {
    if (!on) return;
    let kept: string | undefined;
    const find = () => {
      const node = bubble.current, room = node?.offsetParent, spot = city.current?.spot(kept);
      kept = spot?.id;
      if (!node || !room || !spot) return setAt(null);
      const w = room.clientWidth, h = room.clientHeight, half = node.offsetWidth / 2, x = ((spot.x + 1) / 2) * w, y = ((1 - spot.y) / 2) * h, left = Math.max(half + 12, Math.min(w - half - 12, x)), tail = Math.max(18 - half, Math.min(half - 18, x - left));
      // Over the building, or under it when it is near the top.
      setAt(y > node.offsetHeight + 90 ? { left, tail, bottom: h - y + 16 } : { left, tail, top: y + 16 });
    };
    find();
    const look = setInterval(find, 120);
    return () => clearInterval(look);
  }, [on, city]);
  if (!there) return null;
  return (
    <Bubble ref={bubble} tail={at ? (at.top === undefined ? "down" : "up") : undefined} onSkip={onSkip} className={`flex -translate-x-1/2 [transition:opacity_.3s,left_.15s_linear,top_.15s_linear,bottom_.15s_linear] starting:opacity-0 motion-reduce:transition-none ${on ? "" : "opacity-0"}`} style={at ? ({ left: at.left, top: at.top ?? "auto", bottom: at.bottom ?? "auto", "--tail": `${at.tail}px` } as CSSProperties) : { left: "50%", top: "28%" }}>
      <Title><span className="pointer-coarse:hidden">{t("guide.building")}</span><span className="hidden pointer-coarse:inline">{t("guide.building.touch")}</span></Title>
    </Bubble>
  );
}

"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { renderSVG } from "uqr";
import { Polaroid } from "@/components/polaroid";
import { fetchWallPhotos } from "@/lib/api";
import { photoSrc, type Photo, type WallPhotos } from "@/lib/photo";
import { loadImage } from "@/lib/polaroid";

const STAGE = { width: 4000, height: 1000 };

// Words, QR codes and settled prints stay out of the top and bottom 200px.
// Only backgrounds, and prints on their way in, may cross it.
const SAFE_Y = 200;

// Prints are laid out at the size of a new arrival and scaled down on the wall.
const HERO_WIDTH = 420;
const HERO_HEIGHT = HERO_WIDTH * 1.3;
const PRINT_WIDTH = 325;

// One row of prints between the two QR panels.
const PANEL_WIDTH = 360;
const WALL_LEFT = PANEL_WIDTH + 30;
const SLOTS = 9;
/** Prints pile up in a slot; one more makes the oldest of them fade out. */
const MAX_STACK = 3;
// Degrees. Prints in the same stack always get different ones. A steeper lean
// than this would reach into the safe area.
const LEANS = [-6, -3.5, -1, 1.5, 4, 6.5];
const SLOT_WIDTH = (STAGE.width - WALL_LEFT * 2) / SLOTS;

const POLL_MS = 2000;
const HOLD_MS = 5500;
const BUSY_HOLD_MS = 3000;
const TRAVEL_MS = 1300;
// How long the `print-pop` animation in globals.css takes.
const POP_MS = 700;
// A beat between turns, so one print has fully stopped before the next moves.
const GAP_MS = 200;
const ROTATE_EVERY_MS = 9000;

type Arrival = "hero" | "pop";

/** A photo waiting for its turn on the wall. */
type Turn = { photo: Photo; arrival: Arrival };

type Print = {
  key: number;
  photo: Photo;
  slot: number;
  lean: number;
  arrival: Arrival;
  phase: "hero" | "placed" | "leaving";
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A steady pseudo-random number from -1 to 1. */
const jitter = (seed: number) => {
  const x = Math.sin(seed * 127.1) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

function place(x: number, y: number, scale: number, angle: number) {
  const left = x - HERO_WIDTH / 2;
  const top = y - HERO_HEIGHT / 2;
  return `translate(${left}px, ${top}px) rotate(${angle}deg) scale(${scale})`;
}

const HERO_TRANSFORM = place(STAGE.width / 2, STAGE.height / 2, 1, -2);

function slotTransform({ slot, lean, photo }: Print) {
  // Each print also lands slightly off centre, so a stack looks hand-made.
  const x = WALL_LEFT + SLOT_WIDTH * (slot + 0.5) + jitter(slot + 1) * 8 + jitter(photo.seq) * 8;
  // Alternately a little high and a little low, so the row looks hand-hung.
  const y =
    STAGE.height / 2 + (slot % 2 ? 42 : -42) + jitter(slot + 40) * 12 + jitter(photo.seq + 60) * 10;
  return place(x, y, PRINT_WIDTH / HERO_WIDTH, lean);
}

/** Fill the wall from the middle outwards. */
const SLOT_ORDER = Array.from({ length: SLOTS }, (_, slot) => slot).sort(
  (a, b) => Math.abs(a - (SLOTS - 1) / 2) - Math.abs(b - (SLOTS - 1) / 2),
);

const WALL_PHOTOS = ["wall-photos"];

const NOTHING: WallPhotos = { photos: [], hidden: [] };

/** Every photo so far, in the order this screen found them, and which are hidden. */
function useWallPhotos() {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: WALL_PHOTOS,
    // Asks only for photos newer than the ones already here.
    queryFn: () => fetchWallPhotos(queryClient.getQueryData<WallPhotos>(WALL_PHOTOS) ?? NOTHING),
    refetchInterval: POLL_MS,
    // Nobody touches the big screen, so it must keep going without focus.
    refetchIntervalInBackground: true,
  }).data;
}

function usePrints() {
  const wall = useWallPhotos();
  const [prints, setPrints] = useState<Print[]>([]);
  const ready = wall !== undefined;

  // The show below runs for as long as the screen is open and reads this.
  const latest = useRef<Photo[]>([]);
  const hidden = useRef(new Set<number>());
  useEffect(() => {
    latest.current = wall?.photos ?? [];
    hidden.current = new Set(wall?.hidden);
  }, [wall]);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    let nextKey = 0;
    let shown: Print[] = [];
    // Photos before this index have had their turn; the rest are new arrivals.
    let handled = latest.current.length;

    const isHidden = (photo: Photo) => hidden.current.has(photo.seq);

    const commit = (next: Print[]) => {
      shown = next;
      if (alive) setPrints(next);
    };

    /** Retries, so a brief network problem doesn't cost a guest their turn. */
    async function canLoad(photo: Photo) {
      for (let attempt = 1; attempt <= 3 && alive; attempt++) {
        try {
          await loadImage(photoSrc(photo.id));
          return true;
        } catch {
          await wait(attempt * 1000);
        }
      }
      return false;
    }

    /** The print on top of each stack. `shown` runs from oldest to newest. */
    const tops = () => new Map(shown.map((print) => [print.slot, print]));

    /** The first empty slot, or else the stack whose top has been there longest. */
    function chooseSlot() {
      const top = tops();
      const empty = SLOT_ORDER.find((slot) => !top.has(slot));
      if (empty !== undefined) return empty;
      return [...top.values()].reduce((a, b) => (a.key < b.key ? a : b)).slot;
    }

    /** Waits, but not for a photo that gets hidden meanwhile. */
    async function hold(photo: Photo, ms: number) {
      const end = Date.now() + ms;
      while (alive && !isHidden(photo) && Date.now() < end) {
        await wait(Math.min(200, end - Date.now()));
      }
    }

    /**
     * Resolves once the print has settled and nothing is moving. Returns false
     * when the image didn't load.
     */
    async function show({ photo, arrival }: Turn) {
      if (!(await canLoad(photo))) return false;
      if (!alive || isHidden(photo)) return true;
      const slot = chooseSlot();
      const key = nextKey++;
      // A rerun may still be lying further down a stack. That copy goes.
      const isOldCopy = (print: Print) => print.photo.id === photo.id;
      const below = shown.filter((print) => print.slot === slot && !isOldCopy(print));
      const leans = LEANS.filter((lean) => !below.some((print) => print.lean === lean));
      const lean = leans[photo.seq % leans.length];
      const leaving = new Set(
        [
          ...shown.filter(isOldCopy),
          ...below.slice(0, Math.max(0, below.length - (MAX_STACK - 1))),
        ].map((print) => print.key),
      );
      const setPhase = (match: (print: Print) => boolean, phase: Print["phase"]) =>
        commit(shown.map((print) => (match(print) ? { ...print, phase } : print)));

      commit([...shown, { key, photo, slot, lean, arrival, phase: arrival === "hero" ? "hero" : "placed" }]);
      if (arrival === "hero") {
        await hold(photo, latest.current.length - handled > 4 ? BUSY_HOLD_MS : HOLD_MS);
        if (isHidden(photo)) {
          commit(shown.filter((print) => print.key !== key));
          return true;
        }
        setPhase((print) => print.key === key, "placed");
      }
      setPhase((print) => leaving.has(print.key), "leaving");
      // Both are at least as long as the fade in globals.css.
      await wait(arrival === "hero" ? TRAVEL_MS : POP_MS);
      commit(shown.filter((print) => !leaving.has(print.key)));
      return true;
    }

    // Photos that were already here when the screen opened.
    const opening = latest.current.slice(-SLOTS * MAX_STACK);
    let cursor = 0;
    let lastShownAt = Date.now();
    let lastLoaded = true;

    /**
     * Who goes next: new photos, then the opening ones, then older reruns.
     * Hidden photos never get a turn.
     */
    function nextInLine(): Turn | undefined {
      const pool = latest.current;
      while (handled < pool.length) {
        const photo = pool[handled++];
        if (!isHidden(photo)) return { photo, arrival: "hero" };
      }

      while (opening.length) {
        const photo = opening.shift()!;
        const isUp = shown.some((print) => print.photo.id === photo.id);
        if (!isUp && !isHidden(photo)) return { photo, arrival: "pop" };
      }

      // Covered photos get another turn too, or they would stay buried.
      const top = tops();
      const onTop = new Set([...top.values()].map((print) => print.photo.id));
      const canShow = (photo: Photo) => !onTop.has(photo.id) && !isHidden(photo);
      // A slot emptied by a hidden photo is filled at once, unless images aren't loading.
      const fillNow = top.size < SLOTS && lastLoaded;
      if (!fillNow && Date.now() - lastShownAt < ROTATE_EVERY_MS) return;
      for (let i = 0; i < pool.length; i++) {
        const photo = pool[cursor++ % pool.length];
        if (canShow(photo)) return { photo, arrival: "pop" };
      }
    }

    /** The only caller of `show`, so prints can never overlap. */
    async function run() {
      while (alive) {
        if (shown.some((print) => isHidden(print.photo))) {
          commit(shown.filter((print) => !isHidden(print.photo)));
        }
        const turn = nextInLine();
        if (turn) {
          lastLoaded = await show(turn);
          await wait(GAP_MS);
          lastShownAt = Date.now();
        } else {
          await wait(200);
        }
      }
    }

    void run();
    return () => {
      alive = false;
    };
  }, [ready]);

  // Filtered here too, so a hidden photo goes at once, even in mid-animation.
  return { prints: prints.filter((print) => !wall?.hidden.includes(print.photo.seq)), ready };
}

const subscribeToResize = (onChange: () => void) => {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
};
const fitScale = () =>
  Math.min(window.innerWidth / STAGE.width, window.innerHeight / STAGE.height);

const noSubscription = () => () => {};
const uploadUrl = () => process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;

function QrPanel({ url, side }: { url: string; side: "left" | "right" }) {
  return (
    <aside
      className="grain absolute inset-y-0 flex flex-col items-center justify-between bg-brick"
      style={{
        [side]: 0,
        width: PANEL_WIDTH,
        paddingBlock: SAFE_Y,
        // Leaves room for the border on the edge facing the wall.
        [side === "left" ? "paddingRight" : "paddingLeft"]: 44,
      }}
    >
      <p className="w-[264px] whitespace-nowrap text-[66px] font-black leading-[0.9]">
        Scan,
        <br />
        snap,
        <br />
        look up
      </p>
      {url && (
        <div className="w-[264px]">
          <div
            className="size-[264px] bg-white p-1 [&>svg]:size-full"
            // The markup comes from the QR library and holds only path data.
            dangerouslySetInnerHTML={{ __html: renderSVG(url, { border: 2 }) }}
          />
          <p className="mt-4 text-[30px] font-bold leading-tight [overflow-wrap:anywhere]">
            {url.replace(/^https?:\/\//, "")}
          </p>
        </div>
      )}
      {/* Laid out along the top, then turned to run down the panel's inner edge. */}
      <div
        aria-hidden
        className="frieze absolute top-0 h-[44px] w-[1000px] origin-top-left rotate-90 bg-brick-light"
        style={{ left: side === "left" ? PANEL_WIDTH : 44 }}
      />
    </aside>
  );
}

export function Wall() {
  const { prints, ready } = usePrints();
  // Exactly 1 on the 4000x1000 screen; smaller when previewed on a laptop.
  const scale = useSyncExternalStore(subscribeToResize, fitScale, () => 1);
  const url = useSyncExternalStore(noSubscription, uploadUrl, () => "");
  const hasHero = prints.some((print) => print.phase === "hero");

  return (
    <main className="fixed inset-0 overflow-hidden">
      <div
        className="absolute left-1/2 top-1/2 overflow-hidden"
        style={{ ...STAGE, transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        <QrPanel url={url} side="left" />
        <QrPanel url={url} side="right" />

        {ready && prints.length === 0 && (
          <p className="absolute inset-0 grid place-items-center text-center text-[190px] font-black leading-none">
            Your photo could be first
          </p>
        )}

        <div
          className="absolute inset-y-0 bg-night transition-opacity duration-700"
          style={{ left: PANEL_WIDTH, right: PANEL_WIDTH, opacity: hasHero ? 0.75 : 0, zIndex: 500 }}
        />

        {prints.map((print) => (
          <div
            key={print.key}
            className="wall-print"
            style={{
              width: HERO_WIDTH,
              transform:
                print.phase === "hero" ? HERO_TRANSFORM : slotTransform(print),
              opacity: print.phase === "leaving" ? 0 : 1,
              // The newest print stays on top while it travels to its slot.
              zIndex: print.arrival === "hero" && print === prints.at(-1) ? 600 : 1,
            }}
          >
            <div className={print.arrival === "hero" ? "arrive-hero" : "arrive-pop"}>
              <Polaroid
                src={photoSrc(print.photo.id)}
                seq={print.photo.seq}
                name={print.photo.name}
                details={print.photo.details}
              />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

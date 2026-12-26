"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { renderSVG } from "uqr";
import { Polaroid } from "@/components/polaroid";
import { fetchNewPhotos } from "@/lib/api";
import { photoSrc, type Photo } from "@/lib/photo";
import { loadImage } from "@/lib/polaroid";

const STAGE = { width: 4000, height: 1000 };

// Prints are laid out at the size of a new arrival and scaled down on the wall.
const HERO_WIDTH = 720;
const HERO_HEIGHT = HERO_WIDTH * 1.26;
const PRINT_WIDTH = 345;

// The wall sits to the right of the QR panel.
const WALL_LEFT = 640;
const COLUMNS = 9;
const ROWS = 2;
const SLOTS = COLUMNS * ROWS;
const COLUMN_WIDTH = (STAGE.width - WALL_LEFT - 20) / COLUMNS;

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

const HERO_TRANSFORM = place((STAGE.width + WALL_LEFT) / 2, STAGE.height / 2, 1, -2);

function slotTransform(slot: number, seq: number) {
  const column = Math.floor(slot / ROWS);
  const row = slot % ROWS;
  const x = WALL_LEFT + COLUMN_WIDTH * (column + 0.5) + jitter(slot + 1) * 8;
  const y = 255 + row * 490 + jitter(slot + 40) * 8;
  return place(x, y, PRINT_WIDTH / HERO_WIDTH, jitter(seq + 7) * 4);
}

/** Fill the wall from the middle outwards. */
const SLOT_ORDER = Array.from({ length: SLOTS }, (_, slot) => slot).sort(
  (a, b) =>
    Math.abs(Math.floor(a / ROWS) - (COLUMNS - 1) / 2) -
    Math.abs(Math.floor(b / ROWS) - (COLUMNS - 1) / 2),
);

const WALL_PHOTOS = ["wall-photos"];

/** Every photo so far, in the order this screen found them. */
function useWallPhotos() {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: WALL_PHOTOS,
    // Asks only for photos newer than the ones already here.
    queryFn: () => fetchNewPhotos(queryClient.getQueryData<Photo[]>(WALL_PHOTOS) ?? []),
    refetchInterval: POLL_MS,
    // Nobody touches the big screen, so it must keep going without focus.
    refetchIntervalInBackground: true,
  }).data;
}

function usePrints() {
  const photos = useWallPhotos();
  const [prints, setPrints] = useState<Print[]>([]);
  const ready = photos !== undefined;

  // The show below runs for as long as the screen is open and reads this.
  const latest = useRef<Photo[]>([]);
  useEffect(() => {
    latest.current = photos ?? [];
  }, [photos]);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    let nextKey = 0;
    let shown: Print[] = [];
    // Photos before this index have had their turn; the rest are new arrivals.
    let handled = latest.current.length;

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

    /** The first empty slot, or else the one whose print has been up longest. */
    function chooseSlot() {
      const taken = new Set(shown.map((print) => print.slot));
      return SLOT_ORDER.find((slot) => !taken.has(slot)) ?? shown[0].slot;
    }

    /** Resolves once the print has settled and nothing is moving. */
    async function show({ photo, arrival }: Turn) {
      if (!(await canLoad(photo)) || !alive) return;
      const slot = chooseSlot();
      const key = nextKey++;
      const setPhase = (match: (print: Print) => boolean, phase: Print["phase"]) =>
        commit(shown.map((print) => (match(print) ? { ...print, phase } : print)));

      commit([...shown, { key, photo, slot, arrival, phase: arrival === "hero" ? "hero" : "placed" }]);
      if (arrival === "hero") {
        await wait(latest.current.length - handled > 4 ? BUSY_HOLD_MS : HOLD_MS);
        setPhase((print) => print.key === key, "placed");
      }
      const isReplaced = (print: Print) => print.slot === slot && print.key !== key;
      if (shown.some(isReplaced)) {
        setPhase(isReplaced, "leaving");
        await wait(TRAVEL_MS);
        commit(shown.filter((print) => !isReplaced(print)));
      } else {
        await wait(arrival === "hero" ? TRAVEL_MS : POP_MS);
      }
    }

    // Photos that were already here when the screen opened.
    const opening = latest.current.slice(-SLOTS);
    let cursor = 0;
    let lastShownAt = Date.now();

    /** Who goes next: new photos, then the opening ones, then older reruns. */
    function nextInLine(): Turn | undefined {
      const pool = latest.current;
      if (handled < pool.length) return { photo: pool[handled++], arrival: "hero" };

      const waiting = shown.length < SLOTS && opening.shift();
      if (waiting) return { photo: waiting, arrival: "pop" };

      if (pool.length <= SLOTS || Date.now() - lastShownAt < ROTATE_EVERY_MS) return;
      const visible = new Set(shown.map((print) => print.photo.id));
      for (let i = 0; i < pool.length; i++) {
        const photo = pool[cursor++ % pool.length];
        if (!visible.has(photo.id)) return { photo, arrival: "pop" };
      }
    }

    /** The only caller of `show`, so prints can never overlap. */
    async function run() {
      while (alive) {
        const turn = nextInLine();
        if (turn) {
          await show(turn);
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

  return { prints, ready };
}

const subscribeToResize = (onChange: () => void) => {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
};
const fitScale = () =>
  Math.min(window.innerWidth / STAGE.width, window.innerHeight / STAGE.height);

const noSubscription = () => () => {};
const uploadUrl = () => process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;

export function Wall() {
  const { prints, ready } = usePrints();
  // Exactly 1 on the 4000x1000 screen; smaller when previewed on a laptop.
  const scale = useSyncExternalStore(subscribeToResize, fitScale, () => 1);
  const url = useSyncExternalStore(noSubscription, uploadUrl, () => "");
  const hasHero = prints.some((print) => print.phase === "hero");

  return (
    <main className="fixed inset-0 overflow-hidden bg-shell">
      <div
        className="absolute left-1/2 top-1/2 overflow-hidden bg-shell"
        style={{ ...STAGE, transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        <aside className="absolute inset-y-0 left-0 flex w-[600px] flex-col justify-between bg-flash p-[60px] text-ink">
          <p className="wide whitespace-nowrap text-[72px] font-extrabold leading-[0.98] tracking-tight">
            Scan, snap,
            <br />
            look up
          </p>
          {url && (
            <div>
              <div
                className="size-[480px] bg-white p-3 [&>svg]:size-full"
                // The markup comes from the QR library and holds only path data.
                dangerouslySetInnerHTML={{ __html: renderSVG(url, { border: 2 }) }}
              />
              <p className="mt-6 text-[30px] font-semibold leading-tight [overflow-wrap:anywhere]">
                {url.replace(/^https?:\/\//, "")}
              </p>
            </div>
          )}
        </aside>

        {ready && prints.length === 0 && (
          <p
            className="wide absolute inset-y-0 right-0 grid place-items-center text-center text-[150px] font-extrabold leading-none tracking-tight"
            style={{ left: WALL_LEFT }}
          >
            Your photo could be first
          </p>
        )}

        <div
          className="absolute inset-y-0 right-0 bg-[#4d0f06] transition-opacity duration-700"
          style={{ left: 600, opacity: hasHero ? 0.6 : 0, zIndex: 500 }}
        />

        {prints.map((print) => (
          <div
            key={print.key}
            className="wall-print"
            style={{
              width: HERO_WIDTH,
              transform:
                print.phase === "hero" ? HERO_TRANSFORM : slotTransform(print.slot, print.photo.seq),
              opacity: print.phase === "leaving" ? 0 : 1,
              // The newest print stays on top while it travels to its slot.
              zIndex: print.arrival === "hero" && print === prints.at(-1) ? 600 : 1,
            }}
          >
            <div className={print.arrival === "hero" ? "arrive-hero" : "arrive-pop"}>
              <Polaroid
                src={photoSrc(print.photo.id)}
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

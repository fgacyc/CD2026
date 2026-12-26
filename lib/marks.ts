/**
 * The event marks printed on polaroid borders. The page and the exported image
 * both draw from this list. Units are 1% of the print's width: a print is
 * 100 x 130, with the photo from 6 to 94 on both axes.
 */

const BRIGHT = "#c61118";
const MID = "#a00d11";
const DARK = "#690507";

type Word = { text: string; heavy: boolean };

export type Mark = {
  shapes: { path: string; color: string }[];
  words: Word[];
  /** Where the words sit, as an SVG text position turned clockwise by `turn`. */
  x: number;
  y: number;
  turn: number;
  size: number;
  anchor: "start" | "middle" | "end";
  /** Where the name and details must stop. */
  captionEnd: number;
};

export const MARK_COLOR = MID;

const COUNTDOWN: Word[] = [
  { text: "YW ", heavy: true },
  { text: "Countdown ", heavy: false },
  { text: "2026", heavy: true },
];
const YW: Word[] = [
  { text: "#YW", heavy: true },
  { text: "2026", heavy: false },
];
const FGACYC: Word[] = [
  { text: "#FGACYC", heavy: true },
  { text: "YW2026", heavy: false },
];

const horizontal = { turn: 0, anchor: "middle" } as const;

/** A horizontal bar whose ends lean like italic type. */
const bar = (x1: number, x2: number, y: number, height: number, color: string) => {
  const lean = height * 0.3;
  return { color, path: `M${x1} ${y}H${x2}L${x2 - lean} ${y + height}H${x1 - lean}Z` };
};

/** A band across a corner, between the lines x + y = from and x + y = to. */
const band = (from: number, to: number, color: string) => {
  const path =
    from < 100
      ? `M${from} 0H${to}L0 ${to}V${from}Z`
      : `M100 ${from - 100}V${to - 100}L${to - 130} 130H${from - 130}Z`;
  return { color, path };
};

export const MARKS: Mark[] = [
  // Stripes running in from both sides of the bottom border.
  {
    shapes: [
      [123, 1.9, BRIGHT] as const,
      [125.5, 1.1, MID] as const,
      [127.2, 0.6, DARK] as const,
    ].flatMap(([y, height, color]) => {
      const lean = (127.8 - y) * 0.3;
      return [bar(-2, 24.5 + lean, y, height, color), bar(74 + lean, 102, y, height, color)];
    }),
    words: COUNTDOWN,
    ...horizontal,
    x: 50,
    y: 126.9,
    size: 4.2,
    captionEnd: 122,
  },
  // Along the top border.
  {
    shapes: [
      bar(28.3, 102, 1.4, 1.5, BRIGHT),
      bar(27.7, 102, 3.4, 0.9, MID),
      bar(27.3, 102, 4.7, 0.5, DARK),
    ],
    words: YW,
    turn: 0,
    anchor: "start",
    x: 6,
    y: 4.7,
    size: 3.8,
    captionEnd: 127,
  },
  // Down the right border.
  {
    shapes: [
      { color: BRIGHT, path: "M95.4 0H96.9V30L95.4 29.6ZM95.4 70.4L96.9 70.8V130H95.4Z" },
      { color: MID, path: "M97.4 0H98.3V30.4L97.4 30.2ZM97.4 71L98.3 71.2V130H97.4Z" },
      { color: DARK, path: "M98.8 0H99.3V30.7L98.8 30.6ZM98.8 71.4L99.3 71.5V130H98.8Z" },
    ],
    words: FGACYC,
    turn: 90,
    anchor: "middle",
    x: 95.9,
    y: 50.5,
    size: 3.5,
    captionEnd: 127,
  },
  // Bands across two opposite corners.
  {
    shapes: [
      band(7.8, 10.8, BRIGHT),
      band(4.6, 6.4, MID),
      band(2.4, 3.4, DARK),
      band(214.5, 218.5, BRIGHT),
      band(220, 222.4, MID),
      band(223.8, 225.2, DARK),
    ],
    words: YW,
    turn: 0,
    anchor: "start",
    x: 6,
    y: 126.4,
    size: 4.2,
    captionEnd: 121.5,
  },
  // A row of slanted ticks above the photo.
  {
    shapes: Array.from({ length: 23 }, (_, i) =>
      bar(6.9 + i * 3.87, 8.85 + i * 3.87, 1.7, 2.6, [BRIGHT, MID, DARK][i % 3]),
    ),
    words: FGACYC,
    ...horizontal,
    x: 50,
    y: 126.4,
    size: 4,
    captionEnd: 121.5,
  },
  // Stripes down the left border that turn the corner and run into the words.
  {
    shapes: [
      { color: BRIGHT, path: "M3.6 0H5.1V119Q5.1 123.2 9.3 123.2H46.6L46.2 124.7H9.3Q3.6 124.7 3.6 119Z" },
      { color: MID, path: "M2.2 0H3.1V119Q3.1 125.2 9.3 125.2H46L45.7 126.1H9.3Q2.2 126.1 2.2 119Z" },
      { color: DARK, path: "M1.2 0H1.7V119Q1.7 126.6 9.3 126.6H45.6L45.4 127.1H9.3Q1.2 127.1 1.2 119Z" },
    ],
    words: COUNTDOWN,
    turn: 0,
    anchor: "end",
    x: 94,
    y: 126.6,
    size: 4.2,
    captionEnd: 121.5,
  },
];

/** Each photo keeps one mark everywhere, and neighbours in the queue differ. */
export const markFor = (seq = 1) => MARKS[(seq - 1) % MARKS.length];

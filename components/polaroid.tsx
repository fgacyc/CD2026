import type { ReactNode } from "react";
import { MARK_COLOR, markFor } from "@/lib/marks";
import { captionSizes } from "@/lib/polaroid";

type Props = {
  src?: string;
  /** The photo's number, which decides its event mark. */
  seq?: number;
  name: string;
  details: string;
  /** Loads the image only when it is near the screen, for long lists. */
  lazy?: boolean;
  /** Shown in the photo area while there is no photo. */
  children?: ReactNode;
};

export function Polaroid({ src, seq, name, details, lazy, children }: Props) {
  const { nameSize, detailsSize } = captionSizes({ name, details });
  const mark = markFor(seq);
  return (
    <div className="polaroid relative">
      <div className="polaroid-photo">
        {src ? (
          // Already sized by the uploader, so next/image has nothing to add.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} loading={lazy ? "lazy" : undefined} alt={`Photo by ${name || "you"}`} />
        ) : (
          children
        )}
      </div>
      <div className="polaroid-text" style={{ bottom: `${130 - mark.captionEnd}cqw` }}>
        <div className="polaroid-name" style={{ fontSize: `${nameSize}cqw` }}>
          {name}
        </div>
        {details && (
          <div className="polaroid-details" style={{ fontSize: `${detailsSize}cqw` }}>
            {details}
          </div>
        )}
      </div>
      <svg className="polaroid-mark" viewBox="0 0 100 130" aria-hidden>
        {mark.shapes.map(({ path, color }) => (
          <path key={path} d={path} fill={color} />
        ))}
        <text
          transform={`translate(${mark.x} ${mark.y}) rotate(${mark.turn})`}
          fontSize={mark.size}
          fill={MARK_COLOR}
          textAnchor={mark.anchor}
        >
          {mark.words.map(({ text, heavy }) => (
            <tspan
              key={text}
              fontWeight={heavy ? 900 : 700}
              fontStyle={heavy ? "normal" : "italic"}
            >
              {text}
            </tspan>
          ))}
        </text>
      </svg>
    </div>
  );
}

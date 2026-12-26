import type { ReactNode } from "react";
import { captionSizes } from "@/lib/polaroid";

type Props = {
  src?: string;
  name: string;
  details: string;
  /** Shown in the photo area while there is no photo. */
  children?: ReactNode;
};

export function Polaroid({ src, name, details, children }: Props) {
  const { nameSize, detailsSize } = captionSizes({ name, details });
  return (
    <div className="polaroid relative">
      <div className="polaroid-photo">
        {src ? (
          // Already sized by the uploader, so next/image has nothing to add.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={`Photo by ${name || "you"}`} />
        ) : (
          children
        )}
      </div>
      <div className="polaroid-text">
        <div className="polaroid-name" style={{ fontSize: `${nameSize}cqw` }}>
          {name}
        </div>
        {details && (
          <div className="polaroid-details" style={{ fontSize: `${detailsSize}cqw` }}>
            {details}
          </div>
        )}
      </div>
    </div>
  );
}

/** Shared by the server, the phone page and the big screen. */
export const MAX_PHOTOS = 10;
export const MAX_NAME = 24;
export const MAX_DETAILS = 80;

export type Photo = {
  id: string;
  /** Position in the upload order, starting at 1. */
  seq: number;
  name: string;
  details: string;
};

export type MyPhotos = { photos: Photo[]; remaining: number };

export const photoSrc = (id: string) => `/api/photos/${id}/image`;

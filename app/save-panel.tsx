"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import type { Photo } from "@/lib/photo";
import { renderExports } from "@/lib/polaroid";
import { isApplePhone, saveImage, shareStory } from "@/lib/share";

/** Lets a guest share one of their polaroids or save it to their phone. */
export function SavePanel({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    // Otherwise "Close" gets the focus, as the only button ready at that point.
    dialog.current?.focus();
  }, []);

  // Made as the panel opens, because sharing has to start right at the tap.
  const { data: files, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["exports", photo.id],
    queryFn: () => renderExports(photo),
    staleTime: Infinity,
    retry: 1,
  });
  const share = useMutation({ mutationFn: shareStory });
  const save = useMutation({ mutationFn: saveImage });
  const busy = !files || share.isPending || save.isPending;

  const message =
    share.data === "downloaded"
      ? "Story image saved. Open Instagram and add it to your story."
      : save.data === "downloaded"
        ? "Image saved to your phone."
        : "";

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      onClose={onClose}
      // The dialog has no padding, so a click on itself is a click outside.
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      aria-label="Save or share your polaroid"
      className="save-panel"
    >
      <div className="grid gap-4 p-5">
        {files ? (
          <Preview file={files.story} />
        ) : (
          <div className="mx-auto grid aspect-[9/16] h-[min(46dvh,420px)] place-items-center rounded-lg bg-brick-dark p-4 text-center text-lg">
            {isError && !isFetching ? (
              <p>
                The image couldn&apos;t be made.
                <span className="mt-3 block text-base text-white/80">{error.message}</span>
              </p>
            ) : (
              "Getting it ready…"
            )}
          </div>
        )}

        {isError && !isFetching ? (
          <button type="button" className="btn btn-main" onClick={() => refetch()}>
            Try again
          </button>
        ) : (
          <>
            <div className="grid gap-1.5">
              <button
                type="button"
                className="btn btn-main"
                disabled={busy}
                onClick={() => {
                  save.reset();
                  if (files) share.mutate(files.story);
                }}
              >
                Share to Instagram story
              </button>
              <p className="text-center text-base text-white/80">
                Pick Instagram in the menu, then Story.
              </p>
            </div>
            <div className="grid gap-1.5">
              <button
                type="button"
                className="btn btn-quiet"
                disabled={busy}
                onClick={() => {
                  share.reset();
                  if (files) save.mutate(files.polaroid);
                }}
              >
                Save polaroid to phone
              </button>
              {isApplePhone() && (
                <p className="text-center text-base text-white/80">
                  Pick Save Image in the menu.
                </p>
              )}
            </div>
          </>
        )}

        <div aria-live="polite">
          {message && (
            <p className="rounded-lg bg-white px-4 py-3 text-lg font-bold text-ink">{message}</p>
          )}
        </div>
        <button
          type="button"
          className="mx-auto min-h-11 px-4 text-lg font-bold underline underline-offset-4"
          onClick={() => dialog.current?.close()}
        >
          Close
        </button>
      </div>
    </dialog>
  );
}

function Preview({ file }: { file: File }) {
  const showFile = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image) return;
      const url = URL.createObjectURL(file);
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={showFile}
      alt="Your polaroid as a story"
      className="mx-auto aspect-[9/16] h-[min(46dvh,420px)] rounded-lg"
    />
  );
}

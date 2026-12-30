"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ChangeEvent, type SubmitEvent } from "react";
import { Polaroid } from "@/components/polaroid";
import { fetchMyPhotos, sendPhoto } from "@/lib/api";
import { MAX_DETAILS, MAX_NAME, MAX_PHOTOS, photoSrc, type MyPhotos, type Photo } from "@/lib/photo";
import { prepareUpload } from "@/lib/polaroid";
import { SavePanel } from "./save-panel";

type Draft = { blob: Blob; url: string };

const MY_PHOTOS = ["my-photos"];

export function Camera() {
  const queryClient = useQueryClient();
  const { data: mine, isError: loadFailed } = useQuery({
    queryKey: MY_PHOTOS,
    queryFn: fetchMyPhotos,
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [typedName, setName] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [opening, setOpening] = useState(false);
  const [fileError, setFileError] = useState("");
  const [saving, setSaving] = useState<Photo | null>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const uploadInput = useRef<HTMLInputElement>(null);

  // Returning guests keep the name from their latest photo.
  const name = typedName ?? mine?.photos.at(-1)?.name ?? "";

  const send = useMutation({
    mutationFn: sendPhoto,
    onSuccess: async (photo) => {
      // A refetch already on its way could overwrite this with an older list.
      await queryClient.cancelQueries({ queryKey: MY_PHOTOS });
      queryClient.setQueryData<MyPhotos>(MY_PHOTOS, (current) => ({
        photos: [...(current?.photos ?? []), photo],
        remaining: Math.max(0, (current?.remaining ?? 1) - 1),
      }));
      if (draft) URL.revokeObjectURL(draft.url);
      setDraft(null);
      setDetails("");
    },
    onError: () => {
      // The limit may have been reached in another tab. Not returned, because
      // the error would then stay hidden until this refresh finished.
      void queryClient.invalidateQueries({ queryKey: MY_PHOTOS });
    },
  });

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setFileError("");
    send.reset();
    setOpening(true);
    try {
      const blob = await prepareUpload(file);
      if (draft) URL.revokeObjectURL(draft.url);
      setDraft({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setFileError("That file couldn't be opened. Try a JPG or PNG photo.");
    } finally {
      setOpening(false);
      input.value = ""; // lets the same file be picked again
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    send.mutate({ image: draft.blob, name: name.trim(), details: details.trim() });
  }

  const remaining = mine?.remaining;
  const finished = remaining === 0;
  const busy = opening || send.isPending;
  const error =
    fileError ||
    send.error?.message ||
    (loadFailed && !mine && "Couldn't load the camera. Check your connection and reload the page.");

  return (
    <main className="mx-auto max-w-5xl px-5 pb-16 pt-6">
      <header className="flex items-center justify-between gap-4 max-[359px]:gap-2">
        <h1 className="text-[34px] font-black leading-[0.95] max-[359px]:text-[25px]">
          Disposable
          <br />
          camera
        </h1>
        {/* The exposure counter window on the back of the camera */}
        <p className="flex items-center gap-3 text-right text-base leading-tight">
          <span>
            photos
            <br />
            left
          </span>
          <span className="grid size-14 max-[359px]:size-12 place-items-center rounded-full bg-brick-bright pt-1 text-[28px] font-black leading-none text-white ring-4 ring-brick-dark">
            {remaining ?? "–"}
          </span>
        </p>
      </header>
      <div aria-hidden className="frieze mt-5 h-9 bg-brick-bright" />

      {/* `capture` opens the phone's own camera and needs no https or permission prompt. */}
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <input ref={uploadInput} type="file" accept="image/*" hidden onChange={pick} />

      {/* Sticky, so the result shows wherever the guest has scrolled to. */}
      <div aria-live="polite" className="sticky top-3 z-10">
        {send.isSuccess && (
          <div className="mt-6 grid gap-3 rounded-lg bg-white p-4 text-lg font-bold text-ink">
            <p>Sent. Look up at the big screen!</p>
            <button type="button" onClick={() => setSaving(send.data)} className="btn btn-main">
              Save or share it
            </button>
          </div>
        )}
        {error && (
          <p className="mt-6 rounded-lg bg-brick px-4 py-3 text-lg font-bold text-white">{error}</p>
        )}
      </div>

      {finished ? (
        <p className="mt-10 max-w-md text-2xl font-bold leading-snug">
          That&apos;s all {MAX_PHOTOS} photos on your camera. Save your polaroids below.
        </p>
      ) : (
        <form
          onSubmit={submit}
          className="mt-7 grid gap-8 md:grid-cols-[minmax(0,420px)_minmax(0,1fr)] md:items-center md:gap-14"
        >
          <div className={`mx-auto w-full max-w-[420px] ${draft ? "" : "empty-print"}`}>
            <Polaroid src={draft?.url} name={name || "Your name"} details={details}>
              <div className="grid h-full place-items-center px-8 text-center text-lg text-white/80">
                {opening ? "Opening your photo…" : "Your photo goes here"}
              </div>
            </Polaroid>
          </div>

          <div className="mx-auto grid w-full max-w-[420px] gap-5 md:mx-0">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busy || !mine}
                onClick={() => cameraInput.current?.click()}
                className={draft ? "btn btn-quiet" : "btn btn-main"}
              >
                {draft ? "Retake" : "Take a photo"}
              </button>
              <button
                type="button"
                disabled={busy || !mine}
                onClick={() => uploadInput.current?.click()}
                className="btn btn-quiet"
              >
                Upload a photo
              </button>
            </div>

            <label className="grid gap-1.5 text-lg font-bold">
              Name
              <input
                className="field"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={MAX_NAME}
                pattern=".*\S.*"
                title="Enter your name"
                autoComplete="given-name"
                required
              />
            </label>
            <label className="grid gap-1.5 text-lg font-bold">
              Details
              <input
                className="field"
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                maxLength={MAX_DETAILS}
                placeholder="Who, where, or a short message"
              />
            </label>

            {draft && (
              <button type="submit" disabled={busy} className="btn btn-main">
                {send.isPending ? "Sending…" : "Send to the big screen"}
              </button>
            )}
          </div>
        </form>
      )}

      {mine && mine.photos.length > 0 && (
        <section id="polaroids" className="mt-14 scroll-mt-6">
          <h2 className="text-[28px] font-black leading-none">Your polaroids</h2>
          <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
            {mine.photos.toReversed().map((photo) => (
              <li key={photo.id}>
                <Polaroid
                  src={photoSrc(photo.id)}
                  seq={photo.seq}
                  name={photo.name}
                  details={photo.details}
                />
                <button
                  type="button"
                  onClick={() => setSaving(photo)}
                  aria-label={`Save or share polaroid ${photo.details || photo.name}`}
                  className="btn btn-quiet mt-3 w-full"
                >
                  Save or share
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* Not while a photo is waiting to be sent, when it could cover the send button. */}
      {mine && mine.photos.length > 0 && !draft && <PolaroidsLink count={mine.photos.length} />}

      {saving && <SavePanel key={saving.id} photo={saving} onClose={() => setSaving(null)} />}
    </main>
  );
}

/** Tells guests their polaroids are further down, until they can see them. */
function PolaroidsLink({ count }: { count: number }) {
  // Starts hidden, so it doesn't flash on screens where the section already shows.
  const [show, setShow] = useState(false);
  useEffect(() => {
    const section = document.getElementById("polaroids");
    if (!section) return;
    const observer = new IntersectionObserver(
      // Also hidden once the section has been scrolled past.
      ([entry]) => setShow(!entry.isIntersecting && entry.boundingClientRect.top > 0),
      // Counts as visible once the heading and the top of a photo show.
      { rootMargin: "0px 0px -120px" },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);
  if (!show) return null;

  return (
    <a
      href="#polaroids"
      className="polaroids-link"
      aria-label={`Go to your ${count === 1 ? "polaroid" : `${count} polaroids`}`}
    >
      {/* Two stacked polaroids */}
      <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M9 5.5 21.5 3l3.6 17.2-3.1.7" strokeLinejoin="round" strokeLinecap="round" />
        <rect x="4" y="7.5" width="15" height="18" rx="1.5" />
        <path d="M7 10.5h9v8H7z" fill="currentColor" stroke="none" />
      </svg>
      <span aria-hidden>{count}</span>
    </a>
  );
}

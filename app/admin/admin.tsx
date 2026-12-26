"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Polaroid } from "@/components/polaroid";
import { adminSignIn, adminSignOut, fetchAdminPhotos, setPhotoHidden } from "@/lib/api";
import { photoSrc, type AdminPhoto } from "@/lib/photo";

const ADMIN_PHOTOS = ["admin-photos"];
const POLL_MS = 3000;

const FILTERS = {
  all: { label: "All", matches: () => true },
  shown: { label: "Visible", matches: (photo: AdminPhoto) => !photo.hidden },
  hidden: { label: "Hidden", matches: (photo: AdminPhoto) => photo.hidden },
};
type Filter = keyof typeof FILTERS;

/** Ignores capitals and accents, so "nguyen" finds "Nguyễn". */
const simplify = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("đ", "d");

/** Finds photos with every word somewhere in the name or details. */
function searchPhotos(photos: AdminPhoto[], search: string) {
  const words = simplify(search).split(/\s+/).filter(Boolean);
  if (words.length === 0) return photos;
  return photos.filter((photo) => {
    const text = simplify(`${photo.name} ${photo.details}`);
    return words.every((word) => text.includes(word));
  });
}

export function Admin() {
  // `null` means signed out.
  const { data: photos, isError } = useQuery({
    queryKey: ADMIN_PHOTOS,
    queryFn: fetchAdminPhotos,
    refetchInterval: (query) => (query.state.data === null ? false : POLL_MS),
  });

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-6">
      {photos === null ? (
        <SignIn />
      ) : photos ? (
        <Photos photos={photos} stale={isError} />
      ) : (
        <p className="text-xl">
          {isError ? "Couldn't load the photos. Check your connection and reload." : "Loading…"}
        </p>
      )}
    </main>
  );
}

function SignIn() {
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const signIn = useMutation({
    mutationFn: adminSignIn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ADMIN_PHOTOS }),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        signIn.mutate(password);
      }}
      className="mx-auto mt-16 grid max-w-sm gap-5"
    >
      <h1 className="text-[34px] font-black leading-none">Admin</h1>
      <label className="grid gap-1.5 text-lg font-bold">
        Password
        <input
          className="field"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </label>
      <button type="submit" disabled={signIn.isPending} className="btn btn-main">
        {signIn.isPending ? "Signing in…" : "Sign in"}
      </button>
      <ErrorMessage text={signIn.error?.message} />
    </form>
  );
}

function Photos({ photos, stale }: { photos: AdminPhoto[]; stale: boolean }) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const signOut = useMutation({
    mutationFn: adminSignOut,
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: ADMIN_PHOTOS });
      queryClient.setQueryData(ADMIN_PHOTOS, null);
    },
  });
  const found = searchPhotos(photos, search);
  const visible = found.filter(FILTERS[filter].matches).toReversed();

  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-[34px] font-black leading-none">Photos</h1>
        <button
          type="button"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
          className="btn btn-quiet"
        >
          Sign out
        </button>
      </header>

      <input
        type="search"
        className="field mt-6 sm:max-w-md"
        aria-label="Search names and details"
        placeholder="Search names and details"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className="mt-3 grid grid-cols-3 gap-2 sm:max-w-md">
        {(Object.keys(FILTERS) as Filter[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={`btn ${filter === key ? "bg-white text-ink" : "btn-quiet"}`}
          >
            {FILTERS[key].label} {found.filter(FILTERS[key].matches).length}
          </button>
        ))}
      </div>

      <ErrorMessage
        text={
          (stale && "Can't reach the server, so this list may be out of date. Still trying.") ||
          signOut.error?.message
        }
      />

      {visible.length === 0 ? (
        <p className="mt-10 text-xl">
          {search.trim()
            ? `No ${filter === "all" ? "" : `${FILTERS[filter].label.toLowerCase()} `}photos match “${search.trim()}”.`
            : filter === "hidden"
              ? "No hidden photos."
              : "No photos yet. New ones appear here by themselves."}
        </p>
      ) : (
        <ul className="mt-7 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
          {visible.map((photo) => (
            <PhotoCard key={photo.id} photo={photo} />
          ))}
        </ul>
      )}
    </>
  );
}

function PhotoCard({ photo }: { photo: AdminPhoto }) {
  const queryClient = useQueryClient();
  // One per card, so several photos can be hidden at the same time.
  const change = useMutation({
    mutationFn: (hidden: boolean) => setPhotoHidden(photo.id, hidden),
    onSuccess: async (_, hidden) => {
      // A refetch already on its way could bring back the old state.
      await queryClient.cancelQueries({ queryKey: ADMIN_PHOTOS });
      queryClient.setQueryData<AdminPhoto[] | null>(ADMIN_PHOTOS, (current) =>
        current?.map((item) => (item.id === photo.id ? { ...item, hidden } : item)),
      );
    },
    // The session may have ended, which the refetch turns into the sign-in form.
    onError: () => void queryClient.invalidateQueries({ queryKey: ADMIN_PHOTOS }),
  });
  const about = `photo by ${photo.name}`;

  return (
    <li>
      <div className={photo.hidden ? "opacity-35" : undefined}>
        <Polaroid
          src={photoSrc(photo.id)}
          seq={photo.seq}
          name={photo.name}
          details={photo.details}
          lazy
        />
      </div>
      <p className="mt-3 flex justify-between gap-2">
        <span>{photo.hidden ? "Hidden" : "Visible"}</span>
        <time dateTime={photo.createdAt}>
          {new Date(photo.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
        </time>
      </p>
      <button
        type="button"
        disabled={change.isPending}
        onClick={() => change.mutate(!photo.hidden)}
        aria-label={photo.hidden ? `Show ${about} again` : `Hide ${about}`}
        className={`btn mt-2 w-full ${photo.hidden ? "btn-quiet" : "btn-main"}`}
      >
        {change.isPending ? "Saving…" : photo.hidden ? "Show again" : "Hide"}
      </button>
      <ErrorMessage text={change.error?.message} />
    </li>
  );
}

function ErrorMessage({ text }: { text?: string | false }) {
  return (
    <div aria-live="polite">
      {text && <p className="mt-3 rounded-lg bg-brick px-4 py-3 text-lg font-bold">{text}</p>}
    </div>
  );
}

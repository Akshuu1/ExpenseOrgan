"use client";
import { makeBackup } from "@/lib/backup";
import { BASE } from "@/lib/brand";
import { today } from "@/lib/dates";
import { download } from "@/lib/files";
import { useDB } from "@/lib/store";
import { Button, useBusy } from "./ui";

/** Shown in place of a screen that failed. The records are in the browser's storage, so they can still be saved to a file. */
export function Crash() {
  const db = useDB();
  const [busy, run] = useBusy();
  return (
    <div role="alert" className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
      <h1 className="text-4xl">This screen could not be shown</h1>
      <p className="mt-4 max-w-[60ch] text-lg text-soft">Your records are still saved in this browser. Reloading usually fixes it. If it keeps happening, download a backup first.</p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Button look="main" onClick={() => location.reload()}>Reload</Button>
        {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load on purpose: the app itself has just failed */}
        <Button onClick={() => { location.href = `${BASE}/home/`; }}>Go to Home</Button>
        {db.ready && !db.error && <Button disabled={busy} onClick={() => run(async () => { await download(await makeBackup(db), `keepkaro-backup-${today()}.json`); })}>Download backup</Button>}
      </div>
    </div>
  );
}

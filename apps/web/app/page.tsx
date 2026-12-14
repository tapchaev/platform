import { BranchAtlas } from "../components/branch-atlas";
import { getCurrentUserId, signOut } from "../auth";
import { readProgress } from "../lib/db/progress";
import { branchPercentages, branchesFromManifest } from "../lib/branches";
import { getProgressCatalog } from "../lib/content/progress-catalog";
import { getPublishedSnapshot } from "../lib/content/snapshots";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [userId, snapshot] = await Promise.all([getCurrentUserId(), getPublishedSnapshot()]);
  const progress = userId ? await readProgress(userId, undefined, await getProgressCatalog(snapshot)) : undefined;

  async function endSession() {
    "use server";
    await signOut({ redirectTo: "/" });
  }

  return (
    <BranchAtlas
      branches={branchesFromManifest(snapshot.manifest)}
      progress={progress && branchPercentages(progress.branches)}
      account={progress && { xp: progress.xp, motivation: progress.motivation, signOut: endSession }}
    />
  );
}

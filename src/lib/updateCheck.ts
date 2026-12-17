/** Parses "1.2.3" into [1, 2, 3]. Returns undefined for anything non-standard (pre-release tags, etc.). */
function parseSemver(v: string): [number, number, number] | undefined {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  if (!m) return undefined;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function isNewer(latest: string, current: string): boolean {
  const a = parseSemver(latest);
  const b = parseSemver(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

/**
 * True only when `enginesNode` is a plain ">=N" range and the running Node's
 * major version is below N. Anything we can't parse returns false, so an
 * unusual range never hides a banner we should have shown.
 */
function runtimeTooOld(enginesNode: string | undefined, runningNode: string): boolean {
  const m = /^>=\s*(\d+)/.exec(enginesNode?.trim() ?? "");
  if (!m) return false;
  const runningMajor = Number(runningNode.split(".")[0]);
  return Number.isFinite(runningMajor) && runningMajor < Number(m[1]);
}

/**
 * Checks npm for a newer published version. Never throws and always
 * resolves within ~2s — a slow/offline network must not delay or break the
 * TUI, so any failure just means "no update notice shown."
 *
 * Also returns nothing when the newer version declares a Node requirement
 * the current runtime doesn't meet: the banner tells people to run
 * `npm install -g`, which would leave them on a version that doesn't
 * officially support their Node.
 */
export async function checkForUpdate(currentVersion: string): Promise<string | undefined> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2_000);
    try {
      const res = await fetch("https://registry.npmjs.org/pkg-cleaner/latest", {
        signal: controller.signal,
      });
      if (!res.ok) return undefined;
      const data = (await res.json()) as { version?: string; engines?: { node?: string } };
      if (!data.version || !isNewer(data.version, currentVersion)) return undefined;
      if (runtimeTooOld(data.engines?.node, process.versions.node)) return undefined;
      return data.version;
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return undefined;
  }
}

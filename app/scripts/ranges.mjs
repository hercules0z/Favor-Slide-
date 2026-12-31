// Downloads one part of a file, and gives up when the connection goes silent.
const SILENCE_MS = 60_000;

/** Gives each piece, with its place in the file, to onPiece. The end is not included. */
export async function fetchRange(url, start, end, stopped, onPiece) {
  // Without this, a lost connection could leave the download waiting for ever.
  const lost = new AbortController();
  let timer;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => lost.abort(new Error('The connection was lost')), SILENCE_MS);
  };
  try {
    alive();
    const response = await fetch(url, {
      headers: { Range: `bytes=${start}-${end - 1}` },
      signal: AbortSignal.any([lost.signal, stopped]),
    });
    if (response.status !== 206) throw new Error(`Download: ${response.status}`);
    let at = start;
    for await (const piece of response.body) {
      alive();
      if (at + piece.length > end) throw new Error('The part is too large');
      await onPiece(piece, at);
      at += piece.length;
    }
    if (at !== end) throw new Error('The part is not complete');
  } finally {
    clearTimeout(timer);
  }
}

/** Does the jobs, several at a time, and tries each one again before giving up. */
export async function doAll(jobs, act, { atOnce = 4, tries: most = 4 } = {}) {
  const left = [...jobs];
  const stop = new AbortController();
  const work = async () => {
    for (let job = left.shift(); job !== undefined; job = left.shift()) {
      for (let tries = 1; ; tries++) {
        try {
          await act(job, stop.signal);
          break;
        } catch (error) {
          if (tries === most || stop.signal.aborted) throw error;
          await new Promise((resolve) => setTimeout(resolve, 500 * tries));
        }
      }
    }
  };
  const workers = Array.from({ length: atOnce }, work);
  try {
    await Promise.all(workers);
  } catch (error) {
    stop.abort(error);
    // Nothing may still write when the caller cleans up.
    await Promise.allSettled(workers);
    throw error;
  }
}

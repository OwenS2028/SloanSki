// One place for how the pipeline talks to the internet: identify ourselves,
// give up if a server hangs, and retry briefly on temporary failures.

const USER_AGENT = 'SloanSkiDashboard/0.1 (MIT Sloan class project; non-commercial)';

export class HttpError extends Error {
  constructor(url, status) {
    super(`HTTP ${status} from ${new URL(url).host}`);
    this.status = status;
  }
}

export async function fetchWithRetry(url, { timeoutMs = 30_000, retries = 2 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(timeoutMs), // stop waiting after timeoutMs
      });
      if (response.ok) return response;
      // 4xx errors (like 404 Not Found) won't fix themselves, so don't retry them.
      if (response.status < 500 || attempt >= retries) throw new HttpError(url, response.status);
    } catch (err) {
      if (err instanceof HttpError || attempt >= retries) throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1))); // wait 2s, then 4s
  }
}

/** A steady heartbeat. Worker timers keep going when the window is hidden,
 *  where main-thread timers are throttled to a crawl. */
setInterval(() => (self as unknown as Worker).postMessage(0), 400);
export {};

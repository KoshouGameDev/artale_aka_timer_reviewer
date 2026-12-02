(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.AkaTimerViewerCore = api;
})(typeof globalThis === "undefined" ? this : globalThis, function () {
  function shouldSpeakTimerWarning(deadline, spokenDeadline, now = Date.now()) {
    return Number.isFinite(deadline) &&
      deadline > now &&
      deadline - now <= 10_000 &&
      spokenDeadline !== deadline;
  }

  return { shouldSpeakTimerWarning };
});

(() => {
  const timers = window.AKA_TIMER_TIMERS.map((config) => {
    const element = document.createElement("article");
    element.className = "timer";
    element.innerHTML = `
      <span class="key">${config.key}</span>
      <div class="name">${config.name}</div>
      <div class="value">${config.seconds.toFixed(1)}</div>
      <div class="label">${config.seconds} 秒</div>
      <div class="bar"><div></div></div>`;
    document.getElementById("timers").appendChild(element);
    return {
      ...config,
      element,
      value: element.querySelector(".value"),
      bar: element.querySelector(".bar > div"),
      deadline: null,
    };
  });
  const status = document.getElementById("syncStatus");

  function applyState(state) {
    for (const timer of timers) {
      const deadline = state[timer.key];
      timer.deadline = typeof deadline === "number" ? deadline : null;
      timer.element.classList.toggle("active", timer.deadline !== null);
      if (timer.deadline === null) {
        timer.element.classList.remove("warning");
        timer.value.textContent = timer.seconds.toFixed(1);
        timer.bar.style.width = "100%";
      }
    }
  }

  function tick() {
    const now = Date.now();
    for (const timer of timers) {
      if (timer.deadline === null) continue;
      const remain = Math.max(0, timer.deadline - now);
      const total = timer.seconds * 1000;
      const seconds = Math.floor(remain / 1000);
      const tenth = Math.floor((remain % 1000) / 100);
      if (remain <= 0) {
        timer.deadline = null;
        timer.element.classList.remove("active", "warning");
        timer.value.textContent = timer.seconds.toFixed(1);
        timer.bar.style.width = "100%";
        continue;
      }
      timer.value.textContent = `${String(seconds).padStart(2, "0")}.${tenth}`;
      timer.bar.style.width = `${Math.min(100, remain / total * 100)}%`;
      timer.element.classList.toggle("warning", remain <= 10_000);
    }
    requestAnimationFrame(tick);
  }

  tick();
  window.AkaTimerSync.subscribeViewer(applyState, (message) => {
    status.textContent = message;
  }).then((unsubscribe) => {
    window.addEventListener("pagehide", unsubscribe, { once: true });
  }).catch((error) => {
    status.textContent = `同步初始化失敗：${error.message}`;
  });
})();

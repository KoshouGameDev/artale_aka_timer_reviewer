(() => {
  const { shouldSpeakTimerWarning } = window.AkaTimerViewerCore;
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
      spokenDeadline: null,
    };
  });
  const status = document.getElementById("syncStatus");
  const voiceToggle = document.getElementById("voiceToggle");
  const voiceStatus = document.getElementById("voiceStatus");
  let voiceEnabled = false;

  function speakWarning(timer) {
    const utterance = new SpeechSynthesisUtterance(`${timer.name}10秒`);
    utterance.lang = "zh-TW";
    utterance.rate = 1.1;
    utterance.onerror = (event) => {
      voiceStatus.textContent = `語音播放失敗：${event.error}`;
    };
    window.speechSynthesis.speak(utterance);
  }

  voiceToggle.addEventListener("click", () => {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") {
      voiceStatus.textContent = "此瀏覽器不支援語音合成";
      voiceToggle.disabled = true;
      return;
    }
    voiceEnabled = !voiceEnabled;
    voiceToggle.setAttribute("aria-pressed", String(voiceEnabled));
    voiceToggle.textContent = voiceEnabled ? "關閉語音提醒" : "啟用語音提醒";
    voiceStatus.textContent = voiceEnabled ? "剩 10 秒時會語音提醒" : "語音提醒目前關閉";
    if (voiceEnabled) {
      window.speechSynthesis.resume();
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance("語音提醒已開啟");
      utterance.lang = "zh-TW";
      window.speechSynthesis.speak(utterance);
    }
  });

  function applyState(state) {
    for (const timer of timers) {
      const deadline = state[timer.key];
      timer.deadline = typeof deadline === "number" ? deadline : null;
      timer.element.classList.toggle("active", timer.deadline !== null);
      if (timer.deadline === null) {
        timer.spokenDeadline = null;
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
      if (voiceEnabled && shouldSpeakTimerWarning(timer.deadline, timer.spokenDeadline, now)) {
        timer.spokenDeadline = timer.deadline;
        speakWarning(timer);
      }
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

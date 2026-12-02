(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.AkaTimerSync = api;
})(typeof globalThis === "undefined" ? this : globalThis, function () {
  const TABLE = "aka_timer_state";
  const STATE_ID = 1;
  const VALID_TIMER_KEYS = new Set(["F1", "F2", "F3", "F4", "F5", "F6", "F7"]);
  const MAX_DEADLINE_AHEAD_MS = 10 * 60 * 1000;
  const STALE_DEADLINE_GRACE_MS = 2 * 60 * 1000;

  function normalizeTimerState(value, now = Date.now()) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const state = {};
    for (const [key, deadline] of Object.entries(value)) {
      if (
        VALID_TIMER_KEYS.has(key) &&
        typeof deadline === "number" &&
        Number.isFinite(deadline) &&
        deadline > now - STALE_DEADLINE_GRACE_MS &&
        deadline <= now + MAX_DEADLINE_AHEAD_MS
      ) {
        state[key] = deadline;
      }
    }
    return state;
  }

  function getClient() {
    const config = globalThis.AKA_TIMER_SUPABASE_CONFIG;
    if (!config || typeof config.url !== "string" || typeof config.anonKey !== "string") {
      throw new Error("Supabase 設定檔不存在。");
    }
    if (
      !/^https:\/\/[^/]+$/.test(config.url) ||
      !config.anonKey ||
      config.url.includes("YOUR_PROJECT_ID") ||
      config.anonKey.includes("YOUR_SUPABASE")
    ) {
      throw new Error("請先在 supabase-config.js 填入 Supabase Project URL 與公開 anon/publishable key。");
    }
    if (!globalThis.supabase || typeof globalThis.supabase.createClient !== "function") {
      throw new Error("Supabase SDK 尚未載入。");
    }
    return globalThis.supabase.createClient(config.url, config.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }

  async function readState(client) {
    const { data, error } = await client
      .from(TABLE)
      .select("state")
      .eq("id", STATE_ID)
      .maybeSingle();
    if (error) throw error;
    return normalizeTimerState(data ? data.state : {});
  }

  function createController() {
    const client = getClient();
    let user = null;
    let writeQueue = Promise.resolve();

    return {
      get user() {
        return user;
      },
      async signIn(email, password) {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (!data.user) throw new Error("Supabase 未回傳登入使用者。");
        user = data.user;
        try {
          const { data: isController, error: authorizationError } = await client.rpc(
            "is_aka_timer_controller",
          );
          if (authorizationError) throw authorizationError;
          if (isController !== true) throw new Error("此帳號沒有計時器控制權。");
          const state = await readState(client);
          return { user, state };
        } catch (error) {
          user = null;
          await client.auth.signOut();
          throw error;
        }
      },
      async signOut() {
        user = null;
        const { error } = await client.auth.signOut();
        if (error) throw error;
      },
      writeState(state) {
        if (!user) return Promise.reject(new Error("請先以控制者帳號登入。"));
        const snapshot = normalizeTimerState(state);
        const write = writeQueue.then(async () => {
          const { error } = await client
            .from(TABLE)
            .update({ state: snapshot })
            .eq("id", STATE_ID)
            .select("id")
            .single();
          if (error) throw error;
        });
        writeQueue = write.catch(() => {});
        return write;
      },
    };
  }

  async function subscribeViewer(onState, onStatus) {
    const client = getClient();
    let closed = false;
    let channel = null;
    const reportStatus = (message) => {
      if (!closed) onStatus(message);
    };

    reportStatus("正在連線 Supabase…");
    try {
      onState(await readState(client));
    } catch (error) {
      reportStatus(`讀取同步狀態失敗：${error.message}`);
    }
    if (closed) return () => {};

    channel = client
      .channel("aka-timer-viewer")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: TABLE, filter: `id=eq.${STATE_ID}` },
        (payload) => onState(normalizeTimerState(payload.new && payload.new.state)),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          reportStatus("Supabase 即時同步中（唯讀）");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          reportStatus(`Supabase 即時連線失敗：${status}`);
        } else if (status === "CLOSED") {
          reportStatus("Supabase 即時連線已關閉。");
        }
      });

    return () => {
      closed = true;
      if (channel) void client.removeChannel(channel);
    };
  }

  return { createController, normalizeTimerState, subscribeViewer };
});

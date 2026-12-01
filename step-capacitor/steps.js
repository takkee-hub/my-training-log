(function () {
  const { createElement: h, useEffect, useRef, useState } = React;

  window.StepsCard = function StepsCard({ cardClass }) {
    const bridge = window.Capacitor;
    const native = bridge?.isNativePlatform() && bridge.isPluginAvailable("DailySteps");
    const [result, setResult] = useState({ status: "initial" });
    const [busy, setBusy] = useState(false);
    const inFlight = useRef(false);
    const activated = useRef(false);

    async function refresh(requestAccess) {
      if (!native || inFlight.current) return;
      inFlight.current = true;
      setBusy(true);
      setResult({ status: "loading" });
      try {
        const value = await bridge.Plugins.DailySteps.readToday({ requestAccess });
        setResult(value);
      } catch {
        setResult({ status: "error" });
      } finally {
        setBusy(false);
        inFlight.current = false;
      }
    }

    useEffect(() => {
      if (!native) return;
      function onVisibility() {
        if (document.visibilityState === "visible") {
          refresh(false);
        } else {
          setResult({ status: "initial" });
        }
      }
      refresh(false);
      document.addEventListener("visibilitychange", onVisibility);
      return () => document.removeEventListener("visibilitychange", onVisibility);
    }, [native]);

    const messages = {
      loading: "歩数を取得しています…",
      initial: "歩数の読み取りを許可すると表示できます。",
      unavailable: "この端末では歩数連携を利用できません。Health Connectの対応状況をご確認ください。",
      permission: "歩数の読み取りを許可してください。",
      noData: "歩数データを取得できませんでした。端末の歩数記録とアプリの読み取り許可をご確認ください。",
      error: "歩数を取得できませんでした。端末をロック解除した状態で再度お試しください。"
    };
    const knownCount = result.status === "ok" && Number.isSafeInteger(result.steps) && result.steps >= 0;
    return h("section", { className: `p-5 rounded-2xl border shadow-sm ${cardClass}` },
      h("h2", { className: "text-sm font-bold mb-2" }, "今日の歩数"),
      h("div", { "aria-live": "polite" },
        h("p", { className: "text-3xl font-bold" }, knownCount ? `${result.steps.toLocaleString("ja-JP")} 歩` : "—"),
        h("p", { className: "text-sm mt-2" }, !native
          ? "歩数の読み取りは端末に入れた検証アプリで利用できます。"
          : knownCount ? (bridge.getPlatform() === "ios" ? "Appleヘルスケア" : "Health Connect") : messages[result.status])
      ),
      native && h("button", {
        type: "button",
        disabled: busy,
        className: "mt-3 px-4 py-2 rounded-lg bg-red-600 text-white",
        onClick: () => {
          const requestAccess = !activated.current || result.status === "permission" || result.status === "noData";
          activated.current = true;
          refresh(requestAccess);
        }
      }, knownCount ? "歩数を更新" : "歩数を取得")
    );
  };
})();

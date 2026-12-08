(function () {
  "use strict";

  const maxVideos = 30;
  const maxTitle = 120;
  const maxUrl = 2000;

  function identify(value) {
    if (typeof value !== "string" || value.length > maxUrl) return null;
    let url;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return null;
    const host = url.hostname.replace(/^(www\.|m\.)/, "");
    const path = url.pathname;
    const result = (service, link, embed = "", vertical = true) => ({ service, link, embed, vertical });

    if (["youtube.com", "youtu.be", "youtube-nocookie.com"].includes(host)) {
      const parts = path.match(/^\/(shorts|embed|live)\/([\w-]{11})\/?$/);
      let id = parts?.[2];
      if (host === "youtu.be") id = path.match(/^\/([\w-]{11})\/?$/)?.[1];
      if (host === "youtube.com" && path === "/watch") id = url.searchParams.get("v");
      if (!/^[\w-]{11}$/.test(id || "")) return null;
      const shorts = parts?.[1] === "shorts";
      const link = shorts ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`;
      return {
        ...result(shorts ? "YouTube Shorts" : "YouTube", link,
          `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0`, shorts),
        thumbnail: `https://img.youtube.com/vi/${id}/hqdefault.jpg`
      };
    }
    if (host === "instagram.com") {
      const parts = path.match(/^\/(p|reel|reels|tv)\/([\w-]{1,80})(?:\/embed)?\/?$/);
      if (parts) {
        const kind = parts[1] === "reels" ? "reel" : parts[1];
        const link = `https://www.instagram.com/${kind}/${parts[2]}/`;
        return result(kind === "reel" ? "Instagram Reels" : "Instagram", link, link + "embed/");
      }
      const share = path.match(/^\/share\/(?:reel\/)?[\w-]+\/?$/);
      if (share) return result(path.startsWith("/share/reel/") ? "Instagram Reels" : "Instagram", "https://www.instagram.com" + path);
    }
    if (host === "tiktok.com") {
      const parts = path.match(/^\/@([\w.]+)\/video\/(\d{1,24})\/?$/);
      if (parts) return result("TikTok", `https://www.tiktok.com/@${parts[1]}/video/${parts[2]}`, `https://www.tiktok.com/player/v1/${parts[2]}`);
      const player = path.match(/^\/(?:player\/v1|embed\/v2)\/(\d{1,24})\/?$/);
      if (player) return result("TikTok", `https://www.tiktok.com/video/${player[1]}`, `https://www.tiktok.com/player/v1/${player[1]}`);
      if (/^\/t\/[\w-]+\/?$/.test(path)) return result("TikTok", "https://www.tiktok.com" + path);
    }
    if (["vm.tiktok.com", "vt.tiktok.com"].includes(host) && /^\/[\w-]+\/?$/.test(path)) {
      return result("TikTok", `https://${host}${path}`);
    }
    return null;
  }

  function list(videos, exercise) {
    if (!Object.prototype.hasOwnProperty.call(videos, exercise)) return [];
    const entries = videos[exercise];
    if (Array.isArray(entries)) return entries;
    return typeof entries === "string" && entries ? [{ title: "", url: entries }] : [];
  }

  function validBackup(videos) {
    return videos && typeof videos === "object" && !Array.isArray(videos) &&
      Object.keys(videos).length <= 2000 &&
      Object.entries(videos).every(([name, entries]) =>
        name.trim() && name.length <= 150 && (
          // Preserve legacy values even when their URLs can no longer be played.
          typeof entries === "string" && entries.length <= maxUrl ||
          Array.isArray(entries) && entries.length <= maxVideos && entries.every(entry =>
            entry && typeof entry.title === "string" && entry.title.length <= maxTitle &&
            typeof entry.url === "string" && entry.url.length <= maxUrl &&
            (identify(entry.url) || entry.title === "")
          )
        )
      );
  }

  function count(videos) {
    return Object.keys(videos).reduce((total, name) => total + list(videos, name).length, 0);
  }

  function VideoPreview({ video, title, onPlay }) {
    const h = React.createElement;
    const [imageFailed, setImageFailed] = React.useState(false);
    const content = [
      video.thumbnail && !imageFailed
        ? h("img", { key: "image", src: video.thumbnail, alt: "",
            onError: () => setImageFailed(true), referrerPolicy: "no-referrer" })
        : h("span", { key: "service", className: "exercise-video-service" }, video.service),
      h("span", { key: "play", className: "exercise-video-play", "aria-hidden": true }, "▶")
    ];
    const props = { className: "exercise-video-preview", "aria-label": title + "を再生" };
    return video.embed
      ? h("button", { ...props, type: "button", onClick: onPlay }, content)
      : h("a", { ...props, href: video.link, target: "_blank", rel: "noopener noreferrer",
          "aria-label": title + "を外部で開く" }, content);
  }

  function Player({ exercise, entries, cardClass }) {
    const h = React.createElement;
    const [selected, setSelected] = React.useState(0);
    const [playing, setPlaying] = React.useState(null);
    if (!entries.length) return null;
    const index = Math.min(selected, entries.length - 1);
    const entry = entries[index];
    const video = identify(entry.url);
    const title = entry.title || `${exercise}のやり方を確認`;
    const active = playing === index && video?.embed;
    const move = step => {
      setPlaying(null);
      setSelected((index + step + entries.length) % entries.length);
    };

    return h("section", { className: `exercise-video-panel rounded-2xl border ${cardClass}` },
      h("h3", null, "参考動画"),
      h("div", { className: "exercise-video-current" },
        active ? h("iframe", {
          className: video.vertical ? "exercise-video-frame vertical" : "exercise-video-frame",
          src: video.embed, title, referrerPolicy: "strict-origin-when-cross-origin",
          allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowFullScreen: true
        }) : video && h(VideoPreview, { key: entry.url, video, title, onPlay: () => setPlaying(index) }),
        h("strong", null, title),
        h("small", null, video?.service || "設定で動画URLを更新してください"),
        video && h("div", { className: "exercise-video-actions" },
          active && h("button", { type: "button", onClick: () => setPlaying(null) }, "再生を閉じる"),
          h("a", { href: video.link, target: "_blank", rel: "noopener noreferrer", onClick: () => setPlaying(null) }, "外部で開く")
        ),
        video && !video.embed && h("small", null, "アプリ内で再生するには投稿ページのURLを登録してください。")
      ),
      entries.length > 1 && h("div", { className: "exercise-video-actions exercise-video-navigation" },
        h("button", { type: "button", onClick: () => move(-1) }, "前の動画"),
        h("span", { "aria-live": "polite" }, `${index + 1} / ${entries.length}`),
        h("button", { type: "button", onClick: () => move(1) }, "次の動画")
      )
    );
  }

  function Editor({ exercise, entries, onChange, onClose, cardClass, inputClass }) {
    const h = React.createElement;
    const [editing, setEditing] = React.useState(null);
    const [url, setUrl] = React.useState("");
    const [title, setTitle] = React.useState("");
    const [error, setError] = React.useState("");
    const detected = identify(url.trim());

    function reset() {
      setEditing(null);
      setUrl("");
      setTitle("");
      setError("");
    }

    function save(event) {
      event.preventDefault();
      if (!detected) {
        setError("YouTube、Instagram、TikTokの動画URLを入力してください。");
        return;
      }
      if (editing === null && entries.length >= maxVideos) {
        setError(`種目ごとに最大${maxVideos}件です。`);
        return;
      }
      const next = { url: url.trim(), title: title.trim() };
      if (onChange(editing === null ? [...entries, next] : entries.map((entry, index) => index === editing ? next : entry))) reset();
      else setError("保存できませんでした。画面を開き直してお試しください。");
    }

    return h("div", { className: "exercise-video-overlay" },
      h("section", { role: "dialog", "aria-modal": true, "aria-label": "参考動画を設定", className: `exercise-video-panel exercise-video-dialog border ${cardClass}` },
        h("div", { className: "exercise-video-actions" },
          h("h3", null, `${exercise}の参考動画`),
          h("button", { type: "button", onClick: onClose }, "閉じる")
        ),
        entries.map((entry, index) => h("div", { key: index, className: "exercise-video-row" },
          h("strong", null, entry.title || identify(entry.url)?.service || "登録済みの動画"),
          h("div", { className: "exercise-video-actions" },
            h("button", { type: "button", onClick: () => {
              setEditing(index);
              setUrl(entry.url);
              setTitle(entry.title);
              setError("");
            } }, "編集"),
            h("button", { type: "button", onClick: () => {
              if (!window.confirm("この参考動画を削除しますか？")) return;
              if (onChange(entries.filter((_, item) => item !== index))) reset();
              else setError("削除できませんでした。画面を開き直してお試しください。");
            } }, "削除")
          )
        )),
        h("form", { className: "exercise-video-row", onSubmit: save },
          h("label", null, "動画URL", h("input", {
            className: inputClass, type: "url", placeholder: "https://…", required: true, maxLength: maxUrl,
            value: url, onChange: event => { setUrl(event.target.value); setError(""); }
          })),
          detected && h("small", { role: "status" }, detected.service + (detected.embed ? "" : "（外部リンク）")),
          h("label", null, "タイトル（任意）", h("input", {
            className: inputClass, maxLength: maxTitle, value: title, onChange: event => setTitle(event.target.value)
          })),
          error && h("p", { role: "alert" }, error),
          h("div", { className: "exercise-video-actions" },
            h("button", { type: "submit" }, editing === null ? "動画を追加" : "変更を保存"),
            editing !== null && h("button", { type: "button", onClick: reset }, "編集をキャンセル")
          )
        )
      )
    );
  }

  window.ExerciseVideos = { identify, list, validBackup, count, Player, Editor };
})();

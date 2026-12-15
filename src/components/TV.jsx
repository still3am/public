import React, {
  useEffect,
  useRef,
  useState,
  createContext,
  useContext,
} from "react";
import { QRCodeSVG } from "qrcode.react";
import { Tv } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { usePlayer } from "@/context/PlayerContext";
import Logo from "./Logo";
import "./tv.css";

const Remote = createContext(null);
const digits = (n) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => x % 10).join("");
const prefix = "publicmusic-tv-";
const clock = (t) =>
  Math.floor((t || 0) / 60) +
  ":" +
  String(Math.floor((t || 0) % 60)).padStart(2, "0");
let initial = location.hash.match(/^#tv=(\d{10})$/)?.[1];
if (initial)
  history.replaceState(history.state, "", location.pathname + location.search);

export function TVProvider({ children }) {
  const player = usePlayer(),
    latest = useRef(player);
  latest.current = player;
  const [code, setCode] = useState(initial || ""),
    [link, setLink] = useState(null),
    [info, setInfo] = useState({}),
    [message, say] = useState("");
  useEffect(() => {
    initial = undefined;
  }, []);
  const peer = useRef(),
    timer = useRef();
  function stop(reason = "") {
    const old = peer.current;
    peer.current = null;
    clearTimeout(timer.current);
    old?.destroy?.();
    setLink(null);
    setInfo({});
    say(reason);
  }
  useEffect(() => {
    const leave = () => stop();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, []);
  async function connect() {
    stop("Connecting…");
    const attempt = {};
    peer.current = attempt;
    try {
      const { default: Peer } = await import("peerjs");
      if (peer.current !== attempt) return;
      const host = new Peer();
      peer.current = host;
      const fail = () => {
        if (peer.current === host)
          stop("TV unavailable. Check the code and try again.");
      };
      timer.current = setTimeout(fail, 60000);
      host.on("error", fail);
      host.once("open", () => {
        const c = host.connect(prefix + code, { reliable: true });
        const pin = digits(4);
        c.on("error", fail);
        c.on("close", fail);
        c.on("open", () => {
          c.send({ pin });
          say("Confirm " + pin + " on your TV");
        });
        c.on("data", (data) => {
          if (peer.current !== host) return;
          if (data?.ready) {
            clearTimeout(timer.current);
            setLink(c);
            say("Connected");
          } else if (data?.status) {
            setInfo(data);
            if (data.playing && latest.current.isPlaying)
              latest.current.pausePlayback();
          }
        });
      });
    } catch {
      if (peer.current === attempt) {
        peer.current = null;
        say("This browser cannot connect.");
      }
    }
  }
  function send(cmd, value) {
    if (link?.open) link.send({ cmd, value });
  }
  function transfer() {
    const p = latest.current;
    if (!p.currentTrack) return;
    send("queue", {
      ids: p.queue.slice(p.currentIndex, p.currentIndex + 100).map((t) => t.id),
      time: p.getPlaybackPosition(p.currentTrack.id) || 0,
    });
  }
  return (
    <Remote.Provider
      value={{
        code,
        setCode,
        connect,
        stop,
        send,
        transfer,
        info,
        message,
        link,
      }}
    >
      {children}
    </Remote.Provider>
  );
}

export function TVButton() {
  const { code, setCode, connect, stop, send, transfer, info, message, link } =
    useContext(Remote);
  const [open, toggle] = useState(!!code && !link);
  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="flex items-center gap-2 p-2 text-sm rounded-full bg-white/10"
        onClick={() => toggle(!open)}
        aria-expanded={open}
      >
        <Tv size={19} />
        {link ? "TV remote" : "Play on TV"}
      </button>
      {open && (
        <section
          className="pm-tv remote"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") toggle(false);
          }}
        >
          <header>
            <Logo width={98} />
            <button onClick={() => toggle(false)}>Close</button>
          </header>
          {!link ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                connect();
              }}
            >
              <p>
                Open <strong>{location.host}/tv</strong> on the TV and enter its
                code here.
              </p>
              <input
                aria-label="TV code"
                inputMode="numeric"
                placeholder="10-digit code"
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 10))
                }
              />
              <button disabled={code.length !== 10}>Connect</button>
            </form>
          ) : (
            <>
              <strong>{info.title || "Ready to play"}</strong>
              <p>
                {info.error || clock(info.time) + " / " + clock(info.duration)}
              </p>
              <input
                aria-label="TV position"
                type="range"
                max={info.duration || 1}
                value={info.time || 0}
                onChange={(e) => send("seek", +e.target.value)}
              />
              <div>
                <button onClick={() => send("prev")}>Previous</button>
                <button onClick={() => send("toggle")}>
                  {info.playing ? "Pause" : "Play"}
                </button>
                <button onClick={() => send("next")}>Next</button>
              </div>
              <label>
                Volume{" "}
                <input
                  type="range"
                  max="1"
                  step=".01"
                  value={info.volume ?? 1}
                  onChange={(e) => send("volume", +e.target.value)}
                />
              </label>
              <button onClick={transfer}>Send current song & queue</button>
              <button onClick={() => stop()}>Disconnect</button>
            </>
          )}
          <p role="status">{message}</p>
        </section>
      )}
    </div>
  );
}

export default function TV() {
  const audio = useRef(),
    accept = useRef(),
    [code, setCode] = useState(""),
    [pin, setPin] = useState(""),
    [paired, pair] = useState(false),
    [track, setTrack] = useState(null),
    [error, say] = useState(""),
    [progress, setProgress] = useState(0);
  useEffect(() => {
    let host,
      c,
      dead = false,
      ids = [],
      index = 0,
      version = 0,
      title = "",
      problem = "",
      expiry;
    const a = audio.current;
    function report() {
      if (!dead && c?.open && pairedHere)
        c.send({
          status: true,
          title,
          error: problem,
          playing: !a.paused,
          time: a.currentTime,
          duration: a.duration || 0,
          volume: a.volume,
        });
      setProgress(a.duration ? a.currentTime / a.duration : 0);
    }
    let pairedHere = false;
    function fail(msg) {
      problem = msg;
      say(msg);
      report();
    }
    async function load(i, time = 0) {
      if (!ids[i]) return;
      index = i;
      const token = ++version;
      a.pause();
      a.removeAttribute("src");
      a.load();
      title = "";
      setTrack(null);
      fail("Loading…");
      try {
        const song = await base44.entities.Track.get(ids[i]);
        if (dead || token !== version) return;
        if (
          !song.is_published ||
          song.approval_status !== "approved" ||
          !/^https:\/\//.test(song.audio_url)
        )
          throw Error();
        title = song.title;
        setTrack(song);
        a.src = song.audio_url;
        if (time) a.currentTime = time;
        fail("");
        await a.play();
      } catch (e) {
        if (!dead && token === version)
          fail(
            e.name === "NotAllowedError"
              ? "Press Play on the TV to start."
              : "Song unavailable. Try Next.",
          );
      }
    }
    a.onended = () => load(index + 1);
    a.onplaying = () => fail("");
    a.onerror = () => fail("Unsupported audio. Try Next.");
    a.onpause = report;
    function command({ cmd, value: v }) {
      if (cmd === "queue" && Array.isArray(v?.ids)) {
        ids = v.ids
          .slice(0, 100)
          .filter((id) => typeof id === "string" && id.length < 100);
        load(0, Number.isFinite(v.time) ? v.time : 0);
      }
      if (cmd === "toggle" && a.src)
        a.paused
          ? a.play().catch(() => fail("Press Play on the TV."))
          : a.pause();
      if (cmd === "next") load(index + 1);
      if (cmd === "prev") load(Math.max(0, index - 1));
      if (cmd === "volume" && v >= 0 && v <= 1) a.volume = +v;
      if (cmd === "seek" && v >= 0 && v <= a.duration) a.currentTime = +v;
      report();
    }
    const reset = () => location.reload();
    expiry = setTimeout(reset, 300000);
    const interval = setInterval(report, 1000);
    import("peerjs")
      .then(({ default: Peer }) => {
        if (dead) return;
        const key = digits(10);
        host = new Peer(prefix + key);
        host.on("error", () => {
          if (!pairedHere)
            say("Connection failed. Refresh or try another browser.");
        });
        host.on("open", () => setCode(key));
        host.on("connection", (conn) => {
          if (c) {
            conn.close();
            return;
          }
          c = conn;
          clearTimeout(expiry);
          expiry = setTimeout(reset, 60000);
          conn.on("close", () => {
            if (!dead) reset();
          });
          conn.on("error", () => {
            if (!dead) reset();
          });
          conn.on("data", (data) => {
            if (pairedHere) {
              if (data?.cmd) command(data);
              return;
            }
            if (!/^\d{4}$/.test(data?.pin)) return;
            setPin(data.pin);
            accept.current = () => {
              clearTimeout(expiry);
              pairedHere = true;
              pair(true);
              conn.send({ ready: true });
            };
          });
        });
      })
      .catch(() => say("This browser cannot connect."));
    return () => {
      dead = true;
      version++;
      clearInterval(interval);
      clearTimeout(expiry);
      host?.destroy();
      a.pause();
    };
  }, []);
  return (
    <main className="pm-tv screen">
      <audio ref={audio} />
      {track?.cover_art_url && (
        <img className="haze" alt="" src={track.cover_art_url} />
      )}
      <header>
        <Logo width="14vw" />
        <button onClick={() => location.reload()}>
          {paired ? "Disconnect" : "New code"}
        </button>
      </header>
      <article>
        {track?.cover_art_url ? (
          <img alt="" className="sleeve" src={track.cover_art_url} />
        ) : code && !pin ? (
          <QRCodeSVG
            value={location.origin + "/#tv=" + code}
            size={320}
            marginSize={4}
          />
        ) : (
          <Logo compact width="20vw" />
        )}
        <div>
          <small>PUBLIC CONNECT</small>
          {paired ? (
            <>
              <h1>{track?.title || "TV connected"}</h1>
              <p>{track?.artist || "Open Play on TV and send your queue."}</p>
              {track && (
                <>
                  <progress value={progress} max="1" />
                  <button
                    onClick={() =>
                      audio.current.paused
                        ? audio.current
                            .play()
                            .catch(() => say("Cannot play this track"))
                        : audio.current.pause()
                    }
                  >
                    Play / Pause
                  </button>
                </>
              )}
            </>
          ) : pin ? (
            <>
              <h1>{pin}</h1>
              <p>Only accept if your phone shows this number.</p>
              <button autoFocus onClick={() => accept.current()}>
                Accept
              </button>
            </>
          ) : (
            <>
              <h1>
                {code ? code.slice(0, 5) + " " + code.slice(5) : "Connecting…"}
              </h1>
              <p>
                Scan to open Music, then open a song and choose Play on TV. Or
                enter this code in the player.
              </p>
            </>
          )}
          <p role="status">{error}</p>
        </div>
      </article>
    </main>
  );
}

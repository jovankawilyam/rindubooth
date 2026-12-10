"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Peer } from "peerjs";

type Phase = "lobby" | "waiting" | "room";
type FilterKey = "none" | "dreamy" | "warm" | "cool" | "vintage" | "bw" | "purple" | "glow";

const filters: { key: FilterKey; label: string; css: string }[] = [
  { key: "none", label: "Original", css: "none" },
  { key: "dreamy", label: "Dreamy", css: "brightness(1.08) saturate(.8) blur(.2px)" },
  { key: "warm", label: "Warm", css: "sepia(.25) saturate(1.3)" },
  { key: "cool", label: "Cool", css: "hue-rotate(15deg) saturate(.8)" },
  { key: "vintage", label: "Vintage", css: "sepia(.55) contrast(.9)" },
  { key: "bw", label: "B&W", css: "grayscale(1) contrast(1.1)" },
  { key: "purple", label: "Purple", css: "hue-rotate(285deg) saturate(.85)" },
  { key: "glow", label: "Glow", css: "brightness(1.15) saturate(1.25)" },
];
const stickers = ["♡", "✦", "✿", "☾", "★", "🦋", "🎀", "✨"];
const SLOTS: [number, number, number, number][] = [
  [30, 29, 481, 481],
  [570, 29, 481, 481],
  [30, 530, 481, 483],
  [570, 530, 481, 483],
  [30, 1043, 481, 483],
  [570, 1043, 481, 483],
];
const MAX_PHOTOS = 6;
const TEMPLATE_SRC = "/strip-template.png";
const PEER_OPTIONS = {
  config: {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:global.stun.twilio.com:3478" },
    ],
  },
};

function mediaErrorMessage(err: unknown) {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Izin kamera ditolak. Ketuk ikon kamera di bilah alamat browser, izinkan, lalu coba lagi.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "Kamera tidak ditemukan di perangkat ini.";
  if (name === "NotReadableError")
    return "Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu lalu coba lagi.";
  return "Kamera tidak bisa diakses. Buka lewat HTTPS (atau localhost), izinkan kamera, lalu coba lagi.";
}

function makeCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}
function Icon({ children }: { children: React.ReactNode }) {
  return <span className="grid size-9 place-items-center rounded-full bg-[#f8d7dc] text-[#8d5265]">{children}</span>;
}

export default function BoothPage() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center bg-[#fffaf8] text-[#765581]">Menyiapkan booth...</div>}>
      <BoothContent />
    </Suspense>
  );
}

function BoothContent() {
  const params = useSearchParams();
  const prefilled = params.get("kode") ?? "";
  const [phase, setPhase] = useState<Phase>("lobby");
  const [name, setName] = useState("");
  const [code, setCode] = useState(prefilled);
  const [roomCode, setRoomCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<FilterKey>("none");
  const [message, setMessage] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [partnerConnected, setPartnerConnected] = useState(false);
  const [partnerName, setPartnerName] = useState("Pasangan");
  const [isHost, setIsHost] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [chosenSticker, setChosenSticker] = useState<string | null>(null);
  const [stickerItems, setStickerItems] = useState<{ char: string; x: number; y: number }[]>([]);

  const localVideo = useRef<HTMLVideoElement>(null);
  const stripRef = useRef<HTMLCanvasElement>(null);
  const localStream = useRef<MediaStream | null>(null);
  const peer = useRef<Peer | null>(null);
  const connection = useRef<ReturnType<Peer["connect"]> | null>(null);
  const handleMessageRef = useRef<(data: { type: string; [key: string]: unknown }) => void>(() => undefined);
  const countdownTimer = useRef<number | null>(null);

  const currentFilter = filters.find((item) => item.key === filter) ?? filters[0];
  const isMyTurn = isHost ? photos.length % 2 === 0 : photos.length % 2 === 1;
  const lastOwnerIsMe = photos.length > 0 && (isHost ? (photos.length - 1) % 2 === 0 : (photos.length - 1) % 2 === 1);
  const canRetake = lastOwnerIsMe && !busy && countdown === null;
  const canCapture = partnerConnected && isMyTurn && photos.length < MAX_PHOTOS && !busy && countdown === null;

  const send = useCallback((data: Record<string, unknown>) => {
    try {
      connection.current?.send(data);
    } catch {
      /* ignore */
    }
  }, []);

  const stop = useCallback(() => {
    if (countdownTimer.current !== null) window.clearInterval(countdownTimer.current);
    countdownTimer.current = null;
    localStream.current?.getTracks().forEach((track) => track.stop());
    localStream.current = null;
    peer.current?.destroy();
    peer.current = null;
    connection.current = null;
  }, []);
  useEffect(() => () => stop(), [stop]);

  const setupMedia = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      const insecure = typeof window !== "undefined" && !window.isSecureContext;
      throw new Error(insecure ? "InsecureContext" : "NoMediaDevices");
    }
    if (localStream.current) return localStream.current;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: false,
      });
    } catch (err) {
      if (err instanceof Error && (err.name === "OverconstrainedError" || err.name === "NotFoundError")) {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } else {
        throw err;
      }
    }
    localStream.current = stream;
    return stream;
  }, []);

  const attachVideo = useCallback((element: HTMLVideoElement | null) => {
    localVideo.current = element;
    if (!element || !localStream.current) return;
    if (element.srcObject !== localStream.current) element.srcObject = localStream.current;
    element.play().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (phase !== "room") return;
    const check = window.setTimeout(() => {
      const video = localVideo.current;
      if (!video || !video.videoWidth) {
        setCameraError("Kamera belum menampilkan gambar. Pastikan izin kamera aktif, lalu tekan Coba lagi.");
      }
    }, 3500);
    const video = localVideo.current;
    if (video && localStream.current) {
      if (video.srcObject !== localStream.current) video.srcObject = localStream.current;
      video.play().catch(() => undefined);
    }
    return () => window.clearTimeout(check);
  }, [phase, isHost]);

  const retryCamera = useCallback(async () => {
    setCameraError("");
    try {
      localStream.current?.getTracks().forEach((track) => track.stop());
      localStream.current = null;
      await setupMedia();
      const video = localVideo.current;
      if (video && localStream.current) {
        video.srcObject = localStream.current;
        await video.play().catch(() => undefined);
      }
    } catch (err) {
      setCameraError(mediaErrorMessage(err));
    }
  }, [setupMedia]);

  const handleMessage = useCallback((data: { type: string; [key: string]: unknown }) => {
    if (data.type === "hello") setPartnerName(String(data.name || "Pasangan"));
    if (data.type === "photo") {
      setPhotos((current) => (current.length >= MAX_PHOTOS ? current : [...current, String(data.image)]));
    }
    if (data.type === "retake") {
      setPhotos((current) => current.slice(0, -1));
    }
  }, []);
  useEffect(() => {
    handleMessageRef.current = handleMessage;
  }, [handleMessage]);

  const attachPeer = useCallback((instance: Peer, host: boolean, targetCode: string, displayName: string) => {
    peer.current = instance;
    let connected = false;
    const fail = (text: string) => {
      if (connected) return;
      setPartnerConnected(false);
      setError(text);
      setPhase("lobby");
      instance.destroy();
    };
    instance.on("error", (err) => {
      if (err.type === "peer-unavailable") fail("Kode room tidak ditemukan atau room sudah ditutup.");
      else if (err.type !== "disconnected") fail("Koneksi gagal. Coba lagi.");
    });
    instance.on("connection", (incoming) => {
      connection.current = incoming;
      incoming.on("open", () => {
        connected = true;
        setPartnerConnected(true);
        setPhase("room");
        incoming.send({ type: "hello", name: displayName });
      });
      incoming.on("close", () => {
        connected = false;
        setPartnerConnected(false);
        setPartnerName("Pasangan terputus");
      });
      incoming.on("data", (data) => handleMessageRef.current(data as { type: string; [key: string]: unknown }));
    });
    instance.on("open", () => {
      if (host) return;
      const incoming = instance.connect(`rindubooth-${targetCode}`, { reliable: true });
      connection.current = incoming;
      incoming.on("open", () => {
        connected = true;
        setPartnerConnected(true);
        setPhase("room");
        incoming.send({ type: "hello", name: displayName });
      });
      incoming.on("data", (data) => handleMessageRef.current(data as { type: string; [key: string]: unknown }));
      incoming.on("error", () => fail("Kode room tidak ditemukan atau room sudah ditutup."));
      incoming.on("close", () => {
        if (!connected) fail("Kode room tidak ditemukan atau room sudah ditutup.");
      });
      window.setTimeout(() => {
        if (!connected) fail("Kode room tidak ditemukan atau room sudah ditutup.");
      }, 10000);
    });
  }, []);

  const startRoom = async (host: boolean) => {
    if (!name.trim()) {
      setError("Tulis namamu dulu, ya.");
      return;
    }
    if (!host) {
      const nextCode = code.trim();
      if (!/^\d{6}$/.test(nextCode)) {
        setError("Kode room harus 6 angka. Minta kode dari pemilik room.");
        return;
      }
    }
    setError("");
    setNotice("");
    setCameraError("");
    try {
      await setupMedia();
      if (host) {
        setIsHost(true);
        const nextCode = makeCode();
        setRoomCode(nextCode);
        setPhase("waiting");
        const instance = new Peer(`rindubooth-${nextCode}`, PEER_OPTIONS);
        attachPeer(instance, true, nextCode, name.trim());
      } else {
        setIsHost(false);
        const nextCode = code.trim();
        setRoomCode(nextCode);
        setPhase("room");
        const instance = new Peer(PEER_OPTIONS);
        attachPeer(instance, false, nextCode, name.trim());
      }
    } catch (err) {
      if (err instanceof Error && err.message === "InsecureContext") {
        setError("Kamera butuh koneksi aman (HTTPS). Jika sedang tes dari server lokal di HP, buka https://rindubooth.vercel.app dari HP tersebut.");
      } else if (err instanceof Error && err.message === "NoMediaDevices") {
        setError("Browser ini tidak mendukung kamera. Coba pakai Chrome atau Safari terbaru.");
      } else {
        setError(mediaErrorMessage(err));
      }
    }
  };

  const capture = useCallback(() => {
    const video = localVideo.current;
    if (!video) return;
    if (!video.videoWidth || !video.videoHeight) {
      setNotice("Kamera belum siap. Tunggu sebentar lalu coba lagi.");
      return;
    }
    const size = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    const target = document.createElement("canvas");
    target.width = 720;
    target.height = 720;
    const ctx = target.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.translate(target.width, 0);
    ctx.scale(-1, 1);
    ctx.filter = currentFilter.css;
    ctx.drawImage(video, sx, sy, size, size, 0, 0, target.width, target.height);
    ctx.restore();
    const image = target.toDataURL("image/jpeg", 0.9);
    setPhotos((current) => (current.length >= MAX_PHOTOS ? current : [...current, image]));
    send({ type: "photo", image });
    setNotice("");
  }, [currentFilter.css, send]);

  const startCapture = useCallback(() => {
    if (!canCapture) return;
    setBusy(true);
    setNotice("");
    let remaining = 3;
    setCountdown(remaining);
    countdownTimer.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        setCountdown(remaining);
      } else {
        if (countdownTimer.current !== null) window.clearInterval(countdownTimer.current);
        countdownTimer.current = null;
        setCountdown(null);
        capture();
        setBusy(false);
      }
    }, 800);
  }, [canCapture, capture]);

  const retake = () => {
    if (!canRetake) return;
    setPhotos((current) => current.slice(0, -1));
    send({ type: "retake" });
    setNotice("Foto terakhir dihapus. Silakan jepret ulang.");
  };

  const copyInvite = async () => {
    try {
      await navigator.clipboard?.writeText(`${window.location.origin}/booth?kode=${roomCode}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Link gagal disalin. Salin kode room secara manual.");
    }
  };

  useEffect(() => {
    if (phase !== "room") return;
    const target = stripRef.current;
    if (!target) return;
    let cancelled = false;
    const render = async () => {
      const template = new Image();
      template.src = TEMPLATE_SRC;
      await new Promise<void>((resolve) => {
        template.onload = () => resolve();
        template.onerror = () => resolve();
      });
      if (cancelled) return;
      target.width = template.naturalWidth || 1080;
      target.height = template.naturalHeight || 1920;
      const ctx = target.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, target.width, target.height);
      if (template.naturalWidth) ctx.drawImage(template, 0, 0);
      for (let index = 0; index < photos.length; index += 1) {
        const photo = photos[index];
        const slot = SLOTS[index];
        if (!photo || !slot) continue;
        const image = new Image();
        image.src = photo;
        await new Promise<void>((resolve) => {
          image.onload = () => resolve();
          image.onerror = () => resolve();
        });
        if (cancelled) return;
        if (image.naturalWidth) ctx.drawImage(image, slot[0], slot[1], slot[2], slot[3]);
      }
      if (cancelled) return;
      if (message.trim()) {
        const text = message.trim();
        ctx.font = "34px Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const boxW = Math.min(target.width - 80, ctx.measureText(text).width + 52);
        const boxH = 58;
        const x = (target.width - boxW) / 2;
        const y = target.height - boxH - 20;
        const r = 20;
        ctx.fillStyle = "rgba(255,250,248,0.92)";
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + boxW, y, x + boxW, y + boxH, r);
        ctx.arcTo(x + boxW, y + boxH, x, y + boxH, r);
        ctx.arcTo(x, y + boxH, x, y, r);
        ctx.arcTo(x, y, x + boxW, y, r);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#765581";
        ctx.fillText(text, target.width / 2, y + boxH / 2 + 1);
      }
      stickerItems.forEach((sticker) => {
        ctx.font = "72px Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(sticker.char, sticker.x * target.width, sticker.y * target.height);
      });
    };
    void render();
    return () => {
      cancelled = true;
    };
  }, [photos, message, stickerItems, phase]);

  const download = () => {
    const target = stripRef.current;
    if (!target) return;
    const link = document.createElement("a");
    link.download = `rindubooth-${roomCode || "strip"}.png`;
    link.href = target.toDataURL("image/png");
    link.click();
  };

  const placeSticker = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!chosenSticker) return;
    const target = event.currentTarget;
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    setStickerItems((current) => [...current, { char: chosenSticker, x, y }]);
  };

  if (phase === "lobby")
    return (
      <main className="min-h-screen bg-[#fffaf8] px-5 py-6 text-[#4b394d]">
        <header className="mx-auto flex max-w-6xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <Icon>♡</Icon> RinduBooth
          </Link>
          <Link href="/" className="text-sm text-[#806f80]">
            Kembali ke beranda
          </Link>
        </header>
        <section className="mx-auto grid max-w-5xl gap-10 py-12 lg:grid-cols-[.9fr_1.1fr] lg:items-center lg:py-16">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.22em] text-[#c17d8b]">mulai di sini</p>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-[-.05em] sm:text-5xl">
              Foto bareng<br />
              <em className="font-serif font-normal text-[#d8798d]">walau berjauhan.</em>
            </h1>
            <p className="mt-5 max-w-sm leading-7 text-[#7d6f7e]">
              Kamu dan pasangan akan bergantian berfoto. Setiap orang hanya melihat kameranya sendiri, lalu hasilnya digabung jadi satu strip.
            </p>
            <ol className="mt-8 space-y-3 text-sm text-[#6f6272]">
              <li className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#f9e1e3] text-xs font-bold text-[#b8667b]">1</span>
                Isi namamu, lalu tekan <b className="mx-1">Buat room</b> (kalau kamu yang mengundang).
              </li>
              <li className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#f9e1e3] text-xs font-bold text-[#b8667b]">2</span>
                Bagikan kode 6 angka ke pasangan. Dia membuka halaman ini lalu memilih <b className="mx-1">Gabung</b>.
              </li>
              <li className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#f9e1e3] text-xs font-bold text-[#b8667b]">3</span>
                Kalian bergantian jepret foto sampai 6 kali, lalu unduh strip-nya.
              </li>
            </ol>
          </div>
          <div className="rounded-[2rem] border border-[#eedfdc] bg-white p-6 shadow-[0_20px_60px_-35px_#8d687b] sm:p-8">
            <label className="text-sm font-semibold">Nama kamu</label>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="misalnya: Naya"
              className="mt-2 w-full rounded-2xl border border-[#eadcda] bg-[#fffaf8] px-4 py-3 outline-none placeholder:text-[#b7aab5]"
            />
            <button
              onClick={() => startRoom(true)}
              className="mt-5 w-full rounded-2xl bg-[#765581] px-5 py-3.5 font-bold text-white transition hover:bg-[#63466e]"
            >
              Buat room baru <span className="ml-1">→</span>
            </button>
            <p className="mt-2 text-center text-xs text-[#a294a2]">Pilih ini kalau kamu yang mengundang pasangan.</p>
            <div className="my-6 flex items-center gap-3 text-xs text-[#b1a3af]">
              <span className="h-px flex-1 bg-[#eee3e0]" /> SUDAH PUNYA KODE <span className="h-px flex-1 bg-[#eee3e0]" />
            </div>
            <label className="text-sm font-semibold">Kode room dari pasangan</label>
            <div className="mt-2 flex gap-2">
              <input
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                inputMode="numeric"
                className="min-w-0 flex-1 rounded-2xl border border-[#eadcda] bg-[#fffaf8] px-4 py-3 tracking-[.18em] outline-none placeholder:text-[#b7aab5]"
              />
              <button
                onClick={() => startRoom(false)}
                className="rounded-2xl border border-[#dcc8d9] px-5 py-3 font-bold text-[#765581] transition hover:bg-[#f7eef3]"
              >
                Gabung
              </button>
            </div>
            {error && <p className="mt-4 rounded-xl bg-[#fde9ec] px-4 py-3 text-sm text-[#b0495f]">{error}</p>}
          </div>
        </section>
      </main>
    );

  if (phase === "waiting")
    return (
      <main className="min-h-screen bg-[#fffaf8] px-5 py-6 text-[#4b394d]">
        <header className="mx-auto flex max-w-6xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <Icon>♡</Icon> RinduBooth
          </Link>
          <button onClick={() => { stop(); setPhase("lobby"); }} className="text-sm text-[#806f80]">
            Batalkan
          </button>
        </header>
        <section className="mx-auto flex max-w-lg flex-col items-center py-20 text-center">
          <div className="float grid size-20 place-items-center rounded-full bg-[#f9dfe2] text-4xl text-[#b8667b]">♡</div>
          <p className="mt-8 text-xs font-bold uppercase tracking-[.22em] text-[#c17d8b]">room kamu siap</p>
          <h1 className="mt-3 text-4xl font-semibold">Ajak pasanganmu masuk</h1>
          <p className="mt-4 max-w-sm text-[#827383]">Kirim kode 6 angka di bawah, atau salin link undangannya. Kamu menunggu di sini sampai dia bergabung.</p>
          <div className="mt-8 rounded-3xl border border-[#eedfdb] bg-white px-12 py-6 shadow-xl shadow-[#c5a4b0]/10">
            <span className="text-4xl font-bold tracking-[.25em] text-[#765581]">{roomCode}</span>
          </div>
          <button onClick={copyInvite} className="mt-5 rounded-full border border-[#dcc8d9] px-6 py-3 text-sm font-bold text-[#765581]">
            {copied ? "Link tersalin ✓" : "Salin link undangan"}
          </button>
          <button onClick={() => setPhase("room")} className="mt-10 text-sm text-[#9a8999] underline underline-offset-4">
            Masuk ke booth sekarang
          </button>
        </section>
      </main>
    );

  const myRoleLabel = isHost ? "Pemilik room" : "Tamu";
  const ownerName = isHost ? name.trim() || "Kamu" : partnerName;
  const guestName = isHost ? (partnerConnected ? partnerName : "Menunggu...") : name.trim() || "Kamu";

  return (
    <main className="min-h-screen bg-[#f8f3f2] text-[#4b394d]">
      <header className="flex items-center justify-between border-b border-[#e9dfdd] bg-[#fffaf8] px-5 py-4 lg:px-8">
        <Link href="/" className="flex items-center gap-2 font-bold">
          <Icon>♡</Icon> RinduBooth
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <span className={`size-2 rounded-full ${partnerConnected ? "bg-[#76b68e]" : "bg-[#edb476]"}`} />
          <span className="max-w-[10rem] truncate">{partnerConnected ? partnerName : "Menunggu pasangan"}</span>
          <span className="hidden rounded-full bg-[#f1e5ee] px-3 py-1 text-xs font-semibold text-[#765581] sm:inline">
            Kamu: {myRoleLabel}
          </span>
          <button
            onClick={() => { stop(); setPhase("lobby"); setPhotos([]); setStickerItems([]); }}
            className="ml-1 rounded-full border border-[#e3d3d4] px-4 py-2 text-xs font-bold text-[#806f80]"
          >
            Keluar
          </button>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-5 p-4 lg:grid-cols-[1.15fr_.85fr] lg:p-8">
        <section className="rounded-[2rem] bg-[#2f2635] p-4 shadow-xl">
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-[#5d4c61]">
            <video ref={attachVideo} muted playsInline className="size-full object-cover" style={{ filter: currentFilter.css, transform: "scaleX(-1)" }} />
            <span className="absolute left-3 top-3 rounded-full bg-black/35 px-3 py-1 text-xs font-semibold text-white">
              Kamera kamu · {myRoleLabel}
            </span>
            {countdown !== null && (
              <div className="absolute inset-0 grid place-items-center bg-black/30">
                <span className="text-7xl font-bold text-white drop-shadow">{countdown}</span>
              </div>
            )}
            {cameraError && (
              <div className="absolute inset-0 grid place-items-center bg-[#2f2635]/92 p-6 text-center">
                <div>
                  <div className="mx-auto mb-3 grid size-16 place-items-center rounded-full bg-white/10 text-3xl text-[#f2a2ae]">!</div>
                  <p className="mx-auto max-w-sm text-sm leading-6 text-white/85">{cameraError}</p>
                  <button
                    onClick={retryCamera}
                    className="mt-4 rounded-full bg-[#f2a2ae] px-6 py-2.5 text-sm font-bold text-[#51384c]"
                  >
                    Coba lagi
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="grid gap-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-white/50">Pemilik room</span>
                <span className="truncate text-white/90">{ownerName}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-white/50">Tamu</span>
                <span className="truncate text-white/90">{guestName}</span>
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-1">
            <div>
              <p className="text-xs uppercase tracking-[.18em] text-white/45">room</p>
              <p className="font-bold tracking-[.2em] text-white">{roomCode}</p>
            </div>
            <p className="text-right text-sm text-white/80">
              {photos.length >= MAX_PHOTOS
                ? "Semua foto sudah lengkap 🎉"
                : !partnerConnected
                  ? "Menunggu pasangan bergabung..."
                  : isMyTurn
                    ? `Giliranmu · foto ${photos.length + 1} dari ${MAX_PHOTOS}`
                    : `Menunggu ${partnerName} · foto ${photos.length + 1} dari ${MAX_PHOTOS}`}
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              onClick={startCapture}
              disabled={!canCapture}
              className="flex-1 rounded-full bg-[#f2a2ae] px-7 py-3.5 font-bold text-[#51384c] shadow-lg shadow-[#f2a2ae]/30 transition enabled:hover:bg-[#ee93a1] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {countdown !== null ? `Bersiap... ${countdown}` : "Ambil foto"}
            </button>
            <button
              onClick={retake}
              disabled={!canRetake}
              className="rounded-full border border-white/25 px-6 py-3.5 font-bold text-white transition enabled:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
            >
              Jepret ulang
            </button>
          </div>
          {(notice || error) && (
            <p className="mt-3 rounded-xl bg-white/10 px-4 py-2 text-sm text-white/85">{error || notice}</p>
          )}
        </section>

        <aside className="rounded-[2rem] border border-[#e9dfdd] bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Preview strip</h2>
            <span className="rounded-full bg-[#f3e7ee] px-3 py-1 text-xs font-semibold text-[#765581]">
              {photos.length}/{MAX_PHOTOS} foto
            </span>
          </div>
          <div className="mt-3 overflow-hidden rounded-2xl border border-[#eddfe0] bg-[#fffaf8] p-2">
            <canvas
              ref={stripRef}
              onClick={placeSticker}
              className={`w-full ${chosenSticker ? "cursor-crosshair" : ""}`}
              style={{ aspectRatio: "1080 / 1920" }}
            />
          </div>
          {chosenSticker && (
            <p className="mt-2 text-center text-xs text-[#9a8a99]">Ketuk preview untuk menempelkan stiker {chosenSticker}</p>
          )}

          <div className="mt-4 space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#a294a2]">Filter kamera</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {filters.map((item) => (
                  <button
                    key={item.key}
                    onClick={() => setFilter(item.key)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${filter === item.key ? "bg-[#765581] text-white" : "bg-[#f5ebef] text-[#765581]"}`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#a294a2]">Tulisan di strip</p>
              <input
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={40}
                placeholder="tulis sesuatu manis..."
                className="mt-2 w-full rounded-xl border border-[#eadcda] bg-[#fffaf8] px-3 py-2 text-sm outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#a294a2]">Stiker</p>
                {stickerItems.length > 0 && (
                  <button onClick={() => setStickerItems([])} className="text-xs font-semibold text-[#b0495f]">
                    Hapus semua
                  </button>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {stickers.map((sticker) => (
                  <button
                    key={sticker}
                    onClick={() => setChosenSticker((current) => (current === sticker ? null : sticker))}
                    className={`grid size-9 place-items-center rounded-full text-lg transition ${chosenSticker === sticker ? "bg-[#765581] text-white" : "bg-[#f5ebef] text-[#765581]"}`}
                  >
                    {sticker}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={download}
              disabled={photos.length === 0}
              className="w-full rounded-2xl bg-[#765581] px-5 py-3.5 font-bold text-white transition enabled:hover:bg-[#63466e] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Unduh strip foto
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}

"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Peer } from "peerjs";

type Phase = "lobby" | "waiting" | "room";
type FilterKey = "none" | "dreamy" | "warm" | "cool" | "vintage" | "bw" | "purple" | "glow";
const filters: { key: FilterKey; label: string; css: string }[] = [
  { key: "none", label: "Original", css: "none" }, { key: "dreamy", label: "Dreamy", css: "brightness(1.08) saturate(.8) blur(.2px)" }, { key: "warm", label: "Warm", css: "sepia(.25) saturate(1.3)" }, { key: "cool", label: "Cool", css: "hue-rotate(15deg) saturate(.8)" }, { key: "vintage", label: "Vintage", css: "sepia(.55) contrast(.9)" }, { key: "bw", label: "B&W", css: "grayscale(1) contrast(1.1)" }, { key: "purple", label: "Purple", css: "hue-rotate(285deg) saturate(.85)" }, { key: "glow", label: "Glow", css: "brightness(1.15) saturate(1.25)" },
];
const stickers = ["♡", "✦", "✿", "☾", "★", "🦋", "🎀", "✨"];

function makeCode() { return String(Math.floor(100000 + Math.random() * 900000)); }
function Icon({ children }: { children: React.ReactNode }) { return <span className="grid size-9 place-items-center rounded-full bg-[#f8d7dc] text-[#8d5265]">{children}</span>; }

export default function BoothPage() {
  return <Suspense fallback={<div className="grid min-h-screen place-items-center bg-[#fffaf8] text-[#765581]">Menyiapkan booth...</div>}><BoothContent /></Suspense>;
}

function BoothContent() {
  const params = useSearchParams();
  const prefilled = params.get("kode") ?? "";
  const [phase, setPhase] = useState<Phase>("lobby");
  const [name, setName] = useState("");
  const [code, setCode] = useState(prefilled);
  const [roomCode, setRoomCode] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<FilterKey>("none");
  const [layout, setLayout] = useState(4);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [partnerConnected, setPartnerConnected] = useState(false);
  const [partnerName, setPartnerName] = useState("Menunggu pasangan...");
  const [isHost, setIsHost] = useState(false);
  const [editor, setEditor] = useState<"you" | "partner" | null>(null);
  const [message, setMessage] = useState("selalu dekat, walau berjauhan");
  const [chosenSticker, setChosenSticker] = useState<string | null>(null);
  const [stickerItems, setStickerItems] = useState<{ char: string; x: number; y: number }[]>([]);
  const [stripReady, setStripReady] = useState(true);
  const [captureBusy, setCaptureBusy] = useState(false);
  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const peer = useRef<Peer | null>(null);
  const connection = useRef<ReturnType<Peer["connect"]> | null>(null);
  const localStream = useRef<MediaStream | null>(null);
  const shotIdRef = useRef(0);
  const localShots = useRef(new Map<number, string>());
  const remoteShots = useRef(new Map<number, string>());
  const combinedShots = useRef(new Set<number>());
  const stripRef = useRef<HTMLCanvasElement>(null);
  const handleMessageRef = useRef<(data: { type: string; [key: string]: unknown }) => void>(() => undefined);
  const startCountdownRef = useRef<(at?: number) => void>(() => undefined);
  const capturePhotoRef = useRef<() => void>(() => undefined);
  const combineShotRef = useRef<(shotId: number) => void>(() => undefined);

  const stop = useCallback(() => { localStream.current?.getTracks().forEach((track) => track.stop()); peer.current?.destroy(); peer.current = null; connection.current = null; }, []);
  useEffect(() => () => stop(), [stop]);

  const setupMedia = useCallback(async () => {
    if (localStream.current) return localStream.current;
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, facingMode: "user" }, audio: false });
    localStream.current = stream;
    if (localVideo.current) { localVideo.current.srcObject = stream; await localVideo.current.play().catch(() => undefined); }
    return stream;
  }, []);

  const attachPeer = useCallback((instance: Peer, host: boolean, targetCode: string, displayName: string) => {
    peer.current = instance;
    let connected = false;
    const fail = (message: string) => {
      if (connected) return;
      setPartnerConnected(false);
      setError(message);
      setPhase("lobby");
      instance.destroy();
    };
    instance.on("error", (err) => {
      if (err.type === "peer-unavailable") fail("Kode room tidak ditemukan atau room sudah ditutup.");
      else if (err.type !== "disconnected") fail("Koneksi gagal. Coba lagi.");
    });
    instance.on("call", (call) => { call.answer(localStream.current ?? undefined); call.on("stream", (stream) => { if (remoteVideo.current) { remoteVideo.current.srcObject = stream; remoteVideo.current.play().catch(() => undefined); } setPartnerConnected(true); }); });
    instance.on("connection", (incoming) => {
      connection.current = incoming;
      incoming.on("open", () => {
        connected = true;
        setPartnerConnected(true);
        setPhase("room");
        incoming.send({ type: "hello", name: displayName });
        if (host && localStream.current) {
          const call = instance.call(incoming.peer, localStream.current);
          call.on("stream", (stream) => {
            if (remoteVideo.current) {
              remoteVideo.current.srcObject = stream;
              remoteVideo.current.play().catch(() => undefined);
            }
          });
        }
      });
      incoming.on("close", () => { connected = false; setPartnerConnected(false); setPartnerName("Pasangan terputus"); });
      incoming.on("data", (data) => handleMessageRef.current(data as { type: string; [key: string]: unknown }));
    });
    instance.on("open", () => {
      if (host) return;
      const incoming = instance.connect(`rindubooth-${targetCode}`, { reliable: true });
      connection.current = incoming;
      incoming.on("open", () => { connected = true; setPartnerConnected(true); setPhase("room"); incoming.send({ type: "hello", name: displayName }); const call = instance.call(`rindubooth-${targetCode}`, localStream.current!); call.on("stream", (stream) => { if (remoteVideo.current) { remoteVideo.current.srcObject = stream; remoteVideo.current.play().catch(() => undefined); } }); });
      incoming.on("error", () => fail("Kode room tidak ditemukan atau room sudah ditutup."));
      incoming.on("close", () => { if (!connected) fail("Kode room tidak ditemukan atau room sudah ditutup."); });
      window.setTimeout(() => { if (!connected) fail("Kode room tidak ditemukan atau room sudah ditutup."); }, 10000);
    });
  }, []);

  const handleMessage = useCallback((data: { type: string; [key: string]: unknown }) => {
    if (data.type === "hello") setPartnerName(String(data.name));
    if (data.type === "capture") { shotIdRef.current = Number(data.shotId); startCountdownRef.current(Number(data.startAt)); }
    if (data.type === "photo") { const shotId = Number(data.shotId); remoteShots.current.set(shotId, String(data.image)); combineShotRef.current(shotId); }
    if (data.type === "editor") setEditor(data.value === "you" ? "partner" : data.value as "you" | "partner" | null);
    if (data.type === "filter") setFilter(data.value as FilterKey);
    if (data.type === "layout") setLayout(Number(data.value));
    if (data.type === "message") setMessage(String(data.value));
    if (data.type === "stickers") setStickerItems(data.value as { char: string; x: number; y: number }[]);
  }, []);
  useEffect(() => { handleMessageRef.current = handleMessage; }, [handleMessage]);

  const startRoom = async (host: boolean) => {
    if (!name.trim()) { setError("Tulis namamu dulu."); return; }
    setError("");
    try {
      await setupMedia();
      if (host) { setIsHost(true); const nextCode = makeCode(); setRoomCode(nextCode); setPhase("waiting"); const instance = new Peer(`rindubooth-${nextCode}`); attachPeer(instance, true, nextCode, name.trim()); }
      else { setIsHost(false); const nextCode = code.trim(); if (!/^\d{6}$/.test(nextCode)) { setError("Kode room harus 6 angka."); return; } setRoomCode(nextCode); setPhase("room"); const instance = new Peer(); attachPeer(instance, false, nextCode, name.trim()); }
    } catch { setError("Kamera tidak bisa diakses. Izinkan kamera lalu coba lagi."); }
  };

  const enterRoom = () => { if (partnerConnected) setPhase("room"); else setPhase("room"); };
  const startCountdown = (at = 0) => {
    const target = at;
    const tick = () => { const left = Math.ceil((target - Date.now()) / 1000); if (left > 0) { setCountdown(left); window.setTimeout(tick, 120); } else { setCountdown(null); capturePhotoRef.current(); } }; tick();
  };
  useEffect(() => { startCountdownRef.current = startCountdown; }, [startCountdown]);
  const capturePhoto = () => {
    const video = localVideo.current; const target = canvas.current; if (!video || !target) return;
    target.width = 640; target.height = 480; const ctx = target.getContext("2d"); if (!ctx) return; ctx.save(); ctx.translate(target.width, 0); ctx.scale(-1, 1); ctx.filter = filters.find((item) => item.key === filter)?.css ?? "none"; ctx.drawImage(video, 0, 0, target.width, target.height); ctx.restore(); const image = target.toDataURL("image/jpeg", .86); const shotId = shotIdRef.current; localShots.current.set(shotId, image); connection.current?.send({ type: "photo", shotId, image }); combineShotRef.current(shotId);
  };
  const combineShot = (shotId: number) => {
    const local = localShots.current.get(shotId); const remote = remoteShots.current.get(shotId); if (!local || !remote || combinedShots.current.has(shotId)) return;
    combinedShots.current.add(shotId);
    const result = document.createElement("canvas"); result.width = 1040; result.height = 480; const ctx = result.getContext("2d"); if (!ctx) return;
    Promise.all([local, remote].map((src) => new Promise<HTMLImageElement>((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = reject; image.src = src; }))).then(([localImage, remoteImage]) => {
      ctx.drawImage(localImage, 0, 0, 520, 480);
      ctx.drawImage(remoteImage, 520, 0, 520, 480);
      setPhotos((current) => [...current, result.toDataURL("image/jpeg", .9)].slice(-layout));
      setCaptureBusy(false);
    }).catch(() => { combinedShots.current.delete(shotId); setCaptureBusy(false); });
  };
  useEffect(() => { combineShotRef.current = combineShot; }, [combineShot]);
  useEffect(() => { capturePhotoRef.current = capturePhoto; }, [capturePhoto]);
  const takePhoto = () => {
    if (!isHost || !partnerConnected || captureBusy || photos.length >= layout) return;
    setCaptureBusy(true);
    const at = Date.now() + 3200;
    const shotId = shotIdRef.current + 1;
    shotIdRef.current = shotId;
    localShots.current.delete(shotId);
    remoteShots.current.delete(shotId);
    connection.current?.send({ type: "capture", shotId, startAt: at });
    startCountdown(at);
  };
  const copyInvite = async () => { try { await navigator.clipboard?.writeText(`${window.location.origin}/booth?kode=${roomCode}`); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { setError("Link gagal disalin. Salin kode room secara manual."); } };

  useEffect(() => {
    if (phase !== "room" || !stripRef.current) return;
    const target = stripRef.current; const ctx = target.getContext("2d"); if (!ctx) return; const width = 520; const row = 170; target.width = width; target.height = 112 + Math.max(1, photos.length) * row + 92; ctx.fillStyle = "#fff8f3"; ctx.fillRect(0, 0, target.width, target.height); ctx.fillStyle = "#5d4662"; ctx.textAlign = "center"; ctx.font = "700 22px Arial"; ctx.fillText("RINDUBOOTH", width / 2, 42); ctx.font = "14px Arial"; ctx.fillStyle = "#a07d8b"; ctx.fillText("momen kecil, rasa yang besar", width / 2, 70); let loaded = 0; photos.forEach((photo, index) => { const image = new Image(); image.onload = () => { const y = 95 + index * row; const x = index % 2 === 0 ? 14 : 264; ctx.drawImage(image, x, y, 242, 150); loaded += 1; if (loaded === photos.length) setStripReady(true); }; image.src = photo; }); ctx.fillStyle = "#8b657d"; ctx.font = "italic 15px Arial"; ctx.fillText(message || "selalu dekat, walau berjauhan", width / 2, target.height - 44); ctx.font = "20px Arial"; stickerItems.forEach((item) => ctx.fillText(item.char, item.x, item.y));
  }, [photos, message, stickerItems, phase]);

  if (phase === "lobby") return <main className="min-h-screen bg-[#fffaf8] px-5 py-6 text-[#4b394d]"><header className="mx-auto flex max-w-6xl items-center justify-between"><Link href="/" className="flex items-center gap-2 font-bold"><Icon>♡</Icon> RinduBooth</Link><Link href="/" className="text-sm text-[#806f80]">Kembali ke beranda</Link></header><section className="mx-auto grid max-w-5xl gap-10 py-16 lg:grid-cols-[.8fr_1.2fr] lg:items-center"><div><p className="text-xs font-bold uppercase tracking-[.22em] text-[#c17d8b]">your private little booth</p><h1 className="mt-4 text-5xl font-semibold leading-[1.05] tracking-[-.06em]">Satu room.<br /><em className="font-serif font-normal text-[#d8798d]">Dua hati.</em></h1><p className="mt-5 max-w-sm leading-7 text-[#7d6f7e]">Buat room untuk pasanganmu, lalu abadikan momen meski sedang berjauhan.</p></div><div className="rounded-[2rem] border border-[#eedfdc] bg-white p-7 shadow-[0_20px_60px_-35px_#8d687b]"><label className="text-sm font-semibold">Nama kamu</label><input value={name} onChange={(event) => setName(event.target.value)} placeholder="misalnya: Naya" className="mt-2 w-full rounded-2xl border border-[#eadcda] bg-[#fffaf8] px-4 py-3 outline-none placeholder:text-[#b7aab5]" /><button onClick={() => startRoom(true)} className="mt-5 w-full rounded-2xl bg-[#765581] px-5 py-3.5 font-bold text-white transition hover:bg-[#63466e]">Buat room baru <span className="ml-1">→</span></button><div className="my-6 flex items-center gap-3 text-xs text-[#b1a3af]"><span className="h-px flex-1 bg-[#eee3e0]" /> ATAU <span className="h-px flex-1 bg-[#eee3e0]" /></div><label className="text-sm font-semibold">Gabung dengan kode</label><div className="mt-2 flex gap-2"><input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="123456" className="min-w-0 flex-1 rounded-2xl border border-[#eadcda] bg-[#fffaf8] px-4 py-3 tracking-[.18em] outline-none placeholder:text-[#b7aab5]" /><button onClick={() => startRoom(false)} className="rounded-2xl border border-[#d9c5d9] px-5 font-bold text-[#765581] hover:bg-[#faf3f7]">Gabung</button></div>{error && <p className="mt-4 text-sm text-[#c05d6f]">{error}</p>}<p className="mt-6 text-center text-xs text-[#a99ba7]">Kamera saja · tanpa pendaftaran · privat</p></div></section></main>;

  if (phase === "waiting") return <main className="min-h-screen bg-[#fffaf8] px-5 py-6 text-[#4b394d]"><header className="mx-auto flex max-w-6xl items-center justify-between"><Link href="/" className="flex items-center gap-2 font-bold"><Icon>♡</Icon> RinduBooth</Link><button onClick={() => { stop(); setPhase("lobby"); }} className="text-sm text-[#806f80]">Batalkan</button></header><section className="mx-auto flex max-w-lg flex-col items-center py-24 text-center"><div className="float grid size-20 place-items-center rounded-full bg-[#f9dfe2] text-4xl text-[#b8667b]">♡</div><p className="mt-8 text-xs font-bold uppercase tracking-[.22em] text-[#c17d8b]">room kamu siap</p><h1 className="mt-3 text-4xl font-semibold">Ajak pasanganmu masuk</h1><p className="mt-4 text-[#827383]">Kirim kode ini atau link undangan ke pasanganmu.</p><div className="mt-8 rounded-3xl border border-[#eedfdb] bg-white px-12 py-6 shadow-xl shadow-[#c5a4b0]/10"><span className="text-4xl font-bold tracking-[.25em] text-[#765581]">{roomCode}</span></div><button onClick={copyInvite} className="mt-5 rounded-full border border-[#dcc8d9] px-6 py-3 text-sm font-bold text-[#765581]">{copied ? "Link tersalin ✓" : "Salin link undangan"}</button><button onClick={enterRoom} className="mt-12 text-sm text-[#9a8999] underline underline-offset-4">Masuk ke booth sekarang</button></section></main>;

  const currentFilter = filters.find((item) => item.key === filter) ?? filters[0];
  return <main className="min-h-screen bg-[#f8f3f2] text-[#4b394d]"><header className="flex items-center justify-between border-b border-[#e9dfdd] bg-[#fffaf8] px-5 py-4 lg:px-8"><Link href="/" className="flex items-center gap-2 font-bold"><Icon>♡</Icon> RinduBooth</Link><div className="flex items-center gap-3 text-sm"><span className={`size-2 rounded-full ${partnerConnected ? "bg-[#76b68e]" : "bg-[#edb476]"}`} />{partnerConnected ? partnerName : "Menunggu pasangan"}<button onClick={() => { stop(); setPhase("lobby"); }} className="ml-3 rounded-full border border-[#e3d3d4] px-4 py-2 text-xs font-bold text-[#806f80]">Keluar</button></div></header><div className="mx-auto grid max-w-7xl gap-5 p-5 lg:grid-cols-[1.2fr_.8fr] lg:p-8"><section className="rounded-[2rem] bg-[#2f2635] p-4 shadow-xl"><div className="grid gap-3 sm:grid-cols-2"><div className="relative aspect-video overflow-hidden rounded-2xl bg-[#5d4c61]"><video ref={localVideo} muted playsInline className="size-full object-cover" style={{ filter: currentFilter.css, transform: "scaleX(-1)" }} /><span className="absolute bottom-3 left-3 rounded-full bg-black/30 px-3 py-1 text-xs text-white">Kamu</span></div><div className="relative aspect-video overflow-hidden rounded-2xl bg-[#54445a]"><video ref={remoteVideo} playsInline className="size-full object-cover" /><div className="absolute inset-0 grid place-items-center text-center text-white/70"><div><div className="mx-auto mb-2 grid size-12 place-items-center rounded-full bg-white/10 text-2xl">♡</div><p className="text-sm">{partnerConnected ? "Terhubung" : "Menunggu pasangan..."}</p></div></div><span className="absolute bottom-3 left-3 rounded-full bg-black/30 px-3 py-1 text-xs text-white">{partnerName}</span></div></div><div className="mt-4 flex flex-wrap items-center justify-between gap-4 px-1"><div><p className="text-xs uppercase tracking-[.18em] text-white/45">room</p><p className="font-bold tracking-[.2em] text-white">{roomCode}</p></div><button onClick={() => { if (photos.length >= layout) { setPhotos([]); setCaptureBusy(false); return; } takePhoto(); }} disabled={!isHost || !partnerConnected || captureBusy || countdown !== null} className="rounded-full bg-[#f2a2ae] px-7 py-3 font-bold text-[#51384c] shadow-lg shadow-[#f2a2ae]/20 disabled:opacity-50">{countdown ? `Ambil foto ${countdown}` : photos.length >= layout ? "Foto ulang strip" : "Ambil foto  ✦"}</button><div className="text-right text-xs text-white/50">{photos.length} / {layout} foto</div></div>{countdown && <div className="pointer-events-none fixed inset-0 z-20 grid place-items-center"><div className="grid size-32 place-items-center rounded-full bg-white/90 text-6xl font-bold text-[#765581] shadow-2xl">{countdown}</div></div>}<canvas ref={canvas} className="hidden" /></section><aside className="space-y-5"><section className="rounded-[2rem] border border-[#eadedb] bg-[#fffaf8] p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">Preview strip</h2><span className="text-xs text-[#a697a5]">{layout} foto</span></div><div className="mt-4 flex justify-center rounded-2xl bg-[#eee4e0] p-4"><canvas ref={stripRef} className="max-h-[430px] w-auto max-w-full rounded shadow-lg" /></div><input value={message} onChange={(event) => { const value = event.target.value; setMessage(value); connection.current?.send({ type: "message", value }); }} className="mt-4 w-full rounded-xl border border-[#eaddd9] bg-white px-3 py-2 text-sm outline-none" placeholder="Tulis pesan di strip..." /><button onClick={() => { const link = document.createElement("a"); link.download = `rindubooth-${roomCode}.png`; link.href = stripRef.current?.toDataURL("image/png") ?? ""; link.click(); }} disabled={!stripReady} className="mt-3 w-full rounded-xl bg-[#765581] py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">Download strip ↓</button></section><section className="rounded-[2rem] border border-[#eadedb] bg-[#fffaf8] p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">Edit momen</h2><button onClick={() => { const value = editor === "you" ? null : "you"; setEditor(value); connection.current?.send({ type: "editor", value }); }} className="text-xs font-bold text-[#a8667a]">{editor === "you" ? "Lepas editor" : editor === "partner" ? "Partner mengedit" : "Jadi editor"}</button></div><p className="mt-5 text-xs font-bold uppercase tracking-[.15em] text-[#a697a5]">Filter</p><div className="mt-3 flex flex-wrap gap-2">{filters.map((item) => <button key={item.key} onClick={() => { setFilter(item.key); connection.current?.send({ type: "filter", value: item.key }); }} disabled={editor === "partner"} className={`rounded-full border px-3 py-1.5 text-xs ${filter === item.key ? "border-[#c994a5] bg-[#f9e4e5] text-[#9b5e71]" : "border-[#e8dcda] text-[#8c7d8c]"} disabled:opacity-40`}>{item.label}</button>)}</div><p className="mt-5 text-xs font-bold uppercase tracking-[.15em] text-[#a697a5]">Jumlah foto</p><div className="mt-3 flex gap-2">{[2, 3, 4].map((value) => <button key={value} onClick={() => { setLayout(value); connection.current?.send({ type: "layout", value }); }} disabled={editor === "partner"} className={`rounded-xl px-5 py-2 text-sm font-bold ${layout === value ? "bg-[#765581] text-white" : "bg-[#f4eae8] text-[#8c7d8c]"}`}>{value}</button>)}</div><p className="mt-5 text-xs font-bold uppercase tracking-[.15em] text-[#a697a5]">Sticker</p><div className="mt-3 flex flex-wrap gap-2">{stickers.map((sticker) => <button key={sticker} onClick={() => { setChosenSticker(sticker); setStickerItems((items) => { const next = [...items, { char: sticker, x: 260, y: 100 + items.length * 25 }]; connection.current?.send({ type: "stickers", value: next }); return next; }); }} className={`grid size-9 place-items-center rounded-xl bg-[#f4eae8] text-lg ${chosenSticker === sticker ? "ring-2 ring-[#d897a7]" : ""}`}>{sticker}</button>)}</div></section></aside></div></main>;
}

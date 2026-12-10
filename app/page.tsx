import Link from "next/link";

const features = [
  ["♡", "Foto bergantian", "Kamu dan pasangan bergiliran jepret dari kamera masing-masing."],
  ["✦", "Filter penuh rasa", "Bikin setiap jepretan terasa seperti kenangan favorit."],
  ["▣", "Strip foto klasik", "Enam momen dirangkai otomatis jadi satu strip yang bisa diunduh."],
];

export default function Home() {
  return (
    <main className="noise min-h-screen overflow-hidden bg-[#fffaf8]">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-7 lg:px-8">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight"><span className="grid size-9 place-items-center rounded-full bg-[#f8d7dc] text-[#8d5265]">♡</span> RinduBooth</Link>
        <div className="hidden items-center gap-8 text-sm text-[#756b7b] md:flex"><a href="#fitur">Fitur</a><a href="#cara-kerja">Cara kerja</a><Link href="/booth" className="rounded-full border border-[#ead9d8] px-4 py-2 text-[#544457]">Masuk booth</Link></div>
      </nav>

      <section className="mx-auto grid max-w-6xl items-center gap-16 px-6 pb-24 pt-12 lg:grid-cols-[1.05fr_.95fr] lg:px-8 lg:pb-32 lg:pt-20">
        <div>
          <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-[#fcebed] px-4 py-2 text-xs font-semibold uppercase tracking-[.18em] text-[#a45c70]"><span>✦</span> dibuat untuk yang sedang rindu</div>
          <h1 className="max-w-xl text-5xl font-semibold leading-[1.02] tracking-[-.06em] text-[#4b394d] sm:text-7xl">Jauh di jarak,<br /><em className="font-serif font-normal text-[#d8798d]">dekat di momen.</em></h1>
          <p className="mt-7 max-w-lg text-lg leading-8 text-[#756b7b]">Photobooth online untuk pasangan LDR. Buat room, bagikan kode, lalu bergantian berfoto. Hasilnya jadi satu strip yang bisa langsung diunduh.</p>
          <div className="mt-9 flex flex-wrap items-center gap-4"><Link href="/booth" className="rounded-full bg-[#765581] px-7 py-4 text-sm font-bold text-white shadow-[0_12px_30px_-12px_#765581] transition hover:-translate-y-1">Mulai foto bersama <span className="ml-2">→</span></Link><a href="#cara-kerja" className="text-sm font-semibold text-[#765581]">Lihat cara kerja ↓</a></div>
          <div className="mt-12 flex items-center gap-3 text-sm text-[#8c7d8c]"><div className="flex -space-x-2"><span className="grid size-8 place-items-center rounded-full border-2 border-white bg-[#f1c2bd]">☺</span><span className="grid size-8 place-items-center rounded-full border-2 border-white bg-[#d7c2e3]">♡</span><span className="grid size-8 place-items-center rounded-full border-2 border-white bg-[#f5d98b]">✦</span></div><span>Privat · tanpa daftar · gratis</span></div>
        </div>
        <div className="relative mx-auto w-full max-w-[460px]">
          <div className="absolute -right-3 top-4 size-24 rounded-full bg-[#f8d99c] blur-2xl" /><div className="absolute -bottom-5 left-0 size-32 rounded-full bg-[#e8bdd8] blur-3xl" />
          <div className="relative rotate-2 rounded-[2.3rem] bg-[#f4dce0] p-3 shadow-2xl shadow-[#c69baa]/30"><div className="overflow-hidden rounded-[1.8rem] bg-[#d7b8b5] p-3"><div className="grid aspect-[.86] grid-cols-2 gap-2 overflow-hidden rounded-[1.4rem] bg-[#f6eee8]"><div className="relative bg-[#d9b7ad]"><div className="absolute inset-0 bg-gradient-to-br from-[#e8c8bf] to-[#ad7e87]" /><span className="absolute bottom-5 left-5 text-6xl">☺</span></div><div className="relative bg-[#c5b4d5]"><div className="absolute inset-0 bg-gradient-to-bl from-[#e1c7de] to-[#866c9e]" /><span className="absolute bottom-5 right-5 text-6xl">♡</span></div></div><div className="flex items-center justify-between px-2 py-3 text-[10px] font-bold tracking-[.18em] text-[#795a65]"><span>RINDUBOOTH</span><span>♡ 2025</span></div></div></div>
          <div className="float absolute -left-9 top-12 rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-[#765581] shadow-xl shadow-[#ac8c9d]/20">kamu + aku <span className="ml-1 text-[#e08c9a]">♡</span></div><div className="float absolute -right-7 bottom-16 rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-[#765581] shadow-xl shadow-[#ac8c9d]/20" style={{animationDelay:"1.5s"}}>momen tersimpan ✦</div>
        </div>
      </section>

      <section id="fitur" className="border-y border-[#f0e2df] bg-[#fffdfb] px-6 py-20 lg:px-8"><div className="mx-auto max-w-6xl"><p className="text-center text-xs font-bold uppercase tracking-[.25em] text-[#c17d8b]">dirancang untuk kalian</p><h2 className="mx-auto mt-4 max-w-xl text-center text-4xl font-semibold tracking-[-.04em] text-[#4b394d]">Karena momen kecil juga layak dirayakan.</h2><div className="mt-14 grid gap-5 md:grid-cols-3">{features.map(([icon,title,text])=><div key={title} className="rounded-3xl border border-[#f0e2df] bg-[#fffaf8] p-7"><span className="grid size-12 place-items-center rounded-2xl bg-[#f9e1e3] text-2xl text-[#b8667b]">{icon}</span><h3 className="mt-6 text-xl font-semibold text-[#564257]">{title}</h3><p className="mt-3 leading-7 text-[#867887]">{text}</p></div>)}</div></div></section>
      <section id="cara-kerja" className="mx-auto max-w-6xl px-6 py-20 lg:px-8"><div className="grid gap-12 lg:grid-cols-[.8fr_1.2fr] lg:items-center"><div><p className="text-xs font-bold uppercase tracking-[.25em] text-[#c17d8b]">semudah itu</p><h2 className="mt-4 text-4xl font-semibold tracking-[-.04em] text-[#4b394d]">Tiga langkah menuju satu kenangan.</h2></div><div className="grid gap-4 sm:grid-cols-3">{[["01","Buat room","Tulis namamu lalu tekan Buat room. Kamu jadi pemilik room."],["02","Ajak pasangan","Kirim kode 6 angka atau link undangan. Dia tinggal menekan Gabung."],["03","Foto & unduh","Bergantian jepret 6 kali, atur strip, lalu unduh hasilnya."]].map(([n,t,d])=><div key={n} className="rounded-3xl bg-[#f8eeeb] p-6"><span className="text-sm font-bold text-[#d18391]">{n}</span><h3 className="mt-8 font-semibold text-[#564257]">{t}</h3><p className="mt-2 text-sm leading-6 text-[#867887]">{d}</p></div>)}</div></div></section>
      <footer className="border-t border-[#f0e2df] px-6 py-8 text-center text-sm text-[#958895]">Dibuat dengan rasa rindu · RinduBooth</footer>
    </main>
  );
}

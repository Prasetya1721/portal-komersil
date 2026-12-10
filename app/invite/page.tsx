"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";

export default function Invite() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!token.trim()) { setError("Token undangan wajib diisi."); return; }
    if (password.length < 8) { setError("Kata sandi minimal 8 karakter."); return; }
    if (password !== confirm) { setError("Konfirmasi kata sandi tidak cocok."); return; }
    setDone(true);
    setTimeout(() => router.push("/login"), 1200);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md bg-white rounded-lg shadow-md p-8">
        <h1 className="text-xl font-semibold text-navy-900">Terima Undangan</h1>
        <p className="text-sm text-gray-500 mt-1 mb-6">
          Lengkapi data untuk mengaktifkan akun portal perusahaan Anda.
        </p>
        {done ? (
          <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded p-2">
            Akun berhasil diaktifkan. Mengalihkan ke halaman masuk...
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-900 mb-1">Token undangan</label>
              <input value={token} onChange={(e) => setToken(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm" placeholder="UND-XXXX-XXXX" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-900 mb-1">Kata sandi baru</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-900 mb-1">Konfirmasi kata sandi</label>
              <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm" />
            </div>
            {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>}
            <button type="submit" className="w-full bg-brand-700 text-white py-2.5 rounded-md text-sm font-medium hover:bg-brand-600">
              Aktifkan Akun
            </button>
          </form>
        )}
        <p className="text-xs text-gray-500 mt-4 text-center">
          Sudah punya akun? <a href="/login" className="text-brand-700">Masuk</a>
        </p>
      </div>
    </div>
  );
}

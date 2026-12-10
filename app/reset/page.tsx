"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function Reset() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const hasSupabase = !!(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    setError("");

    if (!hasSupabase) {
      setMessage("Mode demo: tautan atur ulang tidak dikirim.");
      return;
    }
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset`,
    });
    setLoading(false);
    if (error) setError(error.message);
    else setMessage("Tautan atur ulang dikirim ke email Anda.");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md bg-white rounded-lg shadow-md p-8">
        <h1 className="text-xl font-semibold text-navy-900">Atur ulang kata sandi</h1>
        <p className="text-sm text-gray-500 mt-1 mb-6">Masukkan email akun BKI Komersil Anda.</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 outline-none"
              placeholder="nama@perusahaan.com"
              disabled={loading}
            />
          </div>
          {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>}
          {message && <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded p-2">{message}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-brand-700 text-white py-2.5 rounded-md text-sm font-medium hover:bg-brand-600 disabled:opacity-50"
          >
            {loading ? "Memproses..." : "Kirim tautan"}
          </button>
        </form>
        <p className="text-xs text-gray-500 mt-4 text-center">
          <a href="/login" className="text-brand-700">Kembali ke Masuk</a>
        </p>
      </div>
    </div>
  );
}

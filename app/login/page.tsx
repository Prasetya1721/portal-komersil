"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const hasSupabase = !!(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!hasSupabase) {
      router.push("/dashboard");
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError(error.message);
      setLoading(false);
    } else {
      router.push("/dashboard");
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md bg-white rounded-lg shadow-md p-8">
        <h1 className="text-xl font-semibold text-navy-900">Masuk</h1>
        <p className="text-sm text-gray-500 mt-1 mb-6">
          Akun dibuat melalui undangan BKI Komersil.
        </p>
        {!hasSupabase && (
          <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded p-2 mb-4">
            Mode demo: Supabase belum dikonfigurasi. Klik Masuk tanpa kredensial.
          </p>
        )}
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
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-1">Kata sandi</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-brand-500 outline-none"
              disabled={loading}
            />
          </div>
          {error && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-brand-700 text-white py-2.5 rounded-md text-sm font-medium hover:bg-brand-600 disabled:opacity-50"
          >
            {loading ? "Memproses..." : "Masuk"}
          </button>
        </form>
          <div className="mt-4">
            <button
              type="button"
              onClick={() => router.push("/dashboard")}
              className="w-full border border-gray-300 text-gray-700 py-2.5 rounded-md text-sm font-medium hover:bg-gray-50"
            >
              Coba Demo
            </button>
          </div>
        <p className="text-xs text-gray-500 mt-4 text-center">
          Lupa kata sandi? <a href="/reset" className="text-brand-700">Atur ulang</a>
        </p>
      </div>
    </div>
  );
}


"use client";

import { useState, useTransition } from "react";
import { signInWithEmail } from "@/lib/supabase/auth-actions";

export default function AdminLoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setError(null);
    startTransition(async () => {
      const result = await signInWithEmail(formData);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="min-h-screen bg-ink flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
        <div className="bg-ink px-8 py-6 text-white">
          <p className="text-brand font-bold text-lg">Cosystem</p>
          <h1 className="text-2xl font-bold mt-1">Admin Access</h1>
          <p className="text-white/60 text-sm mt-1">Restricted to authorized staff only.</p>
        </div>

        <div className="p-8">
          {error && (
            <div className="mb-4 p-3 rounded-lg text-sm bg-red-50 text-red-700 border border-red-200">
              {error}
            </div>
          )}

          {/* method="post" supaya submit sebelum hidrasi tidak menaruh
          password di query string. Tanpa ini, default HTML adalah GET:
          klik cepat di koneksi lambat mengirim email dan password ke URL,
          lalu ke riwayat browser, log server, dan header Referer.
          Setelah hidrasi, onSubmit mencegah submit asli dan method tidak
          lagi berperan — ini murni jaring pengaman untuk jendela sebelum
          JavaScript siap. */}
          <form method="post" onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-medium text-ink-2 block mb-1">Email atau username</label>
              <input
                name="email"
                type="text"
                required
                autoCapitalize="none"
                autoComplete="username"
                placeholder="admin@cosystem.co"
                className="w-full h-11 border border-line-strong rounded-lg px-3 text-sm focus:outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-ink-2 block mb-1">Password</label>
              <input
                name="password"
                type="password"
                required
                placeholder="••••••••"
                className="w-full h-11 border border-line-strong rounded-lg px-3 text-sm focus:outline-none focus:border-brand"
              />
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="w-full h-11 bg-brand text-white rounded-lg font-semibold text-sm hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {isPending ? "Signing in…" : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

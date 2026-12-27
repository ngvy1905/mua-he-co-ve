'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Lock, Mail, ArrowLeft, SunMedium, AlertCircle, Loader2 } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      setError('Chưa cấu hình khóa Supabase trong tệp .env.local.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        if (signInError.message.toLowerCase().includes('invalid login')) {
          setError('Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.');
        } else {
          setError(signInError.message);
        }
      }
    } catch {
      setError('Không thể kết nối đến máy chủ đăng nhập. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#F0F2F5] dark:bg-[#18191A]">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#1877F2] to-[#00A3FF] flex items-center justify-center text-white shadow-md">
            <SunMedium className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-[#050505] dark:text-[#E4E6EB]">
            Quản trị — Mùa hè có Ve
          </h1>
          <p className="text-sm text-[#65676B] dark:text-[#B0B3B8]">
            Đăng nhập bằng tài khoản dịch giả (Supabase Auth) để đăng bài & quản lý nội dung.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#242526] rounded-2xl p-6 shadow-md border border-[#E4E6EB] dark:border-[#3A3B3C] space-y-4"
        >
          {!isSupabaseConfigured && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Chưa tìm thấy khóa Supabase trong <code>.env.local</code>. Hãy cấu hình Supabase trước khi đăng nhập.
              </span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-[#050505] dark:text-[#E4E6EB]">
              Email quản trị
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#65676B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] border border-transparent focus:border-[#1877F2] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-[#050505] dark:text-[#E4E6EB]">
              Mật khẩu
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#65676B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C] border border-transparent focus:border-[#1877F2] text-sm text-[#050505] dark:text-[#E4E6EB] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang đăng nhập...
              </>
            ) : (
              'Đăng nhập'
            )}
          </button>
        </form>

        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1877F2] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay về trang công khai Mùa hè có Ve
          </Link>
        </div>
      </div>
    </div>
  );
}

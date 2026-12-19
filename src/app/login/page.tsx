"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { toast } from "@/components/ui/toast";
import { sanitizeReturnUrl } from "@/lib/url-safety";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = sanitizeReturnUrl(searchParams.get("returnUrl"), "/dashboard");

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [rememberMe, setRememberMe] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState(false);
  const redirectTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || success) return;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, rememberMe }),
      });

      const contentType = res.headers.get("content-type") || "";
      const data = contentType.includes("application/json")
        ? await res.json().catch(() => ({}))
        : {};

      if (!res.ok) {
        const errorMsg =
          data.error || "Authentication failed. Please verify your credentials.";
        setError(errorMsg);
        toast.error("Sign In Failed", errorMsg);
        setLoading(false);
        return;
      }

      setSuccess(true);
      toast.success(
        "Welcome Back",
        "Authentication successful. Redirecting to your dashboard..."
      );
      redirectTimerRef.current = setTimeout(() => {
        router.push(returnUrl);
        router.refresh();
      }, 400);
    } catch {
      const networkError =
        "An unexpected network error occurred. Please check your connection.";
      setError(networkError);
      toast.error("Network Error", networkError);
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#0c263d] border border-[#EEEEEE] dark:border-[#163854] shadow-xl">
      <div className="text-center mb-6">
        <Link href="/" className="inline-flex items-center gap-2 mb-4 group">
          <div className="w-10 h-10 rounded-xl bg-[#167D8D] flex items-center justify-center text-white font-bold text-lg shadow-xs group-hover:scale-105 transition-transform">
            P
          </div>
          <span className="font-bold text-xl tracking-tight text-[#071B2B] dark:text-white">
            PeopleOS
          </span>
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-[#071B2B] dark:text-white">
          Sign in to your organization
        </h1>
        <p className="text-supporting text-[#4a6173] dark:text-[#8ca3b5] mt-1">
          Access your unified workforce and people operations portal
        </p>
      </div>

      {error && (
        <div
          id="login-error"
          role="alert"
          className="mb-5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="mb-5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Authentication successful. Redirecting to workspace...</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="block text-label text-[#071B2B] dark:text-[#c2d3e0] mb-1.5 font-semibold"
          >
            Work Email Address
          </label>
          <div className="relative">
            <Mail
              className="w-4 h-4 text-[#4a6173] dark:text-[#8ca3b5] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "login-error" : undefined}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-[#fafafa] dark:bg-[#071B2B] border border-[#EEEEEE] dark:border-[#163854] text-[#071B2B] dark:text-[#f0f7f9] placeholder:text-zinc-500 dark:placeholder:text-[#8ca3b5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#167D8D]"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="login-password"
              className="text-label text-[#071B2B] dark:text-[#c2d3e0] font-semibold"
            >
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs text-[#167D8D] dark:text-[#B9E4E8] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock
              className="w-4 h-4 text-[#4a6173] dark:text-[#8ca3b5] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "login-error" : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full pl-9 pr-10 py-2 text-sm rounded-lg bg-[#fafafa] dark:bg-[#071B2B] border border-[#EEEEEE] dark:border-[#163854] text-[#071B2B] dark:text-[#f0f7f9] placeholder:text-zinc-500 dark:placeholder:text-[#8ca3b5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#167D8D]"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4a6173] dark:text-[#8ca3b5] hover:text-[#071B2B] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#167D8D] rounded"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <label
            htmlFor="login-remember"
            className="flex items-center gap-2 cursor-pointer select-none"
          >
            <input
              id="login-remember"
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded-sm border-[#EEEEEE] dark:border-[#163854] text-[#167D8D] focus:ring-[#167D8D] dark:bg-[#071B2B]"
            />
            <span className="text-supporting text-[#4a6173] dark:text-[#8ca3b5]">
              Keep me signed in (30 days)
            </span>
          </label>
        </div>

        <button
          type="submit"
          disabled={loading || success}
          className="w-full py-2.5 px-4 rounded-lg bg-[#167D8D] hover:bg-[#126876] disabled:opacity-60 text-white font-semibold text-sm shadow-xs active:scale-[0.99] transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#167D8D]"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Verifying credentials...</span>
            </>
          ) : (
            <>
              <span>Sign In to Dashboard</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-[#EEEEEE] dark:border-[#163854] text-center">
        <p className="text-supporting text-[#4a6173] dark:text-[#8ca3b5]">
          Don&apos;t have an organization tenant yet?{" "}
          <Link
            href="/signup"
            className="font-semibold text-[#167D8D] dark:text-[#B9E4E8] hover:underline"
          >
            Create account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#071B2B] flex flex-col justify-between p-4 sm:p-6 transition-colors">
      <header className="max-w-7xl mx-auto w-full flex items-center justify-between h-12">
        <Link
          href="/"
          className="text-xs font-semibold text-[#4a6173] hover:text-[#071B2B] dark:text-[#8ca3b5] dark:hover:text-white transition-colors"
        >
          &larr; Back to PeopleOS Home
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex items-center justify-center py-8">
        <React.Suspense
          fallback={
            <div className="text-xs text-[#4a6173]">Loading sign in form...</div>
          }
        >
          <LoginForm />
        </React.Suspense>
      </main>

      <footer className="text-center py-4 text-xs text-[#4a6173] dark:text-[#8ca3b5]">
        &copy; 2026 PeopleOS Platform. Multi-Tenant Enterprise Security.
      </footer>
    </div>
  );
}

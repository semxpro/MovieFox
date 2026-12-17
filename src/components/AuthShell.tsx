import Link from "next/link";
import Logo from "@/components/Logo";

export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-[calc(100vh-0px)] flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-80 w-[520px] -translate-x-1/2 rounded-full bg-fox-500/20 blur-[110px]" />
      <div className="pointer-events-none absolute -bottom-32 right-0 h-72 w-72 rounded-full bg-cyan-500/10 blur-[90px]" />

      <Link href="/" className="relative mb-6 scale-110">
        <Logo />
      </Link>

      <div className="glass relative w-full max-w-md rounded-3xl p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] sm:p-8">
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-white/55">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>

      {footer && <div className="relative mt-5 text-center text-xs text-white/40">{footer}</div>}
    </div>
  );
}

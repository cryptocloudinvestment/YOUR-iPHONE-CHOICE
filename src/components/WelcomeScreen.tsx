import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import type { ThemeMode } from '../utils/theme';

interface WelcomeScreenProps {
  onContinue: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  onContinue,
  theme,
  onToggleTheme,
}) => {
  const isDark = theme === 'dark';
  const [isExiting, setIsExiting] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const triggerContinue = useCallback(() => {
    if (isExiting) return;
    setIsExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      onContinue();
    }, 420);
  }, [isExiting, onContinue]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.muted = true;
      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Poster and fallback image remain visible if autoplay is restricted
        });
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' ||
        e.key === 'Enter' ||
        e.key === 'ArrowDown' ||
        e.key === 'PageDown'
      ) {
        triggerContinue();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, [triggerContinue]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (isExiting || e.deltaY <= 18) return;
    const el = containerRef.current;
    if (!el) {
      triggerContinue();
      return;
    }
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 12;
    if (atBottom) {
      triggerContinue();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length > 0) {
      touchStartYRef.current = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isExiting || touchStartYRef.current === null || e.touches.length === 0) return;
    const deltaY = touchStartYRef.current - e.touches[0].clientY;
    if (deltaY > 36) {
      const el = containerRef.current;
      const atBottom = !el || el.scrollTop + el.clientHeight >= el.scrollHeight - 12;
      if (atBottom) {
        triggerContinue();
      }
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / rect.width - 0.5;
    const normY = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-normY * 6).toFixed(2)),
      ry: Number((normX * 8).toFixed(2)),
    });
  };

  const resetTilt = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to YOUR iPHONE CHOICE"
      onMouseMove={handleMouseMove}
      onMouseLeave={resetTilt}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      className={`fixed inset-0 z-50 bg-zinc-950 text-white overflow-y-auto overscroll-contain transition-all duration-[420ms] ease-out ${
        isExiting ? '-translate-y-full opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
      }`}
    >
      {/* Full-bleed Apple retail store video background (Welcome Screen only) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden bg-zinc-950">
        <img
          src="/videos/welcome-retail-poster.jpg"
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center scale-[1.02]"
        />
        {!videoFailed && (
          <video
            ref={videoRef}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            poster="/videos/welcome-retail-poster.jpg"
            onError={() => setVideoFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          >
            <source src="/videos/welcome-retail.mp4" type="video/mp4" />
          </video>
        )}

        {/* Measured architectural contrast scrims for crisp WCAG AA legibility over motion */}
        <div
          className={`absolute inset-0 transition-colors duration-300 ${
            isDark
              ? 'bg-gradient-to-b from-black/85 via-zinc-950/60 to-black/92'
              : 'bg-gradient-to-b from-zinc-950/60 via-zinc-900/38 to-zinc-950/72'
          }`}
        />
        <div
          className={`absolute inset-0 transition-colors duration-300 ${
            isDark
              ? 'bg-gradient-to-r from-black/70 via-zinc-950/35 to-black/82'
              : 'bg-gradient-to-r from-zinc-950/42 via-zinc-900/18 to-zinc-950/58'
          }`}
        />
      </div>

      {/* Scrollable Inner Stage */}
      <div className="relative z-10 min-h-full flex flex-col justify-between">
        {/* Top Bar */}
        <div className="max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between gap-4">
          <span className="text-sm font-semibold tracking-tight text-white whitespace-nowrap yic-text-rise">
            YOUR iPHONE CHOICE
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="welcome" />
            <button
              type="button"
              onClick={triggerContinue}
              className="text-sm font-medium text-zinc-200 hover:text-white transition-colors px-3 py-2 cursor-pointer whitespace-nowrap min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-lg"
            >
              Skip intro
            </button>
          </div>
        </div>

        {/* Main Centered Showcase */}
        <div className="max-w-6xl w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Emerging 3D-Perspective Real Flagship iPhone */}
          <div className="lg:col-span-6 flex items-center justify-center">
            <div className="relative flex items-center justify-center w-[280px] sm:w-[340px] lg:w-[380px] h-[350px] sm:h-[420px] lg:h-[460px]">
              {/* Ambient Silver Halo */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute w-[260px] sm:w-[320px] h-[260px] sm:h-[320px] rounded-full bg-[radial-gradient(circle,_rgba(255,255,255,0.22)_0%,_rgba(255,255,255,0.06)_55%,_transparent_75%)] yic-halo-breathe"
              />

              {/* Precision Silver Architectural Orbit Ring */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute w-[270px] sm:w-[330px] h-[270px] sm:h-[330px] rounded-full border border-white/25 yic-orbit-spin"
              >
                <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-white/80" />
              </div>

              {/* Interactive Pointer Tilt + Entrance Emergence Wrapper */}
              <div
                className="relative w-full h-full flex items-center justify-center transition-transform duration-300 ease-out"
                style={{
                  transform: `perspective(1400px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                }}
              >
                <div className="relative w-[235px] sm:w-[285px] lg:w-[310px] h-[310px] sm:h-[380px] lg:h-[410px] flex items-center justify-center yic-iphone-emerge">
                  {/* Soft Floor Shadow */}
                  <div
                    aria-hidden="true"
                    className="absolute -bottom-5 left-1/2 w-48 sm:w-56 h-7 rounded-full bg-black/50 blur-xl yic-shadow-breathe"
                  />

                  {!imageError ? (
                    <div className="relative w-full h-full flex items-center justify-center overflow-hidden rounded-[2rem] bg-white/95 backdrop-blur-md p-4 ring-1 ring-white/30 shadow-[0_28px_70px_-14px_rgba(0,0,0,0.7)]">
                      <img
                        src="/images/iphones/iphone-18-pro-max/color-silver.jpg"
                        alt="Apple iPhone 18 Pro Max in Silver Titanium"
                        referrerPolicy="no-referrer"
                        onError={() => setImageError(true)}
                        className="w-full h-full object-contain select-none"
                      />
                      {/* Dynamic Specular Studio Light Sweep */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/55 to-transparent yic-sheen-sweep"
                      />
                    </div>
                  ) : (
                    <div className="w-[220px] h-[400px] rounded-[44px] p-[4px] bg-gradient-to-br from-zinc-200 via-zinc-500 to-zinc-800 shadow-[0_32px_64px_-20px_rgba(0,0,0,0.65)]">
                      <div className="w-full h-full rounded-[40px] bg-zinc-950 p-5 flex flex-col justify-between text-white">
                        <div className="mx-auto w-20 h-5 rounded-full bg-black border border-zinc-800" />
                        <div className="text-center space-y-1">
                          <p className="text-xs font-mono text-zinc-400">Apple Hardware</p>
                          <p className="text-lg font-semibold">iPhone</p>
                        </div>
                        <div className="mx-auto w-24 h-1 rounded-full bg-white/40" />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Welcome Headline, Animated Tagline Sequence, Continue Action */}
          <div className="lg:col-span-6 text-center lg:text-left space-y-6">
            <p
              className="text-xs font-mono tracking-[0.18em] text-zinc-300 uppercase yic-text-rise"
              style={{ animationDelay: '120ms' }}
            >
              Exclusive Apple iPhone Boutique
            </p>

            <h1
              className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.06] [text-wrap:balance] yic-text-rise drop-shadow-sm"
              style={{ animationDelay: '240ms' }}
            >
              WELCOME TO YOUR iPHONE CHOICE.
            </h1>

            {/* Staggered Kinetic Tagline */}
            <p className="text-lg sm:text-xl leading-relaxed max-w-xl mx-auto lg:mx-0 flex flex-wrap items-baseline justify-center lg:justify-start gap-x-2 gap-y-1">
              <span
                className="text-zinc-200 font-medium yic-text-rise"
                style={{ animationDelay: '460ms' }}
              >
                Find Your Perfect iPhone.
              </span>
              <span
                className="text-white font-semibold yic-text-rise"
                style={{ animationDelay: '720ms' }}
              >
                Choose.
              </span>
              <span
                className="text-white font-semibold yic-text-rise"
                style={{ animationDelay: '900ms' }}
              >
                Order.
              </span>
              <span
                className="text-white font-semibold yic-text-rise"
                style={{ animationDelay: '1080ms' }}
              >
                Enjoy.
              </span>
            </p>

            <div
              className="pt-2 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 yic-text-rise"
              style={{ animationDelay: '860ms' }}
            >
              <button
                type="button"
                onClick={triggerContinue}
                className="group relative overflow-hidden inline-flex items-center justify-center gap-2.5 bg-white text-zinc-950 px-8 py-3.5 rounded-lg text-sm font-semibold tracking-wide hover:bg-zinc-100 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap min-h-[48px] shadow-[0_16px_36px_-10px_rgba(0,0,0,0.65)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
              >
                <span>CONTINUE</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </div>

            <div
              className="pt-4 border-t border-white/20 flex flex-wrap items-center justify-center lg:justify-start gap-x-4 gap-y-2 text-xs text-zinc-200 yic-text-rise"
              style={{ animationDelay: '1040ms' }}
            >
              <span>iPhone XR to iPhone 18 Pro Max</span>
              <span aria-hidden="true">·</span>
              <span>Worldwide Currency Pricing</span>
              <span aria-hidden="true">·</span>
              <span>Guest Checkout</span>
            </div>
          </div>
        </div>

        {/* Bottom Prompt: Scroll or click Continue */}
        <div className="max-w-6xl w-full mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-300">
          <span>YOUR iPHONE CHOICE</span>
          <button
            type="button"
            onClick={triggerContinue}
            className="inline-flex items-center gap-1.5 text-zinc-200 hover:text-white transition-colors cursor-pointer py-1"
          >
            <span>Scroll or click Continue to browse store</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

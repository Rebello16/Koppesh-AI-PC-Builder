import React, { useEffect, useState } from 'react';
import { useCurrency } from '../../context/CurrencyContext';
import { Wallet } from 'lucide-react';

const BudgetProgressWidget = ({ budget, currentPrice }) => {
  const { formatPrice } = useCurrency();
  const [animatedPct, setAnimatedPct] = useState(0);

  const rawPct = budget > 0 ? Math.min((currentPrice / budget) * 100, 110) : 0;

  // Animate the bar on mount / value change
  useEffect(() => {
    const timer = setTimeout(() => setAnimatedPct(rawPct), 80);
    return () => clearTimeout(timer);
  }, [rawPct]);

  // Color stops: green → yellow → orange → red
  const getColors = (pct) => {
    if (pct >= 100) return {
      bar: 'from-rose-500 to-red-600',
      glow: 'rgba(239,68,68,0.55)',
      badge: 'bg-rose-500/20 text-rose-400 border-rose-500/30',
      label: 'text-rose-400',
      ring: '#ef4444',
    };
    if (pct >= 85) return {
      bar: 'from-orange-400 to-amber-500',
      glow: 'rgba(251,146,60,0.5)',
      badge: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
      label: 'text-orange-400',
      ring: '#f97316',
    };
    if (pct >= 60) return {
      bar: 'from-yellow-400 to-lime-400',
      glow: 'rgba(234,179,8,0.4)',
      badge: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
      label: 'text-yellow-400',
      ring: '#eab308',
    };
    return {
      bar: 'from-emerald-400 to-teal-500',
      glow: 'rgba(16,185,129,0.45)',
      badge: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
      label: 'text-emerald-400',
      ring: '#10b981',
    };
  };

  const colors = getColors(rawPct);
  const remaining = budget > 0 ? budget - currentPrice : 0;

  // Placeholder when no budget set
  if (!budget || budget <= 0) {
    return (
      <div className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-4 relative overflow-hidden">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-xl bg-slate-700/80 border border-slate-600/50 flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4 text-slate-400" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest font-bold text-slate-500">Budget Tracker</p>
            {currentPrice > 0
              ? <p className="text-lg font-bold text-slate-200">{formatPrice(currentPrice)}</p>
              : <p className="text-sm text-slate-500">No budget set</p>
            }
          </div>
        </div>
        <p className="text-xs text-slate-500 mb-3">
          {currentPrice > 0
            ? 'Tell the AI your budget to track usage.'
            : 'Tell the AI your budget to start tracking.'}
        </p>
        {/* Empty segmented bar */}
        <div className="relative h-3 bg-slate-900/80 rounded-full overflow-hidden">
          <div className="absolute inset-0 flex gap-[3px] px-[3px] items-center pointer-events-none z-10">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="h-full w-px bg-slate-700/60 flex-shrink-0" style={{ marginLeft: `${(i + 1) * 10}%` }} />
            ))}
          </div>
          <div className="h-full w-0 rounded-full bg-slate-700" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-4 relative overflow-hidden">
      {/* Ambient glow behind the card */}
      <div
        className="absolute -top-8 -right-8 w-28 h-28 rounded-full blur-3xl opacity-20 pointer-events-none transition-colors duration-700"
        style={{ backgroundColor: colors.ring }}
      />

      {/* Header row */}
      <div className="flex items-start justify-between mb-3 relative z-10">
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-colors duration-500"
            style={{ backgroundColor: `${colors.ring}22`, borderColor: `${colors.ring}44` }}
          >
            <Wallet className="w-4 h-4" style={{ color: colors.ring }} />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest font-bold text-slate-500">Budget Tracker</p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold text-slate-100">{formatPrice(currentPrice)}</span>
              <span className="text-xs text-slate-500 font-medium">/ {formatPrice(budget)}</span>
            </div>
          </div>
        </div>

        {/* Percentage badge */}
        <div
          className={`text-xs font-bold px-2.5 py-1 rounded-lg border transition-all duration-500 ${colors.badge}`}
        >
          {Math.min(rawPct, 110).toFixed(0)}%
        </div>
      </div>

      {/* Progress Bar */}
      <div className="relative z-10">
        <div className="h-3 bg-slate-900/80 rounded-full overflow-hidden relative">
          {/* Segmented tick marks at 25%, 50%, 75% */}
          {[25, 50, 75].map(tick => (
            <div
              key={tick}
              className="absolute top-0 bottom-0 w-px bg-slate-600/70 z-10"
              style={{ left: `${tick}%` }}
            />
          ))}
          {/* Animated fill */}
          <div
            className={`h-full rounded-full bg-gradient-to-r transition-all duration-1000 ease-out ${colors.bar}`}
            style={{
              width: `${Math.min(animatedPct, 100)}%`,
              boxShadow: `0 0 12px 2px ${colors.glow}`,
            }}
          />
        </div>

        {/* Tick labels */}
        <div className="flex justify-between mt-1 px-0.5">
          <span className="text-[9px] text-slate-600">0%</span>
          <span className="text-[9px] text-slate-600">50%</span>
          <span className="text-[9px] text-slate-600">100%</span>
        </div>
      </div>

      {/* Remaining / Over budget row */}
      <div className="mt-3 pt-3 border-t border-slate-700/50 relative z-10 flex justify-between items-center">
        {rawPct < 100 ? (
          <>
            <span className="text-[11px] text-slate-500">Remaining</span>
            <span className="text-[11px] font-semibold text-emerald-400">{formatPrice(remaining)}</span>
          </>
        ) : (
          <>
            <span className="text-[11px] text-rose-400 font-medium animate-pulse">⚠ Over budget</span>
            <span className="text-[11px] font-semibold text-rose-400">{formatPrice(Math.abs(remaining))}</span>
          </>
        )}
      </div>
    </div>
  );
};

export default BudgetProgressWidget;

import React from 'react';
import { Zap } from 'lucide-react';

const PowerDrawWidget = ({ currentWattage }) => {
  const recommendedPSU = currentWattage > 0
    ? Math.ceil((currentWattage * 1.3) / 50) * 50
    : 0;

  // Colour shifts as wattage rises
  const warnLevel = currentWattage > 400 ? 'high' : currentWattage > 250 ? 'mid' : 'low';
  const colors = {
    low:  { bg: 'bg-amber-500/15',  border: 'border-amber-500/25',  icon: 'text-amber-400',  glow: '#f59e0b' },
    mid:  { bg: 'bg-orange-500/15', border: 'border-orange-500/25', icon: 'text-orange-400', glow: '#f97316' },
    high: { bg: 'bg-rose-500/15',   border: 'border-rose-500/25',   icon: 'text-rose-400',   glow: '#ef4444' },
  }[warnLevel];

  return (
    <div className="bg-slate-800/60 border border-slate-700/60 rounded-2xl px-4 py-3 flex items-center gap-3 group hover:border-slate-600 transition-colors duration-200">
      {/* Icon */}
      <div
        className={`w-10 h-10 rounded-xl border shrink-0 flex items-center justify-center transition-transform duration-200 group-hover:scale-110 ${colors.bg} ${colors.border}`}
      >
        <Zap
          className={`w-5 h-5 ${colors.icon}`}
          style={{ filter: `drop-shadow(0 0 6px ${colors.glow}88)` }}
        />
      </div>

      {/* Text */}
      <div className="flex-1 min-w-0">
        <p className="text-[10px] uppercase tracking-widest font-bold text-slate-500 mb-0.5">Est. Power Draw</p>
        <div className="flex items-baseline gap-1">
          <span className="text-xl font-bold text-slate-100">
            {currentWattage > 0 ? currentWattage : '--'}
          </span>
          <span className="text-xs text-slate-500 font-medium">W</span>
        </div>
      </div>

      {/* Rec PSU chip */}
      {currentWattage > 0 && (
        <div className="shrink-0 text-right">
          <p className="text-[9px] text-slate-500 uppercase tracking-wider">Rec PSU</p>
          <p className={`text-sm font-bold ${colors.icon}`}>{recommendedPSU}W+</p>
        </div>
      )}
    </div>
  );
};

export default PowerDrawWidget;

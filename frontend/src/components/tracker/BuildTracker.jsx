import React, { useState } from 'react';
import BudgetProgressWidget from './BudgetProgressWidget';
import PowerDrawWidget from './PowerDrawWidget';
import { Cpu, Bookmark, CheckCircle2, LayoutList } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';

/* Category icon colours */
const CATEGORY_COLORS = {
  CPU:        { bg: 'bg-blue-500/15',    text: 'text-blue-400',    border: 'border-blue-500/25' },
  GPU:        { bg: 'bg-purple-500/15',  text: 'text-purple-400',  border: 'border-purple-500/25' },
  RAM:        { bg: 'bg-cyan-500/15',    text: 'text-cyan-400',    border: 'border-cyan-500/25' },
  Storage:    { bg: 'bg-emerald-500/15', text: 'text-emerald-400', border: 'border-emerald-500/25' },
  Motherboard:{ bg: 'bg-amber-500/15',   text: 'text-amber-400',   border: 'border-amber-500/25' },
  PSU:        { bg: 'bg-orange-500/15',  text: 'text-orange-400',  border: 'border-orange-500/25' },
  Case:       { bg: 'bg-slate-500/15',   text: 'text-slate-400',   border: 'border-slate-500/25' },
  Cooler:     { bg: 'bg-sky-500/15',     text: 'text-sky-400',     border: 'border-sky-500/25' },
  CPUCooler:  { bg: 'bg-sky-500/15',     text: 'text-sky-400',     border: 'border-sky-500/25' },
};

const categoryStyle = (cat) =>
  CATEGORY_COLORS[cat] || { bg: 'bg-indigo-500/15', text: 'text-indigo-400', border: 'border-indigo-500/25' };

/* Category abbreviation for the icon badge */
const ABBR = {
  CPU: 'CPU', GPU: 'GPU', RAM: 'RAM', Storage: 'SSD', Motherboard: 'MB',
  PSU: 'PSU', Case: 'PC', Cooler: 'FAN', CPUCooler: 'FAN',
};

const BuildTracker = ({ build, budget, currentPrice, currentWattage }) => {
  const { user, token, setAuthModalOpen } = useAuth();
  const { formatPrice } = useCurrency();
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    if (!user) { setAuthModalOpen(true); return; }
    if (build.length === 0) return;
    setIsSaving(true);
    try {
      const res = await fetch('http://localhost:8000/api/builds', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: `My Build ${new Date().toLocaleDateString()}`,
          total_price: currentPrice,
          total_wattage: currentWattage,
          components: build,
        }),
      });
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    /* Fixed-height sidebar — header is sticky, body scrolls */
    <div className="flex flex-col h-full bg-slate-900 border-l border-slate-800 min-w-[280px]">

      {/* ── Sticky Header ── */}
      <div className="shrink-0 sticky top-0 z-20 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-5 py-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-widest font-bold text-slate-500 mb-0.5">Live Tracker</p>
            <h2 className="text-base font-semibold text-white leading-none">Active Build</h2>
          </div>

          <button
            onClick={handleSave}
            disabled={isSaving || build.length === 0}
            title="Save build"
            className={`
              w-8 h-8 rounded-lg border flex items-center justify-center transition-all duration-300
              ${saved
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-blue-500/50 hover:text-blue-400 hover:bg-blue-500/10'}
              disabled:opacity-40 disabled:cursor-not-allowed
            `}
          >
            {saved
              ? <CheckCircle2 className="w-4 h-4" />
              : <Bookmark className="w-4 h-4" />
            }
          </button>
        </div>

        {/* Mini stat bar */}
        {build.length > 0 && (
          <div className="mt-3 flex gap-2">
            <div className="flex-1 bg-slate-800/80 rounded-lg px-3 py-1.5 border border-slate-700/50">
              <p className="text-[9px] uppercase text-slate-500 tracking-wider mb-0.5">Total</p>
              <p className="text-sm font-bold text-white">{formatPrice(currentPrice)}</p>
            </div>
            <div className="flex-1 bg-slate-800/80 rounded-lg px-3 py-1.5 border border-slate-700/50">
              <p className="text-[9px] uppercase text-slate-500 tracking-wider mb-0.5">Parts</p>
              <p className="text-sm font-bold text-white">{build.length}</p>
            </div>
            <div className="flex-1 bg-slate-800/80 rounded-lg px-3 py-1.5 border border-slate-700/50">
              <p className="text-[9px] uppercase text-slate-500 tracking-wider mb-0.5">Power</p>
              <p className="text-sm font-bold text-amber-400">{currentWattage > 0 ? `${currentWattage}W` : '--'}</p>
            </div>
          </div>
        )}
      </div>

      {/* ── Scrollable Body ── */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 custom-scrollbar">

        {/* Budget Progress */}
        <BudgetProgressWidget budget={budget} currentPrice={currentPrice} />

        {/* Power Draw */}
        <PowerDrawWidget currentWattage={currentWattage} />

        {/* Component List */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <LayoutList className="w-3.5 h-3.5 text-slate-500" />
            <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
              Component List
            </h3>
            {build.length > 0 && (
              <span className="ml-auto text-[10px] bg-slate-800 text-slate-400 border border-slate-700 rounded-full px-2 py-0.5">
                {build.length}
              </span>
            )}
          </div>

          {build.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center border-2 border-dashed border-slate-800 rounded-2xl">
              <div className="w-12 h-12 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center mb-3">
                <Cpu className="w-6 h-6 text-slate-600" />
              </div>
              <p className="text-sm text-slate-500 font-medium">No components yet</p>
              <p className="text-xs text-slate-600 mt-1">Ask Koppesh to recommend a build.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {build.map((item, idx) => {
                const style = categoryStyle(item.category);
                const abbr  = ABBR[item.category] || item.category.slice(0, 3).toUpperCase();
                return (
                  <div
                    key={idx}
                    className="group flex items-center gap-3 bg-slate-800/50 hover:bg-slate-800 border border-slate-700/50 hover:border-slate-600/70 rounded-xl px-3 py-2.5 transition-all duration-200 cursor-default"
                  >
                    {/* Category badge */}
                    <div className={`w-10 h-10 shrink-0 rounded-lg border flex items-center justify-center text-[10px] font-bold tracking-tight transition-colors ${style.bg} ${style.border} ${style.text}`}>
                      {abbr}
                    </div>

                    {/* Name */}
                    <div className="flex-1 min-w-0">
                      <p className={`text-[9px] uppercase font-bold tracking-wider mb-0.5 ${style.text}`}>
                        {item.category}
                      </p>
                      <p className="text-[13px] font-medium text-slate-200 truncate leading-tight" title={item.name}>
                        {item.name}
                      </p>
                    </div>

                    {/* Price */}
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold text-slate-100">{formatPrice(item.price)}</p>
                    </div>
                  </div>
                );
              })}

              {/* Total row */}
              <div className="flex items-center justify-between px-3 py-2.5 bg-slate-800 border border-slate-700 rounded-xl mt-1">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total</span>
                <span className="text-base font-bold text-white">{formatPrice(currentPrice)}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BuildTracker;

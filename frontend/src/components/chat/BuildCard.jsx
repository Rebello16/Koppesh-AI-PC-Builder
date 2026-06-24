import React from 'react';
import { ShoppingCart, ExternalLink } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';

const BuildCard = ({ build, totalPrice }) => {
  const { user, token, setAuthModalOpen } = useAuth();
  const { formatPrice } = useCurrency();
  
  if (!build || build.length === 0) return null;

  const handleSaveAndExport = async () => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    try {
      // 1. Save to backend
      const response = await fetch('http://localhost:8000/api/builds', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name: `AI Recommended Build - ${new Date().toLocaleDateString()}`,
          total_price: totalPrice,
          total_wattage: 0, // Mocked 0 wattage if not supplied
          components: build
        })
      });

      if (!response.ok) {
        throw new Error("Server failed to save configuration.");
      }

      // 2. Export as text file
      let content = "AI Recommended PC Build\n==========================\n\n";
      build.forEach(c => {
        content += `${c.category.toUpperCase()}: ${c.name} (${formatPrice(c.price, 2)})\n`;
      });
      content += `\nTotal Estimated Price: ${formatPrice(totalPrice, 2)}`;
      
      const blob = new Blob([content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pc-build-${new Date().getTime()}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      alert('Build saved and exported successfully!');
    } catch (error) {
      console.error('Error saving build:', error);
      alert('Failed to save the build. Please check your connection.');
    }
  };

  return (
    <div className="mt-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-xl w-full max-w-2xl transition-colors">
      {/* Header */}
      <div className="px-5 py-4 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center transition-colors">
        <div className="flex items-center gap-2">
           <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"></div>
           <h3 className="font-semibold text-slate-900 dark:text-slate-100">Recommended Configuration</h3>
        </div>
        <div className="text-xl font-bold text-amber-600 dark:text-amber-400 shadow-sm">{formatPrice(totalPrice, 2)}</div>
      </div>
      
      {/* Components List */}
      <div className="p-2 space-y-1">
        {build.map((comp, idx) => (
          <div key={idx} className="flex justify-between items-center p-3 hover:bg-slate-100 dark:hover:bg-slate-800/60 rounded-xl transition-colors group cursor-pointer border border-transparent hover:border-slate-200 dark:hover:border-slate-700/80">
            <div className="flex flex-col gap-1">
              <span className="text-xs uppercase tracking-wider font-semibold text-slate-500">{comp.category}</span>
              <span className="text-[15px] font-medium text-slate-800 dark:text-slate-200">{comp.name}</span>
            </div>
            
            <div className="flex items-center gap-4">
              <span className="font-semibold text-slate-700 dark:text-slate-200">{formatPrice(comp.price, 2)}</span>
              {comp.purchase_link ? (
                 <a href={comp.purchase_link} target="_blank" rel="noopener noreferrer" className="px-2 py-1 bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20 rounded-lg font-bold text-[10px] hover:bg-amber-100 dark:hover:bg-amber-500/20 transition-colors uppercase tracking-wider flex items-center gap-1 shadow-sm">
                   Buy <ExternalLink className="w-3 h-3" />
                 </a>
              ) : (
                <button className="text-slate-400 hover:text-blue-500 dark:hover:text-blue-400 transition-colors opacity-0 group-hover:opacity-100">
                  <ExternalLink className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      
      {/* Footer / Actions */}
      <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700/60 flex items-center justify-between transition-colors">
        <p className="text-xs text-slate-500 dark:text-slate-400">Prices are estimates and subject to change.</p>
        <button 
          onClick={handleSaveAndExport}
          className="px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
          <ShoppingCart className="w-4 h-4" />
          Save & Export
        </button>
      </div>
    </div>
  );
};

export default BuildCard;

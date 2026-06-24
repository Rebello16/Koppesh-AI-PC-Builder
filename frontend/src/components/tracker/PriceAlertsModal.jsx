import React, { useEffect, useState } from 'react';
import { BellRing, X, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';

const PriceAlertsModal = ({ isOpen, onClose }) => {
  const [alerts, setAlerts] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const { token } = useAuth();
  const { formatPrice } = useCurrency();
  
  useEffect(() => {
    if (isOpen && token) {
      fetchAlerts();
    }
  }, [isOpen, token]);

  const fetchAlerts = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('http://localhost:8000/api/alerts', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAlerts(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (alertId) => {
    try {
      await fetch(`http://localhost:8000/api/alerts/${alertId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      // Optionally trigger a global count refresh if we export a refresh signal, 
      // but for now local list refresh works flawlessly.
      fetchAlerts();
    } catch (err) {
      console.error(err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 dark:bg-black/60 backdrop-blur-sm animate-in fade-in transition-colors">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 w-full max-w-sm rounded-2xl shadow-2xl relative overflow-hidden flex flex-col max-h-[85vh] transition-colors">
        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 transition-colors">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-red-500/10 dark:bg-red-500/20 rounded-lg text-red-500">
              <BellRing className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">Watching Prices</h3>
          </div>
          <button onClick={onClose} className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="p-4 overflow-y-auto custom-scrollbar flex-1 bg-slate-50/50 dark:bg-slate-950/50 transition-colors">
          {isLoading ? (
            <div className="text-center text-slate-500 py-10 animate-pulse text-sm font-medium">Fetching alerts...</div>
          ) : alerts.length === 0 ? (
            <div className="text-center text-slate-500 py-10 text-sm">You have no active price alerts.</div>
          ) : (
            <div className="space-y-3">
              {alerts.map((a, idx) => (
                <div key={idx} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl flex items-center justify-between shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                   <div className="flex flex-col">
                     <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mb-0.5">Target Threshold</span>
                     <span className="text-xl font-bold text-slate-800 dark:text-slate-200">{formatPrice(a.target_price, 2)}</span>
                   </div>
                   <button onClick={() => handleDelete(a._id)} className="p-2.5 text-slate-500 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-xl transition-colors" title="Remove Alert">
                     <Trash2 className="w-4 h-4"/>
                   </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PriceAlertsModal;

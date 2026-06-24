import React, { useEffect, useState } from 'react';
import { X, HardDrive, Zap, Bell } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import SetAlertModal from './SetAlertModal';

const SavedBuildsModal = ({ isOpen, onClose }) => {
  const [builds, setBuilds] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [alertModalState, setAlertModalState] = useState({ isOpen: false, buildId: null });
  const { token, user } = useAuth();
  const { formatPrice } = useCurrency();
  
  useEffect(() => {
    if (isOpen && token) {
      fetchBuilds();
    } else if (isOpen && !token) {
      setBuilds([]);
    }
  }, [isOpen, token]);

  const fetchBuilds = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('http://localhost:8000/api/builds', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        setBuilds(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-sm p-4 transition-colors">
      <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl relative transition-colors">
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-white/95 dark:bg-slate-900/95 sticky top-0 rounded-t-2xl z-10 transition-colors">
          <h2 className="text-xl font-bold flex items-center gap-2 text-slate-900 dark:text-white"><HardDrive className="w-6 h-6 text-blue-600 dark:text-blue-500" /> My Saved Configurations</h2>
          <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">
            <X className="w-5 h-5"/>
          </button>
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar flex-1 bg-slate-100/50 dark:bg-slate-950/50 transition-colors">
          {!user ? (
            <div className="text-center text-slate-500 py-10 text-lg">Please log in to view your configurations.</div>
          ) : isLoading ? (
            <div className="text-center text-slate-500 py-10 animate-pulse text-lg">Loading your rigs...</div>
          ) : builds.length === 0 ? (
            <div className="text-center text-slate-500 py-10">No saved configurations found. Build one and hit the save button!</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
               {builds.map((b, idx) => (
                 <div key={idx} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl p-5 hover:border-blue-500/50 hover:shadow-lg hover:shadow-blue-500/10 transition-all flex flex-col">
                   <div className="flex justify-between items-start mb-4">
                     <div>
                       <h3 className="text-lg font-bold text-slate-900 dark:text-slate-200">{b.name}</h3>
                       <p className="text-xs text-slate-500">{new Date(b.created_at).toLocaleString()}</p>
                     </div>
                     <div className="text-right shrink-0">
                       <p className="text-lg font-bold text-blue-600 dark:text-blue-400">{formatPrice(b.total_price, 2)}</p>
                       <p className="text-xs text-slate-600 dark:text-slate-400 flex items-center justify-end gap-1"><Zap className="w-3 h-3 text-amber-500 dark:text-amber-400"/> {b.total_wattage}W</p>
                     </div>
                   </div>
                   
                   <div className="grid grid-cols-2 gap-2 mt-auto">
                     {b.components.map((c, cidx) => (
                        <div key={cidx} className="bg-slate-50 dark:bg-slate-800/80 rounded-lg p-2 text-xs border border-slate-200 dark:border-slate-700/50 transition-colors">
                          <span className="text-[10px] text-slate-500 uppercase font-bold tracking-widest block mb-0.5">{c.category}</span>
                          <p className="text-slate-800 dark:text-slate-300 font-medium truncate" title={c.name}>{c.name}</p>
                        </div>
                     ))}
                   </div>
                   <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                     <button 
                       onClick={() => setAlertModalState({ isOpen: true, buildId: b._id })}
                       className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/20 rounded-lg transition-colors border border-amber-200 dark:border-amber-500/20 shadow-sm dark:shadow-none"
                     >
                       <Bell className="w-3.5 h-3.5" />
                       Set Alert
                     </button>
                   </div>
                 </div>
               ))}
            </div>
          )}
        </div>
        <SetAlertModal 
           isOpen={alertModalState.isOpen} 
           buildId={alertModalState.buildId} 
           onClose={() => setAlertModalState({ isOpen: false, buildId: null })} 
        />
      </div>
    </div>
  );
};

export default SavedBuildsModal;

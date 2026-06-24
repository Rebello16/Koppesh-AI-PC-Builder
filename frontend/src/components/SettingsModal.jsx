import React, { useState } from 'react';
import { X, Moon, Sun, Monitor, Bell, Database } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

const SettingsModal = ({ isOpen, onClose }) => {
  const { theme, setTheme } = useTheme();

  // Mock states for non-theme settings
  const [pushEnabled, setPushEnabled] = useState(true);
  const [dataSaverEnabled, setDataSaverEnabled] = useState(false);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 dark:bg-black/60 backdrop-blur-sm animate-in fade-in transition-colors">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl relative overflow-hidden flex flex-col transition-colors">
        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Settings</h2>
          <button onClick={onClose} className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="p-6 space-y-8 overflow-y-auto custom-scrollbar max-h-[70vh]">
          {/* Theme Section */}
          <section>
            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4">Appearance</h3>
            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 grid grid-cols-3 gap-2 transition-colors">
              <button 
                onClick={() => setTheme('light')}
                className={`flex flex-col items-center justify-center gap-2 p-3 font-medium text-sm rounded-lg transition-colors ${theme === 'light' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-200'}`}
              >
                <Sun className="w-5 h-5"/> Light
              </button>
              <button 
                onClick={() => setTheme('dark')}
                className={`flex flex-col items-center justify-center gap-2 p-3 font-medium text-sm rounded-lg transition-colors ${theme === 'dark' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-200'}`}
              >
                <Moon className="w-5 h-5"/> Dark
              </button>
              <button 
                onClick={() => setTheme('system')}
                className={`flex flex-col items-center justify-center gap-2 p-3 font-medium text-sm rounded-lg transition-colors ${theme === 'system' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-200'}`}
              >
                <Monitor className="w-5 h-5"/> System
              </button>
            </div>
          </section>

          {/* Notifications Section */}
          <section>
             <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4">Preferences</h3>
             <div className="space-y-3">
               <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl transition-colors">
                 <div className="flex items-center gap-3">
                   <div className="p-2 bg-indigo-100 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-lg"><Bell className="w-5 h-5"/></div>
                   <div>
                     <p className="font-medium text-slate-900 dark:text-slate-200">Push Notifications</p>
                     <p className="text-xs text-slate-500">Receive alerts when price hits target</p>
                   </div>
                 </div>
                 <div onClick={() => setPushEnabled(!pushEnabled)} className={`w-12 h-6 rounded-full relative cursor-pointer transition-colors ${pushEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700/50'}`}>
                   <div className={`w-4 h-4 bg-white rounded-full absolute top-1 shadow-sm transition-all ${pushEnabled ? 'right-1' : 'left-1 bg-slate-100 dark:bg-slate-400'}`}></div>
                 </div>
               </div>
             </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;

import React from 'react';
import { Cpu, Plus, List, BellRing, Settings, LogOut, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useEffect, useState } from 'react';

const Sidebar = ({ onViewBuilds, onNewBuild, onViewAlerts, onSettings }) => {
  const { user, logout, token } = useAuth();
  const [alertCount, setAlertCount] = useState(0);

  useEffect(() => {
    if (user && token) {
      fetch(`http://localhost:8000/api/alerts/count`, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
      .then(res => res.json())
      .then(data => { if (data.count !== undefined) setAlertCount(data.count); })
      .catch(err => console.error(err));
    }
  }, [user, token]);

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 pt-6 px-4 transition-colors">
      {/* Logo Area */}
      <div className="flex items-center gap-3 px-2 mb-8">
        <div className="p-2 bg-blue-600 rounded-lg">
          <Cpu className="w-6 h-6 text-white" />
        </div>
        <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400">
          Koppesh
        </h1>
      </div>

      {/* Action Button */}
      <button 
        onClick={onNewBuild}
        className="flex items-center justify-center gap-2 w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-all shadow-lg shadow-blue-900/20 mb-8"
      >
        <Plus className="w-5 h-5" />
        New Build
      </button>

      {/* Navigation */}
      <div className="flex flex-col gap-2 flex-1 mt-6">
        <p className="px-2 text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">Navigation</p>
        
        <NavItem icon={<List className="w-5 h-5" />} label="My Configurations" active onClick={onViewBuilds} />
        <NavItem icon={<BellRing className="w-5 h-5" />} label="Price Alerts" badge={alertCount} onClick={onViewAlerts} />
        <NavItem icon={<Settings className="w-5 h-5" />} label="Settings" onClick={onSettings} />
      </div>

      {/* User profile */}
      <div className="mt-auto pb-6 px-2 flex flex-col gap-2">
        <div className="flex items-center gap-3 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors">
          <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold shadow-sm">
            <UserIcon className="w-5 h-5"/>
          </div>
          <div className="flex flex-col flex-1 overflow-hidden">
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">My Account</span>
            <span className="text-xs text-green-500 dark:text-green-400 font-medium">Online</span>
          </div>
        </div>
        <button onClick={logout} className="flex items-center gap-2 text-slate-500 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 text-sm px-3 py-2 transition-colors">
          <LogOut className="w-4 h-4" /> <span className="font-medium text-sm">Logout</span>
        </button>
      </div>
    </div>
  );
};

const NavItem = ({ icon, label, active, onClick, badge }) => {
  return (
    <button 
      onClick={onClick}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all w-full ${
      active ? 'bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm dark:shadow-none' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-200'
    }`}>
      {icon}
      <span className="font-medium text-sm flex-1 text-left">{label}</span>
      {badge > 0 && (
        <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">{badge}</span>
      )}
    </button>
  );
};

export default Sidebar;

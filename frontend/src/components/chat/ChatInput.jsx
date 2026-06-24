import React, { useState } from 'react';
import { Send, Zap } from 'lucide-react';
import { useCurrency } from '../../context/CurrencyContext';

const ChatInput = ({ onSend }) => {
  const [text, setText] = useState('');
  const { currencySymbol } = useCurrency();

  const handleSubmit = (e) => {
    e.preventDefault();
    if (text.trim()) {
      onSend(text);
      setText('');
    }
  };

  return (
    <form 
      onSubmit={handleSubmit} 
      className="max-w-3xl mx-auto flex items-center gap-3 bg-white dark:bg-slate-800 p-2 pl-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl shadow-black/5 dark:shadow-black/40 focus-within:border-blue-500/50 focus-within:ring-2 ring-blue-500/20 transition-all cursor-text"
    >
      <div className="p-1.5 bg-slate-100 dark:bg-slate-700/50 rounded-lg text-amber-500 dark:text-amber-400 transition-colors">
        <Zap className="w-5 h-5" />
      </div>
      
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={`E.g., I need a ${currencySymbol}1500 gaming PC for 1440p gaming...`}
        className="flex-1 bg-transparent border-none outline-none text-sm placeholder:text-slate-400 dark:placeholder:text-slate-500 text-slate-900 dark:text-slate-100 transition-colors"
      />
      
      <button 
        type="submit" 
        disabled={!text.trim()}
        className="p-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:hover:bg-blue-600 text-white rounded-xl transition-colors shadow-md shadow-blue-500/20 flex items-center justify-center"
      >
        <Send className="w-4 h-4" />
      </button>
    </form>
  );
};

export default ChatInput;

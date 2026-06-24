import React, { useRef, useEffect } from 'react';
import ChatInput from './ChatInput';
import BuildCard from './BuildCard';
import { Bot, User } from 'lucide-react';

const ChatWindow = ({ messages, isTyping, onSendMessage }) => {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  return (
    <div className="flex-1 flex flex-col w-full h-full relative bg-slate-50 dark:bg-transparent transition-colors duration-300">
      {/* Header */}
      <div className="h-16 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/90 backdrop-blur flex items-center px-6 sticky top-0 z-10 shrink-0 transition-colors">
        <h2 className="font-semibold text-lg text-slate-900 dark:text-white">Koppesh</h2>
        <span className="ml-3 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-medium border border-emerald-500/20">
          Online
        </span>
      </div>

      {/* Message Feed */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6 scroll-smooth pb-32">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex gap-4 max-w-3xl ${msg.role === 'user' ? 'ml-auto' : ''}`}>
             
            {/* Avatar */}
            {msg.role === 'ai' && (
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shrink-0 mt-1 shadow-lg shadow-blue-500/30">
                <Bot className="w-5 h-5 text-white" />
              </div>
            )}

            <div className={`flex flex-col gap-2 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div className={`px-5 py-3.5 rounded-2xl md:max-w-[85%] text-[15px] leading-relaxed shadow-sm transition-colors ${
                msg.role === 'user' 
                  ? 'bg-blue-600 text-white rounded-tr-sm shadow-blue-900/20' 
                  : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-tl-sm border border-slate-200 dark:border-slate-700/50'
              }`}>
                {msg.text}
              </div>
              
              {/* Build Card inside AI message */}
              {msg.role === 'ai' && msg.build && (
                <BuildCard build={msg.build} totalPrice={msg.totalPrice} />
              )}
            </div>
            
            {/* User Avatar */}
            {msg.role === 'user' && (
              <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center shrink-0 mt-1 transition-colors">
                <User className="w-5 h-5 text-slate-500 dark:text-slate-300" />
              </div>
            )}
          </div>
        ))}
        
        {/* Typing Indicator */}
        {isTyping && (
          <div className="flex gap-4 max-w-3xl">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shrink-0 mt-1 shadow-lg shadow-blue-500/30">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div className="flex flex-col gap-2 items-start">
              <div className="px-5 py-4 rounded-2xl bg-slate-800 text-slate-200 rounded-tl-sm border border-slate-700/50 flex items-center gap-1.5 h-[48px]">
                <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce"></div>
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} className="h-4" />
      </div>

      {/* Sticky Input Area */}
      <div className="absolute w-full bottom-0 p-4 bg-gradient-to-t from-slate-50 via-slate-50/90 dark:from-slate-950 dark:via-slate-950/90 to-transparent transition-colors">
        <ChatInput onSend={onSendMessage} />
      </div>
    </div>
  );
};

export default ChatWindow;

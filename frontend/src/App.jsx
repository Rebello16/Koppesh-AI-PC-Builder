import React, { useState } from 'react';
import Sidebar from './components/Sidebar';
import ChatWindow from './components/chat/ChatWindow';
import BuildTracker from './components/tracker/BuildTracker';
import LoginPage from './components/auth/LoginPage';
import SavedBuildsModal from './components/tracker/SavedBuildsModal';
import PriceAlertsModal from './components/tracker/PriceAlertsModal';
import SettingsModal from './components/SettingsModal';
import { useAuth } from './context/AuthContext';
import { useCurrency } from './context/CurrencyContext';

function App() {
  console.log("EXECUTION TRACE: App component is rendering!");
  const [messages, setMessages] = useState([
    { role: 'ai', text: 'Hello! I am Koppesh, your AI PC Building Assistant. What is the primary purpose of this PC? (e.g., Gaming, Video Editing, Office Work)' }
  ]);
  const [currentBuild, setCurrentBuild] = useState([]);
  const [budget, setBudget] = useState(null); // Null until user specifies
  const [isTyping, setIsTyping] = useState(false);
  const { user } = useAuth();
  const { currency, currencySymbol } = useCurrency();
  const [isSavedBuildsOpen, setSavedBuildsOpen] = useState(false);
  const [isPriceAlertsOpen, setPriceAlertsOpen] = useState(false);
  const [isSettingsOpen, setSettingsOpen] = useState(false);

  const handleNewBuild = () => {
    setMessages([
      { role: 'ai', text: 'Hello! I am Koppesh, your AI PC Building Assistant. What is the primary purpose of this PC? (e.g., Gaming, Video Editing, Office Work)' }
    ]);
    setCurrentBuild([]);
    setBudget(null);
  };

  const handleSendMessage = async (text) => {
    // Add user message to UI immediately
    setMessages(prev => [...prev, { role: 'user', text }]);
    setIsTyping(true);
    
    try {
      // Typically, fetch from API here. For now, we simulate the backend behavior.
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000); // 60s timeout
      const res = await fetch('http://localhost:8000/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ message: text, history: messages, currency, budget }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      
      const data = await res.json();
      
      // Use sum of component prices as total — the AI prices components in the
      // user's local currency already. data.total_price can be in USD and would
      // be double-converted by formatPrice(), so we avoid using it for display.
      const buildItems = data.recommended_build || [];
      const computedTotal = buildItems.reduce((sum, c) => sum + (c.price || 0), 0);

      setMessages(prev => [...prev, {
        role: 'ai',
        text: data.reply,
        build: buildItems,
        totalPrice: computedTotal,
        totalWattage: data.total_wattage
      }]);

      if (data.recommended_build) {
        setCurrentBuild(data.recommended_build);

        // --- Budget resolution: prefer AI's extracted value, then regex, then build total ---
        let parsedBudget = null;

        // Priority 1: AI detected it in detected_budget field
        if (data.detected_budget && data.detected_budget >= 100) {
          parsedBudget = data.detected_budget;
        }

        if (!parsedBudget) {
          // Priority 2: Indian units: "1 lakh", "2.5 lakh", "50 thousand"
          const lakhMatch = text.match(/(\d+(?:\.\d+)?)\s*lakh/i);
          const croreMatch = text.match(/(\d+(?:\.\d+)?)\s*crore/i);
          const thousandMatch = text.match(/(\d+(?:\.\d+)?)\s*thousand/i);
          if (croreMatch)        parsedBudget = Math.round(parseFloat(croreMatch[1]) * 10000000);
          else if (lakhMatch)    parsedBudget = Math.round(parseFloat(lakhMatch[1]) * 100000);
          else if (thousandMatch) parsedBudget = Math.round(parseFloat(thousandMatch[1]) * 1000);
        }

        if (!parsedBudget) {
          // Priority 3: Currency symbol + number: ₹100000 or $1500
          const symMatch = text.match(/[\$£€¥₹]\s*([\d,]+)/);
          if (symMatch) parsedBudget = parseInt(symMatch[1].replace(/,/g, ''), 10);
        }

        if (!parsedBudget) {
          // Priority 4: Keyword + number: "budget 100000", "under 80000", etc.
          const kwMatch = text.match(/(?:budget|under|max|for|within|around|about)\s*(?:is|of|rs\.?|inr|usd)?\s*([\d,]+)/i);
          if (kwMatch) parsedBudget = parseInt(kwMatch[1].replace(/,/g, ''), 10);
        }

        if (!parsedBudget) {
          // Priority 5: Number + currency word: "100000 rupees", "50000 INR"
          const sfxMatch = text.match(/([\d,]+)\s*(?:rupees?|inr|usd|dollars?|bucks?)/i);
          if (sfxMatch) parsedBudget = parseInt(sfxMatch[1].replace(/,/g, ''), 10);
        }

        const GPU_BLACKLIST = /^(1080|1440|2160|4090|4080|4070|4060|7900|7800|7700|7600)$/;
        if (!parsedBudget) {
          // Priority 6: Any standalone 4+ digit number
          const allNums = [...text.matchAll(/\b([\d,]+)\b/g)]
            .map(m => parseInt(m[1].replace(/,/g, ''), 10))
            .filter(n => n >= 1000 && !GPU_BLACKLIST.test(String(n)));
          if (allNums.length > 0) parsedBudget = allNums[0];
        }

        // Apply parsed budget only when a value was found
        if (parsedBudget && parsedBudget >= 100) {
          setBudget(parsedBudget);
        }
        // If still no budget found, keep existing budget state intact
      }
    } catch (err) {
      console.error(err);
      const msg = err.name === 'AbortError'
        ? 'The request timed out (the AI took too long). Please try again!'
        : 'Sorry, I am having trouble connecting to my servers. Make sure the backend is running on port 8000.';
      setMessages(prev => [...prev, { role: 'ai', text: msg }]);
    } finally {
      setIsTyping(false);
    }
  };

  const currentPrice = currentBuild.reduce((acc, c) => acc + c.price, 0);
  const currentWattage = currentBuild.reduce((acc, c) => acc + c.wattage, 0);

  if (!user) {
    return <LoginPage />;
  }

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 overflow-hidden font-sans transition-colors duration-300">
      <SavedBuildsModal isOpen={isSavedBuildsOpen} onClose={() => setSavedBuildsOpen(false)} />
      <PriceAlertsModal isOpen={isPriceAlertsOpen} onClose={() => setPriceAlertsOpen(false)} />
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setSettingsOpen(false)} />
      {/* Column 1: Sidebar (20%) */}
      <div className="w-1/5 h-full border-r border-slate-200 dark:border-slate-800 hidden md:block bg-white dark:bg-slate-900 transition-colors">
        <Sidebar 
          onViewBuilds={() => setSavedBuildsOpen(true)} 
          onNewBuild={handleNewBuild} 
          onViewAlerts={() => setPriceAlertsOpen(true)} 
          onSettings={() => setSettingsOpen(true)} 
        />
      </div>

      {/* Column 2: Chat Interface (55%) */}
      <div className="flex-1 md:w-[55%] h-full flex flex-col bg-slate-950/50">
        <ChatWindow messages={messages} isTyping={isTyping} onSendMessage={handleSendMessage} />
      </div>

      {/* Column 3: Live Build Tracker (25%) */}
      <div className="w-1/4 h-full border-l border-slate-800 hidden lg:block overflow-y-auto">
        <BuildTracker 
          build={currentBuild} 
          budget={budget} 
          currentPrice={currentPrice} 
          currentWattage={currentWattage} 
        />
      </div>
    </div>
  );
}

export default App;

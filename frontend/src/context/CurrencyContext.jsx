import React, { createContext, useContext, useState, useEffect } from 'react';

const CurrencyContext = createContext();

export const useCurrency = () => useContext(CurrencyContext);

export const CurrencyProvider = ({ children }) => {
  const [currency, setCurrency] = useState('USD');
  const [currencySymbol, setCurrencySymbol] = useState('$');

  useEffect(() => {
    const fetchLocation = async () => {
      try {
        const res = await fetch('https://ipapi.co/json/');
        const data = await res.json();
        
        if (data.currency) {
          setCurrency(data.currency);
          
          // Try to extract the currency symbol for the UI
          try {
            const parts = new Intl.NumberFormat(undefined, { 
              style: 'currency', 
              currency: data.currency 
            }).formatToParts(0);
            
            const part = parts.find(p => p.type === 'currency');
            if (part) {
              setCurrencySymbol(part.value);
            } else {
              setCurrencySymbol(data.currency);
            }
          } catch (e) {
            setCurrencySymbol(data.currency);
          }
        }
      } catch (err) {
        console.error("Error fetching currency:", err);
      }
    };
    
    fetchLocation();
  }, []);

  const formatPrice = (price, maximumFractionDigits = 0) => {
    if (price === undefined || price === null) return '';
    try {
      return new Intl.NumberFormat(undefined, { 
        style: 'currency', 
        currency,
        maximumFractionDigits,
        minimumFractionDigits: maximumFractionDigits
      }).format(price);
    } catch (e) {
      return `${currencySymbol}${price.toFixed(maximumFractionDigits)}`;
    }
  };

  return (
    <CurrencyContext.Provider value={{ currency, currencySymbol, formatPrice }}>
      {children}
    </CurrencyContext.Provider>
  );
};

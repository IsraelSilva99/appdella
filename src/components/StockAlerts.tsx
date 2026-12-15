import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { AlertTriangle, X, Package, TrendingDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useRealtime } from '../hooks/useRealtime';

interface LowStockItem {
  id: number;
  name: string;
  stock_quantity: number;
  min_stock_alert: number;
  unit: string;
}

export default function StockAlerts() {
  const [alerts, setAlerts] = useState<LowStockItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [dismissed, setDismissed] = useState<number[]>([]);

  const fetchAlerts = async () => {
    try {
      const res = await axios.get('/api/stock/low-stock');
      setAlerts(res.data);
    } catch (error) {
      console.error('Erro ao buscar alertas:', error);
    }
  };

  useRealtime({
    stock_updated: () => fetchAlerts()
  });

  useEffect(() => {
    fetchAlerts();
  }, []);

  const dismissAlert = (id: number) => {
    setDismissed([...dismissed, id]);
  };

  const visibleAlerts = alerts.filter(a => !dismissed.includes(a.id));
  const criticalCount = visibleAlerts.length;

  if (criticalCount === 0) return null;

  return (
    <>
      {/* Floating Alert Button */}
      <motion.button
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        onClick={() => setIsOpen(true)}
        className="fixed bottom-24 md:bottom-8 right-6 bg-amber-500 text-white p-4 rounded-full shadow-lg hover:bg-amber-600 transition-all z-50 group"
      >
        <div className="relative">
          <AlertTriangle size={24} />
          <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center">
            {criticalCount}
          </span>
        </div>
        <span className="absolute bottom-full mb-2 right-0 bg-gray-900 text-white text-xs px-3 py-2 rounded-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
          Estoque crítico
        </span>
      </motion.button>

      {/* Alert Panel */}
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 h-full w-full max-w-md bg-white shadow-2xl z-50 overflow-hidden flex flex-col"
            >
              {/* Header */}
              <div className="bg-amber-500 text-white p-6 flex justify-between items-center">
                <div>
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <AlertTriangle size={24} />
                    Alertas de Estoque
                  </h3>
                  <p className="text-amber-100 text-sm mt-1">
                    {criticalCount} {criticalCount === 1 ? 'ingrediente' : 'ingredientes'} com estoque baixo
                  </p>
                </div>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-2 hover:bg-amber-600 rounded-lg transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Alerts List */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {visibleAlerts.map((item, idx) => {
                  const percentageLeft = (item.stock_quantity / item.min_stock_alert) * 100;
                  const isVeryLow = percentageLeft < 50;

                  return (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.05 }}
                      key={item.id}
                      className={`p-4 rounded-xl border-2 ${isVeryLow ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'
                        }`}
                    >
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex items-start gap-3">
                          <div className={`p-2 rounded-lg ${isVeryLow ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'
                            }`}>
                            <Package size={20} />
                          </div>
                          <div>
                            <h4 className="font-bold text-gray-900">{item.name}</h4>
                            <div className="flex items-center gap-2 mt-1 text-sm">
                              <span className={`font-bold ${isVeryLow ? 'text-red-600' : 'text-amber-600'
                                }`}>
                                {item.stock_quantity} {item.unit}
                              </span>
                              <span className="text-gray-400">de</span>
                              <span className="text-gray-600">
                                {item.min_stock_alert} {item.unit}
                              </span>
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => dismissAlert(item.id)}
                          className="text-gray-400 hover:text-gray-600 p-1"
                        >
                          <X size={16} />
                        </button>
                      </div>

                      {/* Progress Bar */}
                      <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(percentageLeft, 100)}%` }}
                          transition={{ delay: idx * 0.05 + 0.2, duration: 0.5 }}
                          className={`h-full ${isVeryLow ? 'bg-red-500' : 'bg-amber-500'
                            }`}
                        />
                      </div>

                      <div className="mt-3 flex gap-2 text-xs">
                        <span className={`px-2 py-1 rounded-full font-bold ${isVeryLow ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                          }`}>
                          {percentageLeft.toFixed(0)}% do mínimo
                        </span>
                        {isVeryLow && (
                          <span className="px-2 py-1 rounded-full font-bold bg-red-600 text-white flex items-center gap-1">
                            <TrendingDown size={12} />
                            Crítico
                          </span>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Footer Actions */}
              <div className="p-4 border-t border-gray-200 bg-gray-50">
                <Link
                  to="/stock"
                  onClick={() => setIsOpen(false)}
                  className="w-full block text-center bg-rose-500 text-white py-3 rounded-xl hover:bg-rose-600 transition-colors font-medium"
                >
                  Gerenciar Estoque
                </Link>
                <button
                  onClick={() => {
                    setDismissed(visibleAlerts.map(a => a.id));
                    setIsOpen(false);
                  }}
                  className="w-full mt-2 text-gray-600 text-sm hover:text-gray-900 transition-colors"
                >
                  Dispensar todos
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

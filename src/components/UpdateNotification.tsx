import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import { RefreshCw, X } from 'lucide-react';

// A versão compilada vem do vite.config.ts (injetada via 'define')
const currentVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

export default function UpdateNotification() {
    const [newVersion, setNewVersion] = useState<string | null>(null);
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        // Função para verificar se há uma nova versão no servidor
        const checkForUpdates = async () => {
            try {
                const res = await axios.get('/api/system/version');
                const serverVersion = res.data.version;

                // Se a versão do servidor for diferente da versão compilada (e existir)
                if (serverVersion && serverVersion !== currentVersion) {
                    setNewVersion(serverVersion);
                    setIsVisible(true);
                }
            } catch (error) {
                console.error('Failed to check for updates:', error);
            }
        };

        // Checar imediatamente ao carregar
        checkForUpdates();

        // Checar a cada 5 minutos
        const interval = setInterval(checkForUpdates, 5 * 60 * 1000);
        return () => clearInterval(interval);
    }, []);

    const handleUpdate = () => {
        // Força o recarregamento total da página, ignorando o cache
        window.location.reload();
    };

    return (
        <AnimatePresence>
            {isVisible && newVersion && (
                <motion.div
                    initial={{ opacity: 0, y: 50, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 50, scale: 0.95 }}
                    className="fixed bottom-6 left-1/2 -translate-x-1/2 md:bottom-10 z-[100] w-[90%] md:w-auto"
                >
                    <div className="bg-white rounded-2xl shadow-2xl border border-rose-100 p-4 mx-auto w-full max-w-sm">
                        <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                    <div className="bg-rose-100 p-1.5 rounded-lg">
                                        <RefreshCw size={16} className="text-rose-600" />
                                    </div>
                                    <h4 className="font-bold text-gray-900 text-sm">Nova versão disponível!</h4>
                                </div>
                                <p className="text-sm text-gray-500 mb-3 ml-8">
                                    <span className="font-mono bg-gray-100 px-1 py-0.5 rounded text-xs">{currentVersion}</span>
                                    <span className="mx-2">→</span>
                                    <span className="font-mono bg-rose-50 text-rose-600 px-1 py-0.5 rounded text-xs font-semibold">{newVersion}</span>
                                </p>
                                <div className="ml-8">
                                    <button
                                        onClick={handleUpdate}
                                        className="w-full bg-rose-500 hover:bg-rose-600 active:bg-rose-700 text-white text-sm font-semibold py-2 px-4 rounded-xl transition-colors active:scale-95 shadow-sm"
                                    >
                                        Atualizar agora
                                    </button>
                                </div>
                            </div>
                            <button
                                onClick={() => setIsVisible(false)}
                                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 transition-colors"
                                title="Fechar (não recomendável)"
                            >
                                <X size={18} />
                            </button>
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

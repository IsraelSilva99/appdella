import React, { useEffect, useRef, useState, useCallback } from 'react';
import axios from 'axios';

interface GoogleLoginButtonProps {
    onSuccess: (response: any) => void;
    text?: 'continue_with' | 'signup_with';
}

let gsiInitializedClientId: string | null = null;
let activeGoogleCallback: ((response: any) => void) | null = null;

/**
 * Componente isolado para o botão do Google.
 * Gerencia seu próprio carregamento e estabilidade de layout.
 */
const GoogleLoginButton = ({ onSuccess, text = 'continue_with' }: GoogleLoginButtonProps) => {
    const btnRef = useRef<HTMLDivElement>(null);
    const [isLoaded, setIsLoaded] = useState(false);
    const rendered = useRef(false);
    const isMounted = useRef(true);

    useEffect(() => {
        activeGoogleCallback = onSuccess;
    }, [onSuccess]);

    const renderButton = useCallback(async () => {
        // Se já renderizou, já desmontou ou o container sumiu, para aqui
        if (rendered.current || !btnRef.current || !isMounted.current) return;

        try {
            const { data } = await axios.get('/api/auth/google/config');
            if (!data.clientId || !isMounted.current) return;

            if (window.google?.accounts?.id && btnRef.current) {
                // Limpeza preventiva do container
                btnRef.current.innerHTML = '';

                activeGoogleCallback = onSuccess;
                if (gsiInitializedClientId !== data.clientId) {
                    window.google.accounts.id.initialize({
                        client_id: data.clientId,
                        callback: (response: any) => activeGoogleCallback?.(response),
                        auto_select: false
                    });
                    gsiInitializedClientId = data.clientId;
                }

                const width = Math.min(window.innerWidth - 64, 350);

                window.google.accounts.id.renderButton(btnRef.current, {
                    theme: "outline",
                    size: "large",
                    width: width,
                    text: text,
                    shape: "pill"
                });

                rendered.current = true;
                if (isMounted.current) setIsLoaded(true);
            }
        } catch (err) {
            console.error('Google Auth Component Error:', err);
        }
    }, [onSuccess, text]);

    useEffect(() => {
        isMounted.current = true;
        let interval: ReturnType<typeof setInterval> | undefined;

        const timeout = setTimeout(() => {
            if (window.google?.accounts?.id) {
                renderButton();
            } else {
                interval = setInterval(() => {
                    if (window.google?.accounts?.id) {
                        renderButton();
                        if (interval) clearInterval(interval);
                    }
                }, 500);
            }
        }, 200);

        return () => {
            isMounted.current = false;
            clearTimeout(timeout);
            if (interval) clearInterval(interval);
        };
    }, [renderButton]);

    return (
        <div className="relative w-full flex justify-center" style={{ height: '44px' }}>
            {!isLoaded && (
                <div className="absolute inset-0 flex justify-center items-center">
                    <div className="w-full max-w-[350px] h-[44px] bg-gray-50 border border-gray-100 rounded-full animate-pulse flex items-center justify-center">
                        <div className="w-4 h-4 rounded-full border-2 border-gray-200 border-t-rose-400 animate-spin"></div>
                    </div>
                </div>
            )}
            <div
                ref={btnRef}
                className={`w-full flex justify-center transition-opacity duration-700 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
            ></div>
        </div>
    );
};

// Declarações globais para o TypeScript
declare global {
    interface Window {
        google: any;
    }
}

export default React.memo(GoogleLoginButton);

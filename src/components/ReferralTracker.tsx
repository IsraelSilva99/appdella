import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export default function ReferralTracker() {
    const location = useLocation();

    useEffect(() => {
        const params = new URLSearchParams(location.search);
        const refCode = params.get('ref');

        if (refCode) {
            console.log('Referral code detectado:', refCode);
            localStorage.setItem('affiliate_code', refCode);
            // Opcional: Limpar a URL para ficar mais limpa
            // window.history.replaceState({}, document.title, window.location.pathname);
        }
    }, [location]);

    return null;
}

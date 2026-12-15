import { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

export default function GoRedirect() {
    const { refCode } = useParams();
    const navigate = useNavigate();

    useEffect(() => {
        if (refCode) {
            console.log('Referral Redirect detectado:', refCode);
            localStorage.setItem('affiliate_code', refCode);
            // Redireciona para o cadastro com o código salvo
            navigate('/register', { replace: true });
        } else {
            navigate('/', { replace: true });
        }
    }, [refCode, navigate]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-rose-50">
            <div className="text-center space-y-4">
                <div className="w-12 h-12 border-4 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
                <p className="text-rose-600 font-bold animate-pulse">Redirecionando você...</p>
            </div>
        </div>
    );
}

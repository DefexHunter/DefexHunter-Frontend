import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Loading from '../../components/common/Loading';
import { useAuth } from '../../context/AuthContext';

export default function Logout() {
    const { logout } = useAuth();
    const navigate = useNavigate();
    const hasRunRef = useRef(false);

    useEffect(() => {
        if (hasRunRef.current) return;
        hasRunRef.current = true;

        void logout()
            .finally(() => {
                void navigate('/login', { replace: true });
            });
    }, [logout, navigate]);

    return <Loading message="Signing out..." />;
}

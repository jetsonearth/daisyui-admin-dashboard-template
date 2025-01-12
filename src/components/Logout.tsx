// src/components/Logout.tsx
import { useNavigate } from 'react-router-dom';
import { supabase } from '../config/supabaseClient';
import { ArrowLeftOnRectangleIcon } from '@heroicons/react/24/outline';

interface LogoutProps {
  compact?: boolean;
}

function Logout({ compact = false }: LogoutProps): JSX.Element {
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      
      if (error) {
        console.error('Error logging out:', error);
        return;
      }
      
      // Clear all caches
      localStorage.removeItem('portfolioMetricsCache');
      
      // Redirect to login page after logout
      navigate('/login');
    } catch (error) {
      console.error('Unexpected error during logout:', error);
    }
  };

  return (
    <li>
      <button 
        onClick={handleLogout} 
        className={`flex items-center text-error hover:bg-error/10 ${compact ? 'p-2' : ''}`}
        title="Logout"
      >
        <ArrowLeftOnRectangleIcon className={`h-5 w-5 ${!compact && 'mr-2'}`} />
        {!compact && 'Logout'}
      </button>
    </li>
  );
}

export default Logout;
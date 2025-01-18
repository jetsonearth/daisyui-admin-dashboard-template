import React, { createContext, useContext, useState } from 'react';
import LoadingOverlay from '../components/Loading/LoadingOverlay';

interface LoadingContextType {
    setLoading: (isLoading: boolean, message?: string) => void;
}

const LoadingContext = createContext<LoadingContextType | undefined>(undefined);

export const useLoading = () => {
    const context = useContext(LoadingContext);
    if (!context) {
        throw new Error('useLoading must be used within a LoadingProvider');
    }
    return context;
};

export const LoadingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [loading, setLoadingState] = useState(false);
    const [message, setMessage] = useState('Loading...');

    const setLoading = (isLoading: boolean, newMessage?: string) => {
        setLoadingState(isLoading);
        if (newMessage) setMessage(newMessage);
    };

    return (
        <LoadingContext.Provider value={{ setLoading }}>
            <LoadingOverlay loading={loading} message={message}>
                {children}
            </LoadingOverlay>
        </LoadingContext.Provider>
    );
};

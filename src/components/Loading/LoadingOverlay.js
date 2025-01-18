import React from 'react';

const LoadingOverlay = ({ loading, children, message = "Loading..." }) => {
    if (!loading) return children;

    return (
        <div className="relative min-h-screen">
            {/* Semi-transparent overlay */}
            <div className="fixed inset-0 bg-base-100/50 backdrop-blur-sm 
                          flex items-center justify-center z-50
                          transition-all duration-300 ease-in-out">
                <div className="flex flex-col items-center gap-4">
                    {/* Pulse animation */}
                    <div className="relative">
                        <div className="w-12 h-12 border-4 border-primary/30 rounded-full"></div>
                        <div className="absolute top-0 left-0 w-12 h-12 
                                      border-4 border-primary border-t-transparent rounded-full 
                                      animate-spin"></div>
                    </div>
                    {/* Loading text with fade animation */}
                    <div className="text-base text-base-content/80 animate-pulse font-medium">
                        {message}
                    </div>
                </div>
            </div>
            
            {/* Original content with reduced opacity when loading */}
            <div className={loading ? 'opacity-50' : ''}>
                {children}
            </div>
        </div>
    );
};

export default LoadingOverlay;

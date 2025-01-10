import React from 'react';

interface TradeHeaderProps {
    ticker: string;
    direction: string;
    strategy?: string;
    setups?: string[];
}

export const TradeHeader: React.FC<TradeHeaderProps> = ({
    ticker,
    direction,
    strategy,
    setups,
}) => {
    return (
        <div className="bg-base-200/50 backdrop-blur-sm rounded-lg p-4">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-4">
                    <div className="text-2xl font-bold">{ticker}</div>
                    <div className="badge badge-lg" style={{
                        backgroundColor: direction === 'LONG' ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                        color: direction === 'LONG' ? 'rgb(34, 197, 94)' : 'rgb(239, 68, 68)'
                    }}>
                        {direction}
                    </div>
                    {strategy && (
                        <div className="badge badge-lg badge-warning">{strategy}</div>
                    )}

                    {setups && setups.map((setup, idx) => (
                        <div key={idx} className="badge badge-lg badge-ghost">{setup}</div>
                    ))}
                </div>
            </div>
        </div>
    );
};

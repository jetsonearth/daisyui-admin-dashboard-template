import React from 'react';
import dayjs from 'dayjs';
import { TradeDetails, TradeMetrics } from '../../types';

interface TradeHeaderProps {
    tradeDetails: TradeDetails;
    metrics: TradeMetrics;
}

export const TradeHeader: React.FC<TradeHeaderProps> = ({ tradeDetails, metrics }) => {
    return (
        <div className="bg-base-200/50 backdrop-blur-sm rounded-lg p-4">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-4">
                    <div className="text-2xl font-bold">{tradeDetails.ticker}</div>
                    <div className="badge badge-lg" style={{
                        backgroundColor: tradeDetails.direction === 'LONG' ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                        color: tradeDetails.direction === 'LONG' ? 'rgb(34, 197, 94)' : 'rgb(239, 68, 68)'
                    }}>
                        {tradeDetails.direction}
                    </div>
                    {metrics.realized.rrr && (
                        <div className={`badge badge-lg ${metrics.realized.rrr >= 1 ? 'badge-success' : 'badge-error'}`}>
                            {metrics.realized.rrr.toFixed(2)}R
                        </div>
                    )}
                    {tradeDetails.strategy && (
                        <div className="badge badge-lg badge-primary">{tradeDetails.strategy}</div>
                    )}
                    {tradeDetails.setups && tradeDetails.setups.map((setup, idx) => (
                        <div key={idx} className="badge badge-lg badge-ghost">{setup}</div>
                    ))}
                </div>
            </div>

            {/* Trade Stats Grid */}
            <div className="grid grid-cols-6 gap-4">
                {/* P&L Stats */}
                <div className="stats shadow bg-base-300/30 col-span-2">
                    <div className="stat p-2">
                        <div className="stat-title text-xs">P&L</div>
                        <div className={`stat-value text-lg ${metrics.realized.gain >= 0 ? 'text-success' : 'text-error'}`}>
                            ${metrics.realized.gain.toFixed(2)}
                        </div>
                        <div className="stat-desc text-xs">
                            {metrics.realized.percentage.toFixed(2)}%
                        </div>
                    </div>
                </div>

                {/* MAE Stats */}
                <div className="stats shadow bg-base-300/30">
                    <div className="stat p-2">
                        <div className="stat-title text-xs">Max DD</div>
                        <div className="stat-value text-lg text-error">
                            {metrics.mae?.r ? `${metrics.mae.r.toFixed(2)}R` : '-'}
                        </div>
                    </div>
                </div>

                {/* MFE Stats */}
                <div className="stats shadow bg-base-300/30">
                    <div className="stat p-2">
                        <div className="stat-title text-xs">Max Profit</div>
                        <div className="stat-value text-lg text-success">
                            {metrics.mfe?.r ? `${metrics.mfe.r.toFixed(2)}R` : '-'}
                        </div>
                    </div>
                </div>

                {/* Duration */}
                <div className="stats shadow bg-base-300/30 col-span-2">
                    <div className="stat p-2">
                        <div className="stat-title text-xs">Hold Time</div>
                        <div className="stat-value text-lg">
                            {dayjs(tradeDetails.actions[tradeDetails.actions.length - 1]?.date).diff(dayjs(tradeDetails.actions[0]?.date), 'minute')}m
                        </div>
                        <div className="stat-desc text-xs">Duration</div>
                    </div>
                </div>
            </div>
        </div>
    );
};

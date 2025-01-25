import React from 'react';
import { format } from 'date-fns';
import { Trade } from '../../../../types';
import { useTranslation } from 'react-i18next';

interface DayTradesModalProps {
    isOpen: boolean;
    onClose: () => void;
    trades: Trade[];
    date: Date;
    onTradeClick: (tradeId: string) => void;
}

const DayTradesModal: React.FC<DayTradesModalProps> = ({
    isOpen,
    onClose,
    trades,
    date,
    onTradeClick
}) => {
    const { t } = useTranslation();
    const totalPnL = trades.reduce((sum, trade) => sum + (trade.realized_pnl || 0), 0);
    const winCount = trades.filter(trade => (trade.realized_pnl || 0) > 0).length;
    const winRate = (winCount / trades.length) * 100;
    const avgWin = trades.filter(t => (t.realized_pnl || 0) > 0)
        .reduce((sum, t) => sum + (t.realized_pnl || 0), 0) / winCount || 0;
    const avgLoss = trades.filter(t => (t.realized_pnl || 0) < 0)
        .reduce((sum, t) => sum + (t.realized_pnl || 0), 0) / (trades.length - winCount) || 0;

    return (
        <div className={`modal ${isOpen ? 'modal-open' : ''}`}>
            <div className="modal-box max-w-4xl bg-base-200">
                {/* Header */}
                <div className="flex justify-between items-center mb-6">
                    <div>
                        <h3 className="font-bold text-3xl">
                            {format(date, 'MMMM d, yyyy')}
                        </h3>
                        <div className="text-base text-base-content/70 mt-2">
                            {trades.length} {t('dayTradesModal.closedTrades')} • {winRate.toFixed(0)}% {t('dayTradesModal.winRate')}
                        </div>
                    </div>
                    <div className={`text-3xl font-bold ${totalPnL >= 0 ? 'text-success' : 'text-error'}`}>
                        ${totalPnL.toLocaleString()}
                    </div>
                </div>

                {/* Stats Cards */}
                <div className="stats shadow w-full bg-base-100 mb-6">
                    <div className="stat">
                        <div className="stat-title">{t('dayTradesModal.stats.winRate.title')}</div>
                        <div className="stat-value text-2xl">{winRate.toFixed(0)}%</div>
                        <div className="stat-desc">{winCount} {t('dayTradesModal.stats.winRate.desc')}</div>
                    </div>
                    <div className="stat">
                        <div className="stat-title">{t('dayTradesModal.stats.avgWin.title')}</div>
                        <div className="stat-value text-2xl text-success">${avgWin.toFixed(0)}</div>
                        <div className="stat-desc">{t('dayTradesModal.stats.avgWin.desc')}</div>
                    </div>
                    <div className="stat">
                        <div className="stat-title">{t('dayTradesModal.stats.avgLoss.title')}</div>
                        <div className="stat-value text-2xl text-error">${avgLoss.toFixed(0)}</div>
                        <div className="stat-desc">{t('dayTradesModal.stats.avgLoss.desc')}</div>
                    </div>
                    <div className="stat">
                        <div className="stat-title">{t('dayTradesModal.stats.volume.title')}</div>
                        <div className="stat-value text-2xl">
                            ${trades.reduce((sum, t) => sum + ((t.entry_price || 0) * (t.total_shares || 0)), 0).toLocaleString()}
                        </div>
                        <div className="stat-desc">{t('dayTradesModal.stats.volume.desc')}</div>
                    </div>
                </div>

                {/* Trades List */}
                <div className="space-y-3 max-h-[calc(100vh-24rem)] overflow-y-auto pr-2">
                    {trades.map(trade => (
                        <div 
                            key={trade.id}
                            onClick={() => {
                                onTradeClick(trade.id);
                                onClose(); // Close this modal when opening trade details
                            }}
                            className="card bg-base-100 shadow-sm hover:shadow-md transition-all hover:scale-[1.01] cursor-pointer"
                        >
                            <div className="card-body p-4">
                                <div className="flex justify-between items-center">
                                    <div className="flex items-center gap-4">
                                        <div className={`badge ${trade.direction === 'Long' ? 'badge-success' : 'badge-error'} badge-lg`}>
                                            {trade.direction}
                                        </div>
                                        <div>
                                            <span className="font-bold text-xl">{trade.ticker}</span>
                                            <div className="text-sm text-base-content/70 mt-1">{trade.strategy}</div>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <span className={`font-bold text-xl ${(trade.realized_pnl || 0) >= 0 ? 'text-success' : 'text-error'}`}>
                                            ${(trade.realized_pnl || 0).toLocaleString()}
                                        </span>
                                        <div className="text-sm text-base-content/70 mt-1">
                                            {((trade.realized_pnl || 0) / ((trade.entry_price || 1) * (trade.total_shares || 1)) * 100).toFixed(2)}%
                                        </div>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4 mt-3 text-sm text-base-content/70">
                                    <div className="space-y-1">
                                        <div>{t('dayTradesModal.trades.entry')} ${trade.entry_price?.toFixed(2)} {t('dayTradesModal.trades.at')} {format(new Date(trade.entry_datetime), 'MMM d, h:mm a')}</div>
                                        <div>{t('dayTradesModal.trades.exit')} ${trade.exit_price?.toFixed(2)} {t('dayTradesModal.trades.at')} {format(new Date(trade.exit_datetime), 'MMM d, h:mm a')}</div>
                                    </div>
                                    <div className="space-y-1 text-right">
                                        <div>{trade.total_shares} {t('dayTradesModal.trades.shares')}</div>
                                        <div>{t('dayTradesModal.trades.duration')} {Math.round((new Date(trade.exit_datetime).getTime() - new Date(trade.entry_datetime).getTime()) / (1000 * 60))}m</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                <div className="modal-action">
                    <button className="btn btn-ghost" onClick={onClose}>
                        {t('dayTradesModal.close')}
                    </button>
                </div>
            </div>
            <div className="modal-backdrop" onClick={onClose}>
                <button className="cursor-default">{t('dayTradesModal.close')}</button>
            </div>
        </div>
    );
};

export default DayTradesModal;
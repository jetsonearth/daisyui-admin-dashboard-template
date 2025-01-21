import React, { useMemo, useState } from 'react';
import { TradeDetails, Action } from '../../../../types';
import { ArrowTrendingUpIcon, ArrowTrendingDownIcon, ChartBarIcon } from '@heroicons/react/24/outline';
import { metricsService } from '../../../metrics/metricsService';
import {
    BarChart3,
    DollarSign,
    TrendingUp,
    Percent,
    Scale,
    Target,
    Thermometer,
    LineChart,
    AlertTriangle,
    ArrowDownRight,
    ArrowUpRight
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface MetricItemProps {
    label: string;
    value: string | number;
    description?: string;
    type?: string;
}

const MetricsCard: React.FC<{ metrics: MetricItemProps[], title?: string }> = ({ metrics, title }) => {
    const { t } = useTranslation();

    return (
        <div className="card bg-base-200 shadow-xl">
            <div className="card-body p-4">
                {title && (
                    <h3 className="card-title text-base-content/70 text-lg mb-2">
                        <span className="flex items-center gap-2">
                            {title}
                        </span>
                    </h3>
                )}
                <div className="stats bg-base-300 text-base-content">
                    {metrics.map((metric, index) => (
                        <div key={index} className="stat">
                            <div className="stat-title">{t(metric.label)}</div>
                            <div className={`stat-value text-lg ${metric.type === 'success' ? 'text-success' :
                                metric.type === 'error' ? 'text-error' :
                                    metric.type === 'warning' ? 'text-warning' :
                                        'text-base-content'
                                }`}>
                                {metric.value}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

const formatPrice = (value: number | string | undefined | null): string => {
    if (value === undefined || value === null) return '$0.00';
    const numValue = typeof value === 'string' ? parseFloat(value) : value;
    if (isNaN(numValue)) return '$0.00';
    return `$${numValue.toFixed(2)}`;
};

const formatR = (value: number | undefined | null): string => {
    if (value === undefined || value === null) return 'R 0.00';
    return `R ${value.toFixed(2)}`;
};

const formatPercentage = (value: number | undefined | null): string => {
    if (value === undefined || value === null) return '0.00%';
    return `${value.toFixed(2)}%`;
};

const calculateCurrentPosition = (actions: Action[]) => {
    let shares = 0;
    let totalCost = 0;

    const validActions = actions.filter(action =>
        action.shares && !isNaN(parseFloat(action.shares)) &&
        action.price && !isNaN(parseFloat(action.price))
    );

    validActions.forEach(action => {
        const actionShares = parseFloat(action.shares);
        const actionPrice = parseFloat(action.price);

        if (action.type === 'BUY') {
            shares += actionShares;
            totalCost += actionShares * actionPrice;
        } else {
            shares -= actionShares;
            totalCost -= actionShares * actionPrice;
        }
    });

    const avgCost = shares > 0 ? totalCost / shares : 0;

    return {
        shares,
        avgCost,
        totalCost
    };
};

interface PredictiveMetrics {
    projectedPnL: number;
    realizedRRR: number;
    committedRisk: number;
    committedHeat: number;
    isWin: boolean;
    totalShares: number;
    avgCost: number;
    portfolioWeight: number;
    trimmedPercentage: number;
    committedShares: number;
}

interface OpenTradeAnalyticsProps {
    tradeDetails: TradeDetails;
    currentAction: Action | null;
    trailingStopLoss: number | null;
    riskPerShare: number;
    currentCapital: any;
    existingTrade: any;
    currentPrice: number;
}

export const OpenTradeAnalytics: React.FC<OpenTradeAnalyticsProps> = ({
    tradeDetails,
    currentAction,
    trailingStopLoss,
    riskPerShare,
    currentCapital,
    existingTrade,
    currentPrice
}) => {
    const { t } = useTranslation();

    const currentPosition = useMemo(() =>
        calculateCurrentPosition(tradeDetails.actions),
        [tradeDetails.actions]
    );

    const initialPosition = useMemo(() => {
        const originalActions = tradeDetails.actions.filter(action =>
            action !== currentAction
        );
        return calculateCurrentPosition(originalActions);
    }, [tradeDetails.actions, currentAction]);

    const isActionValid = useMemo(() => {
        if (!currentAction) return false;
        return currentAction.shares &&
            currentAction.shares !== '' &&
            !isNaN(parseFloat(currentAction.shares)) &&
            currentAction.price &&
            currentAction.price !== '' &&
            !isNaN(parseFloat(currentAction.price));
    }, [currentAction]);

    const predictiveMetrics = useMemo(() => {
        const { shares: currentShares, avgCost } = initialPosition;
        const actionShares = isActionValid ? parseFloat(currentAction!.shares) : 0;
        const actionPrice = isActionValid ? parseFloat(currentAction!.price) : 0;
        const stopLoss = trailingStopLoss || tradeDetails.stopLossPrice;

        // Calculate total invested shares (this never decreases)
        const totalInvestedShares = existingTrade?.total_shares || 0;
        // Only count new shares if action is valid and it's an opening action
        const isOpeningAction = isActionValid && (
            (tradeDetails.direction === 'LONG' && currentAction!.type === 'BUY') ||
            (tradeDetails.direction === 'SHORT' && currentAction!.type === 'SELL')
        );
        const newInvestedShares = isOpeningAction ? actionShares : 0;
        const committedShares = totalInvestedShares + newInvestedShares;

        // Calculate remaining shares after action - only if action is valid
        const remainingShares = isActionValid ? (
            currentAction!.type === 'BUY'
                ? currentShares + actionShares
                : Math.max(0, currentShares - actionShares)
        ) : currentShares;

        // Keep the average cost fixed - it doesn't change when selling
        let newAvgCost = existingTrade?.entry_price || 0;
        if (isActionValid) {
            if (
                (tradeDetails.direction === 'LONG' && currentAction!.type === 'BUY') ||
                (tradeDetails.direction === 'SHORT' && currentAction!.type === 'SELL')
            ) {
                const totalCost = (currentShares * (existingTrade?.entry_price || 0)) + (actionShares * actionPrice);
                newAvgCost = totalCost / committedShares;
            }
        }

        // Calculate committed risk based on total invested shares
        const committedRisk = committedShares * (riskPerShare || 0);

        // Calculate projected realized PnL
        let projectedPnL = existingTrade?.realized_pnl || 0;

        // Add PnL from current action if it's a closing action and has valid price/shares
        if (isActionValid) {
            if (
                (tradeDetails.direction === 'LONG' && currentAction!.type === 'SELL') ||
                (tradeDetails.direction === 'SHORT' && currentAction!.type === 'BUY')
            ) {
                const actionPnL = actionShares * (
                    tradeDetails.direction === 'LONG'
                        ? (actionPrice - newAvgCost)
                        : (newAvgCost - actionPrice)
                );
                projectedPnL += actionPnL;
            }
        }

        // Add PnL if remaining shares hit stop loss
        const remainingSharesStopPnL = remainingShares * (
            tradeDetails.direction === 'LONG'
                ? (stopLoss - newAvgCost)
                : (newAvgCost - stopLoss)
        );
        projectedPnL += remainingSharesStopPnL;

        // console.log('PnL Components:', {
        //     existingPnL: existingTrade?.realized_pnl || 0,
        //     actionPnL: currentAction ? (projectedPnL - remainingSharesStopPnL - (existingTrade?.realized_pnl || 0)) : 0,
        //     remainingSharesStopPnL,
        //     totalProjectedPnL: projectedPnL,
        //     committedRisk,
        //     isWinning: projectedPnL > -Math.abs(committedRisk)
        // });

        // Calculate RRR as projected realized PnL divided by committed risk
        const rrr = Math.abs(committedRisk) > 0 ? projectedPnL / Math.abs(committedRisk) : 0;

        const capitalAmount = currentCapital?.data?.[0]?.capital_amount ?? 0;
        const committedHeat = capitalAmount === 0 ? 0 : (committedRisk / capitalAmount) * 100;

        // console.log('Risk Metrics calculation:', {
        //     totalInvestedShares,
        //     newInvestedShares,
        //     committedShares,
        //     riskPerShare,
        //     committedRisk,
        //     projectedPnL,
        //     actionPnL: currentAction ? (projectedPnL - (existingTrade?.realized_pnl || 0)) : 0,
        //     pnl: projectedPnL,
        //     rrr,
        //     capitalAmount,
        //     committedHeat
        // });

        return {
            totalInvestedShares,
            newInvestedShares,
            committedShares,
            committedRisk,
            projectedPnL,
            rrr,
            committedHeat,
            remainingShares,
            newAvgCost,
            currentShares,
            actionShares,
            actionPrice
        };
    }, [initialPosition, currentAction, tradeDetails.direction, existingTrade, riskPerShare, currentCapital, trailingStopLoss, currentPrice]);

    // Format values for display
    const formattedPortfolioWeight = useMemo(() => {
        if (!currentCapital?.data?.[0]?.capital_amount || currentCapital.data[0].capital_amount === 0) return 'N/A';
        const { shares: currentShares } = initialPosition;
        const actionShares = currentAction?.shares ? parseFloat(currentAction.shares) : 0;
        const totalShares = currentAction ? (
            currentAction.type === 'BUY'
                ? currentShares + actionShares
                : Math.max(0, currentShares - actionShares)
        ) : currentShares;
        const weight = (totalShares * existingTrade.entry_price) / currentCapital.data[0].capital_amount * 100;
        // console.log('Portfolio Weight calculation:', {
        //     totalShares,
        //     entryPrice: existingTrade.entry_price,
        //     currentCapital: currentCapital.data[0].capital_amount,
        //     weight
        // });
        return `${weight.toFixed(2)}%`;
    }, [currentCapital, initialPosition, currentAction, existingTrade.entry_price]);


    const formattedHeat = useMemo(() => {
        if (!currentCapital?.data?.[0]?.capital_amount || currentCapital.data[0].capital_amount === 0) return 'N/A';
        return `${predictiveMetrics.committedHeat.toFixed(2)}%`;
    }, [predictiveMetrics.committedHeat, currentCapital]);

    const formattedPositionRisk = useMemo(() => {
        if (!currentCapital?.data?.[0]?.capital_amount || currentCapital.data[0].capital_amount === 0) return 'N/A';
        const riskAmount = Math.abs(currentPrice - (trailingStopLoss || tradeDetails.stopLossPrice)) * currentPosition.shares;
        const riskPercent = (riskAmount / currentCapital.data[0].capital_amount) * 100;

        // console.log('Position Risk calculation:', {
        //     currentPrice,
        //     stopLoss: trailingStopLoss || tradeDetails.stopLossPrice,
        //     shares: currentPosition.shares,
        //     riskAmount,
        //     currentCapital: currentCapital.data[0].capital_amount,
        //     riskPercent
        // });

        return `${riskPercent.toFixed(2)}%`;
    }, [currentPrice, trailingStopLoss, tradeDetails.stopLossPrice, currentPosition.shares, currentCapital]);

    const accountRisk = useMemo(() => {
        const riskAmount = Math.abs(currentPrice - (trailingStopLoss || tradeDetails.stopLossPrice)) * currentPosition.shares;
        // console.log('Account Risk calculation:', {
        //     currentPrice,
        //     stopLoss: trailingStopLoss || tradeDetails.stopLossPrice,
        //     shares: currentPosition.shares,
        //     riskAmount
        // });
        return riskAmount;
    }, [currentPrice, trailingStopLoss, tradeDetails.stopLossPrice, currentPosition.shares]);

    const positionStats = useMemo(() => [
        {
            label: t('tradeHistory.analytics.metrics.position.size'),
            value: predictiveMetrics.remainingShares.toString(),
            description: t('tradeHistory.analytics.metrics.position.size.description')
        },
        {
            label: t('tradeHistory.analytics.metrics.position.avgCost'),
            value: formatPrice(predictiveMetrics.newAvgCost),
            description: t('tradeHistory.analytics.metrics.position.avgCost.description')
        },
        {
            label: t('tradeHistory.analytics.metrics.position.portfolioWeight'),
            value: formattedPortfolioWeight,
            description: t('tradeHistory.analytics.metrics.position.portfolioWeight.description')
        },
        {
            label: t('tradeHistory.analytics.metrics.position.trimmedPercentage'),
            value: formatPercentage(predictiveMetrics.trimmedPercentage),
            description: t('tradeHistory.analytics.metrics.position.trimmedPercentage.description')
        }
    ], [predictiveMetrics, formattedPortfolioWeight]);

    return (
        <div className="space-y-4">
            <div className="prose max-w-none">
                <h2 className="text-2xl font-semibold mb-2">{t('tradeHistory.analytics.title')}</h2>
            </div>

            <div className={`alert ${predictiveMetrics.projectedPnL > 0 ? 'bg-success/20' : 'bg-error/20'} border-300/30`}>
                <div className="flex items-center gap-4">
                    {predictiveMetrics.projectedPnL > 0 ? (
                        <ArrowUpRight className="w-8 h-8 text-success" />
                    ) : (
                        <ArrowDownRight className="w-8 h-8 text-error" />
                    )}
                    <div>
                        <div className="font-bold text-xl">
                            {predictiveMetrics.projectedPnL > 0 ? t('tradeHistory.analytics.winningTrade') : t('tradeHistory.analytics.losingTrade')}
                        </div>
                        <div className="text-sm opacity-70">
                            {t('tradeHistory.analytics.basedOnRealizedPnL')}
                        </div>
                    </div>
                </div>
            </div>

            <MetricsCard
                title={t('tradeHistory.analytics.positionStats.title')}
                metrics={positionStats}
            />

            <div className="grid grid-cols-2 gap-6">
                <div className="card bg-base-200 shadow-xl">
                    <div className="card-body p-4">
                        <h3 className="card-title text-base-content/70 text-lg mb-2">
                            <span className="flex items-center gap-2">
                                {t('tradeHistory.analytics.committedRisk.title')}
                            </span>
                        </h3>
                        <div className="stats bg-base-300 text-base-content">
                            <div className="stat">
                                <div className="stat-title">{t('tradeHistory.analytics.metrics.risk.perShare')}</div>
                                <div className={`stat-value text-lg text-error`}>
                                    {formatPrice(riskPerShare)}
                                </div>
                            </div>

                            <div className="stat">
                                <div className="stat-title">{t('tradeHistory.analytics.metrics.risk.amount')}</div>
                                <div className={`stat-value text-lg ${(currentCapital?.data?.[0]?.capital_amount && predictiveMetrics?.committedRisk > currentCapital.data[0].capital_amount * 0.01) ? 'text-error' : 'text-warning'}`}>
                                    {formatPrice(predictiveMetrics?.committedRisk)}
                                </div>
                            </div>

                            <div className="stat">
                                <div className="stat-title">{t('tradeHistory.analytics.metrics.heat')}</div>
                                <div className={`stat-value text-lg ${(predictiveMetrics?.committedHeat > 1) ? 'text-error' : 'text-warning'}`}>
                                    {formattedHeat}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="card bg-base-200 shadow-xl">
                    <div className="card-body p-4">
                        <h3 className="card-title text-base-content/70 text-lg mb-2">
                            <span className="flex items-center gap-2">
                                {t('tradeHistory.analytics.positionOutcome.title')}
                            </span>
                        </h3>
                        <div className="stats bg-base-300 text-base-content">
                            <div className="stat">
                                <div className="stat-title">{t('tradeHistory.analytics.metrics.projectedPnL')}</div>
                                <div className={`stat-value text-lg ${predictiveMetrics.projectedPnL > 0 ? 'text-success' : 'text-error'}`}>
                                    {formatPrice(predictiveMetrics.projectedPnL)}
                                </div>
                            </div>

                            <div className="stat">
                                <div className="stat-title">{t('tradeHistory.analytics.metrics.rrr')}</div>
                                <div className={`stat-value text-lg ${predictiveMetrics.rrr >= 1 ? 'text-success' : 'text-warning'}`}>
                                    {predictiveMetrics.rrr.toFixed(2)}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="card bg-base-200 shadow-xl mt-6">
                <div className="card-body p-4">
                    <h3 className="card-title text-base-content/70 text-lg mb-2">
                        <span className="flex items-center gap-2">
                            {t('tradeHistory.analytics.potentialDrawdownAnalysis.title')}
                        </span>
                    </h3>

                    {currentPosition.shares > 0 && (
                        <div className="stats bg-base-300 text-base-content">
                            <div className="stat">
                                <div className="stat-title">{t('tradeHistory.analytics.metrics.positionDrawdown')}</div>
                                <div className={`stat-value text-lg ${(Math.abs(currentPrice - (trailingStopLoss || tradeDetails.stopLossPrice)) * currentPosition.shares / currentCapital.data[0].capital_amount) > 0.02
                                    ? 'text-error'
                                    : 'text-warning'
                                    }`}>
                                    {formattedPositionRisk}
                                </div>
                                <div className="stat-desc">{t('tradeHistory.analytics.metrics.positionDrawdown.description')}</div>
                            </div>

                            <div className="stat">
                                <div className="stat-title">{t('tradeHistory.analytics.metrics.accountRisk')}</div>
                                <div className={`stat-value text-lg ${(Math.abs(currentPrice - (trailingStopLoss || tradeDetails.stopLossPrice)) * currentPosition.shares / currentCapital.data[0].capital_amount) > 0.05
                                    ? 'text-error'
                                    : (Math.abs(currentPrice - (trailingStopLoss || tradeDetails.stopLossPrice)) * currentPosition.shares / currentCapital.data[0].capital_amount) > 0.02
                                        ? 'text-error'
                                        : 'text-warning'
                                    }`}>
                                    {formatPrice(Math.abs(currentPrice - (trailingStopLoss || tradeDetails.stopLossPrice)) * currentPosition.shares)}
                                </div>
                                <div className="stat-desc">{t('tradeHistory.analytics.metrics.accountRisk.description')}</div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="text-md text-base-content/80 mt-4 px-1">
                * All calculations based on stop price of {formatPrice(trailingStopLoss || tradeDetails.stopLossPrice)}
            </div>
        </div>
    );
};

export default OpenTradeAnalytics;
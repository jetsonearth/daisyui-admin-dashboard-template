import React from 'react';
import { ASSET_TYPES, DIRECTIONS } from '../../../../../types';

interface TradeDetailsFormProps {
    tradeDetails: {
        ticker: string;
        assetType: string;
        stopLossPrice: string;
        trailingStopLoss: string;
        direction: string;
    };
    setTradeDetails: (details: any) => void;
}

export const TradeDetailsForm: React.FC<TradeDetailsFormProps> = ({
    tradeDetails,
    setTradeDetails,
}) => {
    return (
        <div className="card bg-base-200 shadow-xl">
            <div className="card-body p-6">
                <h3 className="card-title text-gray-300 mb-4">Trade Details</h3>
                <div className="grid grid-cols-5 gap-4">
                    <div>
                        <label className="label text-sm font-medium text-base-content/70">Ticker</label>
                        <input
                            type="text"
                            className="input input-bordered w-full bg-base-300 font-medium"
                            value={tradeDetails.ticker}
                            onChange={e => setTradeDetails(prev => ({ ...prev, ticker: e.target.value.toUpperCase() }))}
                        />
                    </div>
                    <div>
                        <label className="label text-sm font-medium text-base-content/70">Asset Type</label>
                        <select
                            className="select select-bordered w-full bg-base-300 font-medium"
                            value={tradeDetails.assetType}
                            onChange={e => setTradeDetails(prev => ({ ...prev, assetType: e.target.value }))}
                        >
                            <option value={ASSET_TYPES.STOCK}>Stock</option>
                            <option value={ASSET_TYPES.OPTION}>Option</option>
                            <option value={ASSET_TYPES.CRYPTO}>Crypto</option>
                            <option value={ASSET_TYPES.FOREX}>Forex</option>
                        </select>
                    </div>
                    <div>
                        <label className="label text-sm font-medium text-base-content/70">Initial SL</label>
                        <input
                            type="number"
                            step="0.01"
                            className="input input-bordered w-full bg-base-300 font-medium"
                            value={tradeDetails.stopLossPrice}
                            onChange={e => setTradeDetails(prev => ({ ...prev, stopLossPrice: e.target.value }))}
                        />
                    </div>
                    <div>
                        <label className="label text-sm font-medium text-base-content/70">Trailing SL</label>
                        <input
                            type="number"
                            step="0.01"
                            className="input input-bordered w-full bg-base-300 font-medium"
                            value={tradeDetails.trailingStopLoss}
                            onChange={e => setTradeDetails(prev => ({ ...prev, trailingStopLoss: e.target.value }))}
                        />
                    </div>
                    <div>
                        <label className="label text-sm font-medium text-base-content/70">Direction</label>
                        <button
                            className={`btn w-full font-medium ${tradeDetails.direction === 'LONG' ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-rose-500 hover:bg-rose-600'} text-white border-none`}
                            onClick={() => setTradeDetails(prev => ({
                                ...prev,
                                direction: prev.direction === 'LONG' ? 'SHORT' : 'LONG'
                            }))}
                        >
                            {tradeDetails.direction}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

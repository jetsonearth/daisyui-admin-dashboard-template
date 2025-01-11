import React from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Trade } from '../../types';

interface TradeDetailsModalProps {
  trades: Trade[];
  modalId: string;
  title: string;
}

const TradeDetailsModal: React.FC<TradeDetailsModalProps> = ({ trades, modalId, title }) => {
  return (
    <dialog id={modalId} className="modal">
      <form method="dialog" className="modal-box w-11/12 max-w-5xl">
        <h3 className="font-bold text-lg mb-4">{title}</h3>
        <div className="overflow-x-auto">
          <table className="table table-zebra w-full">
            <thead>
              <tr>
                <th>Date</th>
                <th>Ticker</th>
                <th>RRR</th>
                <th>R-Multiple</th>
                <th>Entry</th>
                <th>Exit</th>
                <th>Hold Time</th>
                <th>PnL</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {trades.map((trade) => (
                <tr key={trade.id}>
                  <td>{new Date(trade.entry_datetime).toLocaleDateString()}</td>
                  <td>{trade.ticker}</td>
                  <td className="font-mono">{trade.risk_reward_ratio?.toFixed(2)}</td>
                  <td className="font-mono">
                    {(trade.realized_pnl / (trade.initial_risk_amount || 1)).toFixed(2)}R
                  </td>
                  <td className="font-mono">${trade.entry_price}</td>
                  <td className="font-mono">${trade.exit_price}</td>
                  <td>
                    {formatDistanceToNow(new Date(trade.entry_datetime), {
                      addSuffix: false,
                    })}
                  </td>
                  <td className={`font-mono ${trade.realized_pnl >= 0 ? 'text-success' : 'text-error'}`}>
                    ${trade.realized_pnl.toFixed(2)}
                  </td>
                  <td className="max-w-xs truncate">
                    {trade.entry_notes || trade.management_notes || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="modal-action">
          <button className="btn">Close</button>
        </div>
      </form>
    </dialog>
  );
};

export default TradeDetailsModal;
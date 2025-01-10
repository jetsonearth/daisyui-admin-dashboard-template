import React from 'react';
import DateTimePicker from 'react-datepicker';
import { TradeAction } from '../../../../../../types';

interface TradeActionsTableProps {
    actions: TradeAction[];
    onActionTypeToggle: (index: number) => void;
    onActionFieldChange: (index: number, field: string, value: any) => void;
    onAddAction: (type: 'BUY' | 'SELL') => void;
    onRemoveAction: (index: number) => void;
}

export const TradeActionsTable: React.FC<TradeActionsTableProps> = ({
    actions,
    onActionTypeToggle,
    onActionFieldChange,
    onAddAction,
    onRemoveAction,
}) => {
    return (
        <div className="mt-4 pt-8"> {/* Increased top margin for separation */}
            <div className="card bg-base-200 shadow-xl"> {/* Using DaisyUI card component */}
                <div className="card-body p-6">
                    <h3 className="card-title text-gray-300 mb-4">Manage Positions</h3>
                    {/* Added max height and overflow for scrolling */}
                    <div className="max-h-[500px] overflow-y-auto overflow-x-auto rounded-lg bg-base-100 p-4">
                        <table className="table w-full">
                            <thead className="sticky top-0 bg-base-100 z-10"> {/* Make header sticky */}
                                <tr>
                                    <th>Type</th>
                                    <th>Date/Time</th>
                                    <th>Shares</th>
                                    <th>Price</th>
                                </tr>
                            </thead>
                            <tbody>
                                {actions.map((action, index) => (
                                    <tr key={index}>
                                        <td className="relative">
                                            <button
                                                className={`btn btn-sm ${action.type === 'BUY' ? 'btn-success' : 'btn-error'}`}
                                                onClick={() => onActionTypeToggle(index)}
                                            >
                                                {action.type}
                                            </button>
                                        </td>
                                        <td className="relative" style={{ minWidth: '280px' }}>
                                            <DateTimePicker
                                                value={action.date}
                                                onChange={(date) => onActionFieldChange(index, 'date', date)}
                                            />
                                        </td>
                                        <td>
                                            <input
                                                type="number"
                                                name="shares"
                                                value={action.shares}
                                                onChange={(e) => onActionFieldChange(index, 'shares', parseFloat(e.target.value))}
                                                className="input input-bordered input-sm w-full max-w-xs bg-base-200"
                                            />
                                        </td>
                                        <td>
                                            <input
                                                type="number"
                                                name="price"
                                                value={action.price}
                                                onChange={(e) => onActionFieldChange(index, 'price', parseFloat(e.target.value))}
                                                className="input input-bordered input-sm w-full max-w-xs bg-base-200"
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="flex justify-center items-center gap-2 mt-4">
                        <button
                            className="btn btn-sm bg-emerald-500 hover:bg-emerald-800 text-white border-none"
                            onClick={() => onAddAction('BUY')}
                        >
                            Buy
                        </button>
                        <button
                            className="btn btn-sm bg-rose-500 hover:bg-rose-800 text-white border-none"
                            onClick={() => onAddAction('SELL')}
                        >
                            Sell
                        </button>
                        {actions.length > 0 && (
                            <button
                                className="btn btn-sm btn-warning"
                                onClick={() => onRemoveAction(actions.length - 1)}
                            >
                                Delete Action
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

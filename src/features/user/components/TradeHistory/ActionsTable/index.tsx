import React from 'react';
import DateTimePicker from 'react-datepicker';

interface Action {
    type: string;
    date: Date;
    shares: number;
    price: number;
}

interface ActionsTableProps {
    actions: Action[];
    onActionChange: (index: number, field: string, value: any) => void;
    toggleActionType: (index: number) => void;
}

export const ActionsTable: React.FC<ActionsTableProps> = ({
    actions,
    onActionChange,
    toggleActionType,
}) => {
    return (
        <div className="max-h-[500px] overflow-y-auto overflow-x-auto rounded-lg bg-base-100 p-4">
            <table className="table w-full">
                <thead className="sticky top-0 bg-base-100 z-10">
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
                                    onClick={() => toggleActionType(index)}
                                >
                                    {action.type}
                                </button>
                            </td>
                            <td className="relative" style={{ minWidth: '280px' }}>
                                <DateTimePicker
                                    value={action.date}
                                    onChange={(date) => onActionChange(index, 'date', date)}
                                />
                            </td>
                            <td>
                                <input
                                    type="number"
                                    name="shares"
                                    value={action.shares}
                                    onChange={(e) => onActionChange(index, 'shares', parseFloat(e.target.value))}
                                    className="input input-bordered input-sm w-full max-w-xs bg-base-200"
                                />
                            </td>
                            <td>
                                <input
                                    type="number"
                                    name="price"
                                    value={action.price}
                                    onChange={(e) => onActionChange(index, 'price', parseFloat(e.target.value))}
                                    className="input input-bordered input-sm w-full max-w-xs bg-base-200"
                                />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

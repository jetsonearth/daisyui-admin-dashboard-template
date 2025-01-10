import React from 'react';
import { format } from 'date-fns';

interface DateTimePickerProps {
    value: Date;
    onChange: (date: Date) => void;
}

const DateTimePicker: React.FC<DateTimePickerProps> = ({ value, onChange }) => {
    const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newDate = new Date(e.target.value + 'T' + format(value, 'HH:mm'));
        onChange(newDate);
    };

    const handleTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newDate = new Date(format(value, 'yyyy-MM-dd') + 'T' + e.target.value);
        onChange(newDate);
    };

    return (
        <div className="flex gap-2">
            <input
                type="date"
                value={format(value, 'yyyy-MM-dd')}
                onChange={handleDateChange}
                className="input input-bordered input-sm bg-base-200 w-40"
            />
            <input
                type="time"
                value={format(value, 'HH:mm')}
                onChange={handleTimeChange}
                className="input input-bordered input-sm bg-base-200 w-32"
            />
        </div>
    );
};

export default DateTimePicker;
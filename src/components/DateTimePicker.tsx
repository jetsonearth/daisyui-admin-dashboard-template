import React from 'react';
import { format } from 'date-fns';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';

interface DateTimePickerProps {
    value: Date;
    onChange: (date: Date) => void;
}

const DateTimePicker: React.FC<DateTimePickerProps> = ({ value, onChange }) => {
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        try {
            const newValue = e.target.value;
            const parsedDate = dayjs(newValue);
            
            if (!parsedDate.isValid()) {
                toast.error('Invalid date/time format');
                return;
            }
            
            const newDate = new Date(newValue);
            onChange(newDate);
        } catch (error) {
            toast.error('Invalid date/time format');
        }
    };

    return (
        <div className="flex gap-2">
            <input
                type="datetime-local"
                value={format(value, 'yyyy-MM-ddTHH:mm')}
                onChange={handleChange}
                className="input input-bordered input-sm bg-base-200 w-40"
            />
        </div>
    );
};

export default DateTimePicker;
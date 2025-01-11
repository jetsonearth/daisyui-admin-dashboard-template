import React from 'react';

interface NotesSectionProps {
    title: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
}

export const NotesSection: React.FC<NotesSectionProps> = ({
    title,
    value,
    onChange,
    placeholder
}) => {
    return (
        <div className="mb-4">
            <h3 className="text-lg font-semibold mb-2">{title}</h3>
            <textarea
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                className="w-full px-3 py-2 border rounded resize-vertical"
                rows={4}
            />
        </div>
    );
};

import React, { useCallback } from 'react';

interface NotesSectionProps {
    title: string;
    value: string;
    onChange: (value: string) => void;
    onSave: () => void;
}

export const NotesSection = React.memo(({ 
    title, 
    value, 
    onChange, 
    onSave 
}: NotesSectionProps) => {
    const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
        onChange(e.target.value);
    }, [onChange]);

    return (
        <div className="space-y-2">
            <div className="flex justify-between items-center">
                <h3 className="text-base font-medium text-gray-300">{title}</h3>
                <button 
                    onClick={onSave}
                    className="btn btn-sm btn-primary"
                >
                    Save Notes
                </button>
            </div>
            <textarea
                className="textarea textarea-bordered w-full h-80 bg-base-200/50"
                value={value}
                onChange={handleChange}
                placeholder={`Enter ${title.toLowerCase()}...`}
            />
        </div>
    );
}, (prevProps, nextProps) => {
    return prevProps.value === nextProps.value && 
           prevProps.title === nextProps.title;
});

NotesSection.displayName = 'NotesSection';

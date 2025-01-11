import { useState } from 'react';

export const useNotesState = (existingTrade?: any) => {
    const [entryNotes, setEntryNotes] = useState(existingTrade?.entry_notes || '');
    const [managementNotes, setManagementNotes] = useState(existingTrade?.management_notes || '');
    const [contextNotes, setContextNotes] = useState(existingTrade?.context_notes || '');
    const [mistakeNotes, setMistakeNotes] = useState(existingTrade?.mistake_notes || '');
    const [strengthNotes, setStrengthNotes] = useState(existingTrade?.strength_notes || '');
    const [notes, setNotes] = useState(existingTrade?.notes || '');
    const [mistakes, setMistakes] = useState(existingTrade?.mistakes || '');

    return {
        entryNotes,
        setEntryNotes,
        managementNotes,
        setManagementNotes,
        contextNotes,
        setContextNotes,
        mistakeNotes,
        setMistakeNotes,
        strengthNotes,
        setStrengthNotes,
        notes,
        setNotes,
        mistakes,
        setMistakes
    };
};

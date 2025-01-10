import { useState, useEffect } from 'react';
import { supabase } from '../../../../../../config/supabaseClient';
import { toast } from 'react-toastify';
import { TagCategory, TagsState, NotesState, DEFAULT_TAGS } from './types';

const initialTagsState = Object.entries(DEFAULT_TAGS).reduce((acc, [category, tags]) => ({
    ...acc,
    [category]: {
        available: tags,
        selected: [],
        new: ''
    }
}), {} as TagsState);

const initialNotesState: NotesState = {
    entry: '',
    management: '',
    context: '',
    mistake: '',
    strength: ''
};

export const useTradeNotes = (existingTrade?: any) => {
    const [tags, setTags] = useState<TagsState>(initialTagsState);
    const [notes, setNotes] = useState<NotesState>(initialNotesState);

    // Load user's custom tags from user_settings
    useEffect(() => {
        const loadUserTags = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) return;

                const { data: userSettings, error } = await supabase
                    .from('user_settings')
                    .select('entry_tags, market_context_tags, management_tags, mistake_tags, strength_tags')
                    .eq('user_id', user.id)
                    .single();

                if (error) throw error;

                if (userSettings) {
                    setTags(prev => ({
                        ...prev,
                        entry: { ...prev.entry, available: [...new Set([...prev.entry.available, ...(userSettings.entry_tags || [])])] },
                        market: { ...prev.market, available: [...new Set([...prev.market.available, ...(userSettings.market_context_tags || [])])] },
                        management: { ...prev.management, available: [...new Set([...prev.management.available, ...(userSettings.management_tags || [])])] },
                        mistake: { ...prev.mistake, available: [...new Set([...prev.mistake.available, ...(userSettings.mistake_tags || [])])] },
                        strength: { ...prev.strength, available: [...new Set([...prev.strength.available, ...(userSettings.strength_tags || [])])] }
                    }));
                }
            } catch (error) {
                console.error('Error loading user tags:', error);
                toast.error('Failed to load custom tags');
            }
        };

        loadUserTags();
    }, []);

    // Load existing trade data
    useEffect(() => {
        if (existingTrade) {
            setTags(prev => ({
                ...prev,
                entry: { ...prev.entry, selected: existingTrade.applied_entry_tags || [] },
                market: { ...prev.market, selected: existingTrade.applied_market_context_tags || [] },
                management: { ...prev.management, selected: existingTrade.applied_management_tags || [] },
                mistake: { ...prev.mistake, selected: existingTrade.applied_mistake_tags || [] },
                strength: { ...prev.strength, selected: existingTrade.applied_strength_tags || [] }
            }));

            setNotes({
                entry: existingTrade.entry_notes || '',
                management: existingTrade.management_notes || '',
                context: existingTrade.context_notes || '',
                mistake: existingTrade.mistake_notes || '',
                strength: existingTrade.strength_notes || ''
            });
        }
    }, [existingTrade]);

    const toggleTag = (category: TagCategory, tag: string) => {
        setTags(prev => ({
            ...prev,
            [category]: {
                ...prev[category],
                selected: prev[category].selected.includes(tag)
                    ? prev[category].selected.filter(t => t !== tag)
                    : [...prev[category].selected, tag]
            }
        }));
    };

    const addCustomTag = async (category: TagCategory, tag: string) => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const columnName = `${category}_tags`;
            const { data: userSettings, error } = await supabase
                .from('user_settings')
                .select('*')
                .eq('user_id', user.id)
                .single();

            if (error) throw error;

            const updatedTags = [...(userSettings[columnName] || []), tag];
            const { error: updateError } = await supabase
                .from('user_settings')
                .update({ [columnName]: updatedTags })
                .eq('user_id', user.id);

            if (updateError) throw updateError;

            setTags(prev => ({
                ...prev,
                [category]: {
                    ...prev[category],
                    available: [...prev[category].available, tag],
                    new: ''
                }
            }));

            toast.success('New tag added successfully');
        } catch (error) {
            console.error('Error adding custom tag:', error);
            toast.error('Failed to add new tag');
        }
    };

    const updateNote = (category: TagCategory, note: string) => {
        setNotes(prev => ({
            ...prev,
            [category]: note
        }));
    };

    const removeTag = (category: TagCategory, tag: string) => {
        setTags(prev => ({
            ...prev,
            [category]: {
                ...prev[category],
                selected: prev[category].selected.filter(t => t !== tag)
            }
        }));
    };

    const setNewTag = (category: TagCategory, value: string) => 
        setTags(prev => ({
            ...prev,
            [category]: { ...prev[category], new: value }
        }));

    return {
        tags,
        setTags,
        notes,
        setNotes,
        toggleTag,
        addCustomTag,
        updateNote,
        removeTag,
        setNewTag
    };
};

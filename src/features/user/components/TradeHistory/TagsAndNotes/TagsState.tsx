import { useState, useEffect } from 'react';
import { supabase } from '../../../../../config/supabaseClient';
import { toast } from 'react-toastify';

export type TagCategory = 'entry' | 'market' | 'management' | 'mistake' | 'strength';

export const useTagsState = (existingTrade?: any) => {
    // Default tags states
    const [entryTags, setEntryTags] = useState<string[]>([
        'Inside Bar', 'Upside Reversal', 'Three Weeks Tight', 'High Tight Flag',
        'HVE', 'Above Average Volume', 'Volume Climax',
        'Strong RS', 'Breaking Out', 'Tight Price Action', 'Low Volume Pullback',
        'Above EMA8', 'Above EMA21', 'EMA8 Cross EMA21',
        'Higher Lows', 'Higher Highs', 'Base Breakout'
    ]);

    const [marketContextTags, setMarketContextTags] = useState<string[]>([
        'QQQ > EMA8', 'QQQ > EMA21', 'QQQ EMA8 > EMA21',
        'SPY > EMA8', 'SPY > EMA21', 'SPY EMA8 > EMA21',
        'IBD Market Uptrend', 'Distribution Day', 'Follow-through Day',
        'Sector Leading', 'Sector Lagging', 'Growth Strong',
        'Market High Volume', 'Market Low Volume', 'Rotation Day'
    ]);

    const [managementTags, setManagementTags] = useState<string[]>([
        'Starter Position', 'Full Position', 'Scaled In Lower',
        'Trimmed 2R', 'Trimmed 3R', 'Trimmed 5R', 'Partial at Target',
        'Moved Stop to Entry', 'Trailed with EMA8', 'Trailed with EMA21',
        'Stopped Out', 'Mental Stop Hit', 'Technical Exit',
        'Added on Strength', 'Added on Pullback', 'Reduced Size'
    ]);

    const [mistakeTags, setMistakeTags] = useState<string[]>([
        'Late Entry', 'Chased Entry', 'Poor Location', 'No Setup',
        'Ignored Stop', 'Moved Stop Wrong', 'Position Too Large',
        'FOMO', 'Revenge Trade', 'Overconfident', 'Rushed Entry',
        'Missed Market Context', 'Ignored Weakness', 'Poor Planning'
    ]);

    const [strengthTags, setStrengthTags] = useState<string[]>([
        'Perfect Entry', 'Great Location', 'Patient Entry',
        'Perfect Stop', 'Great Scale In', 'Excellent Sizing',
        'Stayed Calm', 'Followed Plan', 'Good Patience',
        'Read Price Action', 'Caught Movement', 'Timed Market Well'
    ]);

    // New tag input states
    const [newEntryTag, setNewEntryTag] = useState('');
    const [newMarketTag, setNewMarketTag] = useState('');
    const [newManagementTag, setNewManagementTag] = useState('');
    const [newMistakeTag, setNewMistakeTag] = useState('');
    const [newStrengthTag, setNewStrengthTag] = useState('');

    // Selected tags state
    const [selectedEntryTags, setSelectedEntryTags] = useState<string[]>([]);
    const [selectedMarketTags, setSelectedMarketTags] = useState<string[]>([]);
    const [selectedManagementTags, setSelectedManagementTags] = useState<string[]>([]);
    const [selectedMistakeTags, setSelectedMistakeTags] = useState<string[]>([]);
    const [selectedStrengthTags, setSelectedStrengthTags] = useState<string[]>([]);

    const removeTag = (tag: string, category: TagCategory) => {
        const setters = {
            entry: setSelectedEntryTags,
            market: setSelectedMarketTags,
            management: setSelectedManagementTags,
            mistake: setSelectedMistakeTags,
            strength: setSelectedStrengthTags
        };
        setters[category](prev => prev.filter(t => t !== tag));
    };

    const toggleTag = (tag: string, category: TagCategory) => {
        const setters = {
            entry: setSelectedEntryTags,
            market: setSelectedMarketTags,
            management: setSelectedManagementTags,
            mistake: setSelectedMistakeTags,
            strength: setSelectedStrengthTags
        };

        const currentTags = {
            entry: selectedEntryTags || [],
            market: selectedMarketTags || [],
            management: selectedManagementTags || [],
            mistake: selectedMistakeTags || [],
            strength: selectedStrengthTags || []
        };

        setters[category](
            currentTags[category].includes(tag)
                ? currentTags[category].filter(t => t !== tag)
                : [...currentTags[category], tag]
        );
    };

    const isTagSelected = (tag: string, category: TagCategory): boolean => {
        const selectedTags = {
            entry: selectedEntryTags || [],
            market: selectedMarketTags || [],
            management: selectedManagementTags || [],
            mistake: selectedMistakeTags || [],
            strength: selectedStrengthTags || []
        };
        return selectedTags[category]?.includes(tag) || false;
    };

    const getSelectedTags = (category: TagCategory): string[] => {
        const selectedTags = {
            entry: selectedEntryTags,
            market: selectedMarketTags,
            management: selectedManagementTags,
            mistake: selectedMistakeTags,
            strength: selectedStrengthTags
        };
        return selectedTags[category];
    };

    const addCustomTag = async (tag: string, category: TagCategory) => {
        if (!tag.trim()) return;
        
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data: currentSettings, error: fetchError } = await supabase
                .from('user_settings')
                .select('*')
                .eq('user_id', user.id)
                .single();

            if (fetchError) throw fetchError;

            const columnName = `${category}_tags`;
            const updatedTags = [...(currentSettings[columnName] || []), tag];

            const { error: updateError } = await supabase
                .from('user_settings')
                .update({ [columnName]: updatedTags })
                .eq('user_id', user.id);

            if (updateError) throw updateError;

            const setters = {
                entry: setEntryTags,
                market: setMarketContextTags,
                management: setManagementTags,
                mistake: setMistakeTags,
                strength: setStrengthTags
            };
            setters[category](prev => [...prev, tag]);

            // Also add it to selected tags
            const selectedSetters = {
                entry: setSelectedEntryTags,
                market: setSelectedMarketTags,
                management: setSelectedManagementTags,
                mistake: setSelectedMistakeTags,
                strength: setSelectedStrengthTags
            };
            selectedSetters[category](prev => [...(prev || []), tag]);

            toast.success('New tag added successfully');
        } catch (error) {
            console.error('Error adding custom tag:', error);
            toast.error('Failed to add new tag');
        }
    };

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
                    setEntryTags(prev => [...new Set([...prev, ...(userSettings.entry_tags || [])])]);
                    setMarketContextTags(prev => [...new Set([...prev, ...(userSettings.market_context_tags || [])])]);
                    setManagementTags(prev => [...new Set([...prev, ...(userSettings.management_tags || [])])]);
                    setMistakeTags(prev => [...new Set([...prev, ...(userSettings.mistake_tags || [])])]);
                    setStrengthTags(prev => [...new Set([...prev, ...(userSettings.strength_tags || [])])]);
                }
            } catch (error) {
                console.error('Error loading user tags:', error);
                toast.error('Failed to load custom tags');
            }
        };

        loadUserTags();
    }, []);

    // Load existing trade tags if editing
    useEffect(() => {
        if (existingTrade) {
            setSelectedEntryTags(existingTrade.applied_entry_tags || []);
            setSelectedMarketTags(existingTrade.applied_market_context_tags || []);
            setSelectedManagementTags(existingTrade.applied_management_tags || []);
            setSelectedMistakeTags(existingTrade.applied_mistake_tags || []);
            setSelectedStrengthTags(existingTrade.applied_strength_tags || []);
        }
    }, [existingTrade]);

    return {
        // Tag lists
        entryTags,
        marketContextTags,
        managementTags,
        mistakeTags,
        strengthTags,

        // New tag inputs
        newEntryTag,
        setNewEntryTag,
        newMarketTag,
        setNewMarketTag,
        newManagementTag,
        setNewManagementTag,
        newMistakeTag,
        setNewMistakeTag,
        newStrengthTag,
        setNewStrengthTag,

        // Selected tags
        selectedEntryTags,
        selectedMarketTags,
        selectedManagementTags,
        selectedMistakeTags,
        selectedStrengthTags,

        // Functions
        removeTag,
        toggleTag,
        isTagSelected,
        getSelectedTags,
        addCustomTag
    };
};

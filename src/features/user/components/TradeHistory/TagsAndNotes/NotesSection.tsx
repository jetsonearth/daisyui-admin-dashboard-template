import React from 'react';

interface NotesSectionProps {
    title: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    category?: 'entry' | 'market' | 'management' | 'mistake' | 'strength';
    onSave?: () => void;
}

export const NotesSection: React.FC<NotesSectionProps> = ({
    title,
    value,
    onChange,
    placeholder,
    category,
    onSave
}) => {
    // Helper function to get category-specific guidance
    const getGuidance = () => {
        switch (category) {
            case 'entry':
                return [
                    '• Document your pre-trade analysis and setup pattern',
                    '• Note market structure and key levels used',
                    '• Record your risk:reward calculation',
                    '• What timeframes did you analyze?',
                    '• How did you validate your entry?',
                    '• What made this a high-probability setup?'
                ].join('\\n');
            case 'market':
                return [
                    '• What was the overall market trend/sentiment?',
                    '• Note any significant news or events',
                    '• Document sector and industry performance',
                    '• Consider multiple timeframe analysis',
                    '• Were there key support/resistance levels?',
                    '• How did correlating assets behave?'
                ].join('\\n');
            case 'management':
                return [
                    '• How did you manage position size and risk?',
                    '• Document each adjustment with reasoning',
                    '• What was your exit strategy?',
                    '• Did you scale in/out? Why?',
                    '• How did you handle adverse movements?',
                    '• Track your emotional state during trade'
                ].join('\\n');
            case 'mistake':
                return [
                    '• Identify specific errors made',
                    '• Were there trading plan violations?',
                    '• Note any emotional trading decisions',
                    '• What warning signs did you miss?',
                    '• How could you have managed risk better?',
                    '• What would you do differently next time?'
                ].join('\\n');
            case 'strength':
                return [
                    '• What specific decisions worked well?',
                    '• How did you manage emotions effectively?',
                    '• Which analysis aspects were accurate?',
                    '• What parts of your plan worked best?',
                    '• Note any good risk management decisions',
                    '• How can you repeat this success?'
                ].join('\\n');
            default:
                return '';
        }
    };

    return (
        <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                    <h3 className="text-lg font-semibold text-base-content/80">{title}</h3>
                    <div className="tooltip tooltip-right" data-tip={getGuidance()}>
                        <button className="btn btn-xs btn-ghost normal-case text-base-content/70 hover:text-primary">
                            Don't know what to write about? 💡
                        </button>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <div className="text-sm text-base-content/70">
                        {value.length} characters
                    </div>
                    {onSave && (
                        <button 
                            onClick={onSave}
                            className="btn btn-sm btn-primary btn-outline gap-2"
                        >
                            <span className="text-lg">💾</span>
                            Save Notes
                        </button>
                    )}
                </div>
            </div>

            <textarea
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                className="textarea textarea-bordered w-full h-72 focus:textarea-primary focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-200"
            />
        </div>
    );
};

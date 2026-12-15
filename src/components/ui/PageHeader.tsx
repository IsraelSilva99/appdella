import React from 'react';
import AnimatedLucideIcon from './AnimatedIcon';

interface PageHeaderProps {
    title: string;
    subtitle?: string;
    action?: {
        label: string;
        onClick: () => void;
        icon?: React.ElementType;
        disabled?: boolean;
        loading?: boolean;
        variant?: 'primary' | 'secondary' | 'outline';
    };
    extraActions?: React.ReactNode;
    children?: React.ReactNode;
}

export default function PageHeader({ title, subtitle, action, extraActions, children }: PageHeaderProps) {
    const Icon = action?.icon;

    const getButtonClass = (variant: string = 'primary') => {
        const base = "flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold transition-all duration-200 min-h-[42px] disabled:opacity-60 disabled:cursor-not-allowed text-xs sm:text-sm active:scale-98 shadow-sm";
        if (variant === 'secondary') {
            return `${base} bg-[var(--ad-text)] text-white hover:bg-[#38312D] shadow-xs`;
        }
        if (variant === 'outline') {
            return `${base} bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text)] hover:bg-[var(--ad-surface-alt)] hover:border-[var(--ad-border-subtle)]`;
        }
        return `${base} bg-[var(--ad-primary)] text-white hover:bg-[var(--ad-primary-hover)] shadow-xs`;
    };

    return (
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-2">
            <div className="flex-1 min-w-0">
                <h2 className="text-xl sm:text-2xl font-bold text-[var(--ad-text)] tracking-tight leading-tight">
                    {title}
                </h2>
                {subtitle && (
                    <p className="text-xs sm:text-sm text-[var(--ad-text-secondary)] mt-1 leading-relaxed max-w-2xl font-normal">
                        {subtitle}
                    </p>
                )}
                {children}
            </div>
            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                {extraActions}
                {action && (
                    <button
                        onClick={action.onClick}
                        disabled={action.disabled || action.loading}
                        className={`${getButtonClass(action.variant)} w-full sm:w-auto`}
                    >
                        {Icon && (
                            <AnimatedLucideIcon icon={Icon as any} animation="bounce" size={17} />
                        )}
                        <span>{action.loading ? 'Processando...' : action.label}</span>
                    </button>
                )}
            </div>
        </div>
    );
}

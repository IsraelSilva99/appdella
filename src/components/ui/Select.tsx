import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface Option {
    value: string | number;
    label: string;
    disabled?: boolean;
}

interface SelectProps {
    options: Option[];
    value: string | number;
    onChange: (value: any) => void;
    placeholder?: string;
    className?: string;
    label?: string;
    required?: boolean;
}

export default function Select({ options, value, onChange, placeholder = 'Selecione...', className, label, required }: SelectProps) {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const selectedOption = options.find(opt => opt.value === value);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div className={cn("relative w-full", className)} ref={containerRef}>
            {label && (
                <label className="block text-sm font-semibold text-gray-700 mb-1.5 ml-1">
                    {label} {required && <span className="text-rose-500">*</span>}
                </label>
            )}

            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={cn(
                    "w-full flex items-center justify-between px-4 py-3 bg-white border-2 rounded-2xl transition-all duration-200 outline-none",
                    isOpen ? "border-rose-400 ring-4 ring-rose-50" : "border-gray-100 hover:border-gray-200"
                )}
            >
                <span className={cn("truncate font-medium", !selectedOption ? "text-gray-400" : "text-gray-900")}>
                    {selectedOption ? selectedOption.label : placeholder}
                </span>
                <ChevronDown size={18} className={cn("text-gray-400 transition-transform duration-300", isOpen && "rotate-180 text-rose-500")} />
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                        className="absolute z-50 w-full mt-2 bg-white border border-gray-100 rounded-2xl shadow-xl shadow-gray-200/50 overflow-hidden"
                    >
                        <div className="max-h-60 overflow-y-auto custom-scrollbar p-1.5">
                            {options.length === 0 ? (
                                <div className="py-2 px-4 text-sm text-gray-400 text-center">Nenhuma opção encontrada</div>
                            ) : (
                                options.map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        disabled={option.disabled}
                                        onClick={() => {
                                            if (option.disabled) return;
                                            onChange(option.value);
                                            setIsOpen(false);
                                        }}
                                        className={cn(
                                            "w-full flex items-center justify-between px-4 py-2.5 rounded-xl text-sm font-medium transition-colors text-left",
                                            option.disabled
                                                ? "bg-gray-50 text-gray-400 cursor-default"
                                                : option.value === value
                                                    ? "bg-rose-50 text-rose-600"
                                                    : "text-gray-700 hover:bg-gray-50"
                                        )}
                                    >
                                        <span className="truncate">{option.label}</span>
                                        {option.value === value && <Check size={16} className="shrink-0" />}
                                    </button>
                                ))
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { format, addMonths, subMonths, startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, isSameDay, isSameMonth, parseISO, isBefore, startOfDay, getDay, isValid } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { motion, AnimatePresence } from 'framer-motion';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface DatePickerProps {
    value: string;
    onChange: (value: string) => void;
    label?: string;
    required?: boolean;
    minDate?: string;
    className?: string;
    placeholder?: string;
}

export default function DatePicker({ value, onChange, label, required, minDate, className, placeholder = 'Selecione uma data...' }: DatePickerProps) {
    const [isOpen, setIsOpen] = useState(false);
    const getValidDate = (val: string) => {
        if (!val) return null;
        const parsed = parseISO(val);
        return isValid(parsed) ? parsed : null;
    };

    const [currentMonth, setCurrentMonth] = useState(() => {
        const initial = getValidDate(value);
        return initial || new Date();
    });
    const containerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({ top: 0, left: 0, width: 300 });

    const selectedDate = getValidDate(value);

    const updatePosition = useCallback(() => {
        if (!triggerRef.current) return;
        const rect = triggerRef.current.getBoundingClientRect();
        const popoverWidth = Math.min(320, window.innerWidth - 24);
        const popoverHeight = 365;
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;

        let top = rect.bottom + 8;
        if (spaceBelow < popoverHeight && spaceAbove > spaceBelow) {
            top = Math.max(12, rect.top - popoverHeight - 8);
        } else if (top + popoverHeight > window.innerHeight - 12) {
            top = Math.max(12, window.innerHeight - popoverHeight - 12);
        }

        let left = rect.right - popoverWidth;
        if (left < 12) left = Math.max(12, rect.left);
        if (left + popoverWidth > window.innerWidth - 12) {
            left = Math.max(12, window.innerWidth - popoverWidth - 12);
        }

        setCoords({ top, left, width: popoverWidth });
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        updatePosition();

        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            if (
                containerRef.current && !containerRef.current.contains(target) &&
                (!popoverRef.current || !popoverRef.current.contains(target))
            ) {
                setIsOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setIsOpen(false);
        };
        const handleReposition = () => updatePosition();

        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('resize', handleReposition);
        window.addEventListener('scroll', handleReposition, true);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('resize', handleReposition);
            window.removeEventListener('scroll', handleReposition, true);
        };
    }, [isOpen, updatePosition]);

    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 0 });
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 0 });

    const calendarDays: Date[] = [];
    let day = startDate;
    while (day <= endDate) {
        calendarDays.push(day);
        day = addDays(day, 1);
    }

    const handleDateSelect = (date: Date) => {
        const isMinDate = minDate ? isBefore(startOfDay(date), startOfDay(parseISO(minDate))) : false;
        if (isMinDate) return;

        onChange(format(date, 'yyyy-MM-dd'));
        setIsOpen(false);
    };

    return (
        <div className={cn("relative w-full", className)} ref={containerRef}>
            {label && (
                <label className="block text-sm font-semibold text-gray-700 mb-1.5 ml-1">
                    {label} {required && <span className="text-rose-500">*</span>}
                </label>
            )}

            <button
                ref={triggerRef}
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={cn(
                    "w-full flex items-center justify-between px-4 py-3 bg-white border-2 rounded-2xl transition-all duration-200 outline-none text-left",
                    isOpen ? "border-rose-400 ring-4 ring-rose-50" : "border-gray-100 hover:border-gray-200"
                )}
            >
                <span className={cn("truncate font-medium", !selectedDate ? "text-gray-400" : "text-gray-900")}>
                    {selectedDate ? format(selectedDate, "dd 'de' MMMM 'de' yyyy", { locale: ptBR }) : placeholder}
                </span>
                <CalendarIcon size={18} className={cn("text-gray-400 transition-colors", isOpen && "text-rose-500")} />
            </button>

            {typeof document !== 'undefined' && createPortal(
                <AnimatePresence>
                    {isOpen && (
                        <motion.div
                            ref={popoverRef}
                            initial={{ opacity: 0, y: 6, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 6, scale: 0.97 }}
                            transition={{ duration: 0.16, ease: "easeOut" }}
                            style={{ position: 'fixed', top: coords.top, left: coords.left, width: coords.width }}
                            className="z-[9999] bg-white border border-gray-200 rounded-3xl shadow-2xl shadow-gray-900/15 p-4 max-h-[calc(100vh-24px)] overflow-y-auto"
                        >
                        {/* Header */}
                        <div className="flex items-center justify-between mb-4">
                            <h4 className="font-bold text-gray-900 capitalize px-2">
                                {format(currentMonth, "MMMM 'de' yyyy", { locale: ptBR })}
                            </h4>
                            <div className="flex gap-1">
                                <button
                                    type="button"
                                    onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                                    className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                >
                                    <ChevronLeft size={18} className="text-gray-600" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                                    className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                                >
                                    <ChevronRight size={18} className="text-gray-600" />
                                </button>
                            </div>
                        </div>

                        {/* Weekdays */}
                        <div className="grid grid-cols-7 mb-2">
                            {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
                                <div key={i} className="text-center text-[10px] font-bold text-gray-400 uppercase">
                                    {d}
                                </div>
                            ))}
                        </div>

                        {/* Days Grid */}
                        <div className="grid grid-cols-7 gap-1">
                            {calendarDays.map((day, i) => {
                                const isSelected = selectedDate ? isSameDay(day, selectedDate) : false;
                                const isToday = isSameDay(day, new Date());
                                const isCurrentMonth = isSameMonth(day, monthStart);
                                const isPast = minDate ? isBefore(startOfDay(day), startOfDay(parseISO(minDate))) : false;

                                return (
                                    <button
                                        key={i}
                                        type="button"
                                        onClick={() => handleDateSelect(day)}
                                        disabled={isPast || !isCurrentMonth}
                                        className={cn(
                                            "h-9 w-9 sm:h-10 sm:w-10 rounded-xl flex items-center justify-center text-xs font-semibold transition-all relative",
                                            !isCurrentMonth && "text-gray-200 pointer-events-none",
                                            isCurrentMonth && !isSelected && !isPast && "text-gray-700 hover:bg-rose-50 hover:text-rose-600",
                                            isPast && "text-gray-200 cursor-not-allowed",
                                            isSelected && "bg-rose-500 text-white shadow-lg shadow-rose-200",
                                            isToday && !isSelected && "border border-rose-200 text-rose-500"
                                        )}
                                    >
                                        {format(day, 'd')}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Footer / Today button */}
                        <div className="mt-4 pt-3 border-t border-gray-50 flex justify-between items-center px-1">
                            <button
                                type="button"
                                onClick={() => handleDateSelect(new Date())}
                                className="text-xs font-bold text-rose-500 hover:text-rose-600 transition-colors"
                            >
                                Ir para hoje
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsOpen(false)}
                                className="text-xs font-bold text-gray-400 hover:text-gray-600 transition-colors flex items-center gap-1"
                            >
                                Fechar <X size={12} />
                            </button>
                        </div>
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body
            )}
        </div>
    );
}

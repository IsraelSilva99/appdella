export const formatCurrency = (value: number, hideValues?: boolean) => {
    if (hideValues) return 'R$ ***';
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL'
    }).format(value);
};

export const formatDate = (dateString: any, formatStr: string = 'dd/MM/yyyy') => {
    if (!dateString) return '-';
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return '-';

        // Usando Intl nativo para garantir o fuso de São Paulo sem depender de libs externas
        const formatter = new Intl.DateTimeFormat('pt-BR', {
            timeZone: 'America/Sao_Paulo',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        });

        const parts = formatter.formatToParts(date);
        const map: any = {};
        parts.forEach(p => map[p.type] = p.value);

        if (formatStr === 'dd/MM/yyyy HH:mm') {
            return `${map.day}/${map.month}/${map.year} ${map.hour}:${map.minute}`;
        }
        if (formatStr === 'HH:mm') {
            return `${map.hour}:${map.minute}`;
        }
        if (formatStr === 'd de MMM às HH:mm') {
            const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
            return `${map.day} de ${months[parseInt(map.month) - 1]} às ${map.hour}:${map.minute}`;
        }
        if (formatStr === 'd de MMMM de yyyy às HH:mm') {
            const months = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
            return `${map.day} de ${months[parseInt(map.month) - 1]} de ${map.year} às ${map.hour}:${map.minute}`;
        }
        return `${map.day}/${map.month}/${map.year}`;
    } catch (e) {
        return '-';
    }
};

export const formatQuantity = (value: any) => {
    const num = Number(value);
    if (isNaN(num)) return value;
    return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(num);
};

/**
 * Remove tags internas de rastreamento (ex.: [ORDER_PAYMENT:123:deposit])
 * antes de exibir notas financeiras para a usuária.
 */
export const cleanTransactionNotes = (notes?: string | null): string => {
    if (!notes) return '';
    return String(notes).replace(/\s*\[ORDER_PAYMENT:[^\]]+\]\s*/g, ' ').trim();
};

import React from 'react';
import { clsx } from 'clsx';

interface CupcakeIconProps {
    size?: number | string;
    className?: string;
    strokeWidth?: number | string;
    white?: boolean;
}

export const CupcakeIcon: React.FC<CupcakeIconProps> = ({ size = 24, className = '', white = false }) => (
    <img
        src="/cupcake-appdella.png"
        alt="Cupcake AppDella"
        style={{ width: size, height: size, filter: white ? 'brightness(0) invert(1)' : undefined }}
        className={clsx("object-contain", className)}
    />
);

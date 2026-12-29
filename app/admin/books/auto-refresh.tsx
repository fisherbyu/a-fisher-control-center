'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

const EVERY = 5_000;

/** Updates the page every few seconds. Only put it on a page while something is going on. */
export function AutoRefresh() {
    const router = useRouter();
    useEffect(() => {
        const timer = setInterval(() => {
            if (!document.hidden) router.refresh();
        }, EVERY);
        return () => clearInterval(timer);
    }, [router]);
    return null;
}

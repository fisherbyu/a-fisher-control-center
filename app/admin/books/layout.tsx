import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { requireAdmin } from '@/lib/admin';
import { IntakeError, listBooks, type Book } from '@/lib/intake';
import { AutoRefresh } from './auto-refresh';
import { BooksView } from './books-view';
import { isBusy } from './words';

/** The list, or why there isn't one, so the page still opens without the service. */
const readBooks = async (): Promise<{ books: Book[]; error?: string }> => {
    try {
        return { books: await listBooks() };
    } catch (error) {
        if (error instanceof IntakeError) return { books: [], error: error.message };
        throw error;
    }
};

/** Every book that was ever added on the left, and the open one, or adding one, on the right. */
export default async function BooksLayout({ children }: { children: ReactNode }) {
    await requireAdmin();
    const { books, error } = await readBooks();

    return (
        <>
            <BooksView books={books} error={error}>
                {children}
            </BooksView>
            {/* Also after an error, so it comes back by itself */}
            {(error || books.some(isBusy)) && <AutoRefresh />}
        </>
    );
}

export const metadata: Metadata = {
    title: 'Books',
};

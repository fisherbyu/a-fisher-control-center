'use server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import { approveBook, IntakeError, isBookId, rejectBook, resendBook } from '@/lib/intake';

/** What a book's buttons show after a click: nothing (the page shows its new state), or what went wrong. */
export type DecisionState = { error?: string };

/**
 * Carries out yes, no or send again for one book, depending on which button was clicked.
 * Checks the admin first: Next.js lets any page's POST run this, including the public /request.
 */
export const decide = async (
    _previous: DecisionState,
    formData: FormData
): Promise<DecisionState> => {
    await requireAdmin();

    const id = String(formData.get('id'));
    if (!isBookId(id)) return { error: 'Unknown book' };

    let error: string | undefined;
    try {
        switch (formData.get('decision')) {
            case 'yes': {
                // From the report on the page, so a yes only counts for the book you saw
                const fingerprint = String(formData.get('fingerprint'));
                if (!/^[\da-f]{64}$/.test(fingerprint)) return { error: 'Unknown book' };
                await approveBook(id, fingerprint);
                break;
            }
            case 'no':
                await rejectBook(id);
                break;
            case 'again':
                await resendBook(id);
                break;
            default:
                return { error: 'Unknown choice' };
        }
    } catch (caught) {
        if (!(caught instanceof IntakeError)) throw caught;
        error = caught.message;
    }
    // Also after an error: it can mean the book was already decided, e.g. in another tab
    revalidatePath('/admin', 'layout');
    return { error };
};

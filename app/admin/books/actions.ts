'use server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import {
    addLinks,
    approveBook,
    IntakeError,
    isBookId,
    rejectBook,
    resendBook,
    retryBook,
    saveEdits,
    type AddedLinks,
} from '@/lib/intake';

/** What a book's buttons show after a click: nothing (the page shows its new state), or what went wrong. */
export type DecisionState = { error?: string };

/**
 * Carries out yes, no, send again or try again for one book, depending on which button was clicked.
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
            case 'retry':
                await retryBook(id);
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

/** A whole book as it is in the form, whether or not you changed it. The service finds out what's different. */
export type EditedBook = {
    title: string;
    authors: string[];
    year: string;
    chapters: { title: string; level: number; removed: boolean }[];
    licenseToBack: boolean;
};

/** Keeps the edits as a draft, or checks the book again with them. */
export const sendEdits = async (
    id: string,
    edited: EditedBook,
    check: boolean
): Promise<{ error?: string }> => {
    await requireAdmin();
    // Whatever was sent, not only what the form sends
    if (typeof id !== 'string' || !isBookId(id)) return { error: 'Unknown book' };
    if (typeof edited !== 'object' || edited === null) return { error: 'Nothing to save' };

    try {
        await saveEdits(id, edited, check === true);
    } catch (error) {
        if (error instanceof IntakeError) return { error: error.message };
        throw error;
    }
    // A draft doesn't change anything on the other pages
    if (check === true) revalidatePath('/admin', 'layout');
    return {};
};

export type LinksState = { result?: AddedLinks; error?: string };

/** Adds the pasted links. With links to sites we don't know, it only does that once you've said that's fine. */
export const sendLinks = async (text: string, othersAreFine: boolean): Promise<LinksState> => {
    await requireAdmin();
    // Whatever was sent, not only what the form sends
    if (typeof text !== 'string' || !text.trim()) return { error: 'Paste a link first' };

    try {
        const result = await addLinks(text, othersAreFine === true);
        revalidatePath('/admin', 'layout');
        return { result };
    } catch (error) {
        if (error instanceof IntakeError) return { error: error.message };
        throw error;
    }
};

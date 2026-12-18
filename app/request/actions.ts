'use server';
import { after } from 'next/server';
import { addRequest, notifyNewRequest } from '@/lib/requests';

export type Field = 'name' | 'email' | 'note';

/**
 * What the form shows after a submit: field errors to fix, the thank-you message, or a "try
 * later" message if saving failed. `values` sends back what was typed, since React clears a form
 * after each submit.
 */
export type RequestState =
    | { status: 'idle' }
    | {
          status: 'invalid';
          errors: Partial<Record<Field, string>>;
          values: Record<Field, string>;
      }
    | { status: 'sent' }
    | { status: 'failed' };

const MAX_NAME = 100;
// Longest valid email address
const MAX_EMAIL = 254;
const MAX_NOTE = 500;

// Something@something.something; the setup link sent on approval is the real check
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const readField = (formData: FormData, name: string) => String(formData.get(name) ?? '').trim();

/** Always one line: line breaks, tabs and other control characters become single spaces. */
const oneLine = (text: string) => text.replace(/[\s\p{Cc}]+/gu, ' ').trim();

/**
 * Keeps line breaks (a note can be a few lines) but makes them all plain `\n`, and drops other
 * control characters, so nothing odd ends up in the database or the email.
 */
const cleanLines = (text: string) =>
    text
        .replace(/\r\n?|[\u0085\u2028\u2029]/g, '\n')
        .replace(/(?![\n\t])\p{Cc}/gu, '')
        .trim();

/**
 * Checks and saves a request to join, then emails Andrew about new ones. The page is public, so
 * everything is re-checked here; the browser's own checks are only a convenience.
 */
export const submitRequest = async (
    _previous: RequestState,
    formData: FormData
): Promise<RequestState> => {
    const name = oneLine(readField(formData, 'name'));
    const email = readField(formData, 'email').toLowerCase();
    const note = cleanLines(readField(formData, 'note'));

    const errors: Extract<RequestState, { status: 'invalid' }>['errors'] = {};
    if (!name) errors.name = 'Enter your name';
    else if (name.length > MAX_NAME) errors.name = `Keep it under ${MAX_NAME} characters`;
    if (!EMAIL_PATTERN.test(email) || email.length > MAX_EMAIL)
        errors.email = 'Enter a valid email';
    if (note.length > MAX_NOTE) errors.note = `Keep it under ${MAX_NOTE} characters`;

    if (Object.keys(errors).length > 0) {
        return { status: 'invalid', errors, values: { name, email, note } };
    }

    let isNew: boolean;
    try {
        isNew = addRequest({ name, email, note });
    } catch (error) {
        console.error('Saving a request failed', error);
        return { status: 'failed' };
    }

    // Same thank-you, just as fast, whether or not this email already had a request waiting, so
    // the form can't be used to find out who has asked: the email goes out after the reply.
    // The request is already saved, so a failed email only gets logged
    if (isNew) {
        after(() =>
            notifyNewRequest({ name, email, note }).catch((error) =>
                console.error('Emailing about a new request failed', error)
            )
        );
    }

    return { status: 'sent' };
};

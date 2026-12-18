import 'server-only';
import { getDb } from './db';
import { sendEmail } from './email';

const HOME_URL = 'https://home.fisherandrew.org';

/** Starts every line with "> ", the usual way to mark quoted text in a plain-text email. */
const quote = (text: string) =>
    text
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');

/** A request to join, as checked by the /request form. */
export type NewRequest = { name: string; email: string; note: string };

/**
 * Saves a request to join. Returns `false`, saving nothing, when this email already has one
 * waiting.
 *
 * @example
 * const isNew = addRequest({ name: 'Sam', email: 'sam@example.com', note: '' });
 */
export const addRequest = ({ name, email, note }: NewRequest) => {
    const result = getDb()
        .prepare('INSERT INTO requests (name, email, note) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
        .run(name, email, note);
    return result.changes > 0;
};

/**
 * Emails Andrew (ADMIN_EMAIL) that someone asked to join. Kept in .env, not code, since this repo is
 * public. A stranger writes the name and note, so the app's own lines (including the real link)
 * come first, the name is one line (made so by the form), and every note line starts with "> ":
 * nothing they type can pass for the app's text.
 *
 * @example
 * await notifyNewRequest({ name: 'Sam', email: 'sam@example.com', note: 'Cousin' });
 */
export const notifyNewRequest = async ({ name, email, note }: NewRequest) => {
    const adminEmail = process.env.ADMIN_EMAIL;
    if (!adminEmail) throw new Error('ADMIN_EMAIL is not set');

    await sendEmail({
        to: adminEmail,
        subject: 'New request to join',
        text: [
            `${name} (${email}) asked for an account.`,
            `Review it: ${HOME_URL}/admin/requests`,
            note && `Their note:\n${quote(note)}`,
        ]
            .filter(Boolean)
            .join('\n\n'),
    });
};

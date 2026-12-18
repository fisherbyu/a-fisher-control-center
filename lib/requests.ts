import 'server-only';
import { getDb } from './db';
import { sendEmail } from './email';

const HOME_URL = 'https://home.fisherandrew.org';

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
 * public. The note is shown as typed, in a plain-text email.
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
            note && `Their note:\n${note}`,
            `Review it: ${HOME_URL}/admin/requests`,
        ]
            .filter(Boolean)
            .join('\n\n'),
    });
};

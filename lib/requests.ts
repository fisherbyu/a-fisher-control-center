import 'server-only';
import { getDb } from './db';
import { sendEmail } from './email';

const HOME_URL = 'https://home.fisherandrew.org';

/**
 * Most "new request" emails in any 24 hours. The form is public and only limited per visitor, so
 * without this someone with many addresses could flood Andrew's inbox and use up the email quota.
 */
const MAX_EMAILS_PER_DAY = 10;

/** Starts every line with "> ", the usual way to mark quoted text in a plain-text email. */
const quote = (text: string) =>
    text
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');

/** A request to join, as checked by the /request form. */
export type NewRequest = { firstName: string; lastName: string; email: string; note: string };

/** How the app shows a person's name: "Sam Fisher". */
export const fullName = ({ firstName, lastName }: { firstName: string; lastName: string }) =>
    `${firstName} ${lastName}`;

/** A saved request still waiting for Andrew's decision. */
export type PendingRequest = {
    id: number;
    /** First and last name together */
    name: string;
    email: string;
    note: string;
    /** When it was sent, UTC, as SQLite writes it: `2026-12-18 08:53:45` */
    createdAt: string;
};

/**
 * Saves a request to join. Returns `false`, saving nothing, when this email already has one
 * waiting.
 *
 * @example
 * const isNew = addRequest({ firstName: 'Sam', lastName: 'Fisher', email: 'sam@example.com', note: '' });
 */
export const addRequest = (request: NewRequest) => {
    const result = getDb()
        .prepare(
            `INSERT INTO requests (name, first_name, last_name, email, note) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT DO NOTHING`
        )
        .run(fullName(request), request.firstName, request.lastName, request.email, request.note);
    return result.changes > 0;
};

/** How many requests were saved in the last 24 hours, whatever was decided about them. */
const countRecentRequests = () => {
    const { count } = getDb()
        .prepare(
            `SELECT COUNT(*) AS count FROM requests WHERE created_at > datetime('now', '-1 day')`
        )
        .get() as { count: number };
    return count;
};

/**
 * Emails Andrew (ADMIN_EMAIL) that someone asked to join. Call it after saving the request: past
 * MAX_EMAILS_PER_DAY requests in 24 hours it sends nothing, and the request just waits on
 * /admin/requests.
 *
 * ADMIN_EMAIL is kept in .env, not code, since this repo is public. A stranger writes the name and
 * note, so the app's own lines (including the real link) come first, the names are one line each
 * (made so by the form), and every note line starts with "> ": nothing they type can pass for the
 * app's text.
 *
 * @example
 * await notifyNewRequest({ firstName: 'Sam', lastName: 'Fisher', email: 'sam@example.com', note: 'Cousin' });
 */
export const notifyNewRequest = async (request: NewRequest) => {
    // Includes the request this email is about, since it's already saved
    if (countRecentRequests() > MAX_EMAILS_PER_DAY) {
        console.warn('Request saved without an email: daily email cap reached');
        return;
    }

    const { email, note } = request;
    const adminEmail = process.env.ADMIN_EMAIL;
    if (!adminEmail) throw new Error('ADMIN_EMAIL is not set');

    await sendEmail({
        to: adminEmail,
        subject: 'New request to join',
        text: [
            `${fullName(request)} (${email}) asked for an account.`,
            `Review it: ${HOME_URL}/admin/requests`,
            note && `Their note:\n${quote(note)}`,
        ]
            .filter(Boolean)
            .join('\n\n'),
    });
};

/**
 * Requests waiting for a decision, oldest first.
 *
 * @example
 * const requests = listPendingRequests();
 */
export const listPendingRequests = () =>
    getDb()
        .prepare(
            `SELECT id, name, email, note, created_at AS createdAt
             FROM requests WHERE status = 'pending' ORDER BY id`
        )
        .all() as PendingRequest[];

/**
 * Approves a waiting request, saving the perm_* groups the account will get. Returns `false` if it
 * wasn't waiting (already decided, or no such id), so a double click can't approve twice.
 * The caller checks `permissions` are real app permissions.
 *
 * @example
 * approveRequest(3, ['perm_books', 'perm_audiobooks']);
 */
export const approveRequest = (id: number, permissions: string[]) =>
    getDb()
        .prepare(
            `UPDATE requests SET status = 'approved', permissions = ?, decided_at = datetime('now')
             WHERE id = ? AND status = 'pending'`
        )
        .run(permissions.join(','), id).changes > 0;

/**
 * Declines a waiting request. Nothing is sent to them; they can ask again later. Returns `false` if
 * it wasn't waiting.
 *
 * @example
 * declineRequest(3);
 */
export const declineRequest = (id: number) =>
    getDb()
        .prepare(
            `UPDATE requests SET status = 'declined', decided_at = datetime('now')
             WHERE id = ? AND status = 'pending'`
        )
        .run(id).changes > 0;

/**
 * Puts an approved request back in the waiting list, undoing the approval and its setup link.
 * Used when the setup email couldn't be sent, so Andrew can simply approve again.
 *
 * @example
 * reopenRequest(3);
 */
export const reopenRequest = (id: number) =>
    getDb()
        .prepare(
            `UPDATE requests SET status = 'pending', permissions = '', decided_at = NULL,
                setup_token_hash = NULL, setup_expires_at = NULL
             WHERE id = ? AND status = 'approved' AND joined_at IS NULL`
        )
        .run(id).changes > 0;

/**
 * One request's name and email, any status.
 *
 * @example
 * const request = getRequest(3);
 */
export const getRequest = (id: number) =>
    getDb().prepare('SELECT id, name, email FROM requests WHERE id = ?').get(id) as
        { id: number; name: string; email: string } | undefined;

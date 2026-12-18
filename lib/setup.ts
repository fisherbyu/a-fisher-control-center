import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { getDb } from './db';
import { sendEmail } from './email';

const HOME_URL = 'https://home.fisherandrew.org';

/** An approved request whose person hasn't finished setting up yet. */
export type SetupRequest = {
    id: number;
    /** First and last name together */
    name: string;
    /** Empty for requests sent before names were asked separately */
    firstName: string;
    lastName: string;
    email: string;
    /** perm_* groups Andrew chose when approving */
    permissions: string[];
};

// Only this goes in the database: a stolen copy of it can't be turned back into a working link
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Makes a new setup link for an approved request, replacing any earlier one: random (256 bits),
 * single use, good for 3 days.
 *
 * @example
 * const link = createSetupLink(3); // https://home.fisherandrew.org/join/kX9...
 */
export const createSetupLink = (requestId: number) => {
    const token = randomBytes(32).toString('base64url');
    const { changes } = getDb()
        .prepare(
            `UPDATE requests SET setup_token_hash = ?, setup_expires_at = datetime('now', '+3 days')
             WHERE id = ? AND status = 'approved' AND joined_at IS NULL`
        )
        .run(hashToken(token), requestId);
    if (changes === 0) throw new Error(`Request ${requestId} isn't waiting for setup`);
    return `${HOME_URL}/join/${token}`;
};

/**
 * The request a setup link belongs to, or `null` if the link is wrong, used or expired.
 *
 * @example
 * const request = findSetupRequest(token);
 * if (!request) return <ExpiredPage />;
 */
export const findSetupRequest = (token: string): SetupRequest | null => {
    const row = getDb()
        .prepare(
            `SELECT id, name, first_name AS firstName, last_name AS lastName, email, permissions
             FROM requests WHERE setup_token_hash = ? AND setup_expires_at > datetime('now')
               AND status = 'approved' AND joined_at IS NULL`
        )
        .get(hashToken(token)) as
        (Omit<SetupRequest, 'permissions'> & { permissions: string }) | undefined;
    if (!row) return null;
    return { ...row, permissions: row.permissions.split(',').filter(Boolean) };
};

/**
 * Uses up a setup link before its account is made, so a double click or a second tab can't make
 * two accounts: only one caller gets `true`. Give it back with `releaseSetupLink` if making the
 * account fails.
 *
 * @example
 * if (!claimSetupLink(token)) return { status: 'expired' };
 */
export const claimSetupLink = (token: string) =>
    getDb()
        .prepare(
            `UPDATE requests SET setup_token_hash = NULL
             WHERE setup_token_hash = ? AND setup_expires_at > datetime('now')
               AND status = 'approved' AND joined_at IS NULL`
        )
        .run(hashToken(token)).changes > 0;

/**
 * Makes a claimed link work again, after making the account failed, so they can simply retry.
 *
 * @example
 * releaseSetupLink(request.id, token);
 */
export const releaseSetupLink = (requestId: number, token: string) => {
    getDb()
        .prepare(
            `UPDATE requests SET setup_token_hash = ?
             WHERE id = ? AND setup_token_hash IS NULL AND joined_at IS NULL`
        )
        .run(hashToken(token), requestId);
};

/**
 * Records that a request became an account.
 *
 * @example
 * markJoined(request.id, 'sam');
 */
export const markJoined = (requestId: number, username: string) => {
    getDb()
        .prepare(
            `UPDATE requests SET username = ?, joined_at = datetime('now'), setup_expires_at = NULL
             WHERE id = ?`
        )
        .run(username, requestId);
};

/**
 * Emails someone their setup link. Plain text, like every email the app sends.
 *
 * @example
 * await sendSetupEmail({ name: 'Sam', email: 'sam@example.com' }, link);
 */
export const sendSetupEmail = async (to: { name: string; email: string }, link: string) => {
    await sendEmail({
        to: to.email,
        subject: 'Your fisherandrew.org account',
        text: [
            `Hi ${to.name},`,
            'Andrew approved your request. Choose a username and password to finish setting up your account:',
            link,
            'The link works once and expires in 3 days. If it expires, you can send a new request.',
        ].join('\n\n'),
    });
};

'use server';
import { setPassword } from '@/lib/ldap';
import { addUserToGroups, createUser, deleteUser, listUsers } from '@/lib/lldap';
import { claimSetupLink, findSetupRequest, markJoined, releaseSetupLink } from '@/lib/setup';

export type JoinField = 'username' | 'password' | 'confirm';

/**
 * What the setup form shows after a submit. `username` sends back what was typed, since React
 * clears a form after each submit; passwords are never sent back.
 */
export type JoinState =
    | { status: 'idle' }
    | { status: 'invalid'; errors: Partial<Record<JoinField, string>>; username: string }
    /** Link wrong, used or expired */
    | { status: 'expired' }
    /** LLDAP already has an account with their email */
    | { status: 'email-taken' }
    | { status: 'failed' }
    /** Account made; they can log in */
    | { status: 'joined'; username: string };

// Lowercase so it matches how CWA and Audiobookshelf compare names; LLDAP can't rename it later
const USERNAME_PATTERN = /^[a-z][a-z0-9._-]{2,31}$/;

/**
 * Names nobody may take. Anything starting with "admin" covers the apps' local admins (adminCWA,
 * adminABS), which those apps match case-insensitively; the rest are accounts the system uses.
 */
const RESERVED = new Set([
    'root',
    'authelia',
    'home',
    'lldap',
    'ldap',
    'system',
    'support',
    'noreply',
    'nobody',
    'guest',
    'postmaster',
]);
const isReserved = (username: string) => username.startsWith('admin') || RESERVED.has(username);

// Same minimum as Authelia's password policy
const MIN_PASSWORD = 12;
const MAX_PASSWORD = 128;

const readField = (formData: FormData, name: string) => String(formData.get(name) ?? '');

/**
 * Checks a setup submission, then makes the account. Checks: the link (again, never trusting the
 * page), the username's format and that it's free, and the password. The page is public, so
 * everything is checked here.
 */
export const join = async (_previous: JoinState, formData: FormData): Promise<JoinState> => {
    const token = readField(formData, 'token');
    const request = findSetupRequest(token);
    if (!request) return { status: 'expired' };

    const username = readField(formData, 'username').trim().toLowerCase();
    const password = readField(formData, 'password');
    const confirm = readField(formData, 'confirm');

    const errors: Partial<Record<JoinField, string>> = {};
    if (!USERNAME_PATTERN.test(username)) {
        errors.username =
            '3 to 32 characters: lowercase letters, numbers, dots, dashes or underscores, starting with a letter';
    } else if (isReserved(username)) {
        // Same words as a taken name, so the list of reserved names isn't spelled out
        errors.username = "That username isn't available";
    }
    if (password.length < MIN_PASSWORD) errors.password = `At least ${MIN_PASSWORD} characters`;
    else if (password.length > MAX_PASSWORD) errors.password = `At most ${MAX_PASSWORD} characters`;
    if (confirm !== password) errors.confirm = "Doesn't match the password";

    let users;
    try {
        users = await listUsers();
    } catch (error) {
        console.error('Checking LLDAP for a new account failed', error);
        return { status: 'failed' };
    }
    if (users.some((user) => user.email.toLowerCase() === request.email)) {
        return { status: 'email-taken' };
    }
    if (!errors.username && users.some((user) => user.id.toLowerCase() === username)) {
        errors.username = "That username isn't available";
    }

    if (Object.keys(errors).length > 0) return { status: 'invalid', errors, username };

    return createAccount(token, request, username, password);
};

/**
 * Makes the LLDAP account: user (no password yet), the groups Andrew picked, then the password.
 * Uses up the link first so two clicks can't make two accounts. If any part fails, the half-made
 * user is deleted and the link works again, so they can simply retry.
 */
const createAccount = async (
    token: string,
    request: NonNullable<ReturnType<typeof findSetupRequest>>,
    username: string,
    password: string
): Promise<JoinState> => {
    if (!claimSetupLink(token)) return { status: 'expired' };

    let created = false;
    try {
        await createUser({
            id: username,
            email: request.email,
            displayName: request.name,
            firstName: request.firstName,
            lastName: request.lastName,
        });
        created = true;
        await addUserToGroups(username, request.permissions);
        await setPassword(username, password);
        markJoined(request.id, username);
        return { status: 'joined', username };
    } catch (error) {
        console.error('Making an account failed', error);
        if (created) {
            await deleteUser(username).catch((cleanupError) =>
                console.error(`Couldn't remove half-made user ${username}`, cleanupError)
            );
        }
        releaseSetupLink(request.id, token);
        return { status: 'failed' };
    }
};

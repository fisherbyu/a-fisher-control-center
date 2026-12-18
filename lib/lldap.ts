import 'server-only';

/**
 * LLDAP's web port, where its API lives: lldap:17170 on the server's ldap network. In next dev on
 * the home network, set LLDAP_URL=http://10.0.0.101:17170 (the LAN admin port).
 */
const LLDAP_URL = process.env.LLDAP_URL || 'http://lldap:17170';

// LLDAP's own admin roles. Being in one makes you a directory admin, so the app never adds anyone
const LLDAP_ROLE_PREFIX = 'lldap_';

/** A person in LLDAP, with the names of their groups. */
export type DirectoryUser = {
    /** Username; LLDAP can't rename it */
    id: string;
    email: string;
    displayName: string;
    groups: string[];
};

const requireEnv = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set`);
    return value;
};

let token: { value: string; renewAt: number } | undefined;

/**
 * Logs in as the `home` service account (LLDAP_USER / LLDAP_PASSWORD) and keeps the token.
 * LLDAP's tokens last a day; this gets a new one after 12 hours.
 */
const login = async () => {
    const response = await fetch(`${LLDAP_URL}/auth/simple/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            username: requireEnv('LLDAP_USER'),
            password: requireEnv('LLDAP_PASSWORD'),
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`LLDAP login failed: ${response.status}`);

    const { token: value } = (await response.json()) as { token: string };
    token = { value, renewAt: Date.now() + 12 * 60 * 60 * 1000 };
    return value;
};

/**
 * Runs one GraphQL query or mutation. Values always go in `variables`, never into the query text.
 * Logs in again once if LLDAP says the token is no longer valid (e.g. LLDAP restarted).
 */
const graphql = async <T>(
    query: string,
    variables: Record<string, unknown> = {},
    isRetry = false
): Promise<T> => {
    const bearer = token && token.renewAt > Date.now() ? token.value : await login();
    const response = await fetch(`${LLDAP_URL}/api/graphql`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}` },
        body: JSON.stringify({ query, variables }),
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 401 && !isRetry) {
        token = undefined;
        return graphql<T>(query, variables, true);
    }
    if (!response.ok) throw new Error(`LLDAP API error: ${response.status}`);

    const { data, errors } = (await response.json()) as {
        data?: T;
        errors?: { message: string }[];
    };
    if (errors?.length) throw new Error(`LLDAP: ${errors.map((e) => e.message).join('; ')}`);
    return data as T;
};

/**
 * Every group, with the numeric id LLDAP's mutations need.
 *
 * @example
 * const groups = await listGroups(); // [{ id: 3, displayName: 'perm_books' }, ...]
 */
export const listGroups = async () =>
    (
        await graphql<{ groups: { id: number; displayName: string }[] }>(
            'query { groups { id displayName } }'
        )
    ).groups;

/**
 * Every user and their groups. Fine at family size; used to check a username or email is free.
 *
 * @example
 * const taken = (await listUsers()).some((user) => user.id === 'sam');
 */
export const listUsers = async (): Promise<DirectoryUser[]> => {
    const { users } = await graphql<{
        users: {
            id: string;
            email: string;
            displayName: string;
            groups: { displayName: string }[];
        }[];
    }>('query { users { id email displayName groups { displayName } } }');
    return users.map((user) => ({ ...user, groups: user.groups.map((g) => g.displayName) }));
};

/**
 * Creates a user with no password: nobody can log in as them until one is set over LDAP.
 *
 * @example
 * await createUser({
 *     id: 'sam',
 *     email: 'sam@example.com',
 *     displayName: 'Sam Fisher',
 *     firstName: 'Sam',
 *     lastName: 'Fisher',
 * });
 */
export const createUser = async (user: {
    id: string;
    email: string;
    displayName: string;
    firstName: string;
    lastName: string;
}) => {
    await graphql('mutation ($user: CreateUserInput!) { createUser(user: $user) { id } }', {
        user,
    });
};

/**
 * Adds a user to groups by name. Refuses LLDAP's own `lldap_*` admin roles, and stops before
 * changing anything if a group doesn't exist.
 *
 * @example
 * await addUserToGroups('sam', ['perm_books', 'perm_audiobooks']);
 */
export const addUserToGroups = async (userId: string, groupNames: string[]) => {
    const refused = groupNames.filter((name) => name.startsWith(LLDAP_ROLE_PREFIX));
    if (refused.length) throw new Error(`Refusing LLDAP admin roles: ${refused.join(', ')}`);

    const groups = await listGroups();
    const ids = groupNames.map((name) => {
        const group = groups.find((g) => g.displayName === name);
        if (!group) throw new Error(`No LLDAP group named ${name}`);
        return group.id;
    });
    for (const groupId of ids) {
        await graphql(
            'mutation ($userId: String!, $groupId: Int!) { addUserToGroup(userId: $userId, groupId: $groupId) { ok } }',
            { userId, groupId }
        );
    }
};

/**
 * Deletes a user. Used to undo a half-finished account setup.
 *
 * @example
 * await deleteUser('sam');
 */
export const deleteUser = async (userId: string) => {
    await graphql('mutation ($userId: String!) { deleteUser(userId: $userId) { ok } }', {
        userId,
    });
};

/**
 * Whether the app can log in to LLDAP and the groups it hands out exist. Shown on /admin, so a
 * wrong password or a missing group shows up before anyone tries to set up an account.
 *
 * @example
 * const status = await checkDirectory(['perm_books', 'perm_audiobooks']);
 */
export const checkDirectory = async (
    neededGroups: string[]
): Promise<{ ok: true; missing: string[] } | { ok: false; error: string }> => {
    try {
        const names = new Set((await listGroups()).map((group) => group.displayName));
        return { ok: true, missing: neededGroups.filter((name) => !names.has(name)) };
    } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
};

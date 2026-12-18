import 'server-only';
import { BerWriter, Client } from 'ldapts';

/**
 * LLDAP's LDAP port: lldap:3890 on the server's internal ldap network. Never published, so this
 * only works on the server (not in next dev on the Mac).
 */
const LDAP_URL = process.env.LDAP_URL || 'ldap://lldap:3890';
const BASE_DN = process.env.LLDAP_BASE_DN || 'dc=fisherandrew,dc=org';

// LDAP's standard "set a password" operation (RFC 3062), which LLDAP supports
const PASSWORD_MODIFY_OID = '1.3.6.1.4.1.4203.1.11.1';
// Context tags inside its value: [0] whose password, [2] the new password
const USER_IDENTITY_TAG = 0x80;
const NEW_PASSWORD_TAG = 0x82;

// Usernames are already limited to these characters; checked again here because they go into a DN,
// where characters like , = + would change its meaning
const SAFE_USERNAME = /^[a-z][a-z0-9._-]*$/;

const userDn = (username: string) => {
    if (!SAFE_USERNAME.test(username)) throw new Error('Username not safe for a DN');
    return `uid=${username},ou=people,${BASE_DN}`;
};

const requireEnv = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set`);
    return value;
};

/**
 * Sets a user's password in LLDAP, logged in over LDAP as the `home` service account. LLDAP's API
 * can't set passwords directly (its web UI uses a special protocol), so this uses LDAP's standard
 * operation instead. The password never leaves the server's internal ldap network.
 *
 * @example
 * await setPassword('sam', 'correct horse battery staple');
 */
export const setPassword = async (username: string, password: string) => {
    const value = new BerWriter();
    value.startSequence();
    value.writeString(userDn(username), USER_IDENTITY_TAG);
    value.writeString(password, NEW_PASSWORD_TAG);
    value.endSequence();

    const client = new Client({ url: LDAP_URL, timeout: 10_000, connectTimeout: 10_000 });
    try {
        await client.bind(userDn(requireEnv('LLDAP_USER')), requireEnv('LLDAP_PASSWORD'));
        await client.exop(PASSWORD_MODIFY_OID, value.buffer);
    } finally {
        await client.unbind().catch(() => {});
    }
};

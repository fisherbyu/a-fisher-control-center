import 'server-only';
import { getDb } from './db';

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

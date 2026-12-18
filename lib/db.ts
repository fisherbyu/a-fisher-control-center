import 'server-only';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** /data on the server (set in the Dockerfile, mounted from /srv/data/home); ./data in next dev */
const DATA_DIR = process.env.DATA_DIR || 'data';

/**
 * Schema changes, in order. SQLite's `user_version` records how many have run, so each runs once.
 * Only ever append: never edit one that has shipped.
 */
const MIGRATIONS = [
    // 1: requests to join, from the public /request page
    `CREATE TABLE requests (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        decided_at TEXT
    );
    -- One waiting request per email; a repeat is ignored
    CREATE UNIQUE INDEX requests_one_pending_per_email ON requests (email) WHERE status = 'pending';`,
    // 2: the apps Andrew chose when approving, as their perm_* groups, comma-separated
    `ALTER TABLE requests ADD COLUMN permissions TEXT NOT NULL DEFAULT '';`,
    // 3: the setup link emailed on approval (only its hash, single use, expires) and the account
    // made from it
    `ALTER TABLE requests ADD COLUMN setup_token_hash TEXT;
    ALTER TABLE requests ADD COLUMN setup_expires_at TEXT;
    ALTER TABLE requests ADD COLUMN username TEXT;
    ALTER TABLE requests ADD COLUMN joined_at TEXT;
    CREATE UNIQUE INDEX requests_setup_token ON requests (setup_token_hash)
        WHERE setup_token_hash IS NOT NULL;`,
    // 4: first and last name, asked separately from now on (LLDAP keeps both). `name` stays as
    // "First Last" for display; older requests only have `name`
    `ALTER TABLE requests ADD COLUMN first_name TEXT NOT NULL DEFAULT '';
    ALTER TABLE requests ADD COLUMN last_name TEXT NOT NULL DEFAULT '';`,
];

/**
 * Runs the migrations this database hasn't had yet. Blue and green share the file, so this takes
 * the write lock first (BEGIN IMMEDIATE) and reads the version inside it: if both start at once,
 * one migrates and the other then finds nothing left to do.
 */
const migrate = (db: DatabaseSync) => {
    db.exec('BEGIN IMMEDIATE');
    try {
        const { user_version } = db.prepare('PRAGMA user_version').get() as {
            user_version: number;
        };
        for (let version = user_version; version < MIGRATIONS.length; version++) {
            db.exec(MIGRATIONS[version]);
        }
        // PRAGMA can't take a ? parameter; MIGRATIONS.length is our own number
        db.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
};

let db: DatabaseSync | undefined;

/**
 * The app's SQLite database, opened (and brought up to date) on first use, not at build time.
 * Always pass values as ? parameters, never inside the SQL string.
 *
 * @example
 * getDb().prepare('SELECT * FROM requests WHERE status = ?').all('pending');
 */
export const getDb = () => {
    if (!db) {
        mkdirSync(DATA_DIR, { recursive: true });
        db = new DatabaseSync(path.join(DATA_DIR, 'home.db'));
        // WAL lets blue and green read while the other writes; wait up to 5s for a lock
        db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
        migrate(db);
    }
    return db;
};

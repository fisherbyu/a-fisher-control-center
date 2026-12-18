import 'server-only';
import { redirect } from 'next/navigation';
import { getViewer, hasPermission, type Viewer } from './viewer';

/** LLDAP group for Andrew; Authelia also requires 2FA for it */
export const ADMIN_PERMISSION = 'perm_admin';

/**
 * Returns the logged-in admin; sends anyone else to /no-access. Call it first in every admin page
 * AND every admin server action. Authelia's /admin rule only covers URLs, and Next.js lets a POST to
 * any page (including the public /request) run any server action. On public pages nginx clears
 * Remote-*, so nobody counts as an admin there.
 *
 * @example
 * export default async function AdminPage() {
 *     const admin = await requireAdmin();
 *     ...
 * }
 */
export const requireAdmin = async (): Promise<Viewer> => {
    const viewer = await getViewer();
    if (!viewer || !hasPermission(viewer, ADMIN_PERMISSION)) redirect('/no-access');
    return viewer;
};

'use server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import { APPS } from '@/lib/apps';
import { approveRequest, declineRequest } from '@/lib/requests';

/**
 * What a request's form shows after a click: nothing (it leaves the list), or what went wrong.
 * `ticked` sends back the apps that were ticked, since React resets a form after each submit.
 */
export type DecisionState = { error?: string; ticked?: string[] };

/** The groups an approval may give: one per app in lib/apps.ts. Never perm_admin. */
const GRANTABLE = new Set(APPS.map((app) => app.permission));

/**
 * Approves (with the ticked apps) or declines one request, depending on which button was clicked.
 * Checks the admin first: Next.js lets any page's POST run this, including the public /request.
 * Only Andrew can get here, but the form's values are still checked, never trusted.
 */
export const decide = async (
    _previous: DecisionState,
    formData: FormData
): Promise<DecisionState> => {
    await requireAdmin();

    const id = Number(formData.get('id'));
    if (!Number.isInteger(id) || id <= 0) return { error: 'Unknown request' };

    let changed: boolean;
    if (formData.get('decision') === 'approve') {
        const permissions = [...new Set(formData.getAll('permissions').map(String))].filter(
            (permission) => GRANTABLE.has(permission)
        );
        if (permissions.length === 0) return { error: 'Tick at least one app', ticked: [] };
        changed = approveRequest(id, permissions);
    } else if (formData.get('decision') === 'decline') {
        changed = declineRequest(id);
    } else {
        return { error: 'Unknown choice' };
    }

    // Not changed: already decided, e.g. in another tab. Either way the list is refreshed
    revalidatePath('/admin', 'layout');
    return changed ? {} : { error: 'Already decided' };
};

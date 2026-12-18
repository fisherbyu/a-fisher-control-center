'use client';
import { useActionState } from 'react';
import { Button, Text } from 'thread-ui';
import { decide, type DecisionState } from './actions';

type DecisionFormProps = {
    id: number;
    /** Shown in the "Decline?" confirmation */
    name: string;
    /** Apps that can be ticked, from lib/apps.ts */
    apps: { permission: string; name: string }[];
};

const INITIAL: DecisionState = {};

/** App checkboxes (all ticked to start), Approve and Decline for one request. */
export function DecisionForm({ id, name, apps }: DecisionFormProps) {
    const [state, formAction, pending] = useActionState(decide, INITIAL);

    return (
        <form action={formAction} className="flex flex-col gap-3">
            <input type="hidden" name="id" value={id} />
            <fieldset className="flex flex-wrap gap-4">
                <legend className="mb-1 font-semibold">Apps</legend>
                {apps.map((app) => (
                    <label key={app.permission} className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            name="permissions"
                            value={app.permission}
                            // All ticked to start; after an error, as they were
                            defaultChecked={state.ticked?.includes(app.permission) ?? true}
                        />
                        {app.name}
                    </label>
                ))}
            </fieldset>
            {state.error && <Text color="error">{state.error}</Text>}
            <div className="flex gap-3">
                <Button type="submit" name="decision" value="approve" disabled={pending}>
                    Approve
                </Button>
                <Button
                    type="submit"
                    name="decision"
                    value="decline"
                    color="neutral"
                    disabled={pending}
                    // Nothing is sent to them, but a misclick would drop the request from the list
                    onClick={(event) => {
                        if (!window.confirm(`Decline ${name}'s request?`)) event.preventDefault();
                    }}
                >
                    Decline
                </Button>
            </div>
        </form>
    );
}

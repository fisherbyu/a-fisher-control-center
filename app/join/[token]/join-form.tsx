'use client';
import { useActionState, useState } from 'react';
import { Button, Text, TextInput } from 'thread-ui';
import { join, type JoinField, type JoinState } from './actions';

const INITIAL: JoinState = { status: 'idle' };
// Home is behind Authelia, so this opens the login page and lands on their apps afterwards
const HOME_URL = 'https://home.fisherandrew.org';

/** Username, password and confirm. Swaps itself for a message when the result isn't a field error. */
export function JoinForm({ token }: { token: string }) {
    const [state, formAction, pending] = useActionState(join, INITIAL);
    // thread-ui blocks submitting while a field has an error, so editing a field hides its error.
    // Stores the result each one was hidden for: the next submit's errors show again
    const [hidden, setHidden] = useState<Partial<Record<JoinField, JoinState>>>({});

    if (state.status === 'expired') {
        return (
            <Text align="center">
                This link has expired or was already used. You can send a new request at{' '}
                <a href="/request">home.fisherandrew.org/request</a>.
            </Text>
        );
    }
    if (state.status === 'email-taken') {
        return (
            <Text align="center">
                There&apos;s already an account with your email. Ask Andrew for help.
            </Text>
        );
    }
    if (state.status === 'failed') {
        return (
            <Text align="center">
                Something went wrong. Please reload this page and try again in a few minutes, or ask
                Andrew for help.
            </Text>
        );
    }
    if (state.status === 'joined') {
        return (
            <Text align="center">
                You&apos;re all set, <strong>{state.username}</strong>. Go to{' '}
                <a href={HOME_URL}>home.fisherandrew.org</a> and log in with your new username and
                password to see your apps.
            </Text>
        );
    }

    const errors = state.status === 'invalid' ? state.errors : {};
    const username = state.status === 'invalid' ? state.username : undefined;
    const errorFor = (field: JoinField) => (hidden[field] === state ? undefined : errors[field]);
    const hideError = (field: JoinField) => () =>
        setHidden((prev) => ({ ...prev, [field]: state }));

    return (
        <form action={formAction} className="flex flex-col gap-4 max-w-md mx-auto">
            <input type="hidden" name="token" value={token} />
            <TextInput
                name="username"
                title="Username (can't be changed later)"
                placeholder="lowercase, e.g. sam or sam.fisher"
                required
                defaultValue={username}
                error={errorFor('username')}
                onChange={hideError('username')}
            />
            <TextInput
                name="password"
                title="Password (at least 12 characters)"
                type="password"
                required
                error={errorFor('password')}
                onChange={hideError('password')}
            />
            <TextInput
                name="confirm"
                title="Password again"
                type="password"
                required
                error={errorFor('confirm')}
                onChange={hideError('confirm')}
            />
            <Button type="submit" disabled={pending} fullWidth>
                {pending ? 'Creating your account…' : 'Create my account'}
            </Button>
        </form>
    );
}

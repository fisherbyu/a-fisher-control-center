'use client';
import { useActionState, useState } from 'react';
import { Button, Text, TextInput } from 'thread-ui';
import { submitRequest, type Field, type RequestState } from './actions';

const INITIAL: RequestState = { status: 'idle' };

/** First and last name, email and an optional note. After sending, swaps itself for a thank-you message. */
export function RequestForm() {
    const [state, formAction, pending] = useActionState(submitRequest, INITIAL);
    // thread-ui blocks submitting while a field has an error, so editing a field hides its error.
    // Stores the result each one was hidden for: the next submit's errors show again
    const [hidden, setHidden] = useState<Partial<Record<Field, RequestState>>>({});

    if (state.status === 'sent') {
        return (
            <Text align="center">
                Thanks! Andrew will look at your request. If it&apos;s approved, you&apos;ll get an
                email with a link to finish setting up your account.
            </Text>
        );
    }

    if (state.status === 'failed') {
        return (
            <Text align="center">
                Something went wrong sending your request. Please try again later or reach out to
                Andrew.
            </Text>
        );
    }

    const errors = state.status === 'invalid' ? state.errors : {};
    const values = state.status === 'invalid' ? state.values : undefined;
    const errorFor = (field: Field) => (hidden[field] === state ? undefined : errors[field]);
    const hideError = (field: Field) => () => setHidden((prev) => ({ ...prev, [field]: state }));

    return (
        <form action={formAction} className="flex flex-col gap-4 max-w-md mx-auto">
            {/* defaultValue puts back what was typed after an error */}
            {/* Side by side on wider screens, stacked on phones */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <TextInput
                    name="firstName"
                    title="First name"
                    required
                    defaultValue={values?.firstName}
                    error={errorFor('firstName')}
                    onChange={hideError('firstName')}
                />
                <TextInput
                    name="lastName"
                    title="Last name"
                    required
                    defaultValue={values?.lastName}
                    error={errorFor('lastName')}
                    onChange={hideError('lastName')}
                />
            </div>
            <TextInput
                name="email"
                title="Email"
                type="email"
                required
                defaultValue={values?.email}
                error={errorFor('email')}
                onChange={hideError('email')}
            />
            <TextInput
                name="note"
                title="How do you know Andrew? (optional)"
                multiline
                defaultValue={values?.note}
                error={errorFor('note')}
                onChange={hideError('note')}
            />
            <Button type="submit" disabled={pending} fullWidth>
                {pending ? 'Sending…' : 'Request access'}
            </Button>
        </form>
    );
}

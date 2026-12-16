import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
import { enableEpisodes } from '@/lib/gatehouse-episode';
import { server } from '@/test/server';

// A cold CI runner can take more than Testing Library's one-second default to get a
// mocked fetch through react-query and back into the DOM. Five seconds is still a fast fail.
configure({ asyncUtilTimeout: 5_000 });

// The loading overlay opens over any screen that waits a second and a half, which a slow
// runner can manage by accident. Off everywhere but its own tests.
beforeEach(() => enableEpisodes(false));

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

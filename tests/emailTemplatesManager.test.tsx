import { beforeEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import messages from '../messages/en.json';
import { EmailTemplatesManager } from '../app/(dashboard)/email-templates/email-templates-manager';
import { newEmailTemplate } from '../lib/email-templates';

vi.mock('../components/email-templates/code-editor', () => ({
  CodeEditor: ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
    <textarea aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
  )
}));

const record = {
  ...newEmailTemplate,
  name: 'Welcome',
  id: '11111111-1111-4111-8111-111111111111',
  createdAt: '2026-11-27T04:00:00.000Z',
  updatedAt: '2026-11-27T04:00:00.000Z'
};
const fetchMock = vi.fn();
function show() {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <EmailTemplatesManager />
    </NextIntlClientProvider>
  );
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});

const wait = { timeout: 4000 };

test('creates a template with a free-form key and live-previews unsaved content in a sandbox', async () => {
  fetchMock.mockResolvedValueOnce(json({ templates: [] }));
  show();
  await screen.findByText(messages.emailTemplates.empty);
  fireEvent.click(screen.getByText('New template'));
  fireEvent.change(screen.getByLabelText('Template key'), {
    target: { value: 'product_feedback_request' }
  });
  fireEvent.change(screen.getByLabelText('Name'), {
    target: { value: 'Feedback' }
  });
  fireEvent.change(screen.getByLabelText('Subject template'), {
    target: { value: 'Hello {{customerName}}' }
  });
  fireEvent.change(screen.getByLabelText('Preview sample JSON'), {
    target: { value: '{"customerName":"Example"}' }
  });
  fetchMock.mockResolvedValue(
    json({ subject: 'Hello Example', html: '<p>Example</p>', text: null })
  );
  const frame = await screen.findByTitle('HTML email preview', {}, wait);
  expect(frame.getAttribute('sandbox')).toBe('');
  expect(frame.getAttribute('srcdoc')).toBe('<p>Example</p>');
  const body = JSON.parse(fetchMock.mock.calls.at(-1)![1].body);
  expect(body).toMatchObject({
    template: { key: 'product_feedback_request', subjectTemplate: 'Hello {{customerName}}' },
    sample: { customerName: 'Example' }
  });
  fireEvent.click(screen.getByRole('tab', { name: 'Subject' }));
  expect(screen.getByText('Hello Example')).toBeTruthy();
  fetchMock.mockResolvedValueOnce(json({ ...record, key: 'product_feedback_request' }));
  fireEvent.click(screen.getByText('Save'));
  await screen.findByText('Template saved.');
  const save = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST' && !String(init.body).includes('"sample"'));
  expect(save).toBeTruthy();
});

test('keeps edits on a revision conflict', async () => {
  fetchMock.mockResolvedValueOnce(json({ templates: [record] }));
  show();
  fireEvent.click(await screen.findByText('Edit'));
  fetchMock.mockResolvedValue(json({ subject: 'Rendered', html: '<p>Rendered</p>', text: null }));
  fireEvent.change(screen.getByLabelText('Name'), {
    target: { value: 'Edited' }
  });
  fetchMock.mockResolvedValueOnce(json({ error: 'conflict' }, 409));
  fireEvent.click(screen.getByText('Save'));
  await screen.findByText(/changed or removed by another operator/);
  expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Edited');
  const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')!;
  expect(JSON.parse(put[1].body).updatedAt).toBe(record.updatedAt);
});

test('reports malformed sample JSON in the preview without calling the preview API and confirms deletion', async () => {
  fetchMock.mockResolvedValueOnce(json({ templates: [record] }));
  show();
  fireEvent.click(await screen.findByText('Edit'));
  fireEvent.change(screen.getByLabelText('Preview sample JSON'), {
    target: { value: '{' }
  });
  await screen.findByText(/Enter valid JSON\./, {}, wait);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fetchMock.mockResolvedValueOnce(json({ success: true }));
  fireEvent.click(screen.getByText('Delete'));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(window.confirm).toHaveBeenCalled();
  expect(fetchMock.mock.calls[1][1].method).toBe('DELETE');
  await screen.findByText('Template deleted.');
});

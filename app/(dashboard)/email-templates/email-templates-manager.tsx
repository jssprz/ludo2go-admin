'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { CodeEditor } from '@/components/email-templates/code-editor';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import {
  CUSTOMER_EMAIL_KEYS,
  emailPreviewSample,
  newEmailTemplate,
  type EmailTemplateInput,
  type EmailTemplateRecord
} from '@/lib/email-templates';

type Preview = { subject: string; html: string; text: string | null };
type Editor = {
  template: EmailTemplateInput;
  record: EmailTemplateRecord | null;
};

class RequestError extends Error {
  constructor(
    public code: string,
    public detail?: string
  ) {
    super(code);
  }
}

async function request<T>(
  url: string,
  method = 'GET',
  body?: unknown
): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store'
  });
  const data = await response.json();
  if (!response.ok)
    throw new RequestError(data.error || 'request_failed', data.detail);
  return data;
}

export function EmailTemplatesManager() {
  const t = useTranslations('emailTemplates');
  const tc = useTranslations('common');
  const [templates, setTemplates] = useState<EmailTemplateRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [sample, setSample] = useState(
    JSON.stringify(emailPreviewSample, null, 2)
  );
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [view, setView] = useState<'html' | 'text' | 'subject'>('html');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function describeError(cause: unknown) {
    if (cause instanceof SyntaxError) return t('invalid_json');
    if (cause instanceof RequestError) {
      const code = t.has(cause.code) ? cause.code : 'request_failed';
      return `${t(code)}${cause.detail ? ` ${cause.detail}` : ''}`;
    }
    return t('request_failed');
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await request<{ templates: EmailTemplateRecord[] }>(
        '/api/email-templates'
      );
      setTemplates(data.templates);
    } catch (cause) {
      setError(describeError(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const draft = editor?.template;
  useEffect(() => {
    if (!draft) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(sample);
      } catch {
        setPreviewError(t('invalid_json'));
        return;
      }
      setPreviewing(true);
      try {
        const result = await request<Preview>(
          '/api/email-templates/preview',
          'POST',
          { template: draft, sample: parsed }
        );
        if (cancelled) return;
        setPreview(result);
        setPreviewError(null);
      } catch (cause) {
        if (!cancelled) setPreviewError(describeError(cause));
      } finally {
        if (!cancelled) setPreviewing(false);
      }
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // describeError/t are stable enough for this debounce.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, sample, refresh]);

  const dirty =
    editor !== null &&
    (editor.record === null ||
      JSON.stringify(editor.template) !==
        JSON.stringify(toInput(editor.record)));
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function toInput(record: EmailTemplateRecord): EmailTemplateInput {
    const { id, createdAt, updatedAt, ...input } = record;
    return input;
  }

  function open(record: EmailTemplateRecord | null) {
    if (dirty && !window.confirm(t('discard'))) return;
    setEditor({
      record,
      template: record ? toInput(record) : { ...newEmailTemplate }
    });
    setPreview(null);
    setPreviewError(null);
    setError(null);
    setNotice(null);
  }

  function change(field: keyof EmailTemplateInput, value: string) {
    if (!editor) return;
    setEditor({ ...editor, template: { ...editor.template, [field]: value } });
    setNotice(null);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!editor) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const record = editor.record;
      const saved = await request<EmailTemplateRecord>(
        record ? `/api/email-templates/${record.id}` : '/api/email-templates',
        record ? 'PUT' : 'POST',
        {
          ...editor.template,
          ...(record ? { updatedAt: record.updatedAt } : {})
        }
      );
      setTemplates((current) => [
        ...current.filter((item) => item.id !== saved.id),
        saved
      ]);
      setEditor({ record: saved, template: toInput(saved) });
      setNotice(t('saved'));
    } catch (cause) {
      setError(describeError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function remove(record: EmailTemplateRecord) {
    if (!window.confirm(t('confirmDelete', { name: record.name }))) return;
    if (
      dirty &&
      editor?.record?.id === record.id &&
      !window.confirm(t('discard'))
    )
      return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await request(`/api/email-templates/${record.id}`, 'DELETE', {
        updatedAt: record.updatedAt
      });
      setTemplates((current) =>
        current.filter((item) => item.id !== record.id)
      );
      if (editor?.record?.id === record.id) {
        setEditor(null);
        setPreview(null);
      }
      setNotice(t('deleted'));
    } catch (cause) {
      setError(describeError(cause));
    } finally {
      setBusy(false);
    }
  }

  const filtered = templates.filter((item) =>
    `${item.name} ${item.key} ${item.locale}`
      .toLocaleLowerCase()
      .includes(search.toLocaleLowerCase())
  );
  const simpleFields = [
    'name',
    'locale',
    'description',
    'fromName',
    'fromEmail',
    'replyToEmail',
    'subjectTemplate'
  ] as const;

  return (
    <div className="space-y-4">
      <p className="rounded-md border p-3 text-sm text-muted-foreground">
        {t('scope')}
      </p>
      <div className="flex flex-wrap gap-2">
        <Input
          aria-label={tc('search')}
          placeholder={tc('search')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="max-w-sm"
        />
        <Button disabled={busy} onClick={() => open(null)}>
          <Plus className="mr-2 h-4 w-4" />
          {t('new')}
        </Button>
        <Button
          variant="outline"
          disabled={busy || loading}
          onClick={() => {
            if (dirty && !window.confirm(t('discard'))) return;
            setEditor(null);
            setPreview(null);
            setNotice(null);
            void load();
          }}
        >
          {t('reload')}
        </Button>
      </div>
      {error && (
        <p
          role="alert"
          className="whitespace-pre-wrap rounded-md border border-destructive p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {loading ? (
        <p role="status">{tc('loading')}</p>
      ) : (
        <Card>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('name')}</TableHead>
                  <TableHead>{t('key')}</TableHead>
                  <TableHead>{t('locale')}</TableHead>
                  <TableHead>{tc('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell>{record.name}</TableCell>
                    <TableCell>
                      <code>{record.key}</code>
                    </TableCell>
                    <TableCell>{record.locale}</TableCell>
                    <TableCell className="space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => open(record)}
                      >
                        {tc('edit')}
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={busy}
                        onClick={() => void remove(record)}
                      >
                        {tc('delete')}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {!filtered.length && (
                  <TableRow>
                    <TableCell colSpan={4}>{t('empty')}</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      {editor && (
        <Card>
          <CardContent className="pt-6">
            <form onSubmit={save} className="space-y-6">
              <fieldset disabled={busy} className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="template-key">{t('key')}</Label>
                  <Input
                    id="template-key"
                    list="known-template-keys"
                    value={editor.template.key}
                    onChange={(event) => change('key', event.target.value)}
                    pattern="[a-z][a-z0-9_]{1,63}"
                    required
                  />
                  <datalist id="known-template-keys" aria-label={t('knownKeys')}>
                    {CUSTOMER_EMAIL_KEYS.map((key) => (
                      <option key={key} value={key} />
                    ))}
                  </datalist>
                  <p className="text-xs text-muted-foreground">{t('keyHint')}</p>
                </div>
                {simpleFields.map((field) => (
                  <div
                    key={field}
                    className={`space-y-2 ${field === 'description' || field === 'subjectTemplate' ? 'md:col-span-2' : ''}`}
                  >
                    <Label htmlFor={`template-${field}`}>{t(field)}</Label>
                    {field === 'description' ? (
                      <Textarea
                        id="template-description"
                        value={editor.template.description ?? ''}
                        onChange={(event) =>
                          change('description', event.target.value)
                        }
                        rows={3}
                      />
                    ) : (
                      <Input
                        id={`template-${field}`}
                        type={
                          field === 'fromEmail' || field === 'replyToEmail'
                            ? 'email'
                            : 'text'
                        }
                        value={editor.template[field] ?? ''}
                        onChange={(event) => change(field, event.target.value)}
                        required={['name', 'locale', 'subjectTemplate'].includes(
                          field
                        )}
                      />
                    )}
                  </div>
                ))}
              </fieldset>
              <p className="text-sm text-muted-foreground">{t('senderHint')}</p>
              <div className="grid gap-6 xl:grid-cols-2">
                <div className="min-w-0 space-y-4">
                  <div className="space-y-2">
                    <Label>{t('htmlTemplate')}</Label>
                    <CodeEditor
                      id="template-htmlTemplate"
                      label={t('htmlTemplate')}
                      language="html"
                      height="420px"
                      disabled={busy}
                      value={editor.template.htmlTemplate}
                      onChange={(value) => change('htmlTemplate', value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('textTemplate')}</Label>
                    <CodeEditor
                      id="template-textTemplate"
                      label={t('textTemplate')}
                      language="text"
                      height="200px"
                      disabled={busy}
                      value={editor.template.textTemplate ?? ''}
                      onChange={(value) => change('textTemplate', value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('sample')}</Label>
                    <p className="text-sm text-muted-foreground">
                      {t('sampleHint')}
                    </p>
                    <CodeEditor
                      id="preview-sample"
                      label={t('sample')}
                      language="json"
                      height="260px"
                      disabled={busy}
                      value={sample}
                      onChange={setSample}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        setSample(JSON.stringify(emailPreviewSample, null, 2))
                      }
                    >
                      {t('resetSample')}
                    </Button>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {t('syntaxHint')}
                  </p>
                </div>
                <div className="min-w-0 space-y-3 xl:sticky xl:top-4 xl:self-start">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold">{t('livePreview')}</h2>
                    <div className="flex flex-wrap gap-1" role="tablist">
                      {(['html', 'text', 'subject'] as const).map((tab) => (
                        <Button
                          key={tab}
                          type="button"
                          role="tab"
                          aria-selected={view === tab}
                          size="sm"
                          variant={view === tab ? 'default' : 'outline'}
                          onClick={() => setView(tab)}
                        >
                          {t(
                            tab === 'html'
                              ? 'previewHtml'
                              : tab === 'text'
                                ? 'previewText'
                                : 'previewSubject'
                          )}
                        </Button>
                      ))}
                      {view === 'html' &&
                        (['desktop', 'mobile'] as const).map((mode) => (
                          <Button
                            key={mode}
                            type="button"
                            size="sm"
                            aria-pressed={device === mode}
                            variant={device === mode ? 'secondary' : 'ghost'}
                            onClick={() => setDevice(mode)}
                          >
                            {t(mode)}
                          </Button>
                        ))}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setRefresh((value) => value + 1)}
                      >
                        {t('refresh')}
                      </Button>
                    </div>
                  </div>
                  {previewing && (
                    <p role="status" className="text-xs text-muted-foreground">
                      {t('previewing')}
                    </p>
                  )}
                  {previewError && (
                    <p
                      role="alert"
                      className="whitespace-pre-wrap rounded-md border border-destructive p-2 text-sm text-destructive"
                    >
                      {t('previewError')} {previewError}
                    </p>
                  )}
                  {preview && view === 'html' && (
                    <div className="rounded-md border bg-muted/30 p-2">
                      <iframe
                        title={t('htmlPreview')}
                        sandbox=""
                        referrerPolicy="no-referrer"
                        srcDoc={preview.html}
                        style={{ width: device === 'mobile' ? 375 : '100%' }}
                        className="mx-auto block h-[640px] max-w-full rounded-md border bg-white"
                      />
                    </div>
                  )}
                  {preview && view === 'subject' && (
                    <p className="rounded-md border p-3">{preview.subject}</p>
                  )}
                  {preview && view === 'text' && (
                    <pre className="max-h-[640px] overflow-auto whitespace-pre-wrap rounded-md border p-3 text-sm">
                      {preview.text ?? t('noText')}
                    </pre>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {t('previewHint')}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={busy}>
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {tc('save')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    if (dirty && !window.confirm(t('discard'))) return;
                    setEditor(null);
                    setPreview(null);
                    setError(null);
                    setNotice(null);
                  }}
                >
                  {tc('cancel')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

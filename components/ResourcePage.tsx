import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { api, errorMessage, listPage } from '@/lib/api';
import { parseDecimal, toInputNumber } from '@/lib/format';
import { MASKS, MaskName, unmask } from '@/lib/masks';
import { space } from '@/lib/theme';
import { useSearchList } from '@/lib/useInfiniteList';
import { Button } from './ui/Button';
import { Column } from './ui/DataTable';
import { Banner, Messages } from './ui/Feedback';
import { Page } from './ui/Page';
import { SearchTable } from './ui/SearchTable';
import { SelectField, SwitchField, TextField, Option } from './ui/Inputs';
import { ConfirmDialog, Dialog } from './ui/Modal';

export type Values = Record<string, string | boolean>;

export interface FieldDef {
  key: string;
  label: string;
  type?: 'text' | 'textarea' | 'decimal' | 'integer' | 'select' | 'switch' | 'email' | 'password';
  required?: boolean;
  placeholder?: string;
  /** Help under the field; a function makes it follow the form (e.g. the price help changes with the price type) */
  help?: string | ((values: Values) => string | undefined);
  maxLength?: number;
  /** Input mask (phone, cnpj, cpf, cep, uf, ...): see lib/masks.ts. Decimal/integer fields get theirs automatically */
  mask?: MaskName;
  /** Static options for type "select" */
  options?: Option[];
  /** Options loaded from the API for type "select" (first page of up to 100 items) */
  remote?: {
    endpoint: string;
    label: (row: any) => string;
    emptyLabel?: string;
    /** Hides rows that should not be offered (the currently selected value is always kept) */
    filter?: (row: any) => boolean;
  };
  /** Only shown when editing (e.g. the "active" switch) */
  editOnly?: boolean;
  /** Only shown when creating */
  createOnly?: boolean;
  defaultValue?: string | boolean;
  /** Shows the field only when this returns true for the current form values (e.g. depends on the chosen type) */
  showIf?: (values: Values) => boolean;
  /** Reads the field's initial value from the record when the key is not a top-level property (e.g. inside a JSON column) */
  read?: (row: any) => unknown;
}

export interface ResourceConfig<T extends { id: string }> {
  title: string;
  subtitle?: string;
  singular: string; // "produto"
  endpoint: string; // "/api/products"
  /** Feminine nouns need "Nova"/"nenhuma" */
  feminine?: boolean;
  /** `ctx` lets a cell act on its row, e.g. a link that opens a dialog and reloads the list afterwards */
  columns: (lookups: Record<string, Map<string, string>>, ctx: RowActionContext) => Column<T>[];
  fields: FieldDef[];
  /** Maps other resources to id -> label so columns can show names instead of ids */
  lookups?: Record<string, { endpoint: string; label: (row: any) => string }>;
  itemName: (row: T) => string;
  emptyHint?: string;
  /** Records are created elsewhere (e.g. stores sign up on their own): hides the "new" button */
  noCreate?: boolean;
  /** Records are deactivated (an "active" switch) instead of deleted: hides the delete button */
  noDelete?: boolean;
  /** Extra validation for "password" fields */
  minPasswordLength?: number;
  /** Last change to the body before it is sent (e.g. fill a hidden field, move values into a JSON column) */
  toPayload?: (payload: Record<string, unknown>, ctx: { values: Values; row: T | null }) => Record<string, unknown>;
  /**
   * Every list has a search field on top and loads 10 at a time as the page scrolls (the standard in
   * docs/SCREENS.md). The endpoint must take `?search=` (backend `applySearch`). `placeholder` says what is searched,
   * e.g. "Nome, telefone ou e-mail"; `plural` names the rows in the counter ("12 de 40 fornecedores").
   */
  search: { placeholder: string; plural: string };
}

export interface RowActionContext {
  reload: () => void;
  notify: (message: string) => void;
  fail: (message: string) => void;
}

interface Props<T extends { id: string }> {
  config: ResourceConfig<T>;
  canWrite: boolean;
  /** Extra buttons on each row (e.g. "Tamanhos") */
  rowActions?: (row: T, ctx: RowActionContext) => React.ReactNode;
  /** Extra buttons in the page header (e.g. "Importar planilha"), next to the "new" button */
  headerActions?: (ctx: RowActionContext) => React.ReactNode;
  /** Message when the user cannot write */
  readOnlyNote?: string;
  /** Text the search field starts with, e.g. from a link of another screen (`?q=`) */
  initialSearch?: string;
  /** Above the list, from the response fields besides `data` and `pagination` (e.g. a `summary` total) */
  summary?: (extra: Record<string, any>) => React.ReactNode;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const maskOf = (f: FieldDef): MaskName | undefined => f.mask ?? (f.type === 'decimal' ? 'decimal' : f.type === 'integer' ? 'integer' : undefined);

export function ResourcePage<T extends { id: string }>({ config, canWrite, rowActions, headerActions, readOnlyNote, initialSearch, summary }: Props<T>) {
  const source = useSearchList<T>(config.endpoint, {
    initialSearch,
    fallbackError: `Não foi possível carregar ${config.title.toLowerCase()}.`,
  });
  const { list } = source;

  // messages of row actions (rowCtx.fail); list loading errors are shown by SearchTable
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lookups, setLookups] = useState<Record<string, Map<string, string>>>({});
  const [notice, setNotice] = useState<string | null>(null);

  // form dialog
  const [editing, setEditing] = useState<T | 'new' | null>(null);
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [remoteOptions, setRemoteOptions] = useState<Record<string, Option[]>>({});

  // delete dialog
  const [deleting, setDeleting] = useState<T | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // id -> label maps for columns that reference other resources
  useEffect(() => {
    if (!config.lookups) return;
    let cancelled = false;
    Object.entries(config.lookups).forEach(async ([key, def]) => {
      try {
        const res = await listPage<any>(def.endpoint, 1, 100);
        if (!cancelled) {
          setLookups((prev) => ({ ...prev, [key]: new Map(res.data.map((r) => [r.id, def.label(r)])) }));
        }
      } catch {
        /* names fall back to "—"; the page itself still works */
      }
    });
    return () => {
      cancelled = true;
    };
  }, [config.lookups]);

  const isNew = editing === 'new';
  const visibleFields = useMemo(
    () => config.fields.filter((f) => (isNew ? !f.editOnly : !f.createOnly) && (!f.showIf || f.showIf(values))),
    [config.fields, isNew, values]
  );

  const openForm = async (row: T | 'new') => {
    const initial: Values = {};
    for (const f of config.fields) {
      const raw = row === 'new' ? undefined : f.read ? f.read(row) : (row as any)[f.key];
      if (f.type === 'switch') initial[f.key] = row === 'new' ? Boolean(f.defaultValue ?? true) : Boolean(raw);
      else if (f.type === 'decimal' || f.type === 'integer') initial[f.key] = raw === undefined || raw === null ? String(f.defaultValue ?? '') : toInputNumber(raw);
      else initial[f.key] = raw === undefined || raw === null ? String(f.defaultValue ?? '') : String(raw);
      // values stored as digits (phone, CNPJ, ...) are shown formatted
      const mask = maskOf(f);
      if (mask && typeof initial[f.key] === 'string') initial[f.key] = MASKS[mask].format(initial[f.key] as string);
    }
    setValues(initial);
    setErrors({});
    setFormError(null);
    setEditing(row);

    // load remote select options once per dialog open
    for (const f of config.fields) {
      if (f.type === 'select' && f.remote) {
        try {
          const res = await listPage<any>(f.remote.endpoint, 1, 100);
          const current = row === 'new' ? '' : String((row as any)[f.key] ?? '');
          const opts = res.data
            .filter((r) => !f.remote!.filter || f.remote!.filter(r) || r.id === current)
            .map((r) => ({ value: r.id, label: f.remote!.label(r) }));
          setRemoteOptions((prev) => ({ ...prev, [f.key]: [{ value: '', label: f.remote!.emptyLabel ?? 'Nenhuma' }, ...opts] }));
        } catch {
          setRemoteOptions((prev) => ({ ...prev, [f.key]: [] }));
        }
      }
    }
  };

  const setValue = (key: string, v: string | boolean) => {
    const field = config.fields.find((f) => f.key === key);
    const mask = field ? maskOf(field) : undefined;
    const next = mask && typeof v === 'string' ? MASKS[mask].format(v) : v;
    setValues((prev) => ({ ...prev, [key]: next }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    for (const f of visibleFields) {
      const v = values[f.key];
      if (f.type === 'switch') continue;
      const text = String(v ?? '').trim();
      if (f.required && !text) {
        next[f.key] = 'Campo obrigatório';
        continue;
      }
      if (!text) continue;
      const mask = f.mask;
      const maskError = mask ? MASKS[mask].validate(text) : null;
      if (maskError) {
        next[f.key] = maskError;
        continue;
      }
      if (f.type === 'decimal') {
        const n = parseDecimal(text);
        if (Number.isNaN(n) || n < 0) next[f.key] = 'Informe um número válido (maior ou igual a 0)';
      } else if (f.type === 'integer') {
        const n = parseDecimal(text);
        if (!Number.isInteger(n) || n < 0) next[f.key] = 'Informe um número inteiro (maior ou igual a 0)';
      } else if (f.type === 'email' && !EMAIL.test(text)) {
        next[f.key] = 'E-mail inválido';
      } else if (f.type === 'password' && text.length < (config.minPasswordLength ?? 8)) {
        next[f.key] = `A senha deve ter ao menos ${config.minPasswordLength ?? 8} caracteres`;
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const buildPayload = () => {
    const payload: Record<string, unknown> = {};
    for (const f of visibleFields) {
      const v = values[f.key];
      if (f.type === 'switch') {
        payload[f.key] = Boolean(v);
        continue;
      }
      const text = String(v ?? '').trim();
      // an empty secret on edit means "keep the current one", never "erase it"
      if (!text && f.type === 'password') continue;
      if (!text) {
        // creating: leave optional fields out; editing: clear them
        if (!isNew) payload[f.key] = f.required ? undefined : null;
        continue;
      }
      payload[f.key] = f.type === 'decimal' || f.type === 'integer' ? parseDecimal(text) : f.mask ? unmask(f.mask, text) : text;
    }
    return config.toPayload ? config.toPayload(payload, { values, row: isNew ? null : (editing as T) }) : payload;
  };

  const save = async () => {
    if (!validate()) return;
    setSaving(true);
    setFormError(null);
    try {
      if (isNew) await api.post(config.endpoint, buildPayload());
      else await api.put(`${config.endpoint}/${(editing as T).id}`, buildPayload());
      setEditing(null);
      setNotice(isNew ? `${cap(config.singular)} ${config.feminine ? 'criada' : 'criado'} com sucesso.` : 'Alterações salvas.');
      await (isNew ? list.reset() : list.refresh());
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteLoading(true);
    setDeleteError(null);
    try {
      await api.delete(`${config.endpoint}/${deleting.id}`);
      setDeleting(null);
      setNotice(`${cap(config.singular)} ${config.feminine ? 'excluída' : 'excluído'}.`);
      await list.refresh();
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setDeleteLoading(false);
    }
  };

  const { refresh } = list;
  const rowCtx = useMemo<RowActionContext>(
    () => ({
      reload: () => {
        refresh();
      },
      notify: (m) => {
        setLoadError(null);
        setNotice(m);
      },
      fail: (m) => {
        setNotice(null);
        setLoadError(m);
      },
    }),
    [refresh]
  );

  const columns = useMemo(() => config.columns(lookups, rowCtx), [config, lookups, rowCtx]);
  const newLabel = `${config.feminine ? 'Nova' : 'Novo'} ${config.singular}`;

  return (
    <Page
      title={config.title}
      subtitle={config.subtitle}
      scroll={source.scroll}
      actions={
        <>
          {headerActions?.(rowCtx)}
          {canWrite && !config.noCreate ? <Button label={`+ ${newLabel}`} onPress={() => openForm('new')} /> : null}
        </>
      }
    >
      <SearchTable
        source={source}
        placeholder={config.search.placeholder}
        noun={config.search.plural}
        messages={
          <>
            {summary?.(list.extra)}
            <Messages info={!canWrite ? readOnlyNote : null} success={notice} error={loadError} />
          </>
        }
        columns={columns}
        rowKey={(r) => r.id}
        emptyTitle={`Nenhum${config.feminine ? 'a' : ''} ${config.singular} ${config.feminine ? 'cadastrada' : 'cadastrado'}`}
        emptyHint={canWrite && !config.noCreate ? (config.emptyHint ?? `Use “${newLabel}” para começar.`) : undefined}
        actions={
          canWrite
            ? (row) => (
                <>
                  {rowActions?.(row, rowCtx)}
                  <Button label="Editar" variant="ghost" small onPress={() => openForm(row)} />
                  {config.noDelete ? null : (
                    <Button
                      label="Excluir"
                      variant="ghost"
                      small
                      onPress={() => {
                        setDeleteError(null);
                        setDeleting(row);
                      }}
                    />
                  )}
                </>
              )
            : rowActions
              ? (row) => rowActions(row, rowCtx)
              : undefined
        }
      />

      <Dialog
        visible={editing !== null}
        title={isNew ? newLabel : `Editar ${config.singular}`}
        onClose={() => (saving ? undefined : setEditing(null))}
        footer={
          <>
            <Button label="Cancelar" variant="secondary" onPress={() => setEditing(null)} disabled={saving} />
            <Button label={isNew ? 'Criar' : 'Salvar'} onPress={save} loading={saving} />
          </>
        }
      >
        {formError ? (
          <View style={{ marginBottom: space.md }}>
            <Banner message={formError} />
          </View>
        ) : null}
        {visibleFields.map((f) => {
          const help = typeof f.help === 'function' ? f.help(values) : f.help;
          if (f.type === 'switch') {
            return <SwitchField key={f.key} label={f.label} help={help} value={Boolean(values[f.key])} onChange={(v) => setValue(f.key, v)} />;
          }
          if (f.type === 'select') {
            return (
              <SelectField
                key={f.key}
                label={f.label}
                required={f.required}
                help={help}
                error={errors[f.key]}
                value={String(values[f.key] ?? '')}
                onChange={(v) => setValue(f.key, v)}
                options={f.options ?? remoteOptions[f.key] ?? []}
              />
            );
          }
          return (
            <TextField
              key={f.key}
              label={f.label}
              required={f.required}
              help={help}
              error={errors[f.key]}
              placeholder={f.placeholder}
              maxLength={f.maxLength}
              mask={maskOf(f)}
              multiline={f.type === 'textarea'}
              secure={f.type === 'password'}
              keyboardType={maskOf(f) ? undefined : f.type === 'email' ? 'email-address' : 'default'}
              value={String(values[f.key] ?? '')}
              onChangeText={(t) => setValue(f.key, t)}
            />
          );
        })}
      </Dialog>

      <ConfirmDialog
        visible={deleting !== null}
        title={`Excluir ${config.singular}`}
        message={deleting ? `Tem certeza que deseja excluir “${config.itemName(deleting)}”? Esta ação não pode ser desfeita.` : ''}
        loading={deleteLoading}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </Page>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { api, errorMessage } from '@/lib/api';
import { formatCep, formatPhone, MASKS, unmask } from '@/lib/masks';
import { parseDecimal, toInputNumber } from '@/lib/format';
import { colors, space } from '@/lib/theme';
import { Store } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Banner } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/Inputs';
import { Card } from '@/components/ui/Card';
import { Page } from '@/components/ui/Page';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type Form = { name: string; email: string; phone: string; address: string; city: string; state: string; zip_code: string };

export default function StoreScreen() {
  const { user } = useAuth();
  const canEdit = user?.role === 'admin';
  const [store, setStore] = useState<Store | null>(null);
  const [form, setForm] = useState<Form>({ name: '', email: '', phone: '', address: '', city: '', state: '', zip_code: '' });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    api
      .get('/api/stores')
      .then((res) => {
        const s: Store = res.data.data?.data?.[0];
        if (!s) throw new Error('empty');
        setStore(s);
        setForm({ name: s.name ?? '', email: s.email ?? '', phone: formatPhone(s.phone ?? ''), address: s.address ?? '', city: s.city ?? '', state: s.state ?? '', zip_code: formatCep(s.zip_code ?? '') });
      })
      .catch((e) => setLoadError(errorMessage(e, 'Não foi possível carregar a loja.')))
      .finally(() => setLoading(false));
  }, []);

  const set = (key: keyof Form) => (v: string) => setForm((f) => ({ ...f, [key]: v }));

  const save = async () => {
    if (!store) return;
    setMsg(null);
    if (!form.name.trim()) return setMsg({ tone: 'error', text: 'Informe o nome da loja.' });
    if (!EMAIL.test(form.email.trim())) return setMsg({ tone: 'error', text: 'E-mail inválido.' });
    for (const key of ['phone', 'state', 'zip_code'] as const) {
      const error = form[key] ? MASKS[{ phone: 'phone', state: 'uf', zip_code: 'cep' }[key] as 'phone' | 'uf' | 'cep'].validate(form[key]) : null;
      if (error) return setMsg({ tone: 'error', text: error });
    }
    setSaving(true);
    try {
      const body = { ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])), phone: unmask('phone', form.phone), zip_code: unmask('cep', form.zip_code) };
      await api.put(`/api/stores/${store.id}`, body);
      setMsg({ tone: 'success', text: 'Dados da loja atualizados.' });
    } catch (e) {
      setMsg({ tone: 'error', text: errorMessage(e) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page title="Minha loja" subtitle={store ? `CNPJ ${store.document}` : ' '}>
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {loadError ? <Banner message={loadError} /> : null}

      {store ? (
        <Card narrow>
          {!canEdit ? <View style={styles.gap}><Banner tone="info" message="Somente o administrador da loja edita estes dados." /></View> : null}
          {msg ? <View style={styles.gap}><Banner tone={msg.tone} message={msg.text} /></View> : null}
          <TextField label="Nome" required value={form.name} onChangeText={set('name')} maxLength={255} />
          <TextField label="E-mail" required value={form.email} onChangeText={set('email')} keyboardType="email-address" />
          <TextField label="Telefone" mask="phone" value={form.phone} onChangeText={set('phone')} />
          <TextField label="Endereço" value={form.address} onChangeText={set('address')} />
          <TextField label="Cidade" value={form.city} onChangeText={set('city')} />
          <TextField label="UF" mask="uf" value={form.state} onChangeText={set('state')} />
          <TextField label="CEP" mask="cep" value={form.zip_code} onChangeText={set('zip_code')} />
          {canEdit ? <Button label="Salvar" onPress={save} loading={saving} /> : null}
        </Card>
      ) : null}

      {store ? <CardMachineCard store={store} canEdit={canEdit} /> : null}
    </Page>
  );
}

const CARD_FIELDS = ['card_debit_days', 'card_debit_fee_percent', 'card_credit_days', 'card_credit_fee_percent'] as const;
type CardField = (typeof CARD_FIELDS)[number];

/** Card machine payout delay and fee, used by Recebíveis to project when card sales land in the bank. */
function CardMachineCard({ store, canEdit }: { store: Store; canEdit: boolean }) {
  const [form, setForm] = useState<Record<CardField, string>>(
    () => Object.fromEntries(CARD_FIELDS.map((k) => [k, toInputNumber(store[k] ?? 0)])) as Record<CardField, string>
  );
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const set = (key: CardField) => (v: string) => setForm((f) => ({ ...f, [key]: v }));

  const save = async () => {
    setMsg(null);
    const body = Object.fromEntries(CARD_FIELDS.map((k) => [k, form[k].trim() === '' ? NaN : parseDecimal(form[k])])) as Record<CardField, number>;
    for (const k of ['card_debit_days', 'card_credit_days'] as const) {
      if (!Number.isInteger(body[k]) || body[k] < 0 || body[k] > 365) return setMsg({ tone: 'error', text: 'O prazo deve ser um número inteiro de 0 a 365 dias.' });
    }
    for (const k of ['card_debit_fee_percent', 'card_credit_fee_percent'] as const) {
      if (!Number.isFinite(body[k]) || body[k] < 0 || body[k] > 100) return setMsg({ tone: 'error', text: 'A taxa deve ser um número de 0 a 100%.' });
    }
    setSaving(true);
    try {
      await api.put(`/api/stores/${store.id}`, body);
      setMsg({ tone: 'success', text: 'Dados da maquininha atualizados.' });
    } catch (e) {
      setMsg({ tone: 'error', text: errorMessage(e) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card narrow title="Maquininha de cartão" hint="Usado em Recebíveis para prever quando o dinheiro das vendas no cartão entra na conta.">
      {msg ? <View style={styles.gap}><Banner tone={msg.tone} message={msg.text} /></View> : null}
      <TextField label="Débito: prazo (D+, em dias)" mask="integer" value={form.card_debit_days} onChangeText={set('card_debit_days')} maxLength={3} />
      <TextField label="Débito: taxa (%)" mask="decimal" value={form.card_debit_fee_percent} onChangeText={set('card_debit_fee_percent')} maxLength={6} />
      <TextField label="Crédito: prazo (D+, em dias)" mask="integer" value={form.card_credit_days} onChangeText={set('card_credit_days')} maxLength={3} />
      <TextField label="Crédito: taxa (%)" mask="decimal" value={form.card_credit_fee_percent} onChangeText={set('card_credit_fee_percent')} maxLength={6} />
      {canEdit ? <Button label="Salvar" onPress={save} loading={saving} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { marginBottom: space.md },
});

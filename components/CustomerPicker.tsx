import React from 'react';
import { fullName } from '@/lib/format';
import { formatPhone } from '@/lib/masks';
import { Customer } from '@/lib/types';
import { SearchPicker } from './SearchPicker';

/** Picks an active customer by name or phone; null means no customer ("balcão"). */
export function CustomerPicker({
  value,
  onChange,
  label = 'Cliente',
  help = 'Deixe vazio para venda no balcão, sem cliente.',
  initialSearch,
}: {
  value: Customer | null;
  onChange: (customer: Customer | null) => void;
  label?: string;
  help?: string;
  initialSearch?: string;
}) {
  return (
    <SearchPicker<Customer>
      endpoint="/api/customers"
      value={value}
      onChange={onChange}
      label={label}
      placeholder="Buscar por nome ou telefone"
      help={help}
      initialSearch={initialSearch}
      emptyText="Nenhum cliente ativo encontrado."
      title={fullName}
      subtitle={(c) => (c.phone ? formatPhone(c.phone) : undefined)}
      filter={(c) => c.active}
    />
  );
}
